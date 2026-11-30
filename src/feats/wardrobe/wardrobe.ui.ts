import i18next from '@poposafari/i18n';
import { BaseUi, IInputHandler, IRefreshableLanguage } from '@poposafari/core';
import { GameScene } from '@poposafari/scenes';
import {
  CostumeBody,
  CostumeSlot,
  CostumeView,
  DEPTH,
  EquipData,
  EquipSlotData,
  GameAction,
  SFX,
  TEXTSHADOW,
  TEXTSTYLE,
  TEXTURE,
} from '@poposafari/types';
import { addContainer, addText, addWindow, runShakeEffect } from '@poposafari/utils';
import { SelectBoxContainer } from '@poposafari/containers/box-select.container';
import { ButtonContainer } from '@poposafari/containers/button.container';
import { AvatarLayers } from '@poposafari/feats/costume/avatar-layers';
import {
  COSTUME_SLOTS,
  signupColorIds,
  signupSlotWith,
  wardrobeCostumeIds,
} from '@poposafari/feats/costume/avatar-equip';

type ColorKey = 'colorA' | 'colorB';

type SlotRow = {
  shape: SelectBoxContainer;
  colorA: SelectBoxContainer;
  colorB: SelectBoxContainer;
};

export const NO_HAT = 'none';

const ROW_PITCH = 145;
const BOX_HEIGHT = 140;
const SHAPE_BOX_WIDTH = 380;
const COLOR_BOX_WIDTH = 300;
const BOX_GAP = 10;
const PREVIEW_WINDOW = 400;
const PREVIEW_Y = -150;
const BACK_PREVIEW_X = 330;
const FIELD_PREVIEW_X = 740;
const BACK_PREVIEW_SCALE = 4.5;
const FIELD_PREVIEW_SCALE = 9;
const FIELD_TURN_FRAMES = [0, 4, 12, 8];
const FIELD_TURN_MS = 900;

export class WardrobeUi extends BaseUi implements IInputHandler, IRefreshableLanguage {
  scene: GameScene;

  private resolver: ((equip: EquipData | null) => void) | null = null;

  private equip: EquipData;

  private readonly rows = new Map<CostumeSlot, SlotRow>();

  private topTitle!: GText;

  private mainContainer!: GContainer;

  private errorMsg!: GText;

  private saveBtn!: ButtonContainer;

  private cancelBtn!: ButtonContainer;

  private blocker!: Phaser.GameObjects.Rectangle;

  private backPreview: AvatarLayers | null = null;

  private fieldPreview: AvatarLayers | null = null;

  private fieldTurn: Phaser.Time.TimerEvent | null = null;

  private fieldTurnIndex = 0;

  constructor(
    scene: GameScene,
    private readonly avatarBody: CostumeBody,
    equip: EquipData,
    private readonly owned: ReadonlySet<string>,
  ) {
    super(scene, scene.getInputManager(), DEPTH.MESSAGE - 1);
    this.scene = scene;
    this.equip = structuredClone(equip);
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
      i18next.t('wardrobe:title'),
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
    this.mainContainer.setY(+75);
    this.mainContainer.add([mainWindow, this.createRows(), this.createRight()]);

    this.blocker = this.scene.add
      .rectangle(0, 0, width, height, 0x000000, 0)
      .setScrollFactor(0)
      .setInteractive()
      .setVisible(false);

    this.add([topContainer, this.mainContainer, this.blocker]);

    this.refreshRows();
    this.refreshPreviews();
  }

  private createRows(): GContainer {
    const container = addContainer(this.scene, DEPTH.DEFAULT);
    const createBox = (x: number, y: number, boxWidth: number, onChange: (id: string) => void) => {
      const box = new SelectBoxContainer(this.scene);
      box.create(boxWidth, BOX_HEIGHT, '');
      box.setPosition(x, y);
      box.onChange = onChange;
      container.add(box);
      return box;
    };

    const colorAX = SHAPE_BOX_WIDTH / 2 + BOX_GAP + COLOR_BOX_WIDTH / 2;
    const colorBX = colorAX + COLOR_BOX_WIDTH + BOX_GAP;

    COSTUME_SLOTS.forEach((slot, i) => {
      const y = i * ROW_PITCH;
      this.rows.set(slot, {
        shape: createBox(0, y, SHAPE_BOX_WIDTH, (id) => this.changeShape(slot, id)),
        colorA: createBox(colorAX, y, COLOR_BOX_WIDTH, (id) =>
          this.changeColor(slot, 'colorA', id),
        ),
        colorB: createBox(colorBX, y, COLOR_BOX_WIDTH, (id) =>
          this.changeColor(slot, 'colorB', id),
        ),
      });
    });

    const rowsHeight = (COSTUME_SLOTS.length - 1) * ROW_PITCH;
    container.setPosition(-930 + SHAPE_BOX_WIDTH / 2, -rowsHeight / 2);
    return container;
  }

