import { type IGamePhase } from '@poposafari/core';
import { MAX_POKEMON_BOX_CAPACITY } from '@poposafari/core/user.manager';
import { GameEvent, type GameScene } from '@poposafari/scenes/game.scene';
import { BattleUi } from './battle.ui';
import type { BattleContext, BattleModifiers, BattleState, CatchResult } from './battle.types';
import { applyItemToModifiers, toCatchResult } from './battle.types';
import { RewardPhase, type PartySnapshotEntry } from './reward/reward.phase';
import { BattleTutorialPhase } from './tutorial/battle-tutorial.phase';
import { ApiError, BGM, ErrorCode, MAP, OptionKey, SFX } from '@poposafari/types';
import i18next from '@poposafari/i18n';
import { screenFadeOut } from '@poposafari/utils/screen-fade';
import { resolveErrorMessage, showApiErrorAsTalk } from '@poposafari/utils';
import { getBattleBgmSpeed, getBattleSpeed } from './anim/timing';
import { BALL_IDS, SAFARI_BALL_ID } from './ball-rules';

type ThrowOutcome = 'stay' | 'flee' | 'cancel';

export class BattlePhase implements IGamePhase {
  private readonly ui: BattleUi;
  private state: BattleState = { kind: 'intro' };
  private modifiers: BattleModifiers;
  /** 튜토리얼 phase를 첫 idle 진입 시 1회만 push하기 위한 플래그. */
  private tutorialShown = false;
  private exited = false;

  private partySnapshot: PartySnapshotEntry[] = [];

  constructor(
    private readonly scene: GameScene,
    private readonly ctx: BattleContext,
  ) {
    this.ui = new BattleUi(scene);
    this.modifiers = { feed: ctx.wild.feed ?? null, mud: ctx.wild.mud, balm: ctx.wild.balm };
  }

  private isS000Tutorial(): boolean {
    return (
      this.ctx.locationLabel === 's000' && this.scene.getUser()?.getProfile().hasStarter === true
    );
  }

  private restoreBall(ballId: string): void {
    const user = this.scene.getUser();
    if (!user) return;
    user.updateItemQuantity(ballId, user.getItemQuantity(ballId) + 1);
    this.refreshBallHud();
  }

  private refreshBallHud(): void {
    const user = this.scene.getUser();
    const ballId = user?.getLastBallId() ?? SAFARI_BALL_ID;
    this.ui.updateBallHud(ballId, user?.getItemQuantity(ballId) ?? 0);
  }

  private async ensureItemBag(): Promise<void> {
    const user = this.scene.getUser();
    if (!user || user.isItemBagLoaded()) return;
    try {
      const bag = await this.scene.getApi().getItemBag();
      if (bag) user.hydrateItemBag(bag);
    } catch (e) {
      if (!this.exited) await showApiErrorAsTalk(this.scene, e);
    }
  }

  private isBattleTutorialEnabled(): boolean {
    return this.scene.getOption().getOption(OptionKey.BATTLE_TUTORIAL) === 0;
  }

  enter(): void {
    void this.run();
  }

  exit(): void {
    this.exited = true;
    this.ui.hide();
  }

  update(): void {
    this.ui.tickTimer();
  }

  tickBackground(): void {
    this.ui.tickTimer();
  }

  private async run(): Promise<void> {
    await this.ensureItemBag();
    if (this.exited) return;
    await this.ui.show(this.ctx);
    await this.ui.playPreIntro();
    await this.transition({ kind: 'intro' });
  }

