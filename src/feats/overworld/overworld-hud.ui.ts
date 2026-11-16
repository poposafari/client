import { ExpBarContainer } from '@poposafari/containers/exp-bar.container';
import {
  playLevelUpFlash,
  playRankChangeEffect,
} from '@poposafari/containers/trainer-level-effects';
import { ImageTextListContainer } from '@poposafari/containers/image-text-list.container';
import { PartyListContainer } from '@poposafari/containers/party-list.container';
import { WindowStripContainer } from '@poposafari/containers/window-strip.container';
import { GameEvent, GameScene, ProfileChangedPayload } from '@poposafari/scenes';
import {
  ANIMATION,
  DEPTH,
  EASE,
  GameAction,
  MONEY_SYMBOL,
  SFX,
  TEXTCOLOR,
  TEXTSHADOW,
  TEXTSTROKE,
  TEXTSTYLE,
  TEXTURE,
  TrainerProgress,
} from '@poposafari/types';
import { addContainer, addImage, addText } from '@poposafari/utils';
import DayNightFilter from '@poposafari/utils/day-night-filter';
import i18next from 'i18next';
import { isRankChanged, trainerRankLabel } from '../trainer/trainer-rank';
import { HudTooltipManager } from './hud-tooltip.manager';
import {
  equippedCostumesToParts,
  getDefaultOverworldKeys,
  getHairTextureKey,
  getOutfitTextureKey,
  getSkinTextureKey,
} from './overworld-costume-keys';
import {
  HUD_CIRCLE_HOLE_RADIUS,
  MinimapContainer,
  MinimapPointProvider,
} from './minimap.container';
import { PartyHoverTooltip } from './party-hover-tooltip';

const MAX_QUICK_SLOT_SIZE = 6;

const MINIMAP_X = -810;
const MINIMAP_Y = -390;

const PROFILE_ORIGIN_X = -860;
const PROFILE_ORIGIN_Y = +350;
const PROFILE_AVATAR_X = -15;
const PROFILE_AVATAR_Y = +50;
const PROFILE_AVATAR_RADIUS = 55;
const PROFILE_AVATAR_SPRITE_Y = -5;
const PROFILE_AVATAR_SPRITE_SCALE = 4.8;
const PROFILE_NAME_X = -66;
const PROFILE_NAME_FONT_SIZE = 60;
const PROFILE_EXP_BAR_WIDTH = 320;
const PROFILE_EXP_BAR_HEIGHT = 22;
const PROFILE_EXP_BAR_LEFT_X = -70;
const PROFILE_EXP_BAR_Y = +123;
const PROFILE_NAME_Y = +160;
const PROFILE_LEVEL_X = -5;
const PROFILE_LEVEL_Y = +88;
const PROFILE_RANK_Y = +88;
const TRAINER_GAIN_DURATION_MS = 1500;
const PROFILE_LEVEL_FONT_SIZE = 50;
const PROFILE_LV_ICON_SCALE = 3;
const PROFILE_LV_ICON_GAP = 4;
const PROFILE_RANK_FONT_SIZE = 38;

const TIME_ICON_MAP: Record<string, TEXTURE> = {
  dawn: TEXTURE.ICON_DAWN_1,
  day: TEXTURE.ICON_DAY_1,
  dusk: TEXTURE.ICON_DUSK_1,
  night: TEXTURE.ICON_NIGHT_1,
};

const WEATHER_ICON_MAP: Record<string, TEXTURE> = {
  sunny: TEXTURE.ICON_SUNNY,
  rainy: TEXTURE.ICON_RAINY,
  stormy: TEXTURE.ICON_STORMY,
  foggy: TEXTURE.ICON_FOGGY,
};

const SNOW_LAND_WEATHER_OVERRIDES: Record<string, TEXTURE> = {
  rainy: TEXTURE.ICON_SNOWY,
  stormy: TEXTURE.ICON_BLIZZARD,
};

const SAND_LAND_WEATHER_OVERRIDES: Record<string, TEXTURE> = {
  rainy: TEXTURE.ICON_SANDWIND,
  stormy: TEXTURE.ICON_SANDSTORM,
};

const SNOW_LAND_WEATHER_LABEL: Record<string, string> = {
  rainy: 'snowy',
  stormy: 'blizzard',
};

const SAND_LAND_WEATHER_LABEL: Record<string, string> = {
  rainy: 'sandwind',
  stormy: 'sandstorm',
};

