import i18next from 'i18next';
import type { GameScene } from '@poposafari/scenes/game.scene';
import { GameEvent } from '@poposafari/scenes/game.scene';
import DayNightFilter from '@poposafari/utils/day-night-filter';
import type { BattleAction, BattleContext, BattleModifiers, CatchResult } from './battle.types';
import { BattleBaseUi } from './ui/battle-base.ui';
import { BattleSpriteUi } from './ui/battle-sprite.ui';
import { BattleInfoUi } from './ui/battle-info.ui';
import { BattleIdleUi } from './ui/battle-idle.ui';
import { BattleIdleMessageUi } from './ui/battle-idle-message.ui';
import { BattleItemDetailUi } from './ui/battle-item-detail.ui';
import { displayBattleIntro } from './anim/battle-intro';
import {
  playBallCatch,
  playBallFail,
  playBallRebound,
  playBallThrow,
  playFeedThrow,
  playMudThrow,
} from './anim/ball-throw';
import { EncounterTransition } from '@poposafari/utils/encounter-transition';
import { getBattleBgmSpeed, refreshBattleSpeed } from './anim/timing';
import { ITEM_MENU, PLAYER_HUD, resolveBattleTime } from './battle.constants';
import { BGM, OptionKey, SFX, type IMenuItem, type PokemonRank } from '@poposafari/types';
import { getPokemonI18Name } from '@poposafari/utils';
import { MenuListUi } from '@poposafari/feats/menu/menu-list.ui';

export class BattleUi {
  private base!: BattleBaseUi;
  private sprite!: BattleSpriteUi;
  private info!: BattleInfoUi;
  private idle!: BattleIdleUi;
  private idleMessage!: BattleIdleMessageUi;
  private itemMenu: MenuListUi | null = null;
  private itemDetail: BattleItemDetailUi | null = null;

  private built = false;
  private ctx!: BattleContext;
  private firstIdlePrompt = true;
  private currentModifiers: BattleModifiers = { feed: null, mud: false, balm: false };
  private pendingTransition: EncounterTransition | null = null;
  private isPlayingIntro = false;
  private timeChangedDuringIntro = false;

  constructor(private readonly scene: GameScene) {
    this.onGameTimeChanged = this.onGameTimeChanged.bind(this);
  }

  private onGameTimeChanged(_timeOfDay: string): void {
    if (!this.built) return;
    if (this.isPlayingIntro) {
      this.timeChangedDuringIntro = true;
      return;
    }
    this.applyTimeBackground();
  }

  private applyTimeBackground(): void {
    const newTime = resolveBattleTime(this.ctx.locationLabel, DayNightFilter.getBattleTime());
    const area = this.ctx.area;
    const duration = 2000;
    this.base.crossfadeBackground(area, newTime, duration);
    this.sprite.crossfadePlatforms(area, newTime, duration);
  }

  async show(ctx: BattleContext): Promise<void> {
    this.ctx = ctx;
    if (!this.built) {
      this.base = new BattleBaseUi(this.scene);
      this.sprite = new BattleSpriteUi(this.scene);
      this.info = new BattleInfoUi(this.scene);
      this.idle = new BattleIdleUi(this.scene, this.scene.getInputManager());
      this.idleMessage = new BattleIdleMessageUi(this.scene);

      this.base.build(ctx);
      this.sprite.build(ctx);
      this.info.build(ctx);
      this.built = true;
    }

    this.scene.events.on(GameEvent.GAME_TIME_CHANGED, this.onGameTimeChanged);
    this.firstIdlePrompt = true;
  }

  private resolveBattleBgm(): BGM {
    const data = this.scene.getMasterData().getPokemonData(this.ctx.wild.pokedexId);
    const STRONG_RANKS: PokemonRank[] = ['ultra-rare', 'epic', 'unique', 'legendary'];
    if (data && STRONG_RANKS.includes(data.rank)) return BGM.BATTLE_STRONG;
    const selected = Number(this.scene.getOption().getOption(OptionKey.BATTLE_BGM) ?? 0);
    if (selected === 1) return BGM.BATTLE_1;
    if (selected === 2) return BGM.BATTLE_2;
    return BGM.BATTLE_0;
  }

  async playPreIntro(): Promise<void> {
    const bgm = this.resolveBattleBgm();
    const speed = refreshBattleSpeed(this.scene);
    const bgmSpeed = getBattleBgmSpeed();
    return new Promise<void>((resolve) => {
      const transition = new EncounterTransition({
        order: 'split',
        preDelayMs: 400,
        speed,
        onStart: () => this.scene.getAudio().playBackground(bgm, 100, bgmSpeed),
      });
      this.pendingTransition = transition;
      transition.play(this.scene, () => resolve());
    });
  }