  private createRight(): GContainer {
    const container = addContainer(this.scene, DEPTH.DEFAULT);
    const frame = (x: number) =>
      addWindow(
        this.scene,
        this.scene.getOption().getWindow(),
        x,
        PREVIEW_Y,
        PREVIEW_WINDOW,
        PREVIEW_WINDOW,
        3,
        16,
        16,
        16,
        16,
      );
    const backHolder = addContainer(this.scene, DEPTH.DEFAULT, BACK_PREVIEW_X, PREVIEW_Y);
    const fieldHolder = addContainer(this.scene, DEPTH.DEFAULT, FIELD_PREVIEW_X, PREVIEW_Y);
    container.add([frame(BACK_PREVIEW_X), frame(FIELD_PREVIEW_X), backHolder, fieldHolder]);

    this.backPreview = this.createPreview('back', backHolder, BACK_PREVIEW_SCALE, 0);
    this.fieldPreview = this.createPreview('overworld', fieldHolder, FIELD_PREVIEW_SCALE, 0);
    this.fieldTurn = this.scene.time.addEvent({
      delay: FIELD_TURN_MS,
      loop: true,
      callback: () => {
        this.fieldTurnIndex = (this.fieldTurnIndex + 1) % FIELD_TURN_FRAMES.length;
        this.fieldPreview?.setFrame(FIELD_TURN_FRAMES[this.fieldTurnIndex]);
      },
    });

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
    this.saveBtn.create(TEXTURE.WINDOW_0, 2, i18next.t('wardrobe:save'), 50, false, () =>
      this.finish(structuredClone(this.equip)),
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

  private createPreview(
    view: CostumeView,
    holder: GContainer,
    scale: number,
    frame: number,
  ): AvatarLayers {
    return new AvatarLayers(this.scene, {
      view,
      body: this.avatarBody,
      equip: this.equip,
      container: holder,
      x: 0,
      y: 0,
      scale,
      originY: 0.5,
      frame,
    });
  }

  onInput(_key: string, action: GameAction | null): void {
    if (action === GameAction.CANCEL) this.finish(null);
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
    this.topTitle.setText(i18next.t('wardrobe:title'));
    this.refreshRows();
  }

  private finish(equip: EquipData | null): void {
    const resolve = this.resolver;
    if (!resolve) return;
    this.resolver = null;
    this.blocker.setVisible(true);
    this.errorMsg.setText('');
    resolve(equip);
  }

  private shapeIds(slot: CostumeSlot): string[] {
    const ids = wardrobeCostumeIds(this.scene.getMasterData(), slot, this.avatarBody, this.owned);
    return slot === 'hat' ? [NO_HAT, ...ids] : ids;
  }

  private changeShape(slot: CostumeSlot, costumeId: string): void {
    if (slot === 'hat' && costumeId === NO_HAT) {
      delete this.equip.hat;
    } else {
      const data = signupSlotWith(
        this.scene.getMasterData(),
        slot,
        costumeId,
        this.equip[slot] ?? this.defaultColors(costumeId),
      );
      if (!data) return;
      this.equip[slot] = data;
    }
    this.refreshRow(slot);
    this.refreshPreviews();
  }

  private defaultColors(costumeId: string): EquipSlotData | null {
    const entry = this.scene.getMasterData().getCostumeMaster(costumeId);
    return entry ? { costumeId, colorA: entry.defaultA, colorB: entry.defaultB } : null;
  }

  private changeColor(slot: CostumeSlot, key: ColorKey, colorId: string): void {
    const data = this.equip[slot];
    if (!data) return;
    data[key] = colorId;
    this.refreshPreviews();
  }

  private refreshRows(): void {
    COSTUME_SLOTS.forEach((slot) => this.refreshRow(slot));
  }

  private refreshRow(slot: CostumeSlot): void {
    const row = this.rows.get(slot);
    if (!row) return;
    const data = this.equip[slot] ?? null;
    const ids = this.shapeIds(slot);
    const labels = ids.map((id) =>
      id === NO_HAT ? i18next.t('wardrobe:none') : i18next.t(`costume:${id}`),
    );
    row.shape.setTitle(i18next.t(`costume:${slot}`));
    row.shape.setOptionsWithIds(ids, labels, false, data?.costumeId ?? NO_HAT);
    this.refreshColorBox(slot, row.colorA, data, 'colorA');
    this.refreshColorBox(slot, row.colorB, data, 'colorB');
  }

  private refreshColorBox(
    slot: CostumeSlot,
    box: SelectBoxContainer,
    data: EquipSlotData | null,
    key: ColorKey,
  ): void {
    const selected = data?.[key] ?? null;
    box.setVisible(!!selected);
    if (!selected || !data) return;

    const ramps = this.scene.getMasterData().getCostumeMaster(data.costumeId)?.ramps ?? 0;
    let titleKey = ramps === 2 ? `costume:${key}` : 'costume:color';
    if (slot === 'skin') titleKey = 'costume:skinColor';
    const colorIds = signupColorIds(this.scene.getMasterData(), slot);
    box.setTitle(i18next.t(titleKey));
    box.setOptionsWithIds(
      colorIds,
      colorIds.map((id) => i18next.t(`costume:${id}`)),
      false,
      selected,
    );
  }

  private refreshPreviews(): void {
    this.backPreview?.setEquip(this.equip);
    this.fieldPreview?.setEquip(this.equip);
  }

  destroy(fromScene?: boolean): void {
    this.fieldTurn?.remove();
    this.fieldTurn = null;
    this.backPreview?.destroy();
    this.backPreview = null;
    this.fieldPreview?.destroy();
    this.fieldPreview = null;
    super.destroy(fromScene);
  }
}
