import { isCatchLevelCapped } from '@poposafari/core/level-cap';
import { GameEvent, GameScene } from '@poposafari/scenes';
import type { SafariWildInfo } from '@poposafari/scenes';
import { ANIMATION, DEPTH, SFX, TEXTCOLOR, TEXTURE, type PokemonRank } from '@poposafari/types';
import {
  addImage,
  addObjText,
  addSprite,
  getPokemonI18Name,
  getPokemonTexture,
} from '@poposafari/utils';
import { calcOverworldTilePos, DIRECTION } from '../overworld.constants';
import { IOverworldBlockingRef, IOverworldMapAdapter, MovableObject } from './movable.object';
import i18next from 'i18next';

type WalkState = 'IDLE' | 'WALKING' | 'STOPPED';

const IDLE_MIN_MS = 3000;
const IDLE_MAX_MS = 6000;
const STEP_MIN = 1;
const STEP_MAX = 4;

const RANK_COLOR: Record<PokemonRank, TEXTCOLOR> = {
  common: TEXTCOLOR.COMMON,
  uncommon: TEXTCOLOR.UNCOMMON,
  rare: TEXTCOLOR.RARE,
  'super-rare': TEXTCOLOR.SUPER_RARE,
  'ultra-rare': TEXTCOLOR.ULTRA_RARE,
  epic: TEXTCOLOR.EPIC,
  unique: TEXTCOLOR.UNIQUE,
  legendary: TEXTCOLOR.LEGENDARY,
};

const DIRS: DIRECTION[] = [DIRECTION.UP, DIRECTION.DOWN, DIRECTION.LEFT, DIRECTION.RIGHT];
const NAME_VISIBLE_RANGE = 3;
const SHINY_SIZE_MARGIN = 0.6;
const OWNED_ICON_SCALE = 1.3;
const OWNED_ICON_GAP = 6;
const LEVEL_LABEL_FONT_SIZE = 12;
const LEVEL_LABEL_OFFSET_Y = 20;
const GUMMI_ICON_SCALE = 2.0;
const GUMMI_ICON_GAP = 0;

export class WildPokemonObject extends MovableObject {
  private readonly wild: SafariWildInfo;
  private readonly mapId: string;
  private readonly frameBase: string;
  private readonly textureKey: string;

  private state: WalkState = 'IDLE';
  private frozen = false;
  private idleElapsed = 0;
  private idleMs = 0;
  private chosenDirection: DIRECTION = DIRECTION.DOWN;
  private lastMovedDirection: DIRECTION = DIRECTION.DOWN;
  private remainingSteps = 0;
  private interactionLocked = false;
  private emoteSprite: Phaser.GameObjects.Sprite | null = null;
  private lastPlayerTileX: number | null = null;
  private lastPlayerTileY: number | null = null;

  private expiresAt: number | null = null;
  private timerText: Phaser.GameObjects.Text;
  private lastTimerLabel = '';
  private shinySprite: Phaser.GameObjects.Sprite | null = null;
  private ownedIcon: Phaser.GameObjects.Image | null = null;
  private gummiIcon: Phaser.GameObjects.Image;
  private gummiIconKey: string | null = null;
  /** 이름 위에 얹는 "Lv.{레벨}" 라벨. 색상을 이름과 독립적으로 바꿀 수 있게 별도 객체로 둔다. */
  private levelLabel: Phaser.GameObjects.Text;
  private isPokedexRegistered = false;
  /** 페이드아웃이 실제로 시작되면 true. OverworldUi.handleWildDespawn이 1회만 실행되도록. */
  private despawning = false;
  /** 클라 자체 TTL 감지로 `wild_ttl_expired`를 이미 emit했는지 (중복 emit 방지). */
  private ttlExpiryEmitted = false;
  private readonly onPlayerTileMoved = (payload: { tileX: number; tileY: number }): void => {
    this.lastPlayerTileX = payload.tileX;
    this.lastPlayerTileY = payload.tileY;
    this.refreshNameVisibility();
  };

  private readonly onProfileChanged = (): void => {
    this.refreshLevelLabelColor();
    if (this.isPokedexRegistered) return;
    this.isPokedexRegistered =
      this.scene.getUser()?.isPokedexRegistered(String(this.wild.pokedexId)) ?? false;
  };

