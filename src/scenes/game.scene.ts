import type { Socket } from 'socket.io-client';
import {
  ApiLoadingIndicatorUi,
  ApiManager,
  AudioManager,
  IGamePhase,
  InputManager,
  KeybindManager,
  OptionManager,
  SocketReconnectingUi,
} from '@poposafari/core';
import { MapRegistry } from '@poposafari/core/map.registry';
import { MasterData } from '@poposafari/core/master.data.ts';
import {
  CostumeTextures,
  equipCostumeRequests,
  genderToBody,
} from '@poposafari/feats/costume/costume-textures';
import { UserManager } from '@poposafari/core/user.manager';
import {
  LoadingPhase,
  LoginPhase,
  RegisterPhase,
  MessageUi,
  NoticeMessageUi,
  PocketTalkMessageUi,
  TalkMessageUi,
} from '@poposafari/feats';
import { QuestionMessageUi } from '@poposafari/feats/message/question-message.ui';
import { CooldownMessageUi } from '@poposafari/feats/message/cooldown-message.ui';
import type { InitPosConfig } from '@poposafari/feats/overworld/maps/door';
import type { RoomUserState } from '@poposafari/feats/overworld/overworld-socket.types';
import { CountdownPhase } from '@poposafari/feats/countdown';
import { MapBuilder, OverworldEntryPhase, OverworldPhase } from '@poposafari/feats/overworld';
import { DIRECTION } from '@poposafari/feats/overworld/overworld.constants';
import { BaseScene } from '@poposafari/scenes';
import { DEPTH, GetMeRes, TEXTURE, TrainerProgress } from '@poposafari/types';
import { debugLog } from '@poposafari/utils/debug';
import { VITE_API_BASE_URL } from '@poposafari/env';
import { FadeToBlackPipeline } from '@poposafari/utils/fade-to-black.pipeline';
import DayNightFilter from '@poposafari/utils/day-night-filter';
import CaveFilter from '@poposafari/utils/cave-filter';
import HazeDistortionFilter from '@poposafari/utils/haze-distortion-filter';
import WipeRightToLeftShader from '@poposafari/utils/wipe-rl-shader';

export enum GameEvent {
  LANGUAGE_CHANGED = 'LANGUAGE_CHANGED',
  WINDOW_CHANGED = 'WINDOW_CHANGED',
  KEYBIND_CHANGED = 'KEYBIND_CHANGED',
  GAME_TIME_CHANGED = 'GAME_TIME_CHANGED',
  WEATHER_CHANGED = 'WEATHER_CHANGED',
  WEATHER_EFFECT_CHANGED = 'WEATHER_EFFECT_CHANGED',
  PROFILE_CHANGED = 'PROFILE_CHANGED',
  TRAINER_GAIN_REVEAL = 'TRAINER_GAIN_REVEAL',
  SAFARI_TICKET_CHANGED = 'SAFARI_TICKET_CHANGED',
  EQUIP_CHANGED = 'EQUIP_CHANGED',
}

export interface ProfileChangedPayload {
  trainerBefore?: TrainerProgress;
  deferTrainerAnimation?: boolean;
}

export interface SafariWildInfo {
  uid: string;
  pokedexId: string;
  level: number;
  gender: number;
  isShiny: boolean;
  nature: string;
  ability: string;
  caught: number;
  feed: string | null;
  mud: boolean;
  balm: boolean;
  turn: number;
  /** 클라이언트에서 최초 스폰 시 결정된 좌표. 재진입 시 그대로 재사용. */
  x?: number;
  y?: number;
  /** 마지막으로 실제 이동에 성공한 방향. 재진입 시 초기 애니메이션 방향 복원에 사용. */
  lastDirection?: DIRECTION;
  /** 클라이언트에서 최초 스폰 시 결정된 타일 타입. 재진입 시 동일 타입 유지에 사용. */
  spawnTile?: 'land' | 'water';
  expiresAt?: number;
}

export interface SafariItemInfo {
  uid: string;
  itemId: string;
  picked: boolean;
  /** 클라이언트에서 최초 스폰 시 결정된 좌표. 재진입 시 그대로 재사용. */
  x?: number;
  y?: number;
}