const TIME_LABEL_KEY: Record<string, string> = {
  dawn: 'etc:timeDawn',
  day: 'etc:timeDay',
  dusk: 'etc:timeDusk',
  night: 'etc:timeNight',
};

const MOON_PHASE_ICONS: TEXTURE[] = [
  TEXTURE.ICON_MOON_0,
  TEXTURE.ICON_MOON_1,
  TEXTURE.ICON_MOON_2,
  TEXTURE.ICON_MOON_3,
  TEXTURE.ICON_MOON_4,
  TEXTURE.ICON_MOON_5,
  TEXTURE.ICON_MOON_6,
  TEXTURE.ICON_MOON_7,
];

const FOGGY_TINT_BY_LAND = {
  snow: 0xcccccc,
  sand: 0xd2b48c,
} as const;

type ToggleIconConfig = { texture: TEXTURE; action: GameAction };

const TOGGLE_ICONS: ReadonlyArray<ToggleIconConfig> = [
  { texture: TEXTURE.ICON_REGISTER, action: GameAction.QUICKSLOT },
  { texture: TEXTURE.ICON_RUNNING, action: GameAction.RUNNING },
  { texture: TEXTURE.ICON_MENU, action: GameAction.MENU },
];

const LOCATION_BANNER = {
  slideInMs: 400,
  holdMs: 1500,
  topMargin: 40,
  labelFontSize: 70,
} as const;

const ENV_BADGE = {
  frameScale: 1.5,
  fillAlpha: 0.5,
  timeOffset: { x: 93, y: 102 },
  weatherOffset: { x: -85, y: 102 },
  timeIconScale: 2,
  moonIconScale: 2,
  weatherIconScale: 0.75,
  timerOffsetY: 62,
  timerFontSize: 30,
} as const;

function formatRemaining(ms: number | null): string {
  if (ms === null) return '--:--';
  const totalSec = Math.ceil(ms / 1000);
  const mm = Math.floor(totalSec / 60)
    .toString()
    .padStart(2, '0');
  const ss = (totalSec % 60).toString().padStart(2, '0');
  return `${mm}:${ss}`;
}

const TOGGLE_ICON_LAYOUT = {
  iconWidth: 70,
  spacing: 40,
  iconScale: 3.2,
  iconY: -12,
  guideOffsetX: 30,
  guideKeycapY: -56,
  guideTextY: -65,
  guideScale: 2.2,
  guideFontSize: 35,
  rightPadding: 60,
  y: +495,
};

export class OverworldHudUI extends Phaser.GameObjects.Container {
  scene: GameScene;
  private toggleIconContainer!: GContainer;
  private toggleIcons: GImage[] = [];
  private toggleIconTexts: GText[] = [];
  private toggleIconGroups: Array<Array<GImage | GText>> = [];
  /** 각 액션의 가이드 키캡 라벨. 리바인드 시 refreshGuideLabels로 갱신. */
  private guideTextByAction: Map<GameAction, GText> = new Map();

  private mapIcon!: GImage;
  private mapToggleGroup: Array<GImage | GText> = [];
  private newbieMode = false;

  private partyList!: PartyListContainer;

  private infoList!: ImageTextListContainer;

  private timeContainer!: GContainer;
  private timeIcon!: GImage;
  private timeFrame!: GImage;
  private timeTimerText!: GText;

  private weatherContainer!: GContainer;
  private weatherIcon!: GImage;
  private weatherFrame!: GImage;
  private weatherTimerText!: GText;

  private timerTickEvent: Phaser.Time.TimerEvent | null = null;

  private xyText!: GText;

  private profileContainer!: GContainer;
  private profileAvatarContainer!: GContainer;
  private profileAvatarBg!: Phaser.GameObjects.Graphics;
  private profileSkin!: GSprite;
  private profileOutfit!: GSprite;
  private profileHair!: GSprite;
  private profileNameText!: GText;
  private profileLevelIcon!: GImage;
  private profileLevelText!: GText;
  private profileRankText!: GText;
  private profileExpBar!: ExpBarContainer;
  private trainerGainBefore: TrainerProgress | null = null;
  private trainerGainAnimating = false;
  private trainerExpLoop: Phaser.Sound.WebAudioSound | null = null;

  private minimap!: MinimapContainer;

  private unsubscribeParty: (() => void) | null = null;

  private locationBanner: GContainer | null = null;
  private locationBannerTween: Phaser.Tweens.Tween | null = null;

  private tooltipManager!: HudTooltipManager;
  private partyHoverTooltip!: PartyHoverTooltip;