  private playPlayerHudSlideIn(): void {
    if (!this.info) return;
    const playerHud = this.info.getPlayerHudContainer();
    playerHud.x = PLAYER_HUD.fromX;
    this.scene.tweens.add({
      targets: playerHud,
      x: PLAYER_HUD.toX,
      duration: PLAYER_HUD.durationMs,
      ease: Phaser.Math.Easing.Quadratic.Out,
    });
  }

  hide(): void {
    this.pendingTransition?.cancel();
    this.pendingTransition = null;
    this.scene.getAudio().stopBackground();
    this.scene.events.off(GameEvent.GAME_TIME_CHANGED, this.onGameTimeChanged);
    if (!this.built) return;
    this.base.hide();
    this.sprite.hide();
    this.info.hide();
    try {
      this.idleMessage?.forceClose();
    } catch {}

    try {
      this.idle.hide();
    } catch {}

    this.itemMenu?.hide();
    this.itemMenu?.destroy();
    this.itemMenu = null;
    this.itemDetail?.destroy();
    this.itemDetail = null;
  }

  async playIntro(): Promise<void> {
    this.pendingTransition?.dismiss();
    this.pendingTransition = null;
    this.isPlayingIntro = true;
    this.timeChangedDuringIntro = false;
    try {
      await displayBattleIntro(
        this.scene,
        this.base,
        this.sprite,
        this.info,
        this.ctx.wild.isShiny,
        this.ctx.wild.pokedexId,
      );
    } finally {
      this.isPlayingIntro = false;
    }
    if (this.timeChangedDuringIntro) {
      this.timeChangedDuringIntro = false;
      this.applyTimeBackground();
    }
  }

  async playAppear(ctx: BattleContext): Promise<void> {
    const name = getPokemonI18Name(ctx.wild.pokedexId);
    const msg = i18next.t('battle:messageAppear', { name });
    this.base?.hideMessageBox();
    try {
      await this.scene.getMessage('talk').showMessage(msg, { showHint: false });
    } finally {
      this.base?.showMessageBox();
    }
  }

  async showIdlePrompt(): Promise<void> {
    const nickname = this.scene.getUser()?.getProfile().nickname ?? '';
    this.base?.hideMessageBox();
    if (this.firstIdlePrompt) {
      this.firstIdlePrompt = false;

      this.playPlayerHudSlideIn();
    }
    await this.idleMessage.showMessage(i18next.t('battle:messageIdle', { nickname }));
  }

  /** BALL/FEED/MUD/BALM 선택 시 "{nickname}은 ~를 던졌다" 메시지를 타이핑 연출로 표시. */
  async showThrowMessage(kind: 'ball' | 'feed' | 'mud' | 'balm'): Promise<void> {
    const nickname = this.scene.getUser()?.getProfile().nickname ?? '';
    const key =
      kind === 'ball'
        ? 'battle:messageThrewBall'
        : kind === 'feed'
          ? 'battle:messageThrewFeed'
          : kind === 'mud'
            ? 'battle:messageThrewMud'
            : 'battle:messageThrewBalm';
    this.base?.hideMessageBox();
    await this.idleMessage.showMessage(i18next.t(key, { nickname }));
  }

  /** modifiers 변경 시 확률 HUD를 갱신한다. */
  setModifiers(modifiers: BattleModifiers): void {
    this.currentModifiers = { ...modifiers };
    this.info?.updateRateDisplay(this.currentModifiers);
  }

  setBallDisabled(disabled: boolean): void {
    this.idle?.setBallDisabled(disabled);
  }

  setFeedDisabled(disabled: boolean): void {
    this.idle?.setFeedDisabled(disabled);
  }

  setToolDisabled(disabled: boolean): void {
    this.idle?.setToolDisabled(disabled);
  }

  async pickItem(
    entries: { itemId: string; quantity: number; disabled?: boolean }[],
  ): Promise<string | null> {
    if (entries.length === 0) return null;
    if (!this.itemMenu) {
      this.itemMenu = new MenuListUi(this.scene, this.scene.getInputManager(), {
        x: ITEM_MENU.x,
        y: ITEM_MENU.y,
        visibleCount: ITEM_MENU.visibleCount,
        itemHeight: 0,
        showCancel: true,
      });
      this.itemMenu.onCursorMove = (_i, item) => this.focusItem(item.key);
    }
    if (!this.itemDetail) {
      this.itemDetail = new BattleItemDetailUi(this.scene);
    }
    const items: IMenuItem[] = entries.map(({ itemId, quantity, disabled }) => ({
      key: itemId,
      label: i18next.t(`item:${itemId}.name`),
      count: `x${quantity}`,
      disabled,
    }));
    this.focusItem(items[0].key);
    const selected = await this.itemMenu.waitForSelect(items);
    this.itemMenu.hide();
    this.itemDetail.hide();
    this.info?.clearRatePreview();
    return selected?.key ?? null;
  }

