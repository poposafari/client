import { io } from 'socket.io-client';
import { IGamePhase } from '@poposafari/core';
import { GameEvent, GameScene } from '@poposafari/scenes';
import { ErrorCode } from '@poposafari/types';
import type { InitPosConfig } from './maps/door';
import type {
  ChangeMapOkPayload,
  InitOkPayload,
  RoomUserState,
  SafariSnapshotPayload,
  WildDespawnPayload,
  WildSpawnPayload,
} from './overworld-socket.types';
import { VITE_SOCKET_SERVER_URL } from '@poposafari/env';
import { LoginPhase } from '../login';
import { OverworldPhase } from './overworld.phase';
import { OverworldEntryUi } from './overworld-entry.ui';
import DayNightFilter from '@poposafari/utils/day-night-filter';

const SOCKET_SERVER_URL =
  VITE_SOCKET_SERVER_URL ??
  (typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:9000`
    : 'http://localhost:9000');

const AUTH_ERROR_MESSAGES = ['Missing connection token', 'Invalid or expired connection token'];

const RECONNECTION_ATTEMPTS = Infinity;

type BufferedWildEvent =
  | { kind: 'spawn'; payload: WildSpawnPayload }
  | { kind: 'despawn'; payload: WildDespawnPayload };

type EntryErrorPayload = { message?: string; code?: string };

export class OverworldEntryPhase implements IGamePhase {
  private ui: OverworldEntryUi | null = null;
  private offFns: Array<() => void> = [];

  private bufferedWildEvents: BufferedWildEvent[] = [];

  constructor(
    private scene: GameScene,
    private initPosConfig?: InitPosConfig,
    private connToken?: string,
  ) {}

  async enter(): Promise<void> {
    this.ui = new OverworldEntryUi(this.scene);
    this.ui.show();
    this.scene.getFadeToBlackPipeline()?.setProgress(0);

    let socket = this.scene.getSocket();

    if (!socket) {
      if (!this.connToken) {
        this.goToLogin();
        return;
      }

      let firstAttempt = true;
      socket = io(SOCKET_SERVER_URL, {
        transports: ['websocket', 'polling'],
        reconnectionAttempts: RECONNECTION_ATTEMPTS,
        auth: (cb: (data: { token: string }) => void) => {
          if (firstAttempt && this.connToken) {
            firstAttempt = false;
            cb({ token: this.connToken });
            return;
          }
          firstAttempt = false;
          this.scene
            .getApi()
            .gameConnect()
            .then((res) => cb({ token: res.ready ? res.token : '' }))
            .catch(() => cb({ token: '' }));
        },
      });
      this.scene.setSocket(socket);
      this.setupConnectErrorHandler(socket);
    }

    this.bufferWildEvents(socket!);

    if (this.initPosConfig) {
      this.enterChangeMap(socket!);
    } else {
      this.enterInit(socket!);
    }
  }

  private bufferWildEvents(socket: ReturnType<typeof io>): void {
    const onSpawn = (payload: WildSpawnPayload) => {
      this.bufferedWildEvents.push({ kind: 'spawn', payload });
    };
    const onDespawn = (payload: WildDespawnPayload) => {
      this.bufferedWildEvents.push({ kind: 'despawn', payload });
    };
    socket.on('wild:spawn', onSpawn);
    socket.on('wild:despawn', onDespawn);
    this.offFns.push(() => {
      socket.off('wild:spawn', onSpawn);
      socket.off('wild:despawn', onDespawn);
    });
  }

  private applyBufferedWildEvents(
    mapId: string,
    snapshot: SafariSnapshotPayload,
  ): SafariSnapshotPayload {
    const wilds = [...snapshot.wilds];
    this.bufferedWildEvents.forEach((event) => {
      if (event.payload.mapId !== mapId) return;
      if (event.kind === 'spawn') {
        const { wild } = event.payload;
        if (!wilds.some((w) => w.uid === wild.uid)) wilds.push(wild);
      } else {
        const index = wilds.findIndex((w) => w.uid === event.payload.wildUid);
        if (index >= 0) wilds.splice(index, 1);
      }
    });
    this.bufferedWildEvents = [];
    return { wilds, items: snapshot.items };
  }

  private setupConnectErrorHandler(socket: ReturnType<typeof io>): void {
    const handler = async (err: Error & { message?: string }) => {
      const msg = err?.message ?? '';
      if (!AUTH_ERROR_MESSAGES.includes(msg)) return;
      this.goToLogin();
    };
    socket.on('connect_error', handler);
    this.offFns.push(() => socket.off('connect_error', handler));
  }

  private goToLogin(errorKey = 'error:SESSION_EXPIRED'): void {
    this.removeListeners();
    if (this.ui) {
      this.ui.hide();
      this.ui.destroy();
      this.ui = null;
    }
    this.scene.resetSessionState();
    this.scene.switchPhase(new LoginPhase(this.scene, { initialErrorKey: errorKey }));
  }

  private enterChangeMap(socket: ReturnType<typeof io>): void {
    if (!socket.connected) {
      socket.once('connect', () => this.enterChangeMap(socket));
      this.offFns.push(() => socket.off('connect'));
      return;
    }

    socket.emit('change_map', {
      targetMapId: this.initPosConfig!.location,
      x: this.initPosConfig!.x,
      y: this.initPosConfig!.y,
      fly: this.initPosConfig!.useMapEntry ?? false,
    });

    const maintenanceProbe = window.setTimeout(() => {
      void this.scene.getApi().checkSession();
    }, 5000);
    this.offFns.push(() => window.clearTimeout(maintenanceProbe));

    const onInitRoomState = (payload: { users: RoomUserState[] }) => {
      if (payload?.users?.length) {
        this.scene.setPendingRoomState(payload.users);
      }
    };
    const onChangeMapOk = (payload: ChangeMapOkPayload) => {
      this.removeListeners();

      const profile = this.scene.getUser()?.getProfile();
      if (profile && payload?.mapId) {
        profile.lastLocation = {
          map: payload.mapId,
          x: payload.x,
          y: payload.y,
        };
      }

      if (
        payload?.weather &&
        typeof payload.weatherStartedAt === 'number' &&
        typeof payload.weatherDuration === 'number'
      ) {
        const weatherState = {
          mapId: payload.mapId,
          weather: payload.weather,
          startedAt: payload.weatherStartedAt,
          duration: payload.weatherDuration,
        };
        this.scene.setWeatherState(weatherState);
        this.scene.events.emit(GameEvent.WEATHER_CHANGED, weatherState);
      }

      if (payload?.mapId && payload.safari) {
        const safari = this.applyBufferedWildEvents(payload.mapId, payload.safari);
        this.scene.setSafariInfo({
          [payload.mapId]: {
            wilds: safari.wilds,
            items: safari.items,
            entry: null,
          },
        });
      }

      this.ui?.hide();
      this.ui?.destroy();
      this.ui = null;
      this.scene.switchPhase(new OverworldPhase(this.scene));
    };
    const onChangeMapError = (payload: EntryErrorPayload) => {
      this.removeListeners();
      console.error('[OverworldEntry] change_map_error:', payload?.message);
      if (payload?.code === ErrorCode.SAFARI_STATE_UNAVAILABLE) {
        this.goToLogin(`error:${ErrorCode.SAFARI_STATE_UNAVAILABLE}`);
      }
    };

    socket.on('init_room_state', onInitRoomState);
    socket.on('change_map_ok', onChangeMapOk);
    socket.on('change_map_error', onChangeMapError);
    this.offFns.push(() => {
      socket.off('init_room_state', onInitRoomState);
      socket.off('change_map_ok', onChangeMapOk);
      socket.off('change_map_error', onChangeMapError);
    });
  }

  private enterInit(socket: ReturnType<typeof io>): void {
    const onConnect = () => {
      socket.emit('init');
    };
    const onInitOk = async (payload: InitOkPayload) => {
      this.removeListeners();
      this.scene.setCurrentSocketUserId(payload.userId);
      const profile = this.scene.getUser()?.getProfile();
      if (profile && payload.lastLocation) {
        profile.lastLocation = {
          map: payload.lastLocation.map,
          x: payload.lastLocation.x,
          y: payload.lastLocation.y,
        };
      }
      if (typeof payload.moonPhase === 'number') {
        this.scene.setMoonPhase(payload.moonPhase);
      }
      if (payload.timeOfDay) {
        DayNightFilter.setTimeOfDay(DayNightFilter.timeOfDayToValue(payload.timeOfDay));
        if (
          typeof payload.gameTimeStartedAt === 'number' &&
          typeof payload.gameTimeDuration === 'number'
        ) {
          this.scene.setGameTimeState({
            phase: payload.timeOfDay,
            startedAt: payload.gameTimeStartedAt,
            duration: payload.gameTimeDuration,
          });
        }
        this.scene.events.emit(GameEvent.GAME_TIME_CHANGED, payload.timeOfDay);
      }

      if (
        payload.weather &&
        typeof payload.weatherStartedAt === 'number' &&
        typeof payload.weatherDuration === 'number' &&
        payload.lastLocation?.map
      ) {
        const weatherState = {
          mapId: payload.lastLocation.map,
          weather: payload.weather,
          startedAt: payload.weatherStartedAt,
          duration: payload.weatherDuration,
        };
        this.scene.setWeatherState(weatherState);
        this.scene.events.emit(GameEvent.WEATHER_CHANGED, weatherState);
      }

      const lastMapId = payload.lastLocation?.map;
      if (lastMapId && payload.safari) {
        const safari = this.applyBufferedWildEvents(lastMapId, payload.safari);
        this.scene.setSafariInfo({
          [lastMapId]: { wilds: safari.wilds, items: safari.items, entry: null },
        });
      }

      this.ui?.hide();
      this.ui?.destroy();
      this.ui = null;
      this.scene.switchPhase(new OverworldPhase(this.scene));
    };
    const onInitError = (payload: EntryErrorPayload) => {
      console.error('[OverworldEntry] init_error:', payload?.message);
      this.goToLogin(
        payload?.code === ErrorCode.SAFARI_STATE_UNAVAILABLE
          ? `error:${ErrorCode.SAFARI_STATE_UNAVAILABLE}`
          : 'error:INTERNAL_SERVER_ERROR',
      );
    };
    const onInitRoomState = (payload: { users: RoomUserState[] }) => {
      if (payload?.users?.length) {
        this.scene.setPendingRoomState(payload.users);
      }
    };

    if (socket.connected) {
      socket.emit('init');
    } else {
      socket.once('connect', onConnect);
      this.offFns.push(() => socket.off('connect', onConnect));
    }

    socket.on('init_ok', onInitOk);
    socket.on('init_error', onInitError);
    socket.on('init_room_state', onInitRoomState);
    this.offFns.push(() => {
      socket.off('init_ok', onInitOk);
      socket.off('init_error', onInitError);
      socket.off('init_room_state', onInitRoomState);
    });
  }

  private removeListeners(): void {
    this.offFns.forEach((fn) => fn());
    this.offFns = [];
  }

  exit(): void {
    this.removeListeners();
    this.bufferedWildEvents = [];
    if (this.ui) {
      this.ui.hide();
      this.ui.destroy();
      this.ui = null;
    }
  }
}
