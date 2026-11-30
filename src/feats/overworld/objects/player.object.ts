import { GameScene } from '@poposafari/scenes';
import { OverworldMovementState } from '@poposafari/types';
import type { EquipData } from '@poposafari/types';
import {
  AvatarLayers,
  BIKE_VEHICLE_ID,
  SURF_VEHICLE_ID,
  avatarSkinTextureKey,
} from '@poposafari/feats/costume/avatar-layers';
import { bodyOfGender, normalizeEquip } from '@poposafari/feats/costume/avatar-equip';
import {
  calcOverworldTilePos,
  directionToDelta,
  DIRECTION,
  MOVEMENT_SPEED,
} from '../overworld.constants';
import {
  getRideAnimationKey,
  getRunningAnimationKey,
  getSurfAnimationKey,
  getWalkAnimationKey,
} from '../overworld-animation-keys';
import type { IOverworldBlockingRef, IOverworldMapAdapter } from './movable.object';
import { MovableObject } from './movable.object';

const PLAYER_SCALE = 3;
const SURF_Y_OFFSET = 0;

function vehicleOfState(state: OverworldMovementState | undefined): string | null {
  if (state === OverworldMovementState.RIDE) return BIKE_VEHICLE_ID;
  if (state === OverworldMovementState.SURF) return SURF_VEHICLE_ID;
  return null;
}

export class PlayerObject extends MovableObject {
  private rideStopFrameNumbers: number[] = [];
  private surfStopFrameNumbers: number[] = [];

  private avatar: AvatarLayers | null = null;
  private avatarContainer: Phaser.GameObjects.Container | null = null;

  private jumpFromSurf = false;
  private surfBobOffset = 0;

  constructor(
    scene: GameScene,
    mapAdapter: IOverworldMapAdapter | null,
    tileX: number,
    tileY: number,
    options?: { blockingRefs?: IOverworldBlockingRef[]; initDirection?: DIRECTION },
  ) {
    const user = scene.getUser();
    const body = bodyOfGender(user?.getProfile()?.gender);
    const equip: EquipData = normalizeEquip(scene.getMasterData(), user?.getEquip(), body).equip;
    const initDirection = options?.initDirection ?? DIRECTION.DOWN;

    super(
      scene,
      mapAdapter,
      avatarSkinTextureKey('overworld', body, equip),
      tileX,
      tileY,
      { text: '' },
      initDirection,
      {
        scale: PLAYER_SCALE,
        blockingRefs: options?.blockingRefs,
      },
    );

    const [px, py] = calcOverworldTilePos(this.tileX, this.tileY);
    this.avatarContainer = scene.add.container(0, 0);
    this.avatarContainer.add(this.getShadow());
    this.avatar = new AvatarLayers(scene, {
      view: 'overworld',
      body,
      equip,
      container: this.avatarContainer,
      x: px,
      y: py,
      scale: PLAYER_SCALE,
      originY: 1,
      skinSprite: this.getSprite(),
    });
    this.avatarContainer.setDepth(this.tileY);

    this.smoothFrameNumbers = [12, 0, 4, 8];
    this.stopFrameNumbers = [12, 0, 4, 8];
    this.rideStopFrameNumbers = [44, 32, 36, 40];
    this.surfStopFrameNumbers = [60, 48, 52, 56];

    const movementState =
      scene.getUser()?.getOverworldMovementState() ?? OverworldMovementState.WALK;
    this.baseSpeed = MOVEMENT_SPEED[movementState] ?? MOVEMENT_SPEED.walk;
  }

  protected override onTileMoved(tileX: number, tileY: number, direction: DIRECTION): void {
    this.getScene().events.emit('player_tile_moved', { tileX, tileY, direction });
  }

  private getSurfYOffset(): number {
    const state = this.getScene().getUser()?.getOverworldMovementState();
    if (state === OverworldMovementState.SURF) return SURF_Y_OFFSET + this.surfBobOffset;
    if (state === OverworldMovementState.JUMP && this.jumpFromSurf) return SURF_Y_OFFSET;
    return 0;
  }

  setSurfBobOffset(offset: number): void {
    if (offset === this.surfBobOffset) return;
    const sprite = this.getSprite();
    const logicalY = sprite.y - this.getSurfYOffset();
    this.surfBobOffset = offset;
    const newY = logicalY + this.getSurfYOffset();
    sprite.setPosition(sprite.x, newY);
    this.avatar?.setPosition(sprite.x, newY);
  }

  getSurfBobOffset(): number {
    return this.surfBobOffset;
  }

  isJumpFromSurf(): boolean {
    return this.jumpFromSurf;
  }

  clearJumpFromSurf(): void {
    this.jumpFromSurf = false;
  }

  override setPosition(px: number, py: number): void {
    const adjustedY = py + this.getSurfYOffset();
    super.setPosition(px, adjustedY);
    this.avatar?.setPosition(px, adjustedY);
  }

  override getSpritePos(): { x: number; y: number } {
    const pos = super.getSpritePos();
    return { x: pos.x, y: pos.y - this.getSurfYOffset() };
  }