  private async transition(next: BattleState): Promise<void> {
    this.state = next;

    switch (next.kind) {
      case 'intro': {
        await this.ui.playIntro();
        return this.transition({ kind: 'appear' });
      }

      case 'appear': {
        await this.ui.playAppear(this.ctx);
        return this.transition({ kind: 'idle' });
      }

      case 'idle': {
        this.ui.setModifiers(this.modifiers);
        this.ui.setBallDisabled(this.isBallDisabled());
        this.ui.setFeedDisabled(this.isFeedDisabled());
        this.ui.setToolDisabled(this.isToolDisabled());

        if (!this.tutorialShown && this.isBattleTutorialEnabled()) {
          this.tutorialShown = true;
          await new Promise<void>((resolve) => {
            this.scene.pushPhase(new BattleTutorialPhase(this.scene, { onComplete: resolve }));
          });
        }
        await this.ui.showIdlePrompt();
        const action = await this.ui.waitForCommand();
        switch (action.type) {
          case 'ball': {
            const ballId = await this.ui.pickItem(this.getBallEntries());
            if (!ballId) return this.transition({ kind: 'idle' });
            return this.transition({ kind: 'throwing', ballId });
          }
          case 'feed': {
            const itemId = await this.ui.pickItem(this.getOwnedGummies());
            if (!itemId) return this.transition({ kind: 'idle' });
            return this.afterThrow(await this.handleFeed(itemId));
          }
          case 'tool': {
            const itemId = await this.ui.pickItem(this.getToolEntries());
            if (!itemId) return this.transition({ kind: 'idle' });
            return this.afterThrow(await this.handleTool(itemId));
          }
          case 'run':
            return this.transition({ kind: 'exiting', reason: 'flee_player' });
        }
        return;
      }

      case 'throwing': {
        const { ballId } = next;
        const user = this.scene.getUser();
        if (user) {
          user.decreaseItemQuantity(ballId, 1);
          user.setLastBallId(ballId);
        }
        this.refreshBallHud();
        await this.ui.showUsedBallMessage(ballId);

        // 캡쳐 직전 파티 스냅샷 (Reward UI 의 파티 EXP 연출용)
        this.partySnapshot = (this.scene.getUser()?.getParty() ?? []).map((p) => ({
          id: p.id,
          pokedexId: p.pokedexId,
          level: p.level,
          exp: p.exp ?? 0,
          isShiny: p.isShiny,
          gender: p.gender,
          nickname: p.nickname,
          tier: p.tier ?? null,
        }));

        // API 호출을 애니메이션 전에 수행하여 결과에 따라 shake 횟수를 결정한다.
        let outcome: CatchResult;
        try {
          const res = await this.scene
            .getApi()
            .safariCatch(this.ctx.wild.uid, ballId, this.ctx.wild.spawnTile);
          const user = this.scene.getUser();
          const party = user?.getParty();
          if (user && party && party.length > 0 && res?.partyFriendship?.length) {
            const friendshipById = new Map(res.partyFriendship.map((f) => [f.id, f.friendship]));
            user.setParty(
              party.map((p) =>
                friendshipById.has(p.id) ? { ...p, friendship: friendshipById.get(p.id)! } : p,
              ),
            );
          }
          outcome = res ? toCatchResult(res) : { kind: 'fail' };
        } catch (e) {
          if (e instanceof ApiError && e.code === ErrorCode.POKEMON_BOX_FULL) {
            this.restoreBall(ballId);
            this.scene.getUser()?.setPokemonBoxCount(MAX_POKEMON_BOX_CAPACITY);
            await this.ui.showPlainTalk(i18next.t('safari:boxFull'));
          }
          outcome = { kind: 'fail' };
        }

        if (outcome.kind === 'level_cap') {
          await this.ui.playBallReboundAnim(ballId);
          this.restoreBall(ballId);
          await this.ui.showLevelCapTalk();
          return this.transition({ kind: 'idle' });
        }

        const shakeCount = outcome.kind === 'caught' ? 3 : Math.floor(Math.random() * 4);
        await this.ui.playBallThrow(ballId, shakeCount);

        return this.transition({ kind: 'result', outcome, ballId });
      }

      case 'result': {
        if (next.outcome.kind === 'caught') {
          this.ui.stopTimer();
          await this.ui.playBallCatchAnim();

          const audio = this.scene.getAudio();
          const speed = getBattleSpeed();
          audio.stopBackground(1000);
          const sfxDone = audio.playEffectAwaitable(SFX.CONGRATULATIONS, { rate: speed });

          await this.ui.showCaughtTalk(sfxDone);

          audio.playBackground(BGM.BATTLE_VICTORY, 1000, getBattleBgmSpeed());

          const { pokemon, rewards, partyExp, userExp, pokemonBoxCount } = next.outcome;

          const user = this.scene.getUser();
          const beforeProfile = user?.getProfile();
          const userSnapshot = {
            gender: beforeProfile?.gender ?? 'male',
            equippedCostumes: [...(user?.getEquippedCostumes() ?? [])],
            trainer: beforeProfile?.trainer ? { ...beforeProfile.trainer } : null,
          };

          if (user) {
            for (const r of rewards) {
              if (r.quantity <= 0) continue;
              const existing = user.getItemBag()?.get(r.itemId);
              user.updateItemQuantity(r.itemId, (existing?.quantity ?? 0) + r.quantity);
            }
          }
          if (pokemon.partySlot !== null) {
            const currentParty = user?.getParty() ?? [];
            user?.setParty([
              ...currentParty,
              {
                id: pokemon.id,
                pokedexId: pokemon.pokedexId,
                level: pokemon.level,
                exp: 0,
                friendship: pokemon.friendship,
                gender: pokemon.gender,
                isShiny: pokemon.isShiny,
                nickname: pokemon.nickname,
                abilityId: pokemon.abilityId,
                natureId: pokemon.natureId,
                skills: pokemon.skills,
                heldItemId: pokemon.heldItemId ?? null,
                partySlot: pokemon.partySlot,
                ballId: pokemon.ballId,
                caughtLocation: pokemon.caughtLocation,
                caughtAt: new Date().toISOString(),
              },
            ]);
          } else {
            user?.addPokemonToBox({
              id: pokemon.id,
              pokedexId: pokemon.pokedexId,
              level: pokemon.level,
              exp: 0,
              gender: pokemon.gender,
              isShiny: pokemon.isShiny,
              nickname: pokemon.nickname,
              abilityId: pokemon.abilityId,
              natureId: pokemon.natureId,
              skills: pokemon.skills,
              heldItemId: pokemon.heldItemId ? pokemon.heldItemId : null,
              boxNumber: pokemon.boxNumber,
              gridNumber: pokemon.gridNumber,
              ballId: pokemon.ballId,
              caughtLocation: pokemon.caughtLocation,
              caughtAt: new Date().toISOString(),
              friendship: pokemon.friendship,
            });
          }
          user?.setPokemonBoxCount(pokemonBoxCount);
          user?.incrementPokedexCount(pokemon.pokedexId);

          await new Promise<void>((resolve) => {
            this.scene.pushPhase(
              new RewardPhase(this.scene, {
                pokemon,
                rewards,
                partySnapshot: this.partySnapshot,
                partyExp,
                userExp,
                userSnapshot,
                onComplete: resolve,
              }),
            );
          });

          // Reward UI 종료 → 승리 BGM 을 서서히 페이드 아웃하며 배틀 종료로 진행.
          audio.stopBackground(1500);

          if (user && partyExp.length > 0) {
            const party = user.getParty();
            if (party && party.length > 0) {
              const expById = new Map(partyExp.map((p) => [p.id, p]));
              user.setParty(
                party.map((p) => {
                  const r = expById.get(p.id);
                  if (!r) return p;
                  return { ...p, level: r.level, exp: r.exp };
                }),
              );
            }
          }

          if (user && userExp) {
            user.setTrainer({ level: userExp.level, exp: userExp.exp, expMax: userExp.expMax });
          }

          this.scene.events.emit(GameEvent.PROFILE_CHANGED);

          return this.transition({ kind: 'exiting', reason: 'catch' });
        }
        if (next.outcome.kind === 'flee') {
          // "안돼! 볼에서 나와버렸다!" → "{name} 도망쳤다!" → 배틀 종료.

          await this.ui.playBallFailAnim(next.ballId);
          await this.ui.showBallEscapeTalk();
          await this.ui.showWildFledTalk();
          return this.transition({ kind: 'exiting', reason: 'flee_wild' });
        }
        // fail: "볼에서 나와버렸다!" → "상황을 살피고 있다." → idle 복귀.
        await this.ui.playBallFailAnim(next.ballId);
        await this.ui.showBallEscapeTalk();
        await this.ui.showWatchingTalk();
        this.ui.incrementTurn();
        return this.transition({ kind: 'idle' });
      }

      case 'exiting': {
        this.ui.stopTimer();
        await this.ui.playExit(next.reason);
        this.ctx.onResolved?.(next.reason);
        this.scene.popPhase();
        await this.ui.playExitFadeOut();

        if (next.reason === 'catch' && this.isS000Tutorial()) {
          const talk = this.scene.getMessage('talk');
          await talk.showMessage(
            [
              i18next.t('etc:s000_caught_0'),
              i18next.t('etc:s000_caught_1'),
              i18next.t('etc:s000_caught_2'),
            ],
            { name: '', showHint: false },
          );
          this.scene.getUser()?.setHasStarter(false);
          this.scene.events.emit(GameEvent.PROFILE_CHANGED);

          await screenFadeOut(this.scene);
          this.scene.setPendingScreenFadeIn();
          this.scene.requestMapTransition({
            location: MAP.PLAZA_001,
            x: 50,
            y: 30,
          });
        }
        return;
      }
    }
  }

