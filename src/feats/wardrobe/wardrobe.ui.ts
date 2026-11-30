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

type SlotTab = {
  window: GWindow;
  label: GText;
  cursor: GWindow;
};

export const NO_HAT = 'none';

const TAB_WIDTH = 260;
const TAB_HEIGHT = 115;
const TAB_PITCH = 130;
const TAB_LEFT = -900;
const TAB_SELECTED_TINT = 0xfff27a;
const EDITOR_X = -270;
const EDITOR_TOP = -230;
const EDITOR_PITCH = 205;
const BOX_WIDTH = 580;
const BOX_HEIGHT = 180;
const PREVIEW_WINDOW = 400;
const PREVIEW_Y = -150;
const BACK_PREVIEW_X = 290;
const FIELD_PREVIEW_X = 700;
const BACK_PREVIEW_SCALE = 4.5;
const FIELD_PREVIEW_SCALE = 9;
export const FIELD_TURN_FRAMES = [0, 4, 12, 8];
export const FIELD_TURN_MS = 900;
export const PREVIEW_TITLE_GAP = 40;
export const PREVIEW_TITLE_SIZE = 55;

export class WardrobeUi extends BaseUi implements IInputHandler, IRefreshableLanguage {
  scene: GameScene;

  private resolver: ((equip: EquipData | null) => void) | null = null;

  private equip: EquipData;

  private readonly tabs = new Map<CostumeSlot, SlotTab>();

  private currentSlot: CostumeSlot = COSTUME_SLOTS[0];

  private shapeBox!: SelectBoxContainer;

  private colorABox!: SelectBoxContainer;

  private colorBBox!: SelectBoxContainer;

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

  private backTitle!: GText;

  private fieldTitle!: GText;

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
    this.mainContainer.add([
      mainWindow,
      this.createTabs(),
      this.createEditor(),
      this.createRight(),
    ]);

    this.blocker = this.scene.add
      .rectangle(0, 0, width, height, 0x000000, 0)
      .setScrollFactor(0)
      .setInteractive()
      .setVisible(false);

    this.add([topContainer, this.mainContainer, this.blocker]);

    this.refreshTabs();
    this.refreshEditor();
    this.refreshPreviews();
  }

  private createTabs(): GContainer {
    const container = addContainer(this.scene, DEPTH.DEFAULT);
    const window = this.scene.getOption().getWindow();
    COSTUME_SLOTS.forEach((slot, i) => {
      const y = i * TAB_PITCH;
      const tabWindow = addWindow(
        this.scene,
        window,
        0,
        y,
        TAB_WIDTH,
        TAB_HEIGHT,
        3,
        16,
        16,
        16,
        16,
      );
      const cursor = addWindow(
        this.scene,
        TEXTURE.WINDOW_CURSOR,
        0,
        y,
        TAB_WIDTH + 10,
        TAB_HEIGHT + 10,
        3,
        16,
        16,
        16,
        16,
      );
      const label = addText(
        this.scene,
        0,
        y,
        i18next.t(`costume:${slot}`),
        55,
        '100',
        'center',
        TEXTSTYLE.WHITE,
        TEXTSHADOW.GRAY,
      );
      tabWindow
        .setScrollFactor(0)
        .setInteractive({ cursor: 'pointer' })
        .on('pointerup', () => this.selectTab(slot));
      container.add([tabWindow, label, cursor]);
      this.tabs.set(slot, { window: tabWindow, label, cursor });
    });

    const tabsHeight = (COSTUME_SLOTS.length - 1) * TAB_PITCH;
    container.setPosition(TAB_LEFT + TAB_WIDTH / 2, -tabsHeight / 2);
    return container;
  }

  private createEditor(): GContainer {
    const container = addContainer(this.scene, DEPTH.DEFAULT, EDITOR_X, EDITOR_TOP);
    const createBox = (i: number, onChange: (id: string) => void) => {
      const box = new SelectBoxContainer(this.scene);
      box.create(BOX_WIDTH, BOX_HEIGHT, '');
      box.setPosition(0, i * EDITOR_PITCH);
      box.onChange = onChange;
      container.add(box);
      return box;
    };
    this.shapeBox = createBox(0, (id) => this.changeShape(this.currentSlot, id));
    this.colorABox = createBox(1, (id) => this.changeColor(this.currentSlot, 'colorA', id));
    this.colorBBox = createBox(2, (id) => this.changeColor(this.currentSlot, 'colorB', id));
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
    const title = (x: number, key: string) =>
      addText(
        this.scene,
        x,
        PREVIEW_Y - PREVIEW_WINDOW / 2 - PREVIEW_TITLE_GAP,
        i18next.t(key),
        PREVIEW_TITLE_SIZE,
        '100',
        'center',
        TEXTSTYLE.YELLOW,
        TEXTSHADOW.GRAY,
      );
    this.backTitle = title(BACK_PREVIEW_X, 'wardrobe:previewBattle');
    this.fieldTitle = title(FIELD_PREVIEW_X, 'wardrobe:previewField');
    container.add([
      frame(BACK_PREVIEW_X),
      frame(FIELD_PREVIEW_X),
      this.backTitle,
      this.fieldTitle,
      backHolder,
      fieldHolder,
    ]);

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
    if (action === GameAction.CANCEL) {
      this.finish(null);
      return;
    }
    if (action !== GameAction.UP && action !== GameAction.DOWN) return;
    if (!this.resolver) return;
    const index = COSTUME_SLOTS.indexOf(this.currentSlot);
    const next = index + (action === GameAction.UP ? -1 : 1);
    if (next < 0 || next >= COSTUME_SLOTS.length) return;
    this.selectTab(COSTUME_SLOTS[next]);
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
    this.backTitle.setText(i18next.t('wardrobe:previewBattle'));
    this.fieldTitle.setText(i18next.t('wardrobe:previewField'));
    this.tabs.forEach((tab, slot) => tab.label.setText(i18next.t(`costume:${slot}`)));
    this.refreshEditor();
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
    this.refreshEditor();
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

  private selectTab(slot: CostumeSlot): void {
    if (slot === this.currentSlot) return;
    this.scene.getAudio().playEffect(SFX.CURSOR_0);
    this.currentSlot = slot;
    this.refreshTabs();
    this.refreshEditor();
  }

  private refreshTabs(): void {
    this.tabs.forEach((tab, slot) => {
      const selected = slot === this.currentSlot;
      tab.cursor.setVisible(selected);
      if (selected) tab.label.setTint(TAB_SELECTED_TINT);
      else tab.label.clearTint();
    });
  }

  private refreshEditor(): void {
    const slot = this.currentSlot;
    const data = this.equip[slot] ?? null;
    const ids = this.shapeIds(slot);
    const labels = ids.map((id) =>
      id === NO_HAT ? i18next.t('wardrobe:none') : i18next.t(`costume:${id}`),
    );
    this.shapeBox.setTitle(i18next.t('wardrobe:shape'));
    this.shapeBox.setOptionsWithIds(ids, labels, false, data?.costumeId ?? NO_HAT);
    this.refreshColorBox(slot, this.colorABox, data, 'colorA');
    this.refreshColorBox(slot, this.colorBBox, data, 'colorB');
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
    const colorIds = signupColorIds(this.scene.getMasterData(), slot);
    box.setTitle(
      ramps === 2
        ? i18next.t(`costume:${data.costumeId}_${key}`, {
            defaultValue: i18next.t(`costume:${key}`),
          })
        : i18next.t('costume:color'),
    );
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