  override refreshPosition(): void {
    super.refreshPosition();
    const [px, py] = calcOverworldTilePos(this.tileX, this.tileY);
    const adjustedY = py + this.getSurfYOffset();
    this.getSprite().setPosition(px, adjustedY);
    this.avatar?.setPosition(px, adjustedY);
    this.avatarContainer?.setDepth(this.tileY);
  }

  override startSpriteAnimation(key: string): void {
    this.syncVehicle();
    if (!this.scene.anims.exists(key)) return;
    super.startSpriteAnimation(key);
  }

  override stopSpriteAnimation(frameIndex: number): void {
    this.syncVehicle();
    this.getSprite().anims.stop();
    this.avatar?.setFrame(frameIndex);
  }

  private syncVehicle(): void {
    const state = this.getScene().getUser()?.getOverworldMovementState();
    this.avatar?.setVehicle(vehicleOfState(state));
  }

  override setSpriteDepth(value: number): void {
    super.setSpriteDepth(value);
    this.avatarContainer?.setDepth(value);
  }

  getAvatarContainer(): Phaser.GameObjects.Container {
    return this.avatarContainer!;
  }

  refreshEquip(): void {
    const user = this.getScene().getUser();
    const body = bodyOfGender(user?.getProfile()?.gender);
    this.avatar?.setEquip(
      normalizeEquip(this.getScene().getMasterData(), user?.getEquip(), body).equip,
    );
  }

  override destroy(): void {
    this.avatar?.destroy();
    this.avatar = null;
    super.destroy();
    this.avatarContainer?.destroy();
    this.avatarContainer = null;
  }

  move(direction: DIRECTION): void {
    if (direction !== this.getLastDirection()) {
      this.animStep = 0;
    }
    const textureKey = this.getSprite().texture.key;
    const user = this.getScene().getUser();
    let movementState = user?.getOverworldMovementState() ?? OverworldMovementState.WALK;

    if (
      movementState === OverworldMovementState.WALK ||
      movementState === OverworldMovementState.RUNNING
    ) {
      movementState = user?.isRunningToggled()
        ? OverworldMovementState.RUNNING
        : OverworldMovementState.WALK;
      user?.setOverworldMovementState(movementState);
      this.baseSpeed = MOVEMENT_SPEED[movementState] ?? MOVEMENT_SPEED.walk;
    }

    const animationKey =
      movementState === OverworldMovementState.RIDE
        ? getRideAnimationKey(textureKey, direction, this.animStep)
        : movementState === OverworldMovementState.SURF
          ? getSurfAnimationKey(textureKey, direction, this.animStep)
          : movementState === OverworldMovementState.RUNNING
            ? getRunningAnimationKey(textureKey, direction, this.animStep)
            : getWalkAnimationKey(textureKey, direction, this.animStep);
    this.ready(direction, animationKey);
  }

  jump(direction: DIRECTION): boolean {
    if (!this.isMovementFinish()) return false;
    const user = this.getScene().getUser();
    if (!user || user.getOverworldMovementState() === OverworldMovementState.JUMP) return false;
    const delta = directionToDelta(direction);
    const destX = this.tileX + delta.dx * 2;
    const destY = this.tileY + delta.dy * 2;
    if (!this.canLandAt(destX, destY)) return false;
    this.jumpFromSurf = user.getOverworldMovementState() === OverworldMovementState.SURF;
    user.setOverworldMovementState(OverworldMovementState.JUMP);
    const textureKey = this.getSprite().texture.key;
    const animationKey = getRunningAnimationKey(textureKey, direction, this.animStep);
    this.ready(direction, animationKey, 2);
    return true;
  }

  override getStopFrameNumberFromDirection(direction: DIRECTION): number | undefined {
    const state =
      this.getScene().getUser()?.getOverworldMovementState() ?? OverworldMovementState.WALK;
    if (state === OverworldMovementState.RIDE && this.rideStopFrameNumbers.length === 4) {
      switch (direction) {
        case DIRECTION.UP:
          return this.rideStopFrameNumbers[0];
        case DIRECTION.DOWN:
          return this.rideStopFrameNumbers[1];
        case DIRECTION.LEFT:
          return this.rideStopFrameNumbers[2];
        case DIRECTION.RIGHT:
          return this.rideStopFrameNumbers[3];
        default:
          return undefined;
      }
    }
    const isSurfPose =
      state === OverworldMovementState.SURF ||
      (state === OverworldMovementState.JUMP && this.jumpFromSurf);
    if (isSurfPose && this.surfStopFrameNumbers.length === 4) {
      switch (direction) {
        case DIRECTION.UP:
          return this.surfStopFrameNumbers[0];
        case DIRECTION.DOWN:
          return this.surfStopFrameNumbers[1];
        case DIRECTION.LEFT:
          return this.surfStopFrameNumbers[2];
        case DIRECTION.RIGHT:
          return this.surfStopFrameNumbers[3];
        default:
          return undefined;
      }
    }
    return super.getStopFrameNumberFromDirection(direction);
  }

  getTileX(): number {
    return this.tileX;
  }

  getTileY(): number {
    return this.tileY;
  }
}