export interface SafariMapInfo {
  wilds: SafariWildInfo[];
  items: SafariItemInfo[];
  entry: { x: number; y: number } | null;
}

export class GameScene extends BaseScene {
  private inputManager!: InputManager;
  private api!: ApiManager;
  private audio!: AudioManager;
  private option!: OptionManager;
  private keybind!: KeybindManager;
  private masterData!: MasterData;
  private costumeTextures!: CostumeTextures;
  private user: UserManager | null = null;
  private mapRegistry!: MapRegistry;
  private mapBuilder!: MapBuilder;

  private phaseStack: IGamePhase[] = [];

  private safariInfo: Map<string, SafariMapInfo> = new Map();

  private talkUi!: TalkMessageUi;
  private pocketTalkUi!: PocketTalkMessageUi;
  private noticeUi!: NoticeMessageUi;
  private questionUi!: QuestionMessageUi;
  private cooldownUi!: CooldownMessageUi;
  private apiLoadingIndicator!: ApiLoadingIndicatorUi;
  private reconnectingUi!: SocketReconnectingUi;
  private reconnecting = false;
  private reconnectTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private pendingOverworldRebuild = false;
  private static readonly RECONNECT_TIMEOUT_MS = 60 * 1000;

  private fadeInOnNextOverworldEnter = false;
  private pendingScreenFadeIn = false;
  private pendingSafariEntryBallGrant = 0;
  private mapTransitionInProgress = false;
  private mapTransitionCover: Phaser.GameObjects.Image | null = null;

  private socket: Socket | null = null;

  private static readonly IDLE_TIMEOUT_MS = 30 * 60 * 1000;
  private static readonly IDLE_CHECK_INTERVAL_MS = 10 * 1000;
  private lastActivityTime = Date.now();
  private idleCheckIntervalId: ReturnType<typeof setInterval> | null = null;

  private pendingRoomState: RoomUserState[] | null = null;

  private currentSocketUserId: string | null = null;

  private gameTimeState: { phase: string; startedAt: number; duration: number } | null = null;
  private moonPhase: number | null = null;
  private weatherState: {
    mapId: string;
    weather: string;
    startedAt: number;
    duration: number;
  } | null = null;

  private onSocketKicked = async (payload?: {
    reason?: string;
    message?: string;
  }): Promise<void> => {
    if (!this.socket) return;
    const maintenance = payload?.reason === 'MAINTENANCE';
    this.resetSessionState();

    if (!maintenance) {
      try {
        await this.getApi().invalidateSession();
      } catch {}
    }

    this.switchPhase(
      new LoginPhase(this, {
        initialErrorKey: maintenance ? 'error:MAINTENANCE' : 'error:KICKED',
      }),
    );
  };

  private handleSessionInvalid = (): void => {
    if (!this.user) return;

    const top = this.getCurrentPhase();
    if (top instanceof LoginPhase) return;

    this.resetSessionState();
    this.switchPhase(new LoginPhase(this, { initialErrorKey: 'error:SESSION_EXPIRED' }));
  };

  private handleMaintenance = (): void => {
    const top = this.getCurrentPhase();

    if (top instanceof LoginPhase || top instanceof RegisterPhase) return;

    this.resetSessionState();
    this.switchPhase(new LoginPhase(this, { initialErrorKey: 'error:MAINTENANCE' }));
  };

  private onSocketDisconnect = (reason: string): void => {
    console.warn('[Socket] disconnected', { reason, ts: new Date().toISOString() });
  };
  private onSocketConnect = (): void => {
    console.warn('[Socket] connected', { ts: new Date().toISOString() });
  };
  private onSocketConnectError = (err: Error): void => {
    console.warn('[Socket] connect_error', { message: err?.message, ts: new Date().toISOString() });
  };

  private onSocketReconnectAttempt = (): void => {
    if (!this.currentSocketUserId) return;
    if (this.reconnecting) return;
    this.reconnecting = true;
    this.reconnectingUi.show();
    this.startReconnectTimeout();
  };
  private onSocketReconnect = (): void => {
    if (!this.reconnecting) return;
    this.reconnecting = false;
    this.clearReconnectTimeout();
    this.reconnectingUi.hide();

    if (this.getCurrentPhase() instanceof OverworldPhase) {
      this.switchPhase(new OverworldEntryPhase(this));
    } else {
      this.pendingOverworldRebuild = true;
    }
  };
  private onSocketReconnectFailed = (): void => {
    if (!this.reconnecting) return;
    this.reconnecting = false;
    this.clearReconnectTimeout();
    this.reconnectingUi.hide();
    this.resetSessionState();
    this.switchPhase(new LoginPhase(this, { initialErrorKey: 'error:SESSION_EXPIRED' }));
  };

