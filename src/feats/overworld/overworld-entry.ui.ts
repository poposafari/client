import i18next from 'i18next';
import { BaseUi } from '@poposafari/core';
import { GameScene } from '@poposafari/scenes';
import { DEPTH, TEXTSHADOW, TEXTSTYLE, TEXTURE } from '@poposafari/types';
import { addBackground, addText } from '@poposafari/utils';

const LOADING_TEXT_DELAY_MS = 200;

export class OverworldEntryUi extends BaseUi {
  private bg!: GImage;

  private loadingText!: GText;

  private loadingTimer: Phaser.Time.TimerEvent | null = null;

  constructor(scene: GameScene) {
    super(scene, scene.getInputManager(), DEPTH.MESSAGE + 1);
    this.createLayout();
  }

  onInput(_key: string): void {}

  errorEffect(_errorMsg: string): void {}

  waitForInput(): Promise<never> {
    return new Promise(() => {});
  }

  createLayout(): void {
    this.bg = addBackground(this.scene, TEXTURE.BG_BLACK);
    this.loadingText = addText(
      this.scene,
      0,
      0,
      i18next.t('etc:mapLoading'),
      50,
      '100',
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.loadingText.setVisible(false);
    this.add([this.bg, this.loadingText]);
  }

  show(): void {
    super.show();
    this.loadingTimer?.remove();
    this.loadingTimer = this.scene.time.delayedCall(LOADING_TEXT_DELAY_MS, () => {
      this.loadingTimer = null;
      const { zoom } = this.scene.cameras.main;
      this.loadingText.setScale(zoom > 0 ? 1 / zoom : 1);
      this.loadingText.setText(i18next.t('etc:mapLoading'));
      this.loadingText.setVisible(true);
    });
  }

  setMessage(_msgKey: string): void {}

  destroy(fromScene?: boolean): void {
    this.loadingTimer?.remove();
    this.loadingTimer = null;
    super.destroy(fromScene);
  }
}
