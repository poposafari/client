import { IGamePhase } from '@poposafari/core';
import { GameEvent, GameScene, ProfileChangedPayload } from '@poposafari/scenes';
import { IMenuItem, SFX } from '@poposafari/types';
import {
  getPokedexBaseId,
  getPokemonI18Name,
  screenFadeIn,
  showApiErrorAsTalk,
} from '@poposafari/utils';
import i18next from '@poposafari/i18n';
import { PokedexUi } from './pokedex.ui';
import { PokedexListUi } from './pokedex-list.ui';
import { PokedexFilterUi } from './pokedex-filter.ui';
import { PokedexDetailUi } from './pokedex-detail.ui';
import { PokedexRewardUi, type PokedexRewardContent } from './pokedex-reward.ui';
import {
  buildCaughtSets,
  buildPokedexRows,
  isPokedexSeen,
  type CaughtSets,
  type PokedexRow,
} from './pokedex.util';
import {
  POKEDEX_REWARD_SCOPES,
  computePokedexProgress,
  floorPercent,
  getPokedexRewardState,
  getPokedexRewardSteps,
  hasAnyClaimablePokedexReward,
  hasClaimablePokedexReward,
  sumPokedexRewards,
  type PokedexProgress,
} from './pokedex-reward.data';

const NAME_MASK = '----------';

const FILTER_KEYS = [
  'etc:pokedexFilter_all',
  'etc:pokedexFilter_1',
  'etc:pokedexFilter_2',
  'etc:pokedexFilter_3',
  'etc:pokedexFilter_4',
  'etc:pokedexFilter_5',
  'etc:pokedexFilter_6',
  'etc:pokedexFilter_7',
  'etc:pokedexFilter_8',
  'etc:pokedexFilter_9',
] as const;

export class PokedexPhase implements IGamePhase {
  private ui: PokedexUi | null = null;
  private listUi: PokedexListUi | null = null;
  private filterUi: PokedexFilterUi | null = null;
  private detailUi: PokedexDetailUi | null = null;
  private rewardUi: PokedexRewardUi | null = null;

  private filterIdx = 0;
  private lastItems: IMenuItem[] = [];
  private rows: PokedexRow[] = [];
  private caughtSets: CaughtSets = { keySet: new Set(), baseSet: new Set() };
  private progress: PokedexProgress | null = null;
  private rewardOpen = false;

  constructor(private scene: GameScene) {}

  async enter(): Promise<void> {
    const pokedex = this.scene.getUser()?.getPokedex() ?? [];
    this.caughtSets = buildCaughtSets(pokedex);
    this.rows = buildPokedexRows(this.scene.getMasterData().getPokemonDataKeys());
    this.progress = computePokedexProgress(this.scene.getMasterData(), pokedex);

    this.ui = new PokedexUi(this.scene);
    this.ui.show();

    this.detailUi = new PokedexDetailUi(this.scene);

    this.filterUi = new PokedexFilterUi(
      this.scene,
      FILTER_KEYS.map((k) => i18next.t(k)),
      i18next.t('etc:pokedexCountLabel'),
    );
    this.filterUi.show();

    this.listUi = new PokedexListUi(this.scene);
    this.listUi.onCursorMove = (_idx, item) => this.ui?.updateInfo(item.key);
    this.listUi.onFilterShift = (delta) => this.shiftFilter(delta);
    this.listUi.onMenuRequested = () => void this.openRewards();

    this.rewardUi = new PokedexRewardUi(this.scene);

    this.applyFilter();
    screenFadeIn(this.scene, { duration: 800 });

    if (this.lastItems.length > 0) this.ui.updateInfo(this.lastItems[0].key);
    this.listUi.setItems(this.lastItems);

    while (true) {
      const selected = await this.listUi.waitForSelect();
      if (!selected) break;

      if (!isPokedexSeen(selected.key, this.caughtSets)) {
        this.scene.getAudio().playEffect(SFX.BUZZER);
        continue;
      }

      await this.detailUi.open(selected.key);
    }

    this.scene.popPhase();
  }

  private shiftFilter(delta: -1 | 1): void {
    const total = FILTER_KEYS.length;
    this.filterIdx = (this.filterIdx + delta + total) % total;
    this.applyFilter();
    if (this.listUi) {
      this.listUi.setItems(this.lastItems);
      if (this.lastItems.length > 0) this.ui?.updateInfo(this.lastItems[0].key);
    }
  }

  private applyFilter(): void {
    this.lastItems = this.buildItems(this.filterIdx);
    const caught = this.lastItems.filter((i) => i.ownedIcon).length;
    const total = this.lastItems.length;
    this.filterUi?.setActiveFilter(this.filterIdx);
    this.filterUi?.setCounts(caught, total, floorPercent(caught, total));
    this.refreshRewardBadge();
  }

  private refreshRewardBadge(): void {
    const progress = this.progress;
    const claimed = this.scene.getUser()?.getPokedexRewards();
    if (!progress || !claimed) return;
    this.ui?.setRewardBadge(hasAnyClaimablePokedexReward(progress, claimed));
  }