  private startReconnectTimeout(): void {
    this.clearReconnectTimeout();
    this.reconnectTimeoutId = setTimeout(() => {
      this.handleReconnectTimeout();
    }, GameScene.RECONNECT_TIMEOUT_MS);
  }

  private clearReconnectTimeout(): void {
    if (this.reconnectTimeoutId !== null) {
      clearTimeout(this.reconnectTimeoutId);
      this.reconnectTimeoutId = null;
    }
  }

  private handleReconnectTimeout = (): void => {
    if (!this.reconnecting) return;
    this.reconnecting = false;
    this.reconnectTimeoutId = null;
    this.reconnectingUi.hide();
    this.resetSessionState();
    this.switchPhase(new LoginPhase(this, { initialErrorKey: 'error:SESSION_EXPIRED' }));
  };

  private dayNightTween: Phaser.Tweens.Tween | null = null;
  private onGameTimeChanged = (payload: {
    timeOfDay?: string;
    startedAt?: number;
    duration?: number;
    moonPhase?: number;
  }): void => {
    if (!payload?.timeOfDay) return;
    if (typeof payload.moonPhase === 'number') {
      this.moonPhase = payload.moonPhase;
    }
    if (typeof payload.startedAt === 'number' && typeof payload.duration === 'number') {
      this.gameTimeState = {
        phase: payload.timeOfDay,
        startedAt: payload.startedAt,
        duration: payload.duration,
      };
    }
    const target = DayNightFilter.timeOfDayToValue(payload.timeOfDay);
    if (this.dayNightTween) {
      this.dayNightTween.destroy();
      this.dayNightTween = null;
    }
    const obj = { value: DayNightFilter.getTimeOfDay() };
    this.dayNightTween = this.tweens.add({
      targets: obj,
      value: target,
      duration: 2000,
      ease: 'Linear',
      onUpdate: () => {
        DayNightFilter.setTimeOfDay(obj.value);
      },
      onComplete: () => {
        DayNightFilter.setTimeOfDay(target);
        this.dayNightTween = null;
        this.events.emit(GameEvent.GAME_TIME_CHANGED, payload.timeOfDay);
      },
    });
  };

  setGameTimeState(state: { phase: string; startedAt: number; duration: number } | null): void {
    this.gameTimeState = state;
  }

  getGameTimeState(): { phase: string; startedAt: number; duration: number } | null {
    return this.gameTimeState;
  }

  setMoonPhase(phase: number | null): void {
    this.moonPhase = phase;
  }

  getMoonPhase(): number | null {
    return this.moonPhase;
  }

  getGameTimeRemainingMs(): number | null {
    if (!this.gameTimeState) return null;
    return Math.max(0, this.gameTimeState.startedAt + this.gameTimeState.duration - Date.now());
  }

  private onWeatherChanged = (payload: {
    mapId?: string;
    weather?: string;
    startedAt?: number;
    duration?: number;
  }): void => {
    if (
      !payload?.mapId ||
      !payload?.weather ||
      typeof payload.startedAt !== 'number' ||
      typeof payload.duration !== 'number'
    ) {
      return;
    }
    this.weatherState = {
      mapId: payload.mapId,
      weather: payload.weather,
      startedAt: payload.startedAt,
      duration: payload.duration,
    };
    this.events.emit(GameEvent.WEATHER_CHANGED, this.weatherState);
  };

  setWeatherState(
    state: { mapId: string; weather: string; startedAt: number; duration: number } | null,
  ): void {
    this.weatherState = state;
  }

  getWeatherState(): {
    mapId: string;
    weather: string;
    startedAt: number;
    duration: number;
  } | null {
    return this.weatherState;
  }

  getWeatherRemainingMs(): number | null {
    if (!this.weatherState) return null;
    return Math.max(0, this.weatherState.startedAt + this.weatherState.duration - Date.now());
  }