  private getBallEntries(): { itemId: string; quantity: number; disabled: boolean }[] {
    const user = this.scene.getUser();
    const ballIds = this.ctx.locationLabel === 's000' ? [SAFARI_BALL_ID] : BALL_IDS;
    return ballIds.map((itemId) => {
      const quantity = user?.getItemQuantity(itemId) ?? 0;
      return { itemId, quantity, disabled: quantity <= 0 };
    });
  }

  private isBallDisabled(): boolean {
    return this.getBallEntries().every((e) => e.disabled);
  }

  private getOwnedGummies(): { itemId: string; quantity: number }[] {
    return (
      this.scene.getUser()?.getItemBagByCategory(this.scene.getMasterData(), 'gummi') ?? []
    ).filter((g) => g.quantity > 0);
  }

  private isFeedDisabled(): boolean {
    return (
      this.ctx.locationLabel === 's000' ||
      this.modifiers.feed !== null ||
      this.getOwnedGummies().length === 0
    );
  }

  private getOwnedTools(): { itemId: string; quantity: number }[] {
    return (
      this.scene.getUser()?.getItemBagByCategory(this.scene.getMasterData(), 'tool') ?? []
    ).filter((t) => t.quantity > 0);
  }

  private getToolEntries(): { itemId: string; quantity: number; disabled: boolean }[] {
    return this.getOwnedTools().map(({ itemId, quantity }) => ({
      itemId,
      quantity,
      disabled: this.isToolApplied(itemId),
    }));
  }

