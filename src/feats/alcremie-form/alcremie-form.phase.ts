import { IGamePhase } from '@poposafari/core';
import { UserManager } from '@poposafari/core/user.manager';
import { GameScene } from '@poposafari/scenes';
import { DEPTH, IMenuItem, MONEY_SYMBOL } from '@poposafari/types';
import type { ChangePokemonFormRes, PokemonBoxItem } from '@poposafari/types/dto';
import {
  addContainer,
  addImage,
  addWindow,
  getPokemonI18Name,
  getPokemonTexture,
  showApiErrorAsTalk,
} from '@poposafari/utils';
import i18next from '@poposafari/i18n';
import { MenuUi } from '../menu/menu-ui';
import { MenuListUi } from '../menu/menu-list.ui';
import { PcLocalState } from '../pc/pc-local-state';
import { PokemonPcUi } from '../pc/pokemon-pc.ui';
import { loadBoxAndMeta } from '../pc/load-box-and-meta';
import {
  ALCREMIE_BASE_ID,
  ALCREMIE_CREAMS,
  ALCREMIE_FORM_PRICE,
  ALCREMIE_SWEETS,
  fromAlcremieFormId,
  isAlcremie,
  toAlcremieFormId,
} from './alcremie-form.const';

const YES_NO_ITEMS = () => [
  { key: 'yes', label: i18next.t('etc:yes') },
  { key: 'no', label: i18next.t('etc:no') },
];

const CREAM_KEYS = ALCREMIE_CREAMS.map((cream) => `alcremieForm:cream.${cream}`);
const SWEET_KEYS = ALCREMIE_SWEETS.map((sweet) => `item:${sweet}.name`);

const PREVIEW_SIZE = 420;
const PREVIEW_OFFSET_Y = -120;
const PREVIEW_SPRITE_SCALE = 4;

type LoadedBox = NonNullable<Awaited<ReturnType<typeof loadBoxAndMeta>>>;

function formatPrice(): string {
  return `${MONEY_SYMBOL} ${ALCREMIE_FORM_PRICE.toLocaleString()}`;
}

function toMenuItems(keys: string[]): IMenuItem[] {
  return keys.map((key) => ({ key, label: i18next.t(key) }));
}