  constructor() {
    super('GameScene');
  }

  preload() {
    this.loadImage(TEXTURE.BG_0, 'ui/bgs', 'bg_0');
    this.loadImage(TEXTURE.BG_BLACK, 'ui/bgs', 'bg_black');
    this.loadImage(TEXTURE.LOGO_0, 'ui', 'logo_0');
    this.loadImage(TEXTURE.WINDOW_0, 'ui/windows', 'window_0');
    this.loadImage(TEXTURE.CURSOR_WHITE, 'ui', 'cursor_w');
    this.loadImage('poke-ball', 'ui/items', 'poke-ball');
    this.loadImage('safari-ball', 'ui/items', 'safari-ball');
  }

  create() {
    this.audio = new AudioManager(this);
    this.option = new OptionManager(this.audio);
    this.keybind = new KeybindManager();
    this.inputManager = new InputManager(
      this,
      () => this.markActivity(),
      (code) => this.keybind.resolveAction(code),
    );

    this.input.on('pointerdown', () => this.markActivity());
    this.api = new ApiManager(VITE_API_BASE_URL ?? 'http://localhost:9000/api');
    this.api.setOnSessionInvalid(() => this.handleSessionInvalid());
    this.api.setOnMaintenance(() => this.handleMaintenance());

    this.apiLoadingIndicator = new ApiLoadingIndicatorUi(this);
    this.api.setOnRequestStart(() => this.apiLoadingIndicator.start());
    this.api.setOnRequestEnd(() => this.apiLoadingIndicator.end());
    this.reconnectingUi = new SocketReconnectingUi(this);
    this.mapRegistry = new MapRegistry();
    this.mapBuilder = new MapBuilder(this, this.mapRegistry);
    this.masterData = new MasterData();
    this.costumeTextures = new CostumeTextures(this);

    this.talkUi = new TalkMessageUi(this);
    this.pocketTalkUi = new PocketTalkMessageUi(this);
    this.noticeUi = new NoticeMessageUi(this);
    this.questionUi = new QuestionMessageUi(this);
    this.cooldownUi = new CooldownMessageUi(this);

    const messageUis = [
      this.talkUi,
      this.pocketTalkUi,
      this.noticeUi,
      this.questionUi,
      this.cooldownUi,
    ];

    this.events.on(GameEvent.LANGUAGE_CHANGED, () => {
      this.phaseStack.forEach((phase) => {
        if (phase.onRefreshLanguage) phase.onRefreshLanguage();
      });
      messageUis.forEach((ui) => ui.onRefreshLanguage());
    });
    this.events.on(GameEvent.WINDOW_CHANGED, () => {
      this.phaseStack.forEach((phase) => {
        if (phase.onRefreshWindow) phase.onRefreshWindow();
      });
    });
    this.events.on(GameEvent.KEYBIND_CHANGED, () => {
      this.phaseStack.forEach((phase) => {
        if (phase.onRefreshKeybind) phase.onRefreshKeybind();
      });
      messageUis.forEach((ui) => ui.onRefreshKeybind());
    });

    const renderer = this.sys.renderer as Phaser.Renderer.WebGL.WebGLRenderer;
    if (renderer?.pipelines?.addPostPipeline) {
      renderer.pipelines.addPostPipeline(FadeToBlackPipeline.KEY, FadeToBlackPipeline);
      this.cameras.main.setPostPipeline(FadeToBlackPipeline.KEY);
      renderer.pipelines.addPostPipeline(DayNightFilter.KEY, DayNightFilter);
      renderer.pipelines.addPostPipeline(CaveFilter.KEY, CaveFilter);
      renderer.pipelines.addPostPipeline(HazeDistortionFilter.KEY, HazeDistortionFilter);
      renderer.pipelines.addPostPipeline(WipeRightToLeftShader.KEY, WipeRightToLeftShader);
    }

    this.switchPhase(new LoadingPhase(this));
  }

  update(_time: number, delta: number) {
    this.inputManager.update();
    const top = this.getCurrentPhase();
    top?.update?.(_time, delta);

    for (let i = 0; i < this.phaseStack.length - 1; i++) {
      this.phaseStack[i].tickBackground?.(_time, delta);
    }
  }

