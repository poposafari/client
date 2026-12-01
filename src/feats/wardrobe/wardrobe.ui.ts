import i18next from '@poposafari/i18n';
import { BaseUi, IInputHandler, IRefreshableLanguage } from '@poposafari/core';
import { GameScene } from '@poposafari/scenes';
import {
  CostumeBody,
  DEPTH,
  EquipData,
  EquipStation,
  GameAction,
  SFX,
  STATION_SLOTS,
  TEXTSHADOW,
  TEXTSTYLE,
  TEXTURE,
} from '@poposafari/types';
import { addContainer, addText, addWindow, runShakeEffect } from '@poposafari/utils';
import { ButtonContainer } from '@poposafari/containers/button.container';
import { wardrobeCostumeIds } from '@poposafari/feats/costume/avatar-equip';
import {
  BACK_PREVIEW_X,
  CostumeEditor,
  FIELD_PREVIEW_X,
  NO_COSTUME,
  OPTIONAL_SHAPE_SLOTS,
} from '@poposafari/feats/costume/costume-editor';

const STATION_TITLE: Record<EquipStation, string> = {
  boutique: 'wardrobe:title',
  salon: 'wardrobe:salonTitle',
};

const STATION_SAVE: Record<EquipStation, string> = {
  boutique: 'wardrobe:save',
  salon: 'wardrobe:salonSave',
};

export class WardrobeUi extends BaseUi implements IInputHandler, IRefreshableLanguage {
  scene: GameScene;

  private resolver: ((equip: EquipData | null) => void) | null = null;

  private editor!: CostumeEditor;

  private topTitle!: GText;

  private mainContainer!: GContainer;

  private errorMsg!: GText;

  private saveBtn!: ButtonContainer;

  private cancelBtn!: ButtonContainer;

  private blocker!: Phaser.GameObjects.Rectangle;

  constructor(
    scene: GameScene,
    private readonly station: EquipStation,
    private readonly avatarBody: CostumeBody,
    private readonly startEquip: EquipData,
    private readonly owned: ReadonlySet<string>,
  ) {
    super(scene, scene.getInputManager(), DEPTH.MESSAGE - 1);
    this.scene = scene;
    this.createLayout();
  }

  createLayout(): void {
    const { width, height } = this.scene.cameras.main;

    const dim = this.scene.add.rectangle(0, 0, width, height, 0x000000, 0.7);
    this.add(dim);

    const topContainer = addContainer(this.scene, DEPTH.DEFAULT);
    const topWindow = addWindow(
      this.scene,
      this.scene.getOption().getWindow(),
      0,
      0,
      width - 20,
      140,
      4,
      16,
      16,
      16,
      16,
    );
    this.topTitle = addText(
      this.scene,
      -910,
      0,
      i18next.t(STATION_TITLE[this.station]),
      80,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    topContainer.setY(-460);
    topContainer.add([topWindow, this.topTitle]);

    this.mainContainer = addContainer(this.scene, DEPTH.DEFAULT);
    const mainWindow = addWindow(
      this.scene,
      this.scene.getOption().getWindow(),
      0,
      0,
      width - 20,
      900,
      4,
      16,
      16,
      16,
      16,
    );
    this.editor = new CostumeEditor(this.scene, {
      slots: STATION_SLOTS[this.station],
      body: this.avatarBody,
      equip: this.startEquip,
      shapeIds: (slot, body) => {
        const ids = wardrobeCostumeIds(this.scene.getMasterData(), slot, body, this.owned);
        return OPTIONAL_SHAPE_SLOTS.includes(slot) ? [NO_COSTUME, ...ids] : ids;
      },
    });
    this.mainContainer.setY(+75);
    this.mainContainer.add([mainWindow, this.editor.container, this.createButtons()]);

    this.blocker = this.scene.add
      .rectangle(0, 0, width, height, 0x000000, 0)
      .setScrollFactor(0)
      .setInteractive()
      .setVisible(false);

    this.add([topContainer, this.mainContainer, this.blocker]);
  }

  private createButtons(): GContainer {
    const container = addContainer(this.scene, DEPTH.DEFAULT);
    this.errorMsg = addText(
      this.scene,
      130,
      +150,
      '',
      40,
      '100',
      'left',
      TEXTSTYLE.ERROR,
      TEXTSHADOW.ERROR,
    ).setOrigin(0, 0);

    this.saveBtn = new ButtonContainer(this.scene);
    this.saveBtn.create(TEXTURE.WINDOW_0, 2, i18next.t(STATION_SAVE[this.station]), 50, false, () =>
      this.finish(this.editor.getEquip()),
    );
    this.saveBtn.setPosition(BACK_PREVIEW_X, +330);

    this.cancelBtn = new ButtonContainer(this.scene);
    this.cancelBtn.create(TEXTURE.WINDOW_0, 2, i18next.t('wardrobe:cancel'), 50, false, () =>
      this.finish(null),
    );
    this.cancelBtn.setPosition(FIELD_PREVIEW_X, +330);

    container.add([this.errorMsg, this.saveBtn, this.cancelBtn]);
    return container;
  }

  onInput(_key: string, action: GameAction | null): void {
    if (action === GameAction.CANCEL) {
      this.finish(null);
      return;
    }
    if (!this.resolver) return;
    if (action === GameAction.UP) this.editor.moveTab(-1);
    else if (action === GameAction.DOWN) this.editor.moveTab(1);
  }

  waitForInput(): Promise<EquipData | null> {
    this.blocker.setVisible(false);
    return new Promise((resolve) => {
      this.resolver = resolve;
    });
  }

  errorEffect(errorMsg: string): void {
    this.scene.getAudio().playEffect(SFX.BUZZER);
    runShakeEffect(this.scene, this.mainContainer);
    this.errorMsg.setText(errorMsg);
  }

  onRefreshLanguage(): void {
    this.topTitle.setText(i18next.t(STATION_TITLE[this.station]));
    this.editor.refreshLanguage();
  }

  private finish(equip: EquipData | null): void {
    const resolve = this.resolver;
    if (!resolve) return;
    this.resolver = null;
    this.blocker.setVisible(true);
    this.errorMsg.setText('');
    resolve(equip);
  }

  destroy(fromScene?: boolean): void {
    this.editor?.destroy();
    super.destroy(fromScene);
  }
}
