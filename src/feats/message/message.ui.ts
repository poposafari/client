import { BaseUi, IInputHandler, IRefreshableLanguage } from '@poposafari/core';
import i18next from '@poposafari/i18n';
import { GameScene } from '@poposafari/scenes';
import { DEPTH, EASE, GameAction, SFX, TEXTSHADOW, TEXTSTYLE, TEXTURE } from '@poposafari/types';
import { addContainer, addText, addWindow } from '@poposafari/utils';

const HINT_DELAY_MS = 5000;
const HINT_BLINK_MS = 500;
const NAME_TAG_FONT_SIZE = 56;
const NAME_TAG_OFFSET_Y = 0;

export interface NameTag {
  text: string;
  anchor: string;
}

export interface MessageConfig {
  name?: string;
  speed?: number;
  window?: TEXTURE | string;
  resolveWhen?: 'close' | 'displayed';
  showHint?: boolean;
  nameTag?: NameTag;

  unlockInputAfter?: Promise<void>;
  onPageStart?: (index: number) => void;
}

export abstract class MessageUi extends BaseUi implements IInputHandler, IRefreshableLanguage {
  scene: GameScene;

  protected container!: GContainer;
  protected window!: GWindow;
  protected text!: GText;
  protected hintText!: GText;
  protected nameTagText!: GText;
  private nameTagConfig: NameTag | null = null;
  protected fullText: string = '';
  protected isTyping: boolean = false;
  protected currentShowHint: boolean = true;

  private typingTimer: Phaser.Time.TimerEvent | null = null;
  protected resolveFunction: (() => void) | null = null;
  private resolveWhenDisplayed: boolean = false;
  protected inputLocked: boolean = false;
  /** 시퀀스 중간 메시지일 때 close() 시 윈도우를 유지한다. */
  protected keepWindowOpen: boolean = false;

  private hintTimer: Phaser.Time.TimerEvent | null = null;
  private hintBlinkTween: Phaser.Tweens.Tween | null = null;

  constructor(scene: GameScene) {
    super(scene, scene.getInputManager(), DEPTH.MESSAGE_TOP);

    this.scene = scene;
    this.createLayout();
    this.add([this.container]);
    this.setVisible(false);
  }

  abstract onInput(key: string, action: GameAction | null): void;

  createLayout() {
    const { width } = this.scene.cameras.main;
    this.container = addContainer(this.scene, DEPTH.MESSAGE_TOP);
    this.window = addWindow(
      this.scene,
      this.scene.getOption().getWindow(),
      0,
      0,
      width,
      270,
      3,
      16,
      16,
      16,
      16,
    );
    this.text = addText(
      this.scene,
      -880,
      -70,
      '',
      75,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    ).setOrigin(0, 0);

    this.hintText = addText(
      this.scene,
      +940,
      -220,
      this.getHintLabel(),
      90,
      '100',
      'left',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.GRAY,
    );
    this.hintText.setOrigin(1, 0);
    this.hintText.setVisible(false);

    this.nameTagText = addText(
      this.scene,
      0,
      0,
      '',
      NAME_TAG_FONT_SIZE,
      '100',
      'left',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.GRAY,
    ).setOrigin(0.5, 1);
    this.nameTagText.setVisible(false);

    this.container.setY(405);
    this.container.add([this.window, this.text, this.hintText, this.nameTagText]);
  }

  public async showMessage(content: string | string[], config: MessageConfig = {}): Promise<void> {
    const contents = Array.isArray(content) ? content : [content];
    if (contents.length === 0) return;

    this.window.setTexture((config.window as TEXTURE) ?? this.scene.getOption().getWindow());

    this.show(); // Input Stack Push
    this.setVisible(true);

    for (let i = 0; i < contents.length; i++) {
      const isLast = i === contents.length - 1;
      this.keepWindowOpen = !isLast;
      config.onPageStart?.(i);
      await this.showOne(contents[i], config);
    }
    this.keepWindowOpen = false;
  }

  protected showOne(content: string, config: MessageConfig): Promise<void> {
    this.scene.getAudio().playEffect(SFX.CURSOR_0);

    this.cancelHintTimer();

    this.inputLocked = true;
    const baseUnlock = new Promise<void>((resolve) => {
      this.scene.time.delayedCall(100, () => resolve());
    });
    const finalUnlock = config.unlockInputAfter
      ? Promise.all([baseUnlock, config.unlockInputAfter]).then(() => undefined)
      : baseUnlock;
    finalUnlock.then(() => {
      this.inputLocked = false;
    });

    this.fullText = content;
    this.text.setText('');
    this.nameTagConfig = config.nameTag ?? null;
    this.hideNameTag();

    const speed = config.speed !== undefined ? config.speed : this.scene.getOption().getTextSpeed();
    this.resolveWhenDisplayed = config.resolveWhen === 'displayed';
    this.currentShowHint = config.showHint !== false;

    if (speed === 0) {
      this.text.setText(this.fullText);
      this.onTypingComplete();
    } else {
      this.startTyping(speed);
    }

    return new Promise<void>((resolve) => {
      this.resolveFunction = resolve;
    });
  }