  constructor(scene: GameScene) {
    const { width, height } = scene.cameras.main;
    super(scene, width / 2, height / 2);

    this.scene = scene;

    this.setScrollFactor(0);
    this.setDepth(DEPTH.HUD);

    this.setVisible(false);
    scene.add.existing(this);
  }

  create() {
    this.createToggleIcon();
    this.createParty();
    this.createQuickSlot();
    this.createTime();
    this.createWeather();
    this.createXY();
    this.createInfo();
    this.createProfile();
    this.createMinimap();

    this.add([
      this.toggleIconContainer,
      this.partyList,
      this.xyText,
      this.infoList,
      this.profileContainer,
      this.minimap,
      this.timeContainer,
      this.weatherContainer,
    ]);

    this.tooltipManager = new HudTooltipManager(this.scene, this);
    this.registerTooltips();
    this.partyHoverTooltip = new PartyHoverTooltip(this.scene, this, this.partyList);

    this.scene.events.on(GameEvent.GAME_TIME_CHANGED, this.onGameTimeChanged, this);
    this.scene.events.on(GameEvent.WEATHER_CHANGED, this.onWeatherChanged, this);
    this.scene.events.on(GameEvent.PROFILE_CHANGED, this.onProfileChanged, this);
    this.scene.events.on(GameEvent.TRAINER_GAIN_REVEAL, this.onTrainerGainReveal, this);

    // 파티 슬롯은 UserManager.setParty()를 단일 진실 공급원으로 삼아 갱신한다.
    // (포획/화석/PC/가방 등 모든 파티 변경이 setParty()를 거치므로 갱신 누락이 없다.)
    this.unsubscribeParty = this.scene.getUser()?.onPartyChanged(this.onPartyChanged) ?? null;

    this.timerTickEvent = this.scene.time.addEvent({
      delay: 1000,
      loop: true,
      callback: this.refreshTimers,
    });

    this.once('destroy', () => {
      this.scene.events.off(GameEvent.GAME_TIME_CHANGED, this.onGameTimeChanged, this);
      this.scene.events.off(GameEvent.WEATHER_CHANGED, this.onWeatherChanged, this);
      this.scene.events.off(GameEvent.PROFILE_CHANGED, this.onProfileChanged, this);
      this.scene.events.off(GameEvent.TRAINER_GAIN_REVEAL, this.onTrainerGainReveal, this);
      this.scene.getAudio().stopEffectLoop(this.trainerExpLoop);
      this.trainerExpLoop = null;
      this.unsubscribeParty?.();
      this.unsubscribeParty = null;
      this.timerTickEvent?.remove(false);
      this.timerTickEvent = null;
      this.clearLocationBanner();
      this.tooltipManager?.destroy();
      this.partyHoverTooltip?.destroy();
    });

    this.updateTime(DayNightFilter.getCurrentTimeLabel());

    const initialWeather = this.scene.getWeatherState()?.weather;
    this.updateWeather(initialWeather);
    this.refreshTimers();
  }

  private onGameTimeChanged = (timeOfDay: string): void => {
    this.updateTime(timeOfDay);
    this.refreshTimers();
  };

  private onWeatherChanged = (state: { weather: string }): void => {
    this.updateWeather(state?.weather);
    this.refreshTimers();
  };

  private refreshTimers = (): void => {
    this.timeTimerText?.setText(formatRemaining(this.scene.getGameTimeRemainingMs()));
    this.weatherTimerText?.setText(formatRemaining(this.scene.getWeatherRemainingMs()));
  };

  private onPartyChanged = (): void => {
    this.partyList?.refresh();
  };

  private onProfileChanged = (payload?: ProfileChangedPayload): void => {
    const before = payload?.trainerBefore;
    if (before) this.trainerGainBefore ??= before;
    this.refreshProfile();
    if (before && !payload.deferTrainerAnimation) void this.playTrainerGain();
  };

  private onTrainerGainReveal = (): void => {
    void this.playTrainerGain();
  };

  private getTimeTooltipText(): string {
    const phase = this.scene.getGameTimeState()?.phase ?? DayNightFilter.getCurrentTimeLabel();
    const key = TIME_LABEL_KEY[phase] ?? TIME_LABEL_KEY.day;
    const moonPhase = this.scene.getMoonPhase();
    if (phase === 'night' && moonPhase !== null) {
      return `${i18next.t(key)} - ${i18next.t(`etc:moonPhase_${moonPhase}`)}`;
    }
    return i18next.t(key);
  }