  private isToolApplied(itemId: string): boolean {
    return (itemId === 'mud' && this.modifiers.mud) || (itemId === 'balm' && this.modifiers.balm);
  }

  private isToolDisabled(): boolean {
    return this.ctx.locationLabel === 's000' || this.getOwnedTools().length === 0;
  }

  private async afterThrow(outcome: ThrowOutcome): Promise<void> {
    if (outcome === 'flee') {
      return this.transition({ kind: 'exiting', reason: 'flee_wild' });
    }
    if (outcome === 'stay') this.ui.incrementTurn();
    return this.transition({ kind: 'idle' });
  }

  private async handleFeed(itemId: string): Promise<ThrowOutcome> {
    let res;
    try {
      res = await this.scene.getApi().safariFeed(this.ctx.wild.uid, itemId);
    } catch (e) {
      return this.handleThrowError(e, itemId);
    }
    if (!res) return this.handleThrowError(null);

    this.scene.getUser()?.updateItemQuantity(res.itemId, res.quantity);
    if (res.result === 'stay')
      this.applyModifiers(applyItemToModifiers(this.modifiers, res.itemId));

    await this.ui.showThrewFeedIdle();
    await this.ui.playFeed(res.itemId);
    await this.ui.playWildEat();
    await this.ui.showEatingFocusTalk();
    return this.showThrowResult(res.result);
  }

  private async handleTool(itemId: string): Promise<ThrowOutcome> {
    let res;
    try {
      res = await this.scene.getApi().safariUseItem(this.ctx.wild.uid, itemId);
    } catch (e) {
      return this.handleThrowError(e, itemId);
    }
    if (!res) return this.handleThrowError(null);

    this.scene.getUser()?.updateItemQuantity(res.itemId, res.quantity);
    if (res.result === 'stay')
      this.applyModifiers(applyItemToModifiers(this.modifiers, res.itemId));

    await this.ui.showThrewToolIdle(res.itemId);
    await this.ui.playTool(res.itemId);
    if (res.itemId === 'mud') {
      await this.ui.playWildAngry();
      await this.ui.showAngryTalk();
    } else if (res.result === 'stay') {
      await this.ui.showCalmTalk();
    }
    return this.showThrowResult(res.result);
  }

  private async showThrowResult(result: 'stay' | 'flee'): Promise<ThrowOutcome> {
    if (result === 'flee') {
      await this.ui.showWildFledTalk();
      return 'flee';
    }
    await this.ui.showWatchingTalk();
    return 'stay';
  }

  private async handleThrowError(e: unknown, itemId?: string): Promise<ThrowOutcome> {
    if (
      e instanceof ApiError &&
      (e.code === ErrorCode.SAFARI_WILD_ALREADY_FLED ||
        e.code === ErrorCode.SAFARI_WILD_ALREADY_CAUGHT)
    ) {
      await this.ui.showWildFledTalk();
      return 'flee';
    }
    if (itemId && e instanceof ApiError && e.code === ErrorCode.ITEM_INSUFFICIENT_QUANTITY) {
      this.scene.getUser()?.updateItemQuantity(itemId, 0);
    }
    await this.ui.showPlainTalk(resolveErrorMessage(e));
    return 'cancel';
  }

  private applyModifiers(modifiers: BattleModifiers): void {
    this.modifiers = modifiers;
    this.ctx.wild.feed = modifiers.feed;
    this.ctx.wild.mud = modifiers.mud;
    this.ctx.wild.balm = modifiers.balm;
  }

  /** 디버그/테스트용. */
  getState(): BattleState {
    return this.state;
  }

  getModifiers(): BattleModifiers {
    return { ...this.modifiers };
  }

  getContext(): BattleContext {
    return this.ctx;
  }
}