  private focusItem(itemId: string): void {
    if (itemId === 'cancel') {
      this.info?.clearRatePreview();
      this.itemDetail?.hide();
      return;
    }
    this.info?.previewItem(this.currentModifiers, itemId);
    this.itemDetail?.showItem(itemId);
  }

  /** 루트 커맨드 입력 대기. BattleIdleUi 로 위임. */
  async waitForCommand(): Promise<BattleAction> {
    return this.idle.waitForInput();
  }

  async playFeed(itemId: string): Promise<void> {
    await playFeedThrow(this.scene, this.sprite, itemId);
  }

  async playTool(itemId: string): Promise<void> {
    if (itemId === 'mud') await playMudThrow(this.scene, this.sprite);
    else if (itemId === 'balm') await playFeedThrow(this.scene, this.sprite, itemId);
  }

  async playBallThrow(ballId: string, shakeCount: number = 3): Promise<void> {
    await playBallThrow(this.scene, this.sprite, ballId, shakeCount);
  }

  async playBallReboundAnim(ballId: string): Promise<void> {
    await playBallRebound(this.scene, this.sprite, ballId);
  }

  async playResult(outcome: CatchResult, ballId: string): Promise<void> {
    if (outcome.kind === 'caught') {
      await playBallCatch(this.scene, this.sprite);
      this.base?.setMessage(i18next.t('battle:messageCaught', { name: this.ctx.wild.pokedexId }));
      return;
    }
    if (outcome.kind === 'flee') {
      await playBallFail(this.scene, this.sprite, this.ctx.wild.pokedexId, ballId);
      await this.playWildFleeMessage();
      return;
    }
    await playBallFail(this.scene, this.sprite, this.ctx.wild.pokedexId, ballId);
    this.base?.setMessage(i18next.t('battle:messageFail'));
  }

  /** "야생 포켓몬이 도망쳤다!" 메시지. BALL fail-flee 와 FEED/MUD 유도 flee 양쪽에서 사용. */
  async playWildFleeMessage(): Promise<void> {
    this.idleMessage?.forceClose();
    this.base?.hideMessageBox();
    try {
      await this.scene
        .getMessage('talk')
        .showMessage(i18next.t('battle:messageFlee'), { showHint: false });
    } finally {
      this.base?.showMessageBox();
    }
  }

  async playExit(reason: 'catch' | 'flee_wild' | 'flee_player'): Promise<void> {
    if (reason === 'flee_player') {
      this.scene.getAudio().stopBackground(1500);
      const nickname = this.scene.getUser()?.getProfile().nickname ?? '';
      this.scene.getAudio().playEffect(SFX.FLEE);
      this.idleMessage?.forceClose();
      this.base?.hideMessageBox();
      try {
        await this.scene
          .getMessage('talk')
          .showMessage(i18next.t('battle:messageFleePlayer', { nickname }), {
            showHint: false,
          });
      } finally {
        this.base?.showMessageBox();
      }
    } else {
      this.scene.getAudio().stopBackground();
    }

    const pipeline = this.scene.getFadeToBlackPipeline();
    if (!pipeline) return;
    pipeline.setProgress(0);
    await new Promise<void>((resolve) => {
      this.scene.tweens.add({
        targets: pipeline,
        progress: 1,
        duration: 500,
        ease: 'Linear',
        onComplete: () => resolve(),
      });
    });
  }

  async playExitFadeOut(): Promise<void> {
    const pipeline = this.scene.getFadeToBlackPipeline();
    if (!pipeline) return;
    await new Promise<void>((resolve) => {
      this.scene.tweens.add({
        targets: pipeline,
        progress: 0,
        duration: 500,
        ease: 'Linear',
        onComplete: () => resolve(),
      });
    });
  }

  async showMessage(msg: string): Promise<void> {
    this.base?.setMessage(msg);
  }

  incrementTurn(): void {
    this.info?.incrementTurn();
  }

  tickTimer(): void {
    if (!this.built) return;
    this.info?.tickTimer();
  }

  stopTimer(): void {
    if (!this.built) return;
    this.info?.stopTimer();
  }

  updateBallHud(ballId: string, count: number): void {
    this.info?.updateBallHud(ballId, count);
  }

  private getWildName(): string {
    return this.ctx.wild.pokedexId;
  }

