import { PartyListContainer } from '@poposafari/containers/party-list.container';
import type { GameScene } from '@poposafari/scenes/game.scene';
import { GameEvent } from '@poposafari/scenes/game.scene';
import DayNightFilter from '@poposafari/utils/day-night-filter';
import {
  DEPTH,
  SYMBOL_MALE,
  TEXTCOLOR,
  TEXTSHADOW,
  TEXTSTROKE,
  TEXTSTYLE,
  TEXTURE,
  type PokemonRank,
} from '@poposafari/types';
import {
  addContainer,
  addImage,
  addText,
  getPokemonI18Name,
  updatePokemonGenderIcon,
} from '@poposafari/utils';
import { isCatchLevelCapped } from '@poposafari/core/level-cap';
import { partyMemberCaptureBonus, resolvePokemonTier } from '@poposafari/core/party-bonus';
import { applyItemToModifiers } from '../battle.types';
import type { BattleContext, BattleModifiers } from '../battle.types';
import { LOCATION_HUD, PLAYER_HUD, TIMER_HUD, WILD_HUD } from '../battle.constants';
import { HudTooltipManager } from '@poposafari/feats/overworld/hud-tooltip.manager';
import i18next from 'i18next';
import { SAFARI_BALL_ID, ballCaptureMul, isBallId, type BallContext } from '../ball-rules';

const TIME_I18N_KEY: Record<string, string> = {
  dawn: 'etc:timeDawn',
  day: 'etc:timeDay',
  dusk: 'etc:timeDusk',
  night: 'etc:timeNight',
};

type TimerStage = 'normal' | 'warn' | 'urgent' | 'expired';

const TIMER_STAGE_COLOR: Record<TimerStage, string> = {
  normal: TEXTCOLOR.WHITE,
  warn: TEXTCOLOR.YELLOW,
  urgent: TEXTCOLOR.ORANGE,
  expired: TEXTCOLOR.RED,
};

const RANK_COLOR: Record<PokemonRank, string> = {
  common: TEXTCOLOR.COMMON,
  uncommon: TEXTCOLOR.UNCOMMON,
  rare: TEXTCOLOR.RARE,
  'super-rare': TEXTCOLOR.SUPER_RARE,
  'ultra-rare': TEXTCOLOR.ULTRA_RARE,
  epic: TEXTCOLOR.EPIC,
  unique: TEXTCOLOR.UNIQUE,
  legendary: TEXTCOLOR.LEGENDARY,
};

export class BattleInfoUi extends Phaser.GameObjects.Container {
  private wildHudContainer!: GContainer;
  private playerHudContainer!: GContainer;
  private locationContainer!: GContainer;
  private rateContainer!: GContainer;
  private partyList!: PartyListContainer;

  private wildNameText!: GText;
  private wildLevelSymbol!: GImage;
  private wildLevelText!: GText;
  private wildGenderText!: GText;
  private wildCatchCntIcon!: GImage;
  private wildCatchCnt!: GText;
  private wildShiny!: GImage;
  private wildGummiIcon!: GImage;
  private catchRateText!: GText;
  private fleeRateText!: GText;
  private catchPreviewText!: GText;
  private fleePreviewText!: GText;
  private catchArrowIcon!: GImage;
  private fleeArrowIcon!: GImage;
  private locationText!: GText;
  private locationLabel: string = '';
  private currentTime: string = '';

  private battleTurnText!: GText;

  private timerText!: GText;
  private timerLabel!: GText;
  private wild: BattleContext['wild'] | null = null;
  private lastTimerLabel = '';
  private timerStage: TimerStage | null = null;
  private timerPulse: Phaser.Tweens.Tween | null = null;

  private timerStopped = false;

  private playerSafariTitle!: GText;
  private playerLeftSafari!: GText;

  private baseCapture = 0;
  private baseFlee = 0;
  private partyBonus = 0;