export class AlcremieFormPhase implements IGamePhase {
  private menu: MenuUi | null = null;
  private listUi: MenuListUi | null = null;
  private pcUi: PokemonPcUi | null = null;
  private preview: Phaser.GameObjects.Container | null = null;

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
    this.closePc();
  }

  private async run(): Promise<void> {
    const greeting = i18next.t('alcremieForm:greeting', { price: formatPrice() });
    if ((await this.choose(greeting, YES_NO_ITEMS())) !== 'yes') return;

    const user = this.scene.getUser();
    if (!user) return;
    const loaded = await loadBoxAndMeta(user, this.scene.getApi());
    if (!this.menu) return;

    const talk = this.scene.getMessage('talk');
    if (!loaded) {
      await talk.showMessage(i18next.t('error:INTERNAL_SERVER_ERROR'));
      return;
    }

    const owned =
      user.getParty().some((p) => isAlcremie(p.pokedexId)) ||
      loaded.boxPokemons.some((p) => isAlcremie(p.pokedexId));
    if (!owned) {
      await talk.showMessage(i18next.t('alcremieForm:noAlcremie'));
      return;
    }

    await this.selectAndChange(user, loaded);
  }

  private async selectAndChange(user: UserManager, loaded: LoadedBox): Promise<void> {
    const pcState = new PcLocalState();
    pcState.init(loaded.boxPokemons, user.getParty(), loaded.boxMeta);

    const pcUi = new PokemonPcUi(this.scene, pcState, 'selectForFormChange');
    this.pcUi = pcUi;

    try {
      pcUi.show();
      while (this.pcUi === pcUi) {
        const selected = await new Promise<PokemonBoxItem | null>((resolve) => {
          pcUi.onPokemonSelected = (p) => resolve(p);
          pcUi.onClose = () => resolve(null);
        });
        if (!selected || this.pcUi !== pcUi) return;

        const res = await this.chooseAndChange(selected);
        if (!res || this.pcUi !== pcUi) continue;

        this.closePc();
        this.applyChanged(user, selected.id, res);
        const name = selected.nickname ?? getPokemonI18Name(res.pokemon.pokedexId);
        await this.scene.getMessage('talk').showMessage(i18next.t('alcremieForm:done', { name }));
        return;
      }
    } finally {
      this.closePc();
    }
  }

  private async chooseAndChange(selected: PokemonBoxItem): Promise<ChangePokemonFormRes | null> {
    const talk = this.scene.getMessage('talk');
    const current = fromAlcremieFormId(selected.pokedexId);
    let cream: number | null = null;

    while (this.menu) {
      if (cream === null) {
        cream = await this.pick('alcremieForm:chooseCream', CREAM_KEYS);
        if (cream === null) return null;
      }

      const sweet = await this.pick('alcremieForm:chooseSweet', SWEET_KEYS);
      if (sweet === null) {
        cream = null;
        continue;
      }

      if (current && current.cream === cream && current.sweet === sweet) {
        await talk.showMessage(i18next.t('alcremieForm:sameForm'));
        continue;
      }

      const formId = toAlcremieFormId(cream, sweet);
      if (!(await this.confirm(selected, formId))) continue;

      try {
        const res = await this.scene.getApi().changePokemonForm(selected.id, formId);
        if (res) return res;
        await talk.showMessage(i18next.t('error:INTERNAL_SERVER_ERROR'));
      } catch (e) {
        await showApiErrorAsTalk(this.scene, e);
      }
    }
    return null;
  }

  private async pick(promptKey: string, keys: string[]): Promise<number | null> {
    const listUi = this.listUi;
    if (!listUi) return null;
    const question = this.scene.getMessage('question');
    await question.showMessage(i18next.t(promptKey), { resolveWhen: 'displayed' });
    const selected = await listUi.waitForSelect(toMenuItems(keys));
    listUi.hide();
    question.hide();
    if (!selected) return null;
    const index = keys.indexOf(selected.key);
    return index >= 0 ? index : null;
  }

  private async confirm(selected: PokemonBoxItem, formId: string): Promise<boolean> {
    this.showPreview(formId, selected.isShiny);
    try {
      const prompt = i18next.t('alcremieForm:confirm', {
        name: selected.nickname ?? getPokemonI18Name(selected.pokedexId),
        price: formatPrice(),
      });
      return (await this.choose(prompt, YES_NO_ITEMS(), 1)) === 'yes';
    } finally {
      this.destroyPreview();
    }
  }

  private async choose(
    prompt: string,
    items: IMenuItem[],
    initialCursorIndex?: number,
  ): Promise<string | null> {
    const menu = this.menu;
    if (!menu) return null;
    const question = this.scene.getMessage('question');
    await question.showMessage(prompt, { resolveWhen: 'displayed' });
    const choice = await menu.waitForSelect(items, { initialCursorIndex });
    menu.hide();
    question.hide();
    return choice?.key ?? null;
  }

  private showPreview(formId: string, isShiny: boolean): void {
    this.destroyPreview();
    const { width, height } = this.scene.scale;
    const texture = getPokemonTexture('sprite', formId, { isShiny, isFemale: true }, this.scene);
    const container = addContainer(
      this.scene,
      DEPTH.MESSAGE,
      width / 2,
      height / 2 + PREVIEW_OFFSET_Y,
    );
    const window = addWindow(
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
    );
    const sprite = addImage(this.scene, texture.key, texture.frame, 0, 0).setScale(
      PREVIEW_SPRITE_SCALE,
    );
    container.add([window, sprite]);
    this.preview = container;
  }

  private destroyPreview(): void {
    this.preview?.destroy();
    this.preview = null;
  }

  private closePc(): void {
    this.pcUi?.hide();
    this.pcUi?.destroy();
    this.pcUi = null;
  }

  private applyChanged(user: UserManager, id: number, res: ChangePokemonFormRes): void {
    const pokedexId = res.pokemon.pokedexId;
    user.setMoney(res.money);

    const party = user.getParty();
    if (party.some((p) => p.id === id)) {
      user.setParty(party.map((p) => (p.id === id ? { ...p, pokedexId } : p)));
    }

    const box = user.getPokemonBox();
    if (box?.some((p) => p.id === id)) {
      user.setPokemonBox(box.map((p) => (p.id === id ? { ...p, pokedexId } : p)));
    }

    for (const dexId of new Set([pokedexId, ALCREMIE_BASE_ID])) {
      if (!user.isPokedexRegistered(dexId)) user.incrementPokedexCount(dexId);
    }
  }
}
