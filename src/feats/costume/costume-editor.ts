import i18next from '@poposafari/i18n';
import { GameScene } from '@poposafari/scenes';
import {
  CostumeBody,
  CostumeSlot,
  CostumeView,
  DEPTH,
  EquipData,
  EquipSlotData,
  SFX,
  TEXTSHADOW,
  TEXTSTYLE,
  TEXTURE,
} from '@poposafari/types';
import { addContainer, addText, addWindow } from '@poposafari/utils';
import { SelectBoxContainer } from '@poposafari/containers/box-select.container';
import { AvatarLayers } from './avatar-layers';
import { signupColorIds, signupSlotWith } from './avatar-equip';

type ColorKey = 'colorA' | 'colorB';

type SlotTab = {
  window: GWindow;
  label: GText;
  cursor: GWindow;
};

export type CostumeEditorConfig = {
  slots: readonly CostumeSlot[];
  body: CostumeBody;
  equip: EquipData;
  shapeIds: (slot: CostumeSlot, body: CostumeBody) => string[];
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
export const PREVIEW_Y = -150;
export const BACK_PREVIEW_X = 290;
export const FIELD_PREVIEW_X = 700;
const BACK_PREVIEW_SCALE = 4.5;
const FIELD_PREVIEW_SCALE = 9;
export const FIELD_TURN_FRAMES = [0, 4, 12, 8];
export const FIELD_TURN_MS = 900;
export const PREVIEW_TITLE_GAP = 40;
export const PREVIEW_TITLE_SIZE = 55;

export class CostumeEditor {
  readonly container: GContainer;

  private equip: EquipData;

  private body: CostumeBody;

  private readonly slots: readonly CostumeSlot[];

  private readonly shapeIds: CostumeEditorConfig['shapeIds'];

  private readonly tabs = new Map<CostumeSlot, SlotTab>();

  private currentSlot: CostumeSlot;

  private shapeBox!: SelectBoxContainer;

  private colorABox!: SelectBoxContainer;

  private colorBBox!: SelectBoxContainer;

  private backHolder!: GContainer;

  private fieldHolder!: GContainer;

  private backTitle!: GText;

  private fieldTitle!: GText;

  private backPreview: AvatarLayers | null = null;

  private fieldPreview: AvatarLayers | null = null;

  private fieldTurn: Phaser.Time.TimerEvent | null = null;

  private fieldTurnIndex = 0;

  constructor(
    private readonly scene: GameScene,
    config: CostumeEditorConfig,
  ) {
    this.slots = config.slots;
    this.shapeIds = config.shapeIds;
    this.body = config.body;
    this.equip = structuredClone(config.equip);
    [this.currentSlot] = config.slots;
    this.container = addContainer(scene, DEPTH.DEFAULT);
    this.container.add([this.createTabs(), this.createBoxes(), this.createPreviews()]);
    this.buildPreviews();
    this.fieldTurn = scene.time.addEvent({
      delay: FIELD_TURN_MS,
      loop: true,
      callback: () => {
        this.fieldTurnIndex = (this.fieldTurnIndex + 1) % FIELD_TURN_FRAMES.length;
        this.fieldPreview?.setFrame(FIELD_TURN_FRAMES[this.fieldTurnIndex]);
      },
    });
    this.refreshTabs();
    this.refreshBoxes();
  }

  getEquip(): EquipData {
    return structuredClone(this.equip);
  }

  setAvatar(body: CostumeBody, equip: EquipData): void {
    this.body = body;
    this.equip = structuredClone(equip);
    this.buildPreviews();
    this.refreshBoxes();
  }

  moveTab(delta: number): void {
    const next = this.slots.indexOf(this.currentSlot) + delta;
    if (next < 0 || next >= this.slots.length) return;
    this.selectTab(this.slots[next]);
  }

  refreshLanguage(): void {
    this.tabs.forEach((tab, slot) => tab.label.setText(i18next.t(`costume:${slot}`)));
    this.backTitle.setText(i18next.t('wardrobe:previewBattle'));
    this.fieldTitle.setText(i18next.t('wardrobe:previewField'));
    this.refreshBoxes();
  }

  destroy(): void {
    this.fieldTurn?.remove();
    this.fieldTurn = null;
    this.backPreview?.destroy();
    this.backPreview = null;
    this.fieldPreview?.destroy();
    this.fieldPreview = null;
    this.container.destroy();
  }

  private createTabs(): GContainer {
    const container = addContainer(this.scene, DEPTH.DEFAULT);
    const window = this.scene.getOption().getWindow();
    this.slots.forEach((slot, i) => {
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

    container.setPosition(TAB_LEFT + TAB_WIDTH / 2, EDITOR_TOP - BOX_HEIGHT / 2 + TAB_HEIGHT / 2);
    return container;
  }

  private createBoxes(): GContainer {
    const container = addContainer(this.scene, DEPTH.DEFAULT, EDITOR_X, EDITOR_TOP);
    const createBox = (i: number, onChange: (id: string) => void) => {
      const box = new SelectBoxContainer(this.scene);
      box.create(BOX_WIDTH, BOX_HEIGHT, '');
      box.setPosition(0, i * EDITOR_PITCH);
      box.onChange = onChange;
      container.add(box);
      return box;
    };
    this.shapeBox = createBox(0, (id) => this.changeShape(id));
    this.colorABox = createBox(1, (id) => this.changeColor('colorA', id));
    this.colorBBox = createBox(2, (id) => this.changeColor('colorB', id));
    return container;
  }

  private createPreviews(): GContainer {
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
    this.backHolder = addContainer(this.scene, DEPTH.DEFAULT, BACK_PREVIEW_X, PREVIEW_Y);
    this.fieldHolder = addContainer(this.scene, DEPTH.DEFAULT, FIELD_PREVIEW_X, PREVIEW_Y);
    container.add([
      frame(BACK_PREVIEW_X),
      frame(FIELD_PREVIEW_X),
      this.backTitle,
      this.fieldTitle,
      this.backHolder,
      this.fieldHolder,
    ]);
    return container;
  }

  private buildPreviews(): void {
    this.backPreview?.destroy();
    this.fieldPreview?.destroy();
    this.backPreview = this.createPreview('back', this.backHolder, BACK_PREVIEW_SCALE, 0);
    this.fieldPreview = this.createPreview(
      'overworld',
      this.fieldHolder,
      FIELD_PREVIEW_SCALE,
      FIELD_TURN_FRAMES[this.fieldTurnIndex],
    );
  }

  private createPreview(
    view: CostumeView,
    holder: GContainer,
    scale: number,
    frame: number,
  ): AvatarLayers {
    return new AvatarLayers(this.scene, {
      view,
      body: this.body,
      equip: this.equip,
      container: holder,
      x: 0,
      y: 0,
      scale,
      originY: 0.5,
      frame,
    });
  }

  private refreshPreviews(): void {
    this.backPreview?.setEquip(this.equip);
    this.fieldPreview?.setEquip(this.equip);
  }

  private selectTab(slot: CostumeSlot): void {
    if (slot === this.currentSlot) return;
    this.scene.getAudio().playEffect(SFX.CURSOR_0);
    this.currentSlot = slot;
    this.refreshTabs();
    this.refreshBoxes();
  }

  private refreshTabs(): void {
    this.tabs.forEach((tab, slot) => {
      const selected = slot === this.currentSlot;
      tab.cursor.setVisible(selected);
      if (selected) tab.label.setTint(TAB_SELECTED_TINT);
      else tab.label.clearTint();
    });
  }

  private changeShape(costumeId: string): void {
    const slot = this.currentSlot;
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
    this.refreshBoxes();
    this.refreshPreviews();
  }

  private defaultColors(costumeId: string): EquipSlotData | null {
    const entry = this.scene.getMasterData().getCostumeMaster(costumeId);
    return entry ? { costumeId, colorA: entry.defaultA, colorB: entry.defaultB } : null;
  }

  private changeColor(key: ColorKey, colorId: string): void {
    const data = this.equip[this.currentSlot];
    if (!data) return;
    data[key] = colorId;
    this.refreshPreviews();
  }

  private refreshBoxes(): void {
    const slot = this.currentSlot;
    const data = this.equip[slot] ?? null;
    const ids = this.shapeIds(slot, this.body);
    const labels = ids.map((id) =>
      id === NO_HAT ? i18next.t('wardrobe:none') : i18next.t(`costume:${id}`),
    );
    this.shapeBox.setTitle(i18next.t('wardrobe:shape'));
    this.shapeBox.setOptionsWithIds(ids, labels, false, data?.costumeId ?? NO_HAT);
    this.refreshColorBox(this.colorABox, data, 'colorA');
    this.refreshColorBox(this.colorBBox, data, 'colorB');
  }

  private refreshColorBox(
    box: SelectBoxContainer,
    data: EquipSlotData | null,
    key: ColorKey,
  ): void {
    const selected = data?.[key] ?? null;
    box.setVisible(!!selected);
    if (!selected || !data) return;

    const ramps = this.scene.getMasterData().getCostumeMaster(data.costumeId)?.ramps ?? 0;
    const colorIds = signupColorIds(this.scene.getMasterData(), this.currentSlot);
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
}