  createUserManager(data: GetMeRes) {
    this.user = new UserManager();
    this.user.init(data);
    this.costumeTextures.preload(
      equipCostumeRequests(data.equip, genderToBody(data.profile.gender), (id) =>
        this.masterData.getCostumeMaster(id),
      ),
    );
  }

  getInputManager() {
    return this.inputManager;
  }

  getApi() {
    return this.api;
  }

  getAudio() {
    return this.audio;
  }

  getUser(): UserManager | null {
    return this.user;
  }

  clearUser() {
    this.user = null;
  }

  resetSessionState(): void {
    this.reconnecting = false;
    this.clearReconnectTimeout();
    this.pendingOverworldRebuild = false;
    this.reconnectingUi?.hide();
    if (this.socket) {
      this.socket.disconnect();
    }
    this.setSocket(null);
    this.clearUser();
    this.clearSafariInfo();
    this.clearPendingRoomState();
    this.setCurrentSocketUserId(null);
    this.setGameTimeState(null);
    this.setMoonPhase(null);
    this.setWeatherState(null);
    this.clearMapTransitionCover();

    this.audio.stopBackground();

    this.talkUi.hide();
    this.pocketTalkUi.hide();
    this.noticeUi.hide();
    this.questionUi.hide();
    this.cooldownUi.hide();
  }

  getOption(): OptionManager {
    return this.option;
  }

  getKeybind(): KeybindManager {
    return this.keybind;
  }

  getMasterData(): MasterData {
    return this.masterData;
  }

  getCostumeTextures(): CostumeTextures {
    return this.costumeTextures;
  }

  getMapRegistry(): MapRegistry {
    return this.mapRegistry;
  }

  getMapBuilder(): MapBuilder {
    return this.mapBuilder;
  }

  getSafariInfo(): Map<string, SafariMapInfo> {
    return this.safariInfo;
  }

  setSafariInfo(data: Record<string, SafariMapInfo>): void {
    this.safariInfo = new Map(Object.entries(data));
  }

  mergeSafariInfo(data: Record<string, SafariMapInfo>): void {
    for (const [key, value] of Object.entries(data)) {
      this.safariInfo.set(key, value);
    }
  }

  clearSafariInfo(): void {
    this.safariInfo.clear();
  }

  updateSafariWildPos(
    mapId: string,
    uid: string,
    x: number,
    y: number,
    lastDirection: DIRECTION,
  ): void {
    const info = this.safariInfo.get(mapId);
    if (!info) return;
    const w = info.wilds.find((it) => it.uid === uid);
    if (!w) return;
    w.x = x;
    w.y = y;
    w.lastDirection = lastDirection;
  }

  getSocket(): Socket | null {
    return this.socket;
  }

  setSocket(socket: Socket | null): void {
    if (this.socket) {
      this.socket.off('kicked', this.onSocketKicked);
      this.socket.off('disconnect', this.onSocketDisconnect);
      this.socket.off('connect', this.onSocketConnect);
      this.socket.off('connect_error', this.onSocketConnectError);
      this.socket.off('game_time_changed', this.onGameTimeChanged);
      this.socket.off('weather_changed', this.onWeatherChanged);
      this.socket.io.off('reconnect_attempt', this.onSocketReconnectAttempt);
      this.socket.io.off('reconnect', this.onSocketReconnect);
      this.socket.io.off('reconnect_failed', this.onSocketReconnectFailed);
    }
    this.socket = socket;
    if (this.socket) {
      this.socket.on('kicked', this.onSocketKicked);
      this.socket.on('disconnect', this.onSocketDisconnect);
      this.socket.on('connect', this.onSocketConnect);
      this.socket.on('connect_error', this.onSocketConnectError);
      this.socket.on('game_time_changed', this.onGameTimeChanged);
      this.socket.on('weather_changed', this.onWeatherChanged);
      this.socket.io.on('reconnect_attempt', this.onSocketReconnectAttempt);
      this.socket.io.on('reconnect', this.onSocketReconnect);
      this.socket.io.on('reconnect_failed', this.onSocketReconnectFailed);
      this.startIdleCheck();
    } else {
      this.stopIdleCheck();
    }
  }

  markActivity(): void {
    this.lastActivityTime = Date.now();
  }