  private getWeatherTooltipText(): string {
    const state = this.scene.getWeatherState();
    const weather = state?.weather;
    if (!weather) return i18next.t('etc:weather_sunny');

    const land = state?.mapId
      ? this.scene.getMapRegistry().get(state.mapId)?.area?.land
      : undefined;

    let label = weather;
    if (land === 'snow') {
      label = SNOW_LAND_WEATHER_LABEL[weather] ?? weather;
    } else if (land === 'desert' || land === 'sand') {
      label = SAND_LAND_WEATHER_LABEL[weather] ?? weather;
    }
    return i18next.t(`etc:weather_${label}`);
  }

  private registerTooltips(): void {
    const TOGGLE_TOOLTIP_KEYS = ['etc:tooltip_register', 'etc:tooltip_running', 'etc:tooltip_menu'];
    this.toggleIcons.forEach((icon, i) => {
      const key = TOGGLE_TOOLTIP_KEYS[i];
      if (key) {
        this.tooltipManager.register(icon, key);
      }
    });

    if (this.mapIcon) this.tooltipManager.register(this.mapIcon, 'etc:tooltip_map');

    if (this.timeFrame)
      this.tooltipManager.register(this.timeFrame, () => this.getTimeTooltipText());
    if (this.weatherFrame)
      this.tooltipManager.register(this.weatherFrame, () => this.getWeatherTooltipText());

    const locationRow = this.infoList?.getRow('location');
    if (locationRow) this.tooltipManager.register(locationRow.image, 'etc:tooltip_location');

    const moneyRow = this.infoList?.getRow('money');
    if (moneyRow) this.tooltipManager.register(moneyRow.image, 'etc:tooltip_money');

    if (this.profileExpBar)
      this.tooltipManager.register(this.profileExpBar, () => this.getTrainerExpTooltipText());
  }

  private getTrainerExpTooltipText(): string {
    const trainer = this.scene.getUser()?.getProfile()?.trainer;
    if (!trainer) return '';
    if (trainer.expMax <= 0) return i18next.t('trainer:expMax');
    return `${trainer.exp.toLocaleString()} / ${trainer.expMax.toLocaleString()}`;
  }

