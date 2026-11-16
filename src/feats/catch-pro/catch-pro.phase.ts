import { IGamePhase } from '@poposafari/core';
import { UserManager } from '@poposafari/core/user.manager';
import { GameEvent, GameScene, ProfileChangedPayload } from '@poposafari/scenes';
import { IMenuItem, MONEY_SYMBOL, SFX } from '@poposafari/types';
import type {
  CatchProCompleteRes,
  CatchProQuestView,
  CatchProRerollRes,
  PokemonBoxItem,
} from '@poposafari/types/dto';
import { getPokemonI18Name, showApiErrorAsTalk } from '@poposafari/utils';
import i18next from '@poposafari/i18n';
import { MenuUi } from '../menu/menu-ui';
import { PcLocalState } from '../pc/pc-local-state';
import { PokemonPcUi } from '../pc/pokemon-pc.ui';
import { loadBoxAndMeta } from '../pc/load-box-and-meta';
import { formatStars } from './catch-pro.constants';

const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

const YES_NO_ITEMS = () => [
  { key: 'yes', label: i18next.t('etc:yes') },
  { key: 'no', label: i18next.t('etc:no') },
];

function menuItems(rerollCost: number | null): IMenuItem[] {
  const items: IMenuItem[] = [{ key: 'check', label: i18next.t('quest:catchProMenuCheck') }];
  if (rerollCost !== null) {
    items.push({ key: 'change', label: i18next.t('quest:catchProMenuChange') });
  }
  items.push({ key: 'cancel', label: i18next.t('etc:cancel') });
  return items;
}

function formatRemaining(remainingMs: number): string {
  const hours = Math.floor(remainingMs / HOUR_MS);
  const minutes = Math.floor((remainingMs % HOUR_MS) / MINUTE_MS);
  return i18next.t('quest:catchProRemaining', { hours, minutes });
}

type LoadedBox = NonNullable<Awaited<ReturnType<typeof loadBoxAndMeta>>>;

export class CatchProPhase implements IGamePhase {
  private menu: MenuUi | null = null;
  private pcUi: PokemonPcUi | null = null;

  constructor(private scene: GameScene) {}