  private async openRewards(): Promise<void> {
    if (this.rewardOpen || !this.rewardUi || !this.progress) return;
    this.rewardOpen = true;
    this.scene.getAudio().playEffect(SFX.OPEN_0);

    let cursorIndex = 0;
    this.rewardUi.show();
    while (this.rewardUi && this.progress) {
      const claimed = this.scene.getUser()?.getPokedexRewards();
      if (!claimed) break;
      this.rewardUi.setContent(this.buildRewardContent(this.progress, claimed), cursorIndex);

      const selected = await this.rewardUi.waitForSelect();
      if (!this.rewardUi || !selected) break;
      if (selected.type === 'page') {
        this.shiftFilter(selected.delta);
        cursorIndex = 0;
        continue;
      }
      cursorIndex = selected.cursorIndex;
      if (selected.rewardIds.length > 0) await this.claimRewards(selected.rewardIds);
    }

    this.rewardUi?.hide();
    this.rewardOpen = false;
    this.refreshRewardBadge();
  }

  private buildRewardContent(
    progress: PokedexProgress,
    claimed: ReadonlySet<string>,
  ): PokedexRewardContent {
    const scope = POKEDEX_REWARD_SCOPES[this.filterIdx];
    const registered = progress.registered[scope];
    const total = progress.totals[scope];
    const claimable = POKEDEX_REWARD_SCOPES.map((s) =>
      hasClaimablePokedexReward(s, progress, claimed),
    );
    return {
      title: i18next.t('etc:pokedexRewardTitle', {
        filter: i18next.t(FILTER_KEYS[this.filterIdx]),
      }),
      progress: `${i18next.t('etc:pokedexCountLabel')}  ${registered}/${total} (${floorPercent(registered, total)}%)`,
      rows: getPokedexRewardSteps(scope).map((step) => ({
        step,
        state: getPokedexRewardState(step, progress, claimed),
      })),
      pageBadges: {
        prev: claimable.slice(0, this.filterIdx).some(Boolean),
        next: claimable.slice(this.filterIdx + 1).some(Boolean),
      },
    };
  }

  private async claimRewards(rewardIds: string[]): Promise<void> {
    const user = this.scene.getUser();
    if (!user) return;

    try {
      const res = await this.scene.getApi().claimPokedexRewards(rewardIds);
      if (!res) return;

      user.addPokedexRewards(rewardIds);
      for (const item of res.items) user.updateItemQuantity(item.itemId, item.quantity);
      if (res.userExp) {
        const { level, exp, expMax } = res.userExp;
        const trainerBefore = user.getProfile().trainer;
        user.setTrainer({ level, exp, expMax });
        const payload: ProfileChangedPayload = { trainerBefore, deferTrainerAnimation: true };
        this.scene.events.emit(GameEvent.PROFILE_CHANGED, payload);
      }

      const talk = this.scene.getMessage('talk');
      if (res.claimedRewardIds.length === 0) {
        await talk.showMessage(i18next.t('etc:pokedexRewardAlreadyClaimed'));
        return;
      }

      const granted = sumPokedexRewards(res.claimedRewardIds);
      const messages = granted.items.map(({ itemId, quantity }) =>
        i18next.t('etc:pokedexRewardReceived', {
          item: i18next.t(`item:${itemId}.name`, { defaultValue: itemId }),
          count: quantity,
        }),
      );
      if (granted.exp > 0) {
        messages.push(i18next.t('trainer:expReceived', { exp: granted.exp.toLocaleString() }));
      }

      this.scene.getAudio().playEffect(SFX.GET_0);
      await talk.showMessage(messages);
    } catch (e) {
      await showApiErrorAsTalk(this.scene, e);
    }
  }

  private buildItems(filterIdx: number): IMenuItem[] {
    const { keySet } = this.caughtSets;
    const rows = filterIdx === 0 ? this.rows : this.rows.filter((r) => r.gen === filterIdx);
    return rows.map(({ key }) => {
      const name = isPokedexSeen(key, this.caughtSets) ? getPokemonI18Name(key) : NAME_MASK;
      return {
        key,
        label: `${getPokedexBaseId(key)}  ${name}`,
        ownedIcon: keySet.has(key),
      };
    });
  }

  exit(): void {
    if (this.rewardUi) {
      this.rewardUi.hide();
      this.rewardUi.destroy();
      this.rewardUi = null;
    }
    if (this.detailUi) {
      this.detailUi.hide();
      this.detailUi.destroy();
      this.detailUi = null;
    }
    if (this.listUi) {
      this.listUi.hide();
      this.listUi.destroy();
      this.listUi = null;
    }
    if (this.filterUi) {
      this.filterUi.hide();
      this.filterUi.destroy();
      this.filterUi = null;
    }
    if (this.ui) {
      this.ui.hide();
      this.ui.destroy();
      this.ui = null;
    }
    this.scene.events.emit(GameEvent.TRAINER_GAIN_REVEAL);
  }

  onPause?(): void {}
  onResume?(): void {}
}
