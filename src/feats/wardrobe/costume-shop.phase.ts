import { IGamePhase } from '@poposafari/core';
import { GameScene } from '@poposafari/scenes';
import i18next from '@poposafari/i18n';
import { DEPTH, IMenuItem, MONEY_SYMBOL, SFX } from '@poposafari/types';
import type { CostumeShopItem, EquipData } from '@poposafari/types';
import { addContainer, addWindow, showApiErrorAsTalk } from '@poposafari/utils';
import { AvatarLayers } from '@poposafari/feats/costume/avatar-layers';
import { bodyOfGender, normalizeEquip } from '@poposafari/feats/costume/avatar-equip';
import { MenuUi } from '../menu/menu-ui';
import { MenuListUi } from '../menu/menu-list.ui';
import { loadOwnedCostumes } from './owned-costumes';

const YES_NO_ITEMS = () => [
  { key: 'yes', label: i18next.t('etc:yes') },
  { key: 'no', label: i18next.t('etc:no') },
];

const PREVIEW_SIZE = 420;
const PREVIEW_OFFSET_Y = -120;
const PREVIEW_SCALE = 4.5;

function formatPrice(price: number): string {
  return `${MONEY_SYMBOL} ${price.toLocaleString()}`;
}

export class CostumeShopPhase implements IGamePhase {
  private menu: MenuUi | null = null;

  private listUi: MenuListUi | null = null;

  private preview: Phaser.GameObjects.Container | null = null;

  private previewLayers: AvatarLayers | null = null;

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
    const items = await this.loadShopItems();
    if (!items || !this.menu) return;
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
    const selected = await listUi.waitForSelect(menuItems);
    listUi.hide();
    question.hide();
    return items.find((item) => item.costumeId === selected?.key) ?? null;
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

  private showPreview(costumeId: string): void {
    this.destroyPreview();
    const user = this.scene.getUser();
    const entry = this.scene.getMasterData().getCostumeMaster(costumeId);
    if (!user || !entry) return;
    const body = bodyOfGender(user.getProfile().gender);
    const equip: EquipData = {
      ...normalizeEquip(this.scene.getMasterData(), user.getEquip(), body).equip,
      [entry.slot]: { costumeId, colorA: entry.defaultA, colorB: entry.defaultB },
    };
    const { width, height } = this.scene.scale;
    const container = addContainer(
      this.scene,
      DEPTH.MESSAGE,
      width / 2,
      height / 2 + PREVIEW_OFFSET_Y,
    );
    container.add(
      addWindow(
        this.scene,
        this.scene.getOption().getWindow(),
        0,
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
    this.preview = container;
    this.previewLayers = new AvatarLayers(this.scene, {
      view: 'back',
      body,
      equip,
      container,
      x: 0,
      y: 0,
      scale: PREVIEW_SCALE,
      originY: 0.5,
    });
  }

  private destroyPreview(): void {
    this.previewLayers?.destroy();
    this.previewLayers = null;
    this.preview?.destroy();
    this.preview = null;
  }
}