  private startIdleCheck(): void {
    this.stopIdleCheck();
    this.markActivity();
    this.idleCheckIntervalId = setInterval(() => {
      this.checkIdle();
    }, GameScene.IDLE_CHECK_INTERVAL_MS);
  }

  private stopIdleCheck(): void {
    if (this.idleCheckIntervalId !== null) {
      clearInterval(this.idleCheckIntervalId);
      this.idleCheckIntervalId = null;
    }
  }

  private checkIdle(): void {
    if (Date.now() - this.lastActivityTime < GameScene.IDLE_TIMEOUT_MS) return;
    const top = this.getCurrentPhase();
    if (top instanceof CountdownPhase) return;
    this.pushPhase(new CountdownPhase(this));
  }

  setPendingRoomState(users: RoomUserState[]): void {
    this.pendingRoomState = users;
  }

  getPendingRoomState(): RoomUserState[] | null {
    return this.pendingRoomState;
  }

  clearPendingRoomState(): void {
    this.pendingRoomState = null;
  }

  setCurrentSocketUserId(userId: string | null): void {
    this.currentSocketUserId = userId;
  }

  getCurrentSocketUserId(): string | null {
    return this.currentSocketUserId;
  }

  getMessage(type: 'talk'): TalkMessageUi;
  getMessage(type: 'pocketTalk'): PocketTalkMessageUi;
  getMessage(type: 'notice'): NoticeMessageUi;
  getMessage(type: 'question'): QuestionMessageUi;
  getMessage(type: 'cooldown'): CooldownMessageUi;
  getMessage(
    type: 'talk' | 'pocketTalk' | 'notice' | 'question' | 'cooldown',
  ): MessageUi | CooldownMessageUi {
    if (type === 'talk') return this.talkUi;
    else if (type === 'pocketTalk') return this.pocketTalkUi;
    else if (type === 'notice') return this.noticeUi;
    else if (type === 'cooldown') return this.cooldownUi;
    else return this.questionUi;
  }

  switchPhase(newPhase: IGamePhase) {
    while (this.phaseStack.length > 0) {
      const top = this.phaseStack.pop();
      if (top) top.exit();
    }

    if (newPhase instanceof OverworldEntryPhase || newPhase instanceof OverworldPhase) {
      this.pendingOverworldRebuild = false;
    }
    this.phaseStack = [newPhase];
    this.logPhaseStack('switchPhase', newPhase);
    newPhase.enter();
  }

  pushPhase(newPhase: IGamePhase) {
    const current = this.getCurrentPhase();
    if (current && current.onPause) {
      current.onPause();
    }

    this.phaseStack.push(newPhase);
    this.logPhaseStack('pushPhase', newPhase);
    newPhase.enter();
  }

  popPhase() {
    this.logPhaseStack('popPhase (before)');
    if (this.phaseStack.length < 1) {
      debugLog('[PhaseStack] popPhase early return (length <= 1)');
      return;
    }

    const top = this.phaseStack.pop();
    if (top) {
      top.exit();
    }
    const current = this.getCurrentPhase();

    if (this.pendingOverworldRebuild && current instanceof OverworldPhase) {
      this.logPhaseStack('popPhase (after)');
      this.switchPhase(new OverworldEntryPhase(this));
      return;
    }

    if (current && current.onResume) {
      current.onResume();
    }
    this.logPhaseStack('popPhase (after)');
  }

  private logPhaseStack(tag: string, added?: IGamePhase): void {
    const names = this.phaseStack.map((p) => (p as any).constructor?.name ?? '?');
    const msg = added ? `${tag} + ${(added as any).constructor?.name}` : tag;
    debugLog(`[PhaseStack] ${msg} | length=${this.phaseStack.length} | [${names.join(', ')}]`);
  }

  getCurrentPhase(): IGamePhase | undefined {
    return this.phaseStack.length > 0 ? this.phaseStack[this.phaseStack.length - 1] : undefined;
  }

  hasPhaseOfType<T extends IGamePhase>(ctor: new (...args: any[]) => T): boolean {
    for (const phase of this.phaseStack) {
      if (phase instanceof ctor) return true;
    }
    return false;
  }