  constructor(
    scene: GameScene,
    mapAdapter: IOverworldMapAdapter | null,
    wild: SafariWildInfo,
    mapId: string,
    tileX: number,
    tileY: number,
    blockingRefs: IOverworldBlockingRef[],
    spawnTile: 'land' | 'water' = 'land',
  ) {
    const textureType = spawnTile === 'water' ? 'overworld_swimming' : 'overworld';
    // scene 인자를 함께 넘겨야 swimming 아뜰라스에 프레임이 없을 때 'pokemon.overworld'로 폴백된다.
    const { key, frame } = getPokemonTexture(
      textureType,
      wild.pokedexId,
      { isShiny: wild.isShiny },
      scene,
    );
    const initialDir = wild.lastDirection ?? DIRECTION.DOWN;
    const rank = scene.getMasterData().getPokemonData(wild.pokedexId)?.rank ?? 'common';
    super(
      scene,
      mapAdapter,
      key,
      tileX,
      tileY,
      {
        text: getPokemonI18Name(wild.pokedexId),
        color: RANK_COLOR[rank],
        raw: true,
      },
      initialDir,
      { scale: 1.4, blockingRefs, nameOffsetY: 70 },
    );
    this.wild = wild;
    this.mapId = mapId;
    this.frameBase = frame;
    this.textureKey = key;
    this.lastMovedDirection = initialDir;
    this.chosenDirection = initialDir;

    this.timerText = addObjText(scene, tileX, tileY, '', 14, TEXTCOLOR.WHITE);
    this.timerText.setStroke(TEXTCOLOR.REAL_BLACK, 4);
    this.timerText.setDepth(DEPTH.MESSAGE);
    this.timerText.setVisible(false);

    this.name.setVisible(false);

    this.isPokedexRegistered =
      scene.getUser()?.isPokedexRegistered(String(wild.pokedexId)) ?? false;
    this.ownedIcon = addImage(scene, TEXTURE.ICON_OWNED, undefined, tileX, tileY)
      .setOrigin(1, 0.5)
      .setScale(OWNED_ICON_SCALE);
    this.ownedIcon.setDepth(DEPTH.MESSAGE);
    this.ownedIcon.setVisible(false);

    this.levelLabel = addObjText(
      scene,
      tileX,
      tileY,
      `Lv.${wild.level}`,
      LEVEL_LABEL_FONT_SIZE,
      TEXTCOLOR.WHITE,
    );
    this.levelLabel.setOrigin(0.5, 0.5);
    this.levelLabel.setDepth(DEPTH.MESSAGE);
    this.levelLabel.setVisible(false);
    this.refreshLevelLabelColor();

    this.gummiIcon = addImage(scene, TEXTURE.BLANK, undefined, tileX, tileY)
      .setOrigin(0.5, 1)
      .setScale(GUMMI_ICON_SCALE);
    this.gummiIcon.setDepth(DEPTH.MESSAGE);
    this.gummiIcon.setVisible(false);

    this.scene.events.on('player_tile_moved', this.onPlayerTileMoved);
    this.scene.events.on(GameEvent.PROFILE_CHANGED, this.onProfileChanged);
    this.shadow.setVisible(true).setScale(3);
    this.refreshPosition();

    this.setBaseSpeed(1.4);

    this.startSpriteAnimation(this.animKey(initialDir));
    this.idleMs = this.randomIdleMs();

    if (wild.expiresAt) this.setExpiresAt(wild.expiresAt);

    if (wild.isShiny) {
      this.shinySprite = this.scene.add
        .sprite(this.sprite.x, this.sprite.y, TEXTURE.OVERWORLD_SHINY)
        .setOrigin(0.5, 1);
      this.shinySprite.setDisplaySize(
        this.sprite.displayWidth * SHINY_SIZE_MARGIN,
        this.sprite.displayHeight * SHINY_SIZE_MARGIN,
      );
      this.shinySprite.play(ANIMATION.OVERWORLD_SHINY);
    }

    this.syncGummiIcon();
  }

  setExpiresAt(expiresAt: number | undefined): void {
    this.expiresAt = expiresAt ?? null;
    this.wild.expiresAt = expiresAt;
    this.refreshTimer();
  }

  getTimerText(): Phaser.GameObjects.Text {
    return this.timerText;
  }

  getShinySprite(): Phaser.GameObjects.Sprite | null {
    return this.shinySprite;
  }

  getOwnedIcon(): Phaser.GameObjects.Image | null {
    return this.ownedIcon;
  }

  getLevelLabel(): Phaser.GameObjects.Text {
    return this.levelLabel;
  }

  getGummiIcon(): Phaser.GameObjects.Image {
    return this.gummiIcon;
  }

  isDespawning(): boolean {
    return this.despawning;
  }

  isExpired(): boolean {
    return this.expiresAt != null && this.expiresAt - Date.now() <= 0;
  }

  /** 중복 호출 방지용. OverworldUi가 페이드 시작 직전에 세팅. 걷기도 멈춘다. */
  markDespawning(): void {
    this.despawning = true;
    this.state = 'STOPPED';
  }