  async enter(): Promise<void> {
    this.menu = new MenuUi(this.scene, this.scene.getInputManager(), {
      y: +800,
      itemHeight: 70,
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
    this.menu?.hide();
    this.menu?.destroy();
    this.menu = null;
    this.closePc();
  }

  private async run(): Promise<void> {
    const talk = this.scene.getMessage('talk');
    const res = await this.scene.getApi().talkCatchPro();
    if (!res || !this.menu) return;

    if (res.expired) await talk.showMessage(i18next.t('quest:catchProExpired'));
    if (res.state === 'unavailable') {
      await talk.showMessage(i18next.t('quest:catchProUnavailable'));
      return;
    }
    if (res.state === 'dailyDone') {
      await talk.showMessage(i18next.t('quest:catchProDailyDone'));
      return;
    }
    if (!res.quest) return;

    const rerollCost = res.rerollCost;
    const choice = await this.choose(i18next.t('quest:catchProGreeting'), menuItems(rerollCost));
    if (choice === 'check') {
      await this.checkQuest(res.quest);
    } else if (choice === 'change' && rerollCost !== null) {
      await this.changeQuest(rerollCost);
    }
  }

  private async checkQuest(quest: CatchProQuestView): Promise<void> {
    const talk = this.scene.getMessage('talk');
    const name = getPokemonI18Name(quest.pokedexId);
    await talk.showMessage(
      i18next.t('quest:catchProReminder', {
        name,
        remaining: formatRemaining(quest.remainingMs),
      }),
      { nameTag: { text: formatStars(quest.star), anchor: name } },
    );

    if ((await this.choose(i18next.t('quest:catchProGiveNow'), YES_NO_ITEMS())) !== 'yes') return;

    const user = this.scene.getUser();
    if (!user) return;
    const loaded = await loadBoxAndMeta(user, this.scene.getApi());
    if (!this.menu) return;
    if (!loaded) {
      await talk.showMessage(i18next.t('error:INTERNAL_SERVER_ERROR'));
      return;
    }

    const owned =
      user.getParty().some((p) => p.pokedexId === quest.pokedexId) ||
      loaded.boxPokemons.some((p) => p.pokedexId === quest.pokedexId);
    if (!owned) {
      await talk.showMessage(
        i18next.t('quest:catchProNotOwned', { name: getPokemonI18Name(quest.pokedexId) }),
      );
      return;
    }

    await this.give(quest, loaded);
  }

  private async changeQuest(cost: number): Promise<void> {
    const choice = await this.choose(
      i18next.t('quest:catchProRerollAsk', { cost: `${MONEY_SYMBOL} ${cost.toLocaleString()}` }),
      YES_NO_ITEMS(),
      1,
    );
    if (choice !== 'yes') return;

    const rerolled = await this.reroll(cost);
    if (!rerolled || !this.menu) return;

    const name = getPokemonI18Name(rerolled.quest.pokedexId);
    await this.scene
      .getMessage('talk')
      .showMessage(
        [i18next.t('quest:catchProIntro', { name }), i18next.t('quest:catchProDeadlineNew')],
        { nameTag: { text: formatStars(rerolled.quest.star), anchor: name } },
      );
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

  private async reroll(cost: number): Promise<CatchProRerollRes | null> {
    const user = this.scene.getUser();
    if (!user) return null;
    if (user.getProfile().money < cost) {
      await this.scene.getMessage('talk').showMessage(i18next.t('quest:catchProNotEnoughMoney'));
      return null;
    }

    const res = await this.scene.getApi().rerollCatchPro();
    if (!res) return null;
    user.setMoney(res.money);
    return res;
  }

  private async give(quest: CatchProQuestView, loaded: LoadedBox): Promise<void> {
    const user = this.scene.getUser();
    if (!user || !this.menu) return;

    const pcState = new PcLocalState();
    pcState.init(loaded.boxPokemons, user.getParty(), loaded.boxMeta);

    const pcUi = new PokemonPcUi(this.scene, pcState, 'selectForCatchPro', quest.pokedexId);
    this.pcUi = pcUi;

    try {
      pcUi.show();
      while (this.pcUi === pcUi) {
        const selected = await new Promise<PokemonBoxItem | null>((resolve) => {
          pcUi.onPokemonSelected = (p) => resolve(p);
          pcUi.onClose = () => resolve(null);
        });
        if (!selected || this.pcUi !== pcUi) return;

        const name = selected.nickname ?? getPokemonI18Name(selected.pokedexId);
        const choice = await this.choose(
          i18next.t('quest:catchProConfirmGive', { name }),
          YES_NO_ITEMS(),
          1,
        );
        if (choice !== 'yes') continue;

        const res = await this.scene.getApi().completeCatchPro(selected.id);
        if (!res) return;

        this.closePc();
        this.applyCompleted(user, selected.id, res);
        try {
          await this.showCompleted(res);
        } finally {
          this.scene.events.emit(GameEvent.TRAINER_GAIN_REVEAL);
        }
        return;
      }
    } finally {
      this.closePc();
    }
  }

  private closePc(): void {
    this.pcUi?.hide();
    this.pcUi?.destroy();
    this.pcUi = null;
  }

  private applyCompleted(user: UserManager, givenId: number, res: CatchProCompleteRes): void {
    for (const item of res.items) user.updateItemQuantity(item.itemId, item.quantity);

    if (res.userExp) {
      const { level, exp, expMax } = res.userExp;
      const trainerBefore = user.getProfile().trainer;
      user.setTrainer({ level, exp, expMax });
      const payload: ProfileChangedPayload = { trainerBefore, deferTrainerAnimation: true };
      this.scene.events.emit(GameEvent.PROFILE_CHANGED, payload);
    }

    const box = user.getPokemonBox();
    if (box?.some((p) => p.id === givenId)) {
      const remaining = box.filter((p) => p.id !== givenId);
      user.setPokemonBox(remaining);
      user.setPokemonBoxCount(remaining.length);
    }

    const party = user.getParty();
    if (party.some((p) => p.id === givenId)) {
      user.setParty(
        party
          .filter((p) => p.id !== givenId)
          .sort((a, b) => (a.partySlot ?? 0) - (b.partySlot ?? 0))
          .map((p, index) => ({ ...p, partySlot: index })),
      );
    }
  }

  private async showCompleted(res: CatchProCompleteRes): Promise<void> {
    const messages = [i18next.t('quest:catchProThanks')];
    const itemPages = new Set<number>();
    if (res.reward.item) {
      itemPages.add(messages.length);
      messages.push(
        i18next.t('etc:pokedexRewardReceived', {
          item: i18next.t(`item:${res.reward.item.itemId}.name`, {
            defaultValue: res.reward.item.itemId,
          }),
          count: res.reward.item.quantity,
        }),
      );
    }
    if (res.reward.exp > 0) {
      messages.push(i18next.t('trainer:expReceived', { exp: res.reward.exp.toLocaleString() }));
    }
    if (res.returnedHeldItemId) {
      itemPages.add(messages.length);
      messages.push(
        i18next.t('pc:obtainedHeldItem', {
          item: i18next.t(`item:${res.returnedHeldItemId}.name`, {
            defaultValue: res.returnedHeldItemId,
          }),
        }),
      );
    }

    const soundPages = itemPages.size > 0 ? itemPages : new Set([0]);
    const audio = this.scene.getAudio();
    await this.scene.getMessage('talk').showMessage(messages, {
      onPageStart: (index) => {
        if (soundPages.has(index)) audio.playEffect(SFX.GET_0);
      },
    });
  }
}