  emitEvent(event: GameEvent) {
    switch (event) {
      case GameEvent.LANGUAGE_CHANGED:
      case GameEvent.WINDOW_CHANGED:
      case GameEvent.KEYBIND_CHANGED:
      case GameEvent.WEATHER_EFFECT_CHANGED:
        this.events.emit(event);
        break;
    }
  }

  getFadeToBlackPipeline(): FadeToBlackPipeline | null {
    const cam = this.cameras.main as Phaser.Cameras.Scene2D.Camera & { postPipelines?: unknown[] };
    const list = cam?.postPipelines;
    if (!Array.isArray(list)) return null;
    return (list.find((p) => p instanceof FadeToBlackPipeline) as FadeToBlackPipeline) ?? null;
  }

  consumeFadeInOnOverworldEnter(): boolean {
    const v = this.fadeInOnNextOverworldEnter;
    this.fadeInOnNextOverworldEnter = false;
    return v;
  }

  setPendingScreenFadeIn(): void {
    this.pendingScreenFadeIn = true;
  }

  consumePendingScreenFadeIn(): boolean {
    const v = this.pendingScreenFadeIn;
    this.pendingScreenFadeIn = false;
    return v;
  }

  setPendingSafariEntryBallGrant(quantity: number): void {
    this.pendingSafariEntryBallGrant = quantity;
  }

  consumePendingSafariEntryBallGrant(): number {
    const v = this.pendingSafariEntryBallGrant;
    this.pendingSafariEntryBallGrant = 0;
    return v;
  }

  async startMapTransitionWithFade(
    initPosOrFactory: InitPosConfig | (() => Promise<InitPosConfig | null>),
    fadeMs = 300,
  ): Promise<boolean> {
    if (this.mapTransitionInProgress) return false;
    this.mapTransitionInProgress = true;
    this.inputManager.setBlocked(true);

    const pipeline = this.getFadeToBlackPipeline();
    if (pipeline) {
      pipeline.setProgress(0);
      await new Promise<void>((resolve) => {
        this.tweens.add({
          targets: pipeline,
          progress: 1,
          duration: fadeMs,
          ease: 'Linear',
          onComplete: () => resolve(),
        });
      });
    }

    let cfg: InitPosConfig | null;
    if (typeof initPosOrFactory === 'function') {
      const cover = pipeline ? this.coverFadedScreen(pipeline) : null;
      try {
        cfg = await initPosOrFactory();
      } catch {
        cfg = null;
      }
      if (cover && cover === this.mapTransitionCover) {
        pipeline?.setProgress(1);
        this.clearMapTransitionCover();
      }
    } else {
      cfg = initPosOrFactory;
    }

    if (!cfg) {
      if (pipeline) {
        await new Promise<void>((resolve) => {
          this.tweens.add({
            targets: pipeline,
            progress: 0,
            duration: fadeMs,
            ease: 'Linear',
            onComplete: () => resolve(),
          });
        });
      }
      this.mapTransitionInProgress = false;
      this.inputManager.setBlocked(false);
      return false;
    }

    this.fadeInOnNextOverworldEnter = true;
    this.requestMapTransition(cfg);
    return true;
  }

  private coverFadedScreen(pipeline: FadeToBlackPipeline): Phaser.GameObjects.Image {
    const { width, height } = this.cameras.main;
    const cover = this.add
      .image(width / 2, height / 2, TEXTURE.BG_BLACK)
      .setDisplaySize(width, height)
      .setScrollFactor(0)
      .setDepth(DEPTH.API - 0.5);
    this.mapTransitionCover = cover;
    pipeline.setProgress(0);
    return cover;
  }

  private clearMapTransitionCover(): void {
    this.mapTransitionCover?.destroy();
    this.mapTransitionCover = null;
  }

  requestMapTransition(initPosConfig: InitPosConfig): void {
    const user = this.getUser();
    if (!user) {
      this.mapTransitionInProgress = false;
      this.inputManager.setBlocked(false);
      return;
    }
    user.getProfile().lastLocation = {
      map: initPosConfig.location,
      x: initPosConfig.x,
      y: initPosConfig.y,
    };
    this.mapTransitionInProgress = false;
    this.inputManager.setBlocked(false);
    this.switchPhase(new OverworldEntryPhase(this, initPosConfig));
  }
}