  private hideNameTag(): void {
    this.nameTagText.setText('');
    this.nameTagText.setVisible(false);
  }

  private showNameTag(): void {
    const tag = this.nameTagConfig;
    if (!tag) return;
    const anchorIndex = this.fullText.indexOf(tag.anchor);
    if (anchorIndex < 0) return;

    const linesBefore = this.fullText.slice(0, anchorIndex).split('\n');
    const lineIndex = linesBefore.length - 1;
    const prefix = linesBefore[lineIndex];

    const measure = (content: string) => {
      const probe = this.scene.add.text(0, 0, content, this.text.style).setVisible(false);
      const size = { width: probe.displayWidth, height: probe.displayHeight };
      probe.destroy();
      return size;
    };
    const lineHeight = measure('Ag').height;
    const prefixWidth = prefix ? measure(prefix).width : 0;
    const anchorWidth = measure(tag.anchor).width;

    this.nameTagText.setText(tag.text);
    this.nameTagText.setPosition(
      this.text.x + prefixWidth + anchorWidth / 2,
      this.text.y + lineIndex * lineHeight + NAME_TAG_OFFSET_Y,
    );
    this.nameTagText.setVisible(true);
  }

  protected startTyping(speed: number) {
    this.isTyping = true;
    let idx = 0;

    if (this.typingTimer) this.typingTimer.remove();

    this.typingTimer = this.scene.time.addEvent({
      delay: speed,
      callback: () => {
        this.text.text += this.fullText[idx];
        idx++;
        if (idx >= this.fullText.length) {
          this.stopTyping();
        }
      },
      repeat: this.fullText.length - 1,
    });
  }

  protected stopTyping() {
    this.isTyping = false;

    if (this.typingTimer) {
      this.typingTimer.remove();
      this.typingTimer = null;
    }

    this.text.setText(this.fullText);
    this.onTypingComplete();
  }

  protected close() {
    this.cancelHintTimer();

    if (!this.keepWindowOpen) {
      this.hide();
      this.setVisible(false);
      this.hideNameTag();
    }

    if (this.resolveFunction) {
      this.resolveFunction();
      this.resolveFunction = null;
    }
  }

  protected onTypingComplete(): void {
    this.showNameTag();
    if (this.resolveWhenDisplayed && this.resolveFunction) {
      this.resolveFunction();
      this.resolveFunction = null;
      this.resolveWhenDisplayed = false;
    }
    this.startHintTimer();
  }

  private startHintTimer(): void {
    this.cancelHintTimer();
    if (!this.currentShowHint) return;
    this.hintTimer = this.scene.time.delayedCall(HINT_DELAY_MS, () => {
      this.showHint();
    });
  }

  private cancelHintTimer(): void {
    if (this.hintTimer) {
      this.hintTimer.remove();
      this.hintTimer = null;
    }
    this.hideHint();
  }

  private showHint(): void {
    this.hintText.setVisible(true);
    this.hintText.setAlpha(1);
    this.hintBlinkTween = this.scene.tweens.add({
      targets: this.hintText,
      alpha: 0,
      duration: HINT_BLINK_MS,
      yoyo: true,
      repeat: -1,
      ease: EASE.LINEAR,
    });
  }

  private hideHint(): void {
    if (this.hintBlinkTween) {
      this.hintBlinkTween.remove();
      this.hintBlinkTween = null;
    }
    this.hintText.setAlpha(1);
    this.hintText.setVisible(false);
  }

  private getHintLabel(): string {
    const key = this.scene.getKeybind().getLabel(GameAction.CONFIRM);
    return i18next.t('etc:pressZOrEnter', { key });
  }

  onRefreshLanguage(): void {
    this.text.setText(i18next.t(this.fullText));
    this.hintText.setText(this.getHintLabel());
  }

  onRefreshKeybind(): void {
    this.hintText.setText(this.getHintLabel());
  }

  override hide(): void {
    this.setScale(1);
    this.hideNameTag();
    super.hide();
  }
}