  private async showTalk(
    key: string,
    vars?: Record<string, string>,
    unlockInputAfter?: Promise<void>,
  ): Promise<void> {
    this.idleMessage?.forceClose();
    this.base?.hideMessageBox();
    try {
      await this.scene
        .getMessage('talk')
        .showMessage(i18next.t(key, vars), { showHint: false, unlockInputAfter });
    } finally {
      this.base?.showMessageBox();
    }
  }

  async showPlainTalk(message: string): Promise<void> {
    this.idleMessage?.forceClose();
    this.base?.hideMessageBox();
    try {
      await this.scene.getMessage('talk').showMessage(message);
    } finally {
      this.base?.showMessageBox();
    }
  }

  private async showIdleMessageBy(key: string, vars?: Record<string, string>): Promise<void> {
    this.base?.hideMessageBox();
    await this.idleMessage.showMessage(i18next.t(key, vars));
  }

  /** "{{nickname}}은(는)\n사파리볼을 사용했다." — idle 상단 메시지. */
  async showUsedBallMessage(ballId: string): Promise<void> {
    const nickname = this.scene.getUser()?.getProfile().nickname ?? '';
    const ball = i18next.t(`item:${ballId}.name`);
    await this.showIdleMessageBy('battle:messageUsedBall', { nickname, ball });
  }

  /** "{{nickname}}은(는)\n먹이를 던졌다." — idle 상단 메시지. */
  async showThrewFeedIdle(): Promise<void> {
    const nickname = this.scene.getUser()?.getProfile().nickname ?? '';
    await this.showIdleMessageBy('battle:messageThrewFeedNew', { nickname });
  }

  /** "{{nickname}}은(는)\n진흙/진정환을 던졌다." — idle 상단 메시지. */
  async showThrewToolIdle(itemId: string): Promise<void> {
    const nickname = this.scene.getUser()?.getProfile().nickname ?? '';
    const key = itemId === 'balm' ? 'battle:messageThrewBalmNew' : 'battle:messageThrewMudNew';
    await this.showIdleMessageBy(key, { nickname });
  }

  async showCaughtTalk(unlockInputAfter?: Promise<void>): Promise<void> {
    await this.showTalk(
      'battle:messageCaughtNew',
      { name: getPokemonI18Name(this.getWildName()) },
      unlockInputAfter,
    );
  }

  /** "안돼! 포켓몬이\n볼에서 나와버렸다!" — talk 메시지. */
  async showBallEscapeTalk(): Promise<void> {
    await this.showTalk('battle:messageBallEscape');
  }

  /** "{{name}}은(는)\n상황을 살피고 있다." — talk 메시지. */
  async showWatchingTalk(): Promise<void> {
    await this.showTalk('battle:messageWatching', {
      name: getPokemonI18Name(this.getWildName()),
    });
  }

  async showLevelCapTalk(): Promise<void> {
    await this.showTalk('battle:messageLevelCap');
  }

  /** "{{name}}은(는)\n먹이를 먹는데 푹 빠졌다." — talk 메시지. */
  async showEatingFocusTalk(): Promise<void> {
    await this.showTalk('battle:messageEatingFocus', {
      name: getPokemonI18Name(this.getWildName()),
    });
  }

  /** "{{name}}은(는)\n화내고 있다." — talk 메시지. */
  async showAngryTalk(): Promise<void> {
    await this.showTalk('battle:messageAngry', { name: getPokemonI18Name(this.getWildName()) });
  }

  async showCalmTalk(): Promise<void> {
    await this.showTalk('battle:messageCalm', { name: getPokemonI18Name(this.getWildName()) });
  }

  /** "{{name}}은(는) 도망쳤다!" — talk 메시지(야생 flee). */
  async showWildFledTalk(): Promise<void> {
    this.scene.getAudio().playEffect(SFX.FLEE);
    this.scene.getAudio().stopBackground(1500);
    await this.showTalk('battle:messageWildFled', {
      name: getPokemonI18Name(this.getWildName()),
    });
  }

  /** 야생 포켓몬 먹이 먹는 placeholder 모션. */
  async playWildEat(): Promise<void> {
    await this.sprite.playWildEatAnim();
  }

  /** 야생 포켓몬 화내는 placeholder 모션. */
  async playWildAngry(): Promise<void> {
    await this.sprite.playWildAngryAnim();
  }

  /** 볼 포획 성공 연출(흡수). 메시지는 phase 가 별도로 제어한다. */
  async playBallCatchAnim(): Promise<void> {
    await playBallCatch(this.scene, this.sprite);
  }

  /** 볼 포획 실패 연출(튕김). 메시지는 phase 가 별도로 제어한다. */
  async playBallFailAnim(ballId: string): Promise<void> {
    await playBallFail(this.scene, this.sprite, this.ctx.wild.pokedexId, ballId);
  }
}