  private createToggleIcon() {
    this.toggleIconContainer = addContainer(this.scene, 0, 0);

    const {
      iconWidth,
      spacing,
      iconScale,
      iconY,
      guideOffsetX,
      guideKeycapY,
      guideTextY,
      guideScale,
      guideFontSize,
      rightPadding,
      y,
    } = TOGGLE_ICON_LAYOUT;

    const step = iconWidth + spacing;
    const n = TOGGLE_ICONS.length;

    const keybind = this.scene.getKeybind();

    for (let i = 0; i < n; i++) {
      const { texture, action } = TOGGLE_ICONS[i];
      const x = -(n - 1 - i) * step;

      const icon = addImage(this.scene, texture, undefined, x, iconY).setScale(iconScale);
      const guideIcon = addImage(
        this.scene,
        TEXTURE.KEYCAP,
        undefined,
        x + guideOffsetX,
        guideKeycapY,
      ).setScale(guideScale);
      const guideText = addText(
        this.scene,
        x + guideOffsetX,
        guideTextY,
        keybind.getLabel(action),
        guideFontSize,
        'bold',
        'center',
        TEXTSTYLE.WHITE,
        TEXTSHADOW.GRAY,
      );
      this.guideTextByAction.set(action, guideText);
      icon.setTint(0x7f7f7f);
      this.toggleIcons.push(icon);
      this.toggleIconGroups.push([icon, guideIcon, guideText]);
      this.toggleIconContainer.add([icon, guideIcon, guideText]);
    }

    const mapX = -n * step;
    this.mapIcon = addImage(this.scene, TEXTURE.ICON_MAP, undefined, mapX, iconY).setScale(
      iconScale,
    );
    const mapGuideIcon = addImage(
      this.scene,
      TEXTURE.KEYCAP,
      undefined,
      mapX + guideOffsetX,
      guideKeycapY,
    ).setScale(guideScale);
    const mapGuideText = addText(
      this.scene,
      mapX + guideOffsetX,
      guideTextY,
      keybind.getLabel(GameAction.MAP),
      guideFontSize,
      'bold',
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.guideTextByAction.set(GameAction.MAP, mapGuideText);
    this.mapIcon.setTint(0x7f7f7f);
    this.mapToggleGroup = [this.mapIcon, mapGuideIcon, mapGuideText];
    this.toggleIconContainer.add([this.mapIcon, mapGuideIcon, mapGuideText]);

    const { width } = this.scene.cameras.main;
    this.toggleIconContainer.setPosition(width / 2 - rightPadding, y);

    this.refreshMapToggleVisibility();
  }

  refreshGuideLabels(): void {
    const keybind = this.scene.getKeybind();
    for (const [action, text] of this.guideTextByAction) {
      text.setText(keybind.getLabel(action));
    }
  }

  private refreshMapToggleVisibility(): void {
    const map = this.scene.getUser()?.getProfile().lastLocation.map ?? '';
    const visible = map.startsWith('s') && !this.newbieMode;
    for (const obj of this.mapToggleGroup) obj?.setVisible(visible);
  }

  private createParty() {
    this.partyList = new PartyListContainer(this.scene);
    this.partyList.create({
      orientation: 'vertical',
      slotSize: 90,
      spacing: 10,
      iconScale: 1.4,
      showLevel: true,
      nineSlice: { left: 8, right: 8, top: 8, bottom: 8 },
      frameVisible: false,
      levelSize: 40,
      heldItemOffset: { x: 20, y: 20 },
      showPartyBonus: true,
      partyBonusOffsetX: +0,
      partyBonusOffsetY: -20,
      partyBonusSize: 25,
    });
    this.partyList.setPosition(+905, 0);
    this.partyList.refresh();
  }

  refreshParty(): void {
    this.partyList?.refresh();
  }

  private createQuickSlot() {}

  private createEnvBadge(
    offset: { readonly x: number; readonly y: number },
    texture: TEXTURE,
    iconScale: number,
  ): { container: GContainer; icon: GImage; frame: GImage; timer: GText } {
    const container = addContainer(
      this.scene,
      DEPTH.HUD,
      MINIMAP_X + offset.x,
      MINIMAP_Y + offset.y,
    );

    const bg = this.scene.add.graphics();
    bg.fillStyle(0x000000, ENV_BADGE.fillAlpha);
    bg.fillCircle(0, 0, HUD_CIRCLE_HOLE_RADIUS * ENV_BADGE.frameScale);

    const icon = addImage(this.scene, texture, undefined, 0, 0).setScale(iconScale);
    const frame = addImage(this.scene, TEXTURE.HUD_CIRCLE, undefined, 0, 0).setScale(
      ENV_BADGE.frameScale,
    );
    const timer = addText(
      this.scene,
      0,
      ENV_BADGE.timerOffsetY,
      '--:--',
      ENV_BADGE.timerFontSize,
      '100',
      'center',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.GRAY,
    ).setOrigin(0.5, 0.5);
    container.add([bg, icon, frame, timer]);

    return { container, icon, frame, timer };
  }

  private createTime() {
    const { container, icon, frame, timer } = this.createEnvBadge(
      ENV_BADGE.timeOffset,
      TEXTURE.ICON_DAY_1,
      ENV_BADGE.timeIconScale,
    );
    this.timeContainer = container;
    this.timeIcon = icon;
    this.timeFrame = frame;
    this.timeTimerText = timer;
  }

  private createWeather() {
    const { container, icon, frame, timer } = this.createEnvBadge(
      ENV_BADGE.weatherOffset,
      TEXTURE.ICON_SUNNY,
      ENV_BADGE.weatherIconScale,
    );
    this.weatherContainer = container;
    this.weatherIcon = icon;
    this.weatherFrame = frame;
    this.weatherTimerText = timer;
  }

  private createXY() {
    const user = this.scene.getUser()?.getProfile();
    const x = user?.lastLocation.x ?? 0;
    const y = user?.lastLocation.y ?? 0;

    this.xyText = addText(
      this.scene,
      -810,
      -188,
      `x:${x}, y:${y}`,
      40,
      '100',
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    ).setOrigin(0.5, 0.5);
  }

  private createMinimap() {
    this.minimap = new MinimapContainer(this.scene, MINIMAP_X, MINIMAP_Y);
  }

  setMinimapOtherPlayerProvider(provider: MinimapPointProvider): void {
    this.minimap?.setOtherPlayerProvider(provider);
  }

  setMinimapBlockingTileProvider(provider: MinimapPointProvider): void {
    this.minimap?.setBlockingTileProvider(provider);
  }

  private createInfo() {
    const user = this.scene.getUser()?.getProfile();
    const location = user?.lastLocation.map;
    const money = user?.money;

    this.infoList = new ImageTextListContainer(this.scene);
    this.infoList.create({
      windowTexture: TEXTURE.BLANK,
      windowWidth: 500,
      windowScale: 2,
      nineSlice: { left: 16, right: 16, top: 16, bottom: 16 },
      rows: [
        {
          key: 'location',
          texture: TEXTURE.ICON_LOCATION,
          text: i18next.t(`map:${location}`),
          scale: 1.2,
        },
        { key: 'money', texture: TEXTURE.ICON_MONEY, text: `${MONEY_SYMBOL} ${money}`, scale: 1.2 },
      ],
      gapBetweenImageAndText: 15,
      padding: 10,
      textFontSize: 40,
      rowGap: 3,
      imageSize: 45,
    });
    this.infoList.setPosition(-950, -160);
  }

  private createProfile() {
    const AVATAR_RADIUS = PROFILE_AVATAR_RADIUS;

    this.profileContainer = addContainer(this.scene, DEPTH.HUD, PROFILE_ORIGIN_X, PROFILE_ORIGIN_Y);

    const user = this.scene.getUser();
    const profile = user?.getProfile();
    const gender = profile?.gender ?? 'male';
    const equipped = user?.getEquippedCostumes();
    const parts = equipped?.length ? equippedCostumesToParts(equipped) : null;
    const defaults = getDefaultOverworldKeys(this.scene, gender);
    const skinKey = parts?.skin ? getSkinTextureKey(parts.skin) : defaults.skin;
    const hairKey = parts?.hair ? getHairTextureKey(gender, parts.hair) : defaults.hair;
    const outfitKey = parts?.outfit ? getOutfitTextureKey(gender, parts.outfit) : defaults.outfit;

    const bg = this.scene.add.graphics();
    bg.fillStyle(0x000000, 0.5);
    bg.fillCircle(0, 0, AVATAR_RADIUS);
    bg.lineStyle(4, 0x5aa7ff, 1);
    bg.strokeCircle(0, 0, AVATAR_RADIUS);
    this.profileAvatarBg = bg;

    const frameName = `${ANIMATION.PLAYER_OVERWORLD_SKIN}-0`;
    const makeAvatarSprite = (key: string): GSprite => {
      const sprite = this.scene.add.sprite(0, PROFILE_AVATAR_SPRITE_Y, key);
      sprite.setOrigin(0.5, 0.5);
      sprite.setScale(PROFILE_AVATAR_SPRITE_SCALE);
      if (this.scene.textures.exists(key) && this.scene.textures.get(key).has(frameName)) {
        sprite.setFrame(frameName);
      }
      return sprite;
    };

    this.profileSkin = makeAvatarSprite(skinKey);
    this.profileOutfit = makeAvatarSprite(outfitKey);
    this.profileHair = makeAvatarSprite(hairKey);

    this.profileAvatarContainer = addContainer(
      this.scene,
      DEPTH.HUD,
      PROFILE_AVATAR_X,
      PROFILE_AVATAR_Y,
    );
    this.profileAvatarContainer.add([
      this.profileAvatarBg,
      this.profileSkin,
      this.profileOutfit,
      this.profileHair,
    ]);

    this.profileNameText = addText(
      this.scene,
      PROFILE_NAME_X,
      PROFILE_NAME_Y,
      profile?.nickname ?? '',
      PROFILE_NAME_FONT_SIZE,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.NONE,
      TEXTSTROKE.GRAY,
    );

    this.profileLevelIcon = addImage(
      this.scene,
      TEXTURE.ICON_LV,
      undefined,
      PROFILE_LEVEL_X,
      PROFILE_LEVEL_Y,
    )
      .setOrigin(0, 0.5)
      .setScale(PROFILE_LV_ICON_SCALE);

    this.profileLevelText = addText(
      this.scene,
      PROFILE_LEVEL_X,
      PROFILE_LEVEL_Y,
      '',
      PROFILE_LEVEL_FONT_SIZE,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.NONE,
      TEXTSTROKE.GRAY,
    );

    this.profileRankText = addText(
      this.scene,
      PROFILE_EXP_BAR_LEFT_X + PROFILE_EXP_BAR_WIDTH,
      PROFILE_RANK_Y,
      '',
      PROFILE_RANK_FONT_SIZE,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.NONE,
      TEXTSTROKE.GRAY,
    );
    this.profileRankText.setOrigin(1, 0.5);

    this.profileExpBar = new ExpBarContainer(
      this.scene,
      PROFILE_EXP_BAR_LEFT_X + PROFILE_EXP_BAR_WIDTH / 2,
      PROFILE_EXP_BAR_Y,
      {
        width: PROFILE_EXP_BAR_WIDTH,
        height: PROFILE_EXP_BAR_HEIGHT,
      },
    );

    this.profileContainer.add([
      this.profileAvatarContainer,
      this.profileNameText,
      this.profileExpBar,
      this.profileLevelIcon,
      this.profileLevelText,
      this.profileRankText,
    ]);
    this.refreshTrainer();
  }

  private refreshTrainer(): void {
    if (this.trainerGainAnimating) return;
    const trainer = this.trainerGainBefore ?? this.scene.getUser()?.getProfile()?.trainer;
    if (!trainer) return;
    this.renderTrainer(trainer);
  }

  private renderTrainer(trainer: TrainerProgress): void {
    this.profileLevelText?.setText(`${trainer.level}`);
    this.layoutProfileLevel();
    this.profileRankText?.setText(trainerRankLabel(trainer.level));
    const atMax = trainer.expMax <= 0;
    this.profileExpBar?.setRatio(atMax ? 1 : trainer.exp / trainer.expMax, atMax);
  }

  async playTrainerGain(): Promise<void> {
    const before = this.trainerGainBefore;
    const after = this.scene.getUser()?.getProfile()?.trainer;
    if (!before || !after || this.trainerGainAnimating) return;
    this.trainerGainBefore = null;

    const gained =
      after.level > before.level || (after.level === before.level && after.exp > before.exp);
    if (!this.visible || !gained || before.expMax <= 0) {
      this.refreshTrainer();
      return;
    }

    this.trainerGainAnimating = true;
    this.renderTrainer(before);

    const audio = this.scene.getAudio();
    this.trainerExpLoop = audio.playEffectLoop(SFX.EXP_GAIN);
    try {
      await this.profileExpBar.animate({
        beforeLevel: before.level,
        beforeExp: 0,
        afterLevel: after.level,
        afterExp: after.exp,
        afterRatio: after.expMax <= 0 ? 1 : after.exp / after.expMax,
        totalDuration: TRAINER_GAIN_DURATION_MS,
        onLevelUp: async (newLevel) => {
          this.profileLevelText.setText(`${newLevel}`);
          this.layoutProfileLevel();
          await playLevelUpFlash(this.scene, this.profileLevelText, newLevel);
          if (isRankChanged(newLevel - 1, newLevel)) {
            await playRankChangeEffect(this.scene, this.profileRankText, {
              baseY: PROFILE_RANK_Y,
              applyLabel: () => this.profileRankText.setText(trainerRankLabel(newLevel)),
            });
          }
        },
      });
    } finally {
      audio.stopEffectLoop(this.trainerExpLoop);
      this.trainerExpLoop = null;
      this.trainerGainAnimating = false;
      this.trainerGainBefore = null;
      this.scene.tweens.killTweensOf([this.profileLevelText, this.profileRankText]);
      this.profileLevelText.setScale(1);
      this.profileRankText.setScale(1).setAlpha(1).setY(PROFILE_RANK_Y).setColor(TEXTCOLOR.WHITE);
      this.refreshTrainer();
    }
  }

  private layoutProfileLevel(): void {
    if (!this.profileLevelIcon || !this.profileLevelText) return;
    const iconWidth = this.profileLevelIcon.displayWidth;
    const totalWidth = iconWidth + PROFILE_LV_ICON_GAP + this.profileLevelText.width;
    const left = PROFILE_LEVEL_X - totalWidth / 2;
    this.profileLevelIcon.setX(left);
    this.profileLevelText.setX(left + iconWidth + PROFILE_LV_ICON_GAP);
  }

  refreshProfile(): void {
    const profile = this.scene.getUser()?.getProfile();
    if (!profile) return;
    this.profileNameText?.setText(profile.nickname ?? '');
    this.refreshTrainer();
  }

  show() {
    const zoom = this.scene.cameras.main.zoom;
    this.setScale(zoom > 0 ? 1 / zoom : 1);

    this.setVisible(true);
  }

  showLocationBanner(area: string, mapKey: string): void {
    this.clearLocationBanner();

    const textureKey = `location_${area}`;
    if (!this.scene.textures.exists(textureKey)) return;

    const { height } = this.scene.cameras.main;
    const halfH = height / 2;

    const img = addImage(this.scene, textureKey, undefined, +30, 0).setScale(6.5);
    const h = img.displayHeight;
    const offscreenY = -halfH - h / 2;
    const visibleY = -halfH + h / 2 + LOCATION_BANNER.topMargin;

    const label = addText(
      this.scene,
      -330,
      0,
      i18next.t(`map:${mapKey}`),
      LOCATION_BANNER.labelFontSize,
      '100',
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    const container = addContainer(this.scene, DEPTH.HUD, -560, offscreenY);
    container.add([img, label]);
    this.add(container);
    this.locationBanner = container;

    this.locationBannerTween = this.scene.tweens.add({
      targets: container,
      y: visibleY,
      duration: LOCATION_BANNER.slideInMs,
      // ease: EASE.SINE_EASEOUT,
      ease: EASE.LINEAR,
      yoyo: true,
      hold: LOCATION_BANNER.holdMs,
      onComplete: () => {
        if (this.locationBanner === container) this.clearLocationBanner();
      },
    });
  }

  private clearLocationBanner(): void {
    if (this.locationBannerTween) {
      this.locationBannerTween.stop();
      this.locationBannerTween = null;
    }
    if (this.locationBanner) {
      this.locationBanner.destroy();
      this.locationBanner = null;
    }
  }

  hide() {
    this.setVisible(false);
  }

  setNewbieMode(enabled: boolean): void {
    this.newbieMode = enabled;
    const registerIdx = TOGGLE_ICONS.findIndex((c) => c.texture === TEXTURE.ICON_REGISTER);
    this.toggleIconGroups.forEach((group, i) => {
      const visible = !enabled || i !== registerIdx;
      for (const obj of group) {
        obj.setVisible(visible);
      }
    });
    this.partyList?.setVisible(!enabled);
    this.refreshMapToggleVisibility();
  }

  updateMapToggleIcon(onoff: boolean): void {
    if (!this.mapIcon) return;
    if (onoff) {
      this.mapIcon.clearTint();
    } else {
      this.mapIcon.setTint(0x7f7f7f);
    }
  }

  updateToggleIcon(texture: TEXTURE, onoff: boolean) {
    const index = this.toggleIcons.findIndex((icon) => icon.texture.key === texture);
    if (index > -1) {
      if (onoff) {
        this.toggleIcons[index].clearTint();
      } else {
        this.toggleIcons[index].setTint(0x7f7f7f);
      }
    }
  }

  refreshInfo(mapKey: string, tileX: number, tileY: number, money: number): void {
    const loc = this.infoList.getRow('location');
    if (loc) loc.text.setText(mapKey ? i18next.t(`map:${mapKey}`) : '');

    if (this.xyText) this.xyText.setText(`x:${tileX}, y:${tileY}`);

    const moneyRow = this.infoList.getRow('money');
    if (moneyRow) moneyRow.text.setText(`${MONEY_SYMBOL} ${money}`);

    this.minimap?.refresh(mapKey, tileX, tileY);

    this.refreshMapToggleVisibility();
  }

  updateTime(timeOfDay?: string): void {
    if (!this.timeIcon) return;
    if (!timeOfDay) return;
    const moonPhase = this.scene.getMoonPhase();
    if (timeOfDay === 'night' && moonPhase !== null) {
      this.timeIcon.setTexture(MOON_PHASE_ICONS[moonPhase]).setScale(ENV_BADGE.moonIconScale);
      return;
    }
    const texture = TIME_ICON_MAP[timeOfDay] ?? TEXTURE.ICON_DAY_1;
    this.timeIcon.setTexture(texture).setScale(ENV_BADGE.timeIconScale);
  }

  updateWeather(weather?: string): void {
    if (!this.weatherIcon) return;

    const mapId = this.scene.getWeatherState()?.mapId;
    const land = mapId ? this.scene.getMapRegistry().get(mapId)?.area?.land : undefined;

    let texture: TEXTURE = TEXTURE.ICON_SUNNY;
    let tint: number | null = null;

    if (weather) {
      if (land === 'snow') {
        texture =
          SNOW_LAND_WEATHER_OVERRIDES[weather] ?? WEATHER_ICON_MAP[weather] ?? TEXTURE.ICON_SUNNY;
        if (weather === 'foggy') tint = FOGGY_TINT_BY_LAND.snow;
      } else if (land === 'desert' || land === 'sand') {
        texture =
          SAND_LAND_WEATHER_OVERRIDES[weather] ?? WEATHER_ICON_MAP[weather] ?? TEXTURE.ICON_SUNNY;
        if (weather === 'foggy') tint = FOGGY_TINT_BY_LAND.sand;
      } else {
        texture = WEATHER_ICON_MAP[weather] ?? TEXTURE.ICON_SUNNY;
      }
    }

    this.weatherIcon.setTexture(texture);
    if (tint !== null) {
      this.weatherIcon.setTint(tint);
    } else {
      this.weatherIcon.clearTint();
    }
  }
}
