import { IGamePhase } from '@poposafari/core';
import { GameScene } from '@poposafari/scenes';
import i18next from '@poposafari/i18n';
import { DEPTH, IMenuItem, MONEY_SYMBOL, SFX, TEXTSHADOW, TEXTSTYLE } from '@poposafari/types';
import type { CostumeShopItem, EquipData } from '@poposafari/types';
import { addContainer, addText, addWindow, showApiErrorAsTalk } from '@poposafari/utils';
import { AvatarLayers } from '@poposafari/feats/costume/avatar-layers';
import { bodyOfGender, isWearable, normalizeEquip } from '@poposafari/feats/costume/avatar-equip';
import { PREVIEW_TITLE_GAP, PREVIEW_TITLE_SIZE } from '@poposafari/feats/costume/costume-editor';
import {
  type FieldMotion,
  FieldMotionPreview,
} from '@poposafari/feats/costume/field-motion-preview';
import { MenuUi } from '../menu/menu-ui';
import { MenuListUi } from '../menu/menu-list.ui';
import { loadOwnedCostumes } from './owned-costumes';

const YES_NO_ITEMS = () => [
  { key: 'yes', label: i18next.t('etc:yes') },
  { key: 'no', label: i18next.t('etc:no') },
];

const PREVIEW_SIZE = 380;
const PREVIEW_OFFSET_Y = -160;
const PREVIEW_GAP = 10;
const LIST_GAP = 20;
const BACK_PREVIEW_SCALE = 4.2;
const FIELD_PREVIEW_SCALE = 8;

function formatPrice(price: number): string {
  return `${MONEY_SYMBOL} ${price.toLocaleString()}`;
}

export class CostumeShopPhase implements IGamePhase {
  private menu: MenuUi | null = null;

  private listUi: MenuListUi | null = null;

  private preview: Phaser.GameObjects.Container | null = null;

  private backLayers: AvatarLayers | null = null;

  private fieldPreview: FieldMotionPreview | null = null;

  private fieldMotion: FieldMotion = 'idle';

  private previewCostumeId: string | null = null;

  private fieldTurnIndex = 0;

  constructor(private scene: GameScene) {}

  async enter(): Promise<void> {
    this.menu = new MenuUi(this.scene, this.scene.getInputManager(), {
      y: +800,
      itemHeight: 70,
    });
    this.listUi = new MenuListUi(this.scene, this.scene.getInputManager(), {
      x: +1665,
      y: +390,
      visibleCount: 6,
      itemHeight: 0,
      showCancel: true,
    });
    try {
      await this.run();
    } catch (e) {
      await showApiErrorAsTalk(this.scene, e);
    } finally {
      if (this.menu) this.scene.popPhase();
    }
  }

  exit(): void {
    this.destroyPreview();
    this.listUi?.hide();
    this.listUi?.destroy();
    this.listUi = null;
    this.menu?.hide();
    this.menu?.destroy();
    this.menu = null;
  }

  private async run(): Promise<void> {
    const talk = this.scene.getMessage('talk');
    const user = this.scene.getUser();
    const allItems = await this.loadShopItems();
    if (!allItems || !this.menu || !user) return;
    const master = this.scene.getMasterData();
    const body = bodyOfGender(user.getProfile().gender);
    const items = allItems.filter((item) => {
      const entry = master.getCostumeMaster(item.costumeId);
      return !!entry && isWearable(entry, body);
    });
    if (items.length === 0) {
      await talk.showMessage(i18next.t('wardrobe:shopEmpty'));
      return;
    }
    const owned = await loadOwnedCostumes(this.scene);
    if (!owned || !this.menu) return;

    let promptKey = 'wardrobe:shopGreeting';
    while (this.menu) {
      const item = await this.pick(promptKey, items, owned);
      if (!item) {
        if (this.menu) await talk.showMessage(i18next.t('wardrobe:shopFarewell'));
        return;
      }
      promptKey = 'wardrobe:shopAnythingElse';
      if (owned.has(item.costumeId)) {
        await talk.showMessage(i18next.t('wardrobe:shopAlreadyOwned'));
        continue;
      }
      if (!(await this.confirm(item))) continue;
      await this.buy(item, owned);
    }
  }

  private async loadShopItems(): Promise<CostumeShopItem[] | null> {
    const user = this.scene.getUser();
    if (!user) return null;
    const cached = user.getCostumeShopItems();
    if (cached) return cached;
    const items = await this.scene.getApi().getCostumeShopItems();
    if (!items) {
      await this.scene.getMessage('talk').showMessage(i18next.t('error:INTERNAL_SERVER_ERROR'));
      return null;
    }
    user.setCostumeShopItems(items);
    return items;
  }

  private async pick(
    promptKey: string,
    items: CostumeShopItem[],
    owned: ReadonlySet<string>,
  ): Promise<CostumeShopItem | null> {
    const { listUi } = this;
    if (!listUi) return null;
    const menuItems: IMenuItem[] = items.map((item) => ({
      key: item.costumeId,
      label: i18next.t(`costume:${item.costumeId}`),
      count: owned.has(item.costumeId) ? i18next.t('wardrobe:shopOwned') : formatPrice(item.price),
    }));
    const question = this.scene.getMessage('question');
    await question.showMessage(i18next.t(promptKey), { resolveWhen: 'displayed' });
    listUi.onCursorMove = (_index, item) => this.previewItem(item?.key, items);
    const selection = listUi.waitForSelect(menuItems);
    this.previewItem(menuItems[0]?.key, items);
    const selected = await selection;
    listUi.onCursorMove = undefined;
    listUi.hide();
    question.hide();
    const picked = items.find((item) => item.costumeId === selected?.key) ?? null;
    if (!picked || owned.has(picked.costumeId)) this.destroyPreview();
    return picked;
  }