  private tooltipManager?: HudTooltipManager;
  /** catch rate 툴팁이 현재 표시값과 동일한 분해를 보여주도록, 마지막 표시 modifiers를 보관. */
  private currentModifiers: BattleModifiers = { feed: null, mud: false, balm: false };
  private wildTypes: string[] = [];

  private static readonly CAPTURE_RATE_CAP = 0.999;
  private static readonly FLEE_RATE_CAP = 0.9;
  private static readonly GUMMI_MATCH_CAPTURE_MUL = 1.5;
  private static readonly GUMMI_MISMATCH_CAPTURE_MUL = 1.15;
  private static readonly MUD_CAPTURE_MUL = 1.5;
  private static readonly MUD_FLEE_MUL = 1.5;
  private static readonly BALM_FLEE_MUL = 0.7;

  private static readonly WILD_NAME_FONT_SIZE = 80;
  private static readonly WILD_NAME_MIN_FONT_SIZE = 44;
  private static readonly WILD_NAME_GENDER_GAP = 5;
  private static readonly WILD_NAME_SHINY_GAP = 30;
  private static readonly WILD_NAME_LEVEL_MARGIN = 25;

  private static readonly LOCATION_FONT_SIZE = 80;
  private static readonly LOCATION_MIN_FONT_SIZE = 40;
  private static readonly LOCATION_TIMER_MARGIN = 10;
  private static readonly LOCATION_SHRINK_BIAS = 0.9;

  constructor(scene: GameScene) {
    super(scene, 0, 0);
    this.setScrollFactor(0);
    this.setDepth(DEPTH.HUD + 1);
    scene.add.existing(this);
  }