  startRandomWalk(): void {
    this.state = 'IDLE';
    this.idleElapsed = 0;
    this.idleMs = this.randomIdleMs();
  }

  freezeRandomWalk(frozen: boolean): void {
    this.frozen = frozen;
  }

  isCatchable(): boolean {
    return this.state === 'IDLE';
  }

  isInteractionLocked(): boolean {
    return this.interactionLocked;
  }

  faceDirection(direction: DIRECTION): void {
    this.lastDirection = direction;
    this.lastMovedDirection = direction;
    this.chosenDirection = direction;
    this.startSpriteAnimation(this.animKey(direction));
  }

  tryLockInteraction(): boolean {
    if (this.interactionLocked) return false;
    this.interactionLocked = true;
    return true;
  }

  unlockInteraction(): void {
    this.interactionLocked = false;
  }

  playEmote(
    animationKey: string,
    attach?: (sprite: Phaser.GameObjects.Sprite) => void,
  ): Promise<void> {
    return new Promise<void>((resolve) => {
      // 이전 emote가 남아 있으면 정리.
      this.emoteSprite?.destroy();
      const [px, py] = calcOverworldTilePos(this.tileX, this.tileY);
      const sprite = this.scene.add
        .sprite(px, py - this.sprite.displayHeight + 30, TEXTURE.EMO)
        .setOrigin(0.5, 1)
        .setScale(1.4);
      this.emoteSprite = sprite;
      attach?.(sprite);
      sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        sprite.destroy();
        if (this.emoteSprite === sprite) this.emoteSprite = null;
        resolve();
      });
      sprite.play(animationKey);
      this.scene.getAudio().playEffect(SFX.EMO);
    });
  }

  update(delta: number): void {
    if (this.state === 'STOPPED') return;

    if (this.frozen) {
      super.update(delta);
      this.refreshTimer();
      this.syncOwnedIcon();
      this.syncLevelLabel();
      this.syncGummiIcon();
      return;
    }

    if (this.state === 'IDLE') {
      this.idleElapsed += delta;
      if (this.idleElapsed >= this.idleMs) {
        this.beginNewCycle();
      }
    } else if (this.state === 'WALKING') {
      if (this.isMovementFinish()) {
        if (this.remainingSteps > 0) {
          if (this.isBlockingDirection(this.chosenDirection)) {
            this.endCycle();
          } else {
            this.ready(this.chosenDirection, this.animKey(this.chosenDirection), 1);
            this.remainingSteps--;
          }
        } else {
          this.endCycle();
        }
      }
    }

    super.update(delta);
    this.refreshTimer();
    this.syncShinyOverlay();
    this.syncOwnedIcon();
    this.syncLevelLabel();
    this.syncGummiIcon();
  }

  private syncShinyOverlay(): void {
    if (!this.shinySprite) return;
    this.shinySprite.setPosition(this.sprite.x, this.sprite.y);
    this.shinySprite.setDepth(this.sprite.depth + 0.05);
    this.shinySprite.setVisible(this.sprite.visible);
  }

  private syncOwnedIcon(): void {
    if (!this.ownedIcon) return;
    const visible = this.name.visible && this.isPokedexRegistered;
    this.ownedIcon.setVisible(visible);
    if (!visible) return;
    this.ownedIcon.setPosition(
      this.name.x - this.name.displayWidth / 2 - OWNED_ICON_GAP,
      this.name.y,
    );
  }

  private refreshLevelLabelColor(): void {
    const capped = isCatchLevelCapped(this.scene.getUser(), this.mapId, this.wild.level);
    this.levelLabel.setColor(capped ? TEXTCOLOR.RED : TEXTCOLOR.WHITE);
  }

  private syncLevelLabel(): void {
    const visible = this.name.visible;
    this.levelLabel.setVisible(visible);
    if (!visible) return;
    this.levelLabel.setPosition(this.name.x, this.name.y - LEVEL_LABEL_OFFSET_Y);
  }

  private syncGummiIcon(): void {
    const feed = this.wild.feed ?? null;
    if (feed !== this.gummiIconKey) {
      this.gummiIconKey = feed;
      if (feed) this.gummiIcon.setTexture(feed);
    }
    const visible = feed !== null && this.name.visible;
    this.gummiIcon.setVisible(visible);
    if (!visible) return;
    this.gummiIcon.setPosition(this.name.x, this.name.y - LEVEL_LABEL_OFFSET_Y - GUMMI_ICON_GAP);
  }

  /** 타이머 텍스트를 갱신. 이름표 바로 아래 위치를 따라다니게 한다.
   *  남은 시간이 0이면 scene 이벤트(wild_ttl_expired)를 발송해 OverworldUi가 페이드아웃을 시작하게 한다. */
  private refreshTimer(): void {
    if (this.expiresAt == null) {
      if (this.timerText.visible) this.timerText.setVisible(false);
      return;
    }

    const remainingMs = this.expiresAt - Date.now();

    // 클라 자체 TTL 감지: 이 wild에 대한 서버 despawn이 아직 안 왔어도
    // 타이머가 0을 지나면 선제적으로 페이드아웃을 트리거한다.
    // 실제 페이드 시작/`despawning` 세팅은 OverworldUi.handleWildDespawn이 하므로
    // 여기서는 emit만 1회 발생하도록 한다. 이미 페이드 중이면 동작 없음.
    if (remainingMs <= 0 && !this.despawning && !this.ttlExpiryEmitted) {
      this.ttlExpiryEmitted = true;
      this.timerText.setVisible(false);
      this.scene.events.emit('wild_ttl_expired', {
        mapId: this.mapId,
        wildUid: this.wild.uid,
      });
      return;
    }

    // 이름표와 동일한 가시성 규칙 (거리 기반)
    if (!this.name.visible) {
      if (this.timerText.visible) this.timerText.setVisible(false);
      return;
    }

    const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    const label = `${m}:${s.toString().padStart(2, '0')}`;
    if (label !== this.lastTimerLabel) {
      this.timerText.setText(label);
      this.lastTimerLabel = label;
    }
    if (totalSec < 15) this.timerText.setColor(TEXTCOLOR.RED);
    else if (totalSec < 45) this.timerText.setColor(TEXTCOLOR.YELLOW);
    else this.timerText.setColor(TEXTCOLOR.WHITE);

    this.timerText.setPosition(this.name.x, this.name.y + 22);
    this.timerText.setVisible(true);
  }

  protected override onTileMoved(tileX: number, tileY: number, _direction: DIRECTION): void {
    this.lastMovedDirection = this.chosenDirection;
    this.scene.updateSafariWildPos(
      this.mapId,
      this.wild.uid,
      tileX,
      tileY,
      this.lastMovedDirection,
    );
    this.refreshNameVisibility();
  }

  override refreshNameText(): void {
    if (!this.name?.active) return;
    this.name.setText(getPokemonI18Name(this.wild.pokedexId));
  }

  override destroy(): void {
    this.state = 'STOPPED';
    this.scene.events.off('player_tile_moved', this.onPlayerTileMoved);
    this.scene.events.off(GameEvent.PROFILE_CHANGED, this.onProfileChanged);
    this.emoteSprite?.destroy();
    this.emoteSprite = null;
    this.timerText.destroy();
    this.shinySprite?.destroy();
    this.shinySprite = null;
    this.ownedIcon?.destroy();
    this.ownedIcon = null;
    this.levelLabel.destroy();
    this.gummiIcon.destroy();
    super.destroy();
  }

  private refreshNameVisibility(): void {
    if (this.lastPlayerTileX === null || this.lastPlayerTileY === null) {
      this.name.setVisible(false);
      return;
    }
    const dx = Math.abs(this.tileX - this.lastPlayerTileX);
    const dy = Math.abs(this.tileY - this.lastPlayerTileY);
    this.name.setVisible(Math.max(dx, dy) <= NAME_VISIBLE_RANGE);
    this.syncOwnedIcon();
    this.syncLevelLabel();
    this.syncGummiIcon();
  }

  private beginNewCycle(): void {
    const candidates = DIRS.filter((d) => !this.isBlockingDirection(d));
    if (candidates.length === 0) {
      this.idleElapsed = 0;
      this.idleMs = this.randomIdleMs();
      return;
    }
    this.chosenDirection = candidates[Math.floor(Math.random() * candidates.length)];
    this.remainingSteps = this.randomSteps();
    this.state = 'WALKING';
    this.startSpriteAnimation(this.animKey(this.chosenDirection));
  }

  private endCycle(): void {
    this.remainingSteps = 0;
    this.idleElapsed = 0;
    this.idleMs = this.randomIdleMs();
    this.state = 'IDLE';
    this.startSpriteAnimation(this.animKey(this.lastMovedDirection));
  }

  private animKey(dir: DIRECTION): string {
    return `${this.textureKey}.${this.frameBase}.${dir}`;
  }

  private randomIdleMs(): number {
    return IDLE_MIN_MS + Math.floor(Math.random() * (IDLE_MAX_MS - IDLE_MIN_MS + 1));
  }

  private randomSteps(): number {
    return STEP_MIN + Math.floor(Math.random() * (STEP_MAX - STEP_MIN + 1));
  }

  getUid(): string {
    return this.wild.uid;
  }

  getPokedexId(): string {
    return this.wild.pokedexId;
  }

  getWild(): SafariWildInfo {
    return this.wild;
  }
}