  private async confirm(item: CostumeShopItem): Promise<boolean> {
    const { menu } = this;
    if (!menu) return false;
    this.showPreview(item.costumeId);
    try {
      const question = this.scene.getMessage('question');
      await question.showMessage(
        i18next.t('wardrobe:shopConfirm', {
          name: i18next.t(`costume:${item.costumeId}`),
          price: formatPrice(item.price),
        }),
        { resolveWhen: 'displayed' },
      );
      const choice = await menu.waitForSelect(YES_NO_ITEMS(), { initialCursorIndex: 1 });
      menu.hide();
      question.hide();
      return choice?.key === 'yes';
    } finally {
      this.destroyPreview();
    }
  }

  private async buy(item: CostumeShopItem, owned: Set<string>): Promise<void> {
    const user = this.scene.getUser();
    const talk = this.scene.getMessage('talk');
    if (!user) return;
    if (user.getProfile().money < item.price) {
      await talk.showMessage(i18next.t('wardrobe:shopNotEnoughMoney'));
      return;
    }
    let result;
    try {
      result = await this.scene.getApi().buyCostume(item.costumeId);
    } catch (e) {
      await showApiErrorAsTalk(this.scene, e);
      return;
    }
    if (!result) {
      await talk.showMessage(i18next.t('error:INTERNAL_SERVER_ERROR'));
      return;
    }
    this.scene.getAudio().playEffect(SFX.MART);
    user.setMoney(result.money);
    user.addOwnedCostume(result.costumeId);
    owned.add(result.costumeId);
    await talk.showMessage(i18next.t('wardrobe:shopThanks'));
  }

  private previewItem(key: string | undefined, items: CostumeShopItem[]): void {
    if (key && items.some((item) => item.costumeId === key)) this.showPreview(key);
    else this.destroyPreview();
  }

  private showPreview(costumeId: string): void {
    if (this.previewCostumeId === costumeId && this.preview) return;
    this.destroyPreview();
    const user = this.scene.getUser();
    const entry = this.scene.getMasterData().getCostumeMaster(costumeId);
    if (!user || !entry) return;
    const body = bodyOfGender(user.getProfile().gender);
    const equip: EquipData = {
      ...normalizeEquip(this.scene.getMasterData(), user.getEquip(), body).equip,
      [entry.slot]: { costumeId, colorA: entry.defaultA, colorB: entry.defaultB },
    };
    const { height } = this.scene.scale;
    const container = addContainer(
      this.scene,
      DEPTH.MESSAGE,
      this.previewCenterX(),
      height / 2 + PREVIEW_OFFSET_Y,
    );
    this.preview = container;
    this.previewCostumeId = costumeId;
    const addFrame = (x: number, titleKey: string) => {
      container.add(
        addText(
          this.scene,
          x,
          -PREVIEW_SIZE / 2 - PREVIEW_TITLE_GAP,
          i18next.t(titleKey),
          PREVIEW_TITLE_SIZE,
          '100',
          'center',
          TEXTSTYLE.YELLOW,
          TEXTSHADOW.GRAY,
        ),
      );
      container.add(
        addWindow(
          this.scene,
          this.scene.getOption().getWindow(),
          x,
          0,
          PREVIEW_SIZE,
          PREVIEW_SIZE,
          4,
          16,
          16,
          16,
          16,
        ),
      );
    };
    const half = (PREVIEW_SIZE + PREVIEW_GAP) / 2;
    addFrame(-half, 'wardrobe:previewBattle');
    addFrame(half, 'wardrobe:previewField');
    const backHolder = addContainer(this.scene, DEPTH.MESSAGE, -half, 0);
    container.add(backHolder);
    this.backLayers = new AvatarLayers(this.scene, {
      view: 'back',
      body,
      equip,
      container: backHolder,
      x: 0,
      y: 0,
      scale: BACK_PREVIEW_SCALE,
      originY: 0.5,
      frame: 0,
    });
    this.fieldPreview = new FieldMotionPreview(this.scene, {
      x: half,
      y: 0,
      windowSize: PREVIEW_SIZE,
      scale: FIELD_PREVIEW_SCALE,
      body,
      equip,
      motion: this.fieldMotion,
      turnIndex: this.fieldTurnIndex,
    });
    container.add(this.fieldPreview.container);
  }

  private previewCenterX(): number {
    const listLeft = this.listUi?.getBounds().left ?? this.scene.scale.width;
    return listLeft - LIST_GAP - PREVIEW_SIZE - PREVIEW_GAP / 2;
  }

  private destroyPreview(): void {
    if (this.fieldPreview) {
      this.fieldMotion = this.fieldPreview.getMotion();
      this.fieldTurnIndex = this.fieldPreview.getTurnIndex();
      this.fieldPreview.destroy();
      this.fieldPreview = null;
    }
    this.backLayers?.destroy();
    this.backLayers = null;
    this.preview?.destroy();
    this.preview = null;
    this.previewCostumeId = null;
  }
}