  build(ctx: BattleContext): void {
    const scene = this.scene as GameScene;
    const { height } = scene.cameras.main;
    const { width: camW } = scene.cameras.main;
    this.wild = ctx.wild;
    this.locationLabel = ctx.locationLabel;

    // ── 야생 HUD ───────────────────────────────────
    this.wildHudContainer = addContainer(scene, 0, WILD_HUD.x, height / 2 + WILD_HUD.yOffset);

    const wildBox = addImage(scene, 'databox_normal_foe', undefined, -30, -50).setScale(3.2);
    this.wildHudContainer.add(wildBox);

    this.wildNameText = addText(
      scene,
      -410,
      -75,
      getPokemonI18Name(ctx.wild.pokedexId),
      80,
      '100',
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    const wildRank = scene.getMasterData().getPokemonData(ctx.wild.pokedexId)?.rank ?? 'common';
    this.wildNameText.setColor(RANK_COLOR[wildRank]);
    this.wildHudContainer.add(this.wildNameText);

    this.wildGenderText = addText(
      scene,
      this.wildNameText.x + this.wildNameText.displayWidth + BattleInfoUi.WILD_NAME_GENDER_GAP,
      -75,
      SYMBOL_MALE,
      75,
      '100',
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    updatePokemonGenderIcon(ctx.wild.gender, this.wildGenderText);
    this.wildHudContainer.add(this.wildGenderText);

    this.wildLevelSymbol = addImage(scene, TEXTURE.ICON_LV, undefined, 180, -72).setScale(3.2);
    this.wildHudContainer.add(this.wildLevelSymbol);

    this.wildLevelText = addText(
      scene,
      this.wildLevelSymbol.x + 40,
      -77,
      `${ctx.wild.level}`,
      72,
      '500',
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    if (isCatchLevelCapped(scene.getUser(), ctx.locationLabel, ctx.wild.level)) {
      this.wildLevelText.setColor(TEXTCOLOR.RED);
    }
    this.wildHudContainer.add(this.wildLevelText);

    const isPokedexRegistered =
      scene.getUser()?.isPokedexRegistered(String(ctx.wild.pokedexId)) ?? false;
    this.wildCatchCntIcon = addImage(scene, TEXTURE.ICON_OWNED, undefined, -400, -10)
      .setScale(2.4)
      .setVisible(isPokedexRegistered);
    this.wildHudContainer.add(this.wildCatchCntIcon);

    this.wildGummiIcon = addImage(scene, TEXTURE.BLANK, undefined, -380, +60)
      .setScale(4.4)
      .setVisible(false);
    this.wildHudContainer.add(this.wildGummiIcon);

    if (ctx.wild.isShiny) {
      this.wildShiny = addImage(
        scene,
        TEXTURE.ICON_SHINY,
        undefined,
        this.wildGenderText.x + this.wildGenderText.displayWidth + BattleInfoUi.WILD_NAME_SHINY_GAP,
        -75,
      ).setScale(3);
      this.wildHudContainer.add(this.wildShiny);
    }

    this.fitWildNameWithinLevel();

    this.add(this.wildHudContainer);

    // ── 확률 HUD (좌상단) ──────────────────────────
    this.initRates(scene, ctx);

    const rateX = 40;
    const rateY = 60;
    this.rateContainer = addContainer(scene, 0, rateX, rateY);

    this.catchRateText = addText(
      scene,
      0,
      0,
      '',
      70,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.rateContainer.add(this.catchRateText);

    this.catchPreviewText = addText(
      scene,
      0,
      0,
      '',
      70,
      '100',
      'left',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.DARK_YELLOW,
    );
    this.rateContainer.add(this.catchPreviewText);

    this.fleeRateText = addText(
      scene,
      0,
      70,
      '',
      70,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.rateContainer.add(this.fleeRateText);

    this.fleePreviewText = addText(
      scene,
      0,
      70,
      '',
      70,
      '100',
      'left',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.DARK_YELLOW,
    );
    this.rateContainer.add(this.fleePreviewText);

    this.catchArrowIcon = addImage(scene, TEXTURE.ICON_RATE_UP, undefined, 0, 0)
      .setScale(2)
      .setVisible(false);
    this.rateContainer.add(this.catchArrowIcon);

    this.fleeArrowIcon = addImage(scene, TEXTURE.ICON_RATE_UP, undefined, 0, 70)
      .setScale(2)
      .setVisible(false);
    this.rateContainer.add(this.fleeArrowIcon);

    this.add(this.rateContainer);
    this.updateRateDisplay({
      feed: ctx.wild.feed ?? null,
      mud: ctx.wild.mud,
      balm: ctx.wild.balm,
    });

    const tooltipLayer = addContainer(scene, DEPTH.HUD + 2, camW / 2, height / 2);
    this.add(tooltipLayer);
    this.tooltipManager = new HudTooltipManager(scene, tooltipLayer);
    this.tooltipManager.register(this.catchRateText, () => this.buildCatchRateTooltip());
    this.tooltipManager.register(this.fleeRateText, () => this.buildFleeRateTooltip());

    // ── 플레이어 HUD ───────────────────────────────
    this.playerHudContainer = addContainer(scene, 0, PLAYER_HUD.x, height / 2 + PLAYER_HUD.yOffset);

    const playerBox = addImage(scene, 'databox_safari', undefined, +50, 0).setScale(3.2);
    const user = scene.getUser();
    const lastBallId = user?.getLastBallId() ?? SAFARI_BALL_ID;
    this.playerSafariTitle = addText(
      scene,
      -250,
      -60,
      i18next.t(`item:${lastBallId}.name`),
      75,
      '100',
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.playerLeftSafari = addText(
      scene,
      -250,
      +0,
      i18next.t('battle:safariLeft', { count: user?.getItemQuantity(lastBallId) ?? 0 }),
      75,
      '100',
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.partyList = new PartyListContainer(scene);
    this.partyList.create({
      orientation: 'horizontal',
      slotSize: 90,
      spacing: 20,
      iconScale: 1.8,
      showLevel: true,
      nineSlice: { left: 8, right: 8, top: 8, bottom: 8 },
      frameVisible: false,
      showPartyBonus: true,
      partyBonusOffsetX: +0,
      partyBonusOffsetY: -30,
      partyBonusSize: 30,
    });
    this.partyList.setPosition(camW / 2 + 600 - PLAYER_HUD.x, 80);
    this.partyList.refresh();

    this.playerHudContainer.add(playerBox);
    this.playerHudContainer.add(this.playerSafariTitle);
    this.playerHudContainer.add(this.playerLeftSafari);
    this.playerHudContainer.add(this.partyList);

    this.add(this.playerHudContainer);

    // ── 장소/시간 HUD ─────────────────────────────

    const rightEdge = camW - 30; // 화면 우측 끝에서 30px 여백
    this.locationContainer = addContainer(scene, 0, rightEdge, height / 2 + LOCATION_HUD.yOffset);

    this.currentTime = DayNightFilter.getCurrentTimeLabel();

    this.locationText = addText(
      scene,
      0,
      0,
      this.buildLocationString(),
      BattleInfoUi.LOCATION_FONT_SIZE,
      '100',
      'right',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.locationText.setOrigin(1, 0);
    this.locationContainer.add(this.locationText);

    this.battleTurnText = addText(
      scene,
      0,
      80,
      this.buildTurnString(),
      80,
      '100',
      'right',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.DARK_YELLOW,
    );
    this.battleTurnText.setOrigin(1, 0);
    this.locationContainer.add(this.battleTurnText);

    this.add(this.locationContainer);

    this.timerLabel = addText(
      scene,
      camW / 2,
      height / 2 + TIMER_HUD.labelYOffset,
      i18next.t('battle:despawnLabel'),
      TIMER_HUD.labelFontSize,
      '100',
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.timerLabel.setVisible(false);
    this.add(this.timerLabel);

    this.timerText = addText(
      scene,
      camW / 2,
      height / 2 + TIMER_HUD.yOffset,
      '',
      TIMER_HUD.fontSize,
      '100',
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.timerText.setVisible(false);
    this.add(this.timerText);
    this.fitLocationBesideTimer();
    this.tickTimer();

    scene.events.on(GameEvent.GAME_TIME_CHANGED, this.onGameTimeChanged, this);
    this.once('destroy', () => {
      scene.events.off(GameEvent.GAME_TIME_CHANGED, this.onGameTimeChanged, this);
      this.stopTimerPulse();
      this.tooltipManager?.destroy();
      this.tooltipManager = undefined;
    });

    this.setVisible(false);
  }

  private fitWildNameWithinLevel(): void {
    const genderGap = BattleInfoUi.WILD_NAME_GENDER_GAP;
    const shinyGap = BattleInfoUi.WILD_NAME_SHINY_GAP;

    const levelLeftEdge = this.wildLevelSymbol.x - this.wildLevelSymbol.displayWidth / 2;
    const limit = levelLeftEdge - BattleInfoUi.WILD_NAME_LEVEL_MARGIN;

    const genderWidth = this.wildGenderText.displayWidth;
    const shinyReserved = this.wildShiny ? shinyGap + this.wildShiny.displayWidth : 0;
    const reserved = genderGap + genderWidth + shinyReserved;

    const availableForName = limit - this.wildNameText.x - reserved;

    if (availableForName > 0 && this.wildNameText.displayWidth > availableForName) {
      const ratio = availableForName / this.wildNameText.displayWidth;
      const newSize = Math.max(
        BattleInfoUi.WILD_NAME_MIN_FONT_SIZE,
        Math.floor(BattleInfoUi.WILD_NAME_FONT_SIZE * ratio),
      );
      this.wildNameText.setFontSize(newSize);
    }

    this.wildGenderText.setX(this.wildNameText.x + this.wildNameText.displayWidth + genderGap);
    if (this.wildShiny) {
      this.wildShiny.setX(this.wildGenderText.x + this.wildGenderText.displayWidth + shinyGap);
    }
  }

  private fitLocationBesideTimer(): void {
    if (!this.locationText || !this.timerText) return;

    this.locationText.setFontSize(BattleInfoUi.LOCATION_FONT_SIZE);

    const prevLabel = this.timerText.text;
    if (!prevLabel) this.timerText.setText('00:00');
    const timerWidth = Math.max(this.timerText.displayWidth, this.timerLabel?.displayWidth ?? 0);
    if (!prevLabel) this.timerText.setText(prevLabel);

    const timerRightEdge = this.timerText.x + timerWidth / 2;
    const available =
      this.locationContainer.x - timerRightEdge - BattleInfoUi.LOCATION_TIMER_MARGIN;
    if (available <= 0) return;

    const width = this.locationText.displayWidth;
    if (width <= available) return;

    const newSize = Math.max(
      BattleInfoUi.LOCATION_MIN_FONT_SIZE,
      Math.floor(
        BattleInfoUi.LOCATION_FONT_SIZE * (available / width) * BattleInfoUi.LOCATION_SHRINK_BIAS,
      ),
    );
    this.locationText.setFontSize(newSize);
  }

  private buildLocationString(): string {
    const mapName = i18next.t(`map:${this.locationLabel}`);
    const timeKey = TIME_I18N_KEY[this.currentTime] ?? 'etc:timeDay';
    const timeName = i18next.t(timeKey);
    return `${mapName} - ${timeName}`;
  }

  private buildTurnString(): string {
    return i18next.t('battle:turn', { turn: this.wild?.turn ?? 1 });
  }

  incrementTurn(): void {
    if (this.wild) this.wild.turn++;
    this.battleTurnText?.setText(this.buildTurnString());
  }

  tickTimer(): void {
    if (!this.timerText) return;
    if (this.timerStopped) return;

    const expiresAt = this.wild?.expiresAt;

    if (expiresAt == null) {
      if (this.timerText.visible) this.setTimerVisible(false);
      return;
    }

    const totalSec = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    const label = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    if (label !== this.lastTimerLabel) {
      this.timerText.setText(label);
      this.lastTimerLabel = label;
    }

    const stage: TimerStage =
      totalSec <= 0
        ? 'expired'
        : totalSec <= TIMER_HUD.urgentSec
          ? 'urgent'
          : totalSec <= TIMER_HUD.warnSec
            ? 'warn'
            : 'normal';

    if (stage !== this.timerStage) {
      this.timerStage = stage;
      this.timerText.setColor(TIMER_STAGE_COLOR[stage]);

      if (stage === 'urgent') this.startTimerPulse();
      else this.stopTimerPulse();
    }

    if (!this.timerText.visible) this.setTimerVisible(true);
  }

  stopTimer(): void {
    if (this.timerStopped) return;
    this.timerStopped = true;
    this.stopTimerPulse();
    this.setTimerVisible(false);
  }

  private setTimerVisible(visible: boolean): void {
    this.timerText?.setVisible(visible);
    this.timerLabel?.setVisible(visible);
  }

  private startTimerPulse(): void {
    if (this.timerPulse) return;
    this.timerPulse = this.scene.tweens.add({
      targets: this.timerText,
      scale: TIMER_HUD.pulseScale,
      duration: TIMER_HUD.pulseMs,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private stopTimerPulse(): void {
    this.timerPulse?.remove();
    this.timerPulse = null;
    this.timerText?.setScale(1);
  }

  private onGameTimeChanged = (timeOfDay: string): void => {
    this.currentTime = timeOfDay;
    this.locationText?.setText(this.buildLocationString());
    this.fitLocationBesideTimer();
    this.updateRateDisplay(this.currentModifiers);
  };

  show(): void {
    this.setVisible(true);
  }

  hide(): void {
    this.setVisible(false);
  }

  refreshParty(): void {
    this.partyList?.refresh();
  }

  updateBallHud(ballId: string, count: number): void {
    this.playerSafariTitle.setText(i18next.t(`item:${ballId}.name`));
    this.playerLeftSafari.setText(i18next.t('battle:safariLeft', { count }));
  }

  // Step 3 인트로 연출에서 사용.
  getWildHudContainer() {
    return this.wildHudContainer;
  }
  getPlayerHudContainer() {
    return this.playerHudContainer;
  }

  // ── 확률 계산 ────────────────────────────────────

  private initRates(scene: GameScene, ctx: BattleContext): void {
    const pokemonData = scene.getMasterData().getPokemonData(ctx.wild.pokedexId);
    this.baseCapture = pokemonData?.rate.capture ?? 0;
    this.baseFlee = pokemonData?.rate.flee ?? 0;
    this.wildTypes = pokemonData
      ? [pokemonData.type1, pokemonData.type2 ?? ''].filter(Boolean)
      : [];
    this.partyBonus = this.calculatePartyBonus(scene);
  }

  private calculatePartyBonus(scene: GameScene): number {
    const user = scene.getUser();
    if (!user) return 0;
    const party = user.getParty();
    if (!party || party.length === 0) return 0;

    let sum = 0;
    for (const p of party) {
      const masterRank =
        scene.getMasterData().getPokemonData(String(p.pokedexId))?.rank ?? 'common';
      const rank = resolvePokemonTier(p.tier, masterRank);
      sum += partyMemberCaptureBonus(p.level, p.isShiny, rank);
    }
    return sum;
  }

  private partyBonusDisplaySum(): number {
    const scene = this.scene as GameScene;
    const party = scene.getUser()?.getParty();
    if (!party || party.length === 0) return 0;

    let sum = 0;
    for (const p of party) {
      const masterRank =
        scene.getMasterData().getPokemonData(String(p.pokedexId))?.rank ?? 'common';
      const rank = resolvePokemonTier(p.tier, masterRank);
      sum += Number((partyMemberCaptureBonus(p.level, p.isShiny, rank) * 100).toFixed(1));
    }
    return Number(sum.toFixed(1));
  }

  private modifierMultipliers(modifiers: BattleModifiers): {
    feedMul: number;
    mudCaptureMul: number;
    mudFleeMul: number;
    balmFleeMul: number;
    captureMul: number;
    fleeMul: number;
  } {
    const feedMul = modifiers.feed ? this.gummiCaptureMul(modifiers.feed) : 1.0;
    const mudCaptureMul = modifiers.mud ? BattleInfoUi.MUD_CAPTURE_MUL : 1.0;
    const mudFleeMul = modifiers.mud ? BattleInfoUi.MUD_FLEE_MUL : 1.0;
    const balmFleeMul = modifiers.balm ? BattleInfoUi.BALM_FLEE_MUL : 1.0;
    return {
      feedMul,
      mudCaptureMul,
      mudFleeMul,
      balmFleeMul,
      captureMul: feedMul * mudCaptureMul,
      fleeMul: mudFleeMul * balmFleeMul,
    };
  }

  private gummiCaptureMul(itemId: string): number {
    const gummiType = itemId.replace(/-gummi$/, '');
    return this.wildTypes.includes(gummiType)
      ? BattleInfoUi.GUMMI_MATCH_CAPTURE_MUL
      : BattleInfoUi.GUMMI_MISMATCH_CAPTURE_MUL;
  }

  private currentBallId(): string {
    return (this.scene as GameScene).getUser()?.getLastBallId() ?? SAFARI_BALL_ID;
  }

  private buildBallContext(): BallContext | null {
    const wild = this.wild;
    if (!wild) return null;
    const scene = this.scene as GameScene;
    const user = scene.getUser();
    const data = scene.getMasterData().getPokemonData(wild.pokedexId);
    let lead: { pokedexId: string; gender: number; partySlot: number } | null = null;
    for (const p of user?.getParty() ?? []) {
      if (p.partySlot === null) continue;
      if (!lead || p.partySlot < lead.partySlot) {
        lead = { pokedexId: p.pokedexId, gender: p.gender, partySlot: p.partySlot };
      }
    }
    return {
      pokedexId: wild.pokedexId,
      level: wild.level,
      gender: wild.gender,
      turn: wild.turn,
      types: [data?.type1 ?? null, data?.type2 ?? null],
      weightKg: Number(data?.weight_kg ?? 0),
      trainerLevel: user?.getProfile().trainer.level ?? 1,
      lead: lead ? { pokedexId: lead.pokedexId, gender: lead.gender } : null,
      caughtBefore: user?.isPokedexRegistered(wild.pokedexId) ?? false,
      mapId: this.locationLabel,
      timeOfDay: scene.getGameTimeState()?.phase ?? DayNightFilter.getCurrentTimeLabel(),
      moonPhase: scene.getMoonPhase() ?? 0,
      spawnTile: wild.spawnTile ?? null,
    };
  }

  private ballMul(ballId: string): number {
    const ctx = this.buildBallContext();
    return ctx ? ballCaptureMul(ballId, ctx) : 1;
  }

  private computeRates(
    modifiers: BattleModifiers,
    ballId: string,
  ): { capture: number; flee: number } {
    const { captureMul, fleeMul } = this.modifierMultipliers(modifiers);

    const capture = Math.min(
      (this.baseCapture * captureMul + this.partyBonus) * this.ballMul(ballId),
      BattleInfoUi.CAPTURE_RATE_CAP,
    );
    const flee = Math.min(this.baseFlee * fleeMul, BattleInfoUi.FLEE_RATE_CAP);
    return { capture, flee };
  }

  private appendRateDelta(
    result: string,
    key: string,
    delta: number,
    vars: Record<string, string> = {},
  ): string {
    const rate = (Math.abs(delta) * 100).toFixed(1);
    const sign = delta >= 0 ? '+' : '-';
    return `${result} ${sign} ${i18next.t(key, { ...vars, rate })}`;
  }

  private buildCatchRateTooltip(): string {
    const { feedMul, mudCaptureMul } = this.modifierMultipliers(this.currentModifiers);
    const base = (this.baseCapture * 100).toFixed(1);

    let result = i18next.t('battle:catchRateBase', { rate: base });

    const displayBonus = this.partyBonusDisplaySum();
    if (displayBonus > 0) {
      result += ` + ${i18next.t('battle:catchRatePartyBonus', { rate: displayBonus.toFixed(1) })}`;
    }

    if (this.currentModifiers.feed) {
      result = this.appendRateDelta(
        result,
        'battle:catchRateFeed',
        this.baseCapture * (feedMul - 1),
      );
    }
    if (this.currentModifiers.mud) {
      result = this.appendRateDelta(
        result,
        'battle:catchRateMud',
        this.baseCapture * feedMul * (mudCaptureMul - 1),
      );
    }

    const ballId = this.currentBallId();
    const ballMul = this.ballMul(ballId);
    if (ballMul !== 1) {
      const beforeBall = this.baseCapture * feedMul * mudCaptureMul + this.partyBonus;
      result = this.appendRateDelta(result, 'battle:catchRateBall', beforeBall * (ballMul - 1), {
        ball: i18next.t(`item:${ballId}.name`),
      });
    }

    return result;
  }

  private buildFleeRateTooltip(): string {
    const { mudFleeMul, balmFleeMul } = this.modifierMultipliers(this.currentModifiers);
    const base = (this.baseFlee * 100).toFixed(1);

    let result = i18next.t('battle:fleeRateBase', { rate: base });

    if (this.currentModifiers.mud) {
      result = this.appendRateDelta(
        result,
        'battle:catchRateMud',
        this.baseFlee * (mudFleeMul - 1),
      );
    }
    if (this.currentModifiers.balm) {
      result = this.appendRateDelta(
        result,
        'battle:fleeRateBalm',
        this.baseFlee * mudFleeMul * (balmFleeMul - 1),
      );
    }

    return result;
  }

  /** 현재 modifiers 기반으로 확률 표시를 갱신한다. */
  updateRateDisplay(modifiers: BattleModifiers): void {
    this.currentModifiers = modifiers;
    const { capture, flee } = this.computeRates(modifiers, this.currentBallId());
    this.catchRateText?.setText(
      i18next.t('battle:catchRate', { rate: (capture * 100).toFixed(1) }),
    );
    this.fleeRateText?.setText(i18next.t('battle:fleeRate', { rate: (flee * 100).toFixed(1) }));
    this.clearRatePreview();
    this.updateWildGummiIcon(modifiers.feed);
  }

  private updateWildGummiIcon(feed: string | null): void {
    if (!this.wildGummiIcon) return;
    if (feed) this.wildGummiIcon.setTexture(feed);
    this.wildGummiIcon.setVisible(feed !== null);
  }

  previewItem(modifiers: BattleModifiers, itemId: string): void {
    const ballId = this.currentBallId();
    const current = this.computeRates(modifiers, ballId);
    const preview = isBallId(itemId)
      ? this.computeRates(modifiers, itemId)
      : this.computeRates(applyItemToModifiers(modifiers, itemId), ballId);
    this.showRatePreview(current, preview);
  }

  clearRatePreview(): void {
    this.catchPreviewText?.setText('');
    this.fleePreviewText?.setText('');
    this.catchArrowIcon?.setVisible(false);
    this.fleeArrowIcon?.setVisible(false);
  }

  private showRatePreview(
    current: { capture: number; flee: number },
    preview: { capture: number; flee: number },
  ): void {
    const capDiff = preview.capture - current.capture;
    const fleeDiff = preview.flee - current.flee;

    this.catchPreviewText?.setText(`→ ${(preview.capture * 100).toFixed(1)}%`);
    this.catchPreviewText?.setX(this.catchRateText.x + this.catchRateText.displayWidth + 20);
    this.applyRateColor(this.catchPreviewText, capDiff);
    this.applyArrowIcon(this.catchArrowIcon, this.catchPreviewText, capDiff);

    this.fleePreviewText?.setText(`→ ${(preview.flee * 100).toFixed(1)}%`);
    this.fleePreviewText?.setX(this.fleeRateText.x + this.fleeRateText.displayWidth + 20);
    this.applyRateColor(this.fleePreviewText, fleeDiff);
    this.applyArrowIcon(this.fleeArrowIcon, this.fleePreviewText, fleeDiff);
  }

  private applyRateColor(text: GText | undefined, diff: number): void {
    if (!text) return;
    if (diff > 0) {
      text.setColor(TEXTCOLOR.RATE_UP);
      text.setShadow(4, 3, '#166534');
    } else if (diff < 0) {
      text.setColor(TEXTCOLOR.RATE_DOWN);
      text.setShadow(4, 3, '#991b1b');
    } else {
      text.setColor(TEXTCOLOR.WHITE);
      text.setShadow(4, 3, TEXTCOLOR.GRAY);
    }
  }

  private applyArrowIcon(
    icon: GImage | undefined,
    previewText: GText | undefined,
    diff: number,
  ): void {
    if (!icon || !previewText) return;
    if (diff === 0) {
      icon.setVisible(false);
      return;
    }
    icon.setTexture(diff > 0 ? TEXTURE.ICON_RATE_UP : TEXTURE.ICON_RATE_DOWN);
    icon.setX(previewText.x + previewText.displayWidth + 35);
    icon.setY(previewText.y + previewText.displayHeight / 2 - 25);
    icon.setVisible(true);
  }
}
