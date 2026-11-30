import type { CostumeBody, UserGender } from '@poposafari/types';
import { GameScene } from '@poposafari/scenes';
import {
  AvatarLayers,
  BIKE_VEHICLE_ID,
  SURF_VEHICLE_ID,
  avatarSkinTextureKey,
} from '@poposafari/feats/costume/avatar-layers';
import { bodyOfGender, parseCostumeJson } from '@poposafari/feats/costume/avatar-equip';
import { TEXTCOLOR } from '@poposafari/types';
import { calcOverworldTilePos, DIRECTION, MOVEMENT_SPEED } from '../overworld.constants';
import {
  getRideAnimationKey,
  getRunningAnimationKey,
  getSurfAnimationKey,
  getWalkAnimationKey,
} from '../overworld-animation-keys';
import { BaseObject } from './base.object';
import { PetObject } from './pet.object';

/** 플레이어 스프라이트 스케일 (PlayerObject와 동일) */
const PLAYER_SCALE = 3;

function vehicleOfMoveType(moveType: string): string | null {
  if (moveType === 'ride') return BIKE_VEHICLE_ID;
  if (moveType === 'surf') return SURF_VEHICLE_ID;
  return null;
}

export interface OtherPlayerObjectOptions {
  scale?: number;
  costume?: string;
  gender?: UserGender;
  name: string;
}

type MoveDir = 'up' | 'down' | 'left' | 'right';

function toDIRECTION(d: MoveDir): DIRECTION {
  const map: Record<MoveDir, DIRECTION> = {
    up: DIRECTION.UP,
    down: DIRECTION.DOWN,
    left: DIRECTION.LEFT,
    right: DIRECTION.RIGHT,
  };
  return map[d];
}

export class OtherPlayerObject extends BaseObject {
  private moveTween: Phaser.Tweens.Tween | null = null;
  private moveNameTween: Phaser.Tweens.Tween | null = null;
  private avatar: AvatarLayers | null = null;
  private avatarContainer: Phaser.GameObjects.Container | null = null;
  private lastDirection: MoveDir = 'down';
  private lastMoveType: string = 'walk';
  private animStep = 0;
  private pet: PetObject | null = null;
  private petOwnerSignature: string | null = null;
  private addToContainer: ((obj: Phaser.GameObjects.GameObject) => void) | null = null;
  private lastPetSpeed = 2;
  private readonly body: CostumeBody;

  private static readonly DEFAULT_MOVE_DURATION_MS = 120;
  private static readonly JUMP_ARC_HEIGHT = 60;

  constructor(scene: GameScene, tileX: number, tileY: number, options?: OtherPlayerObjectOptions) {
    const body = bodyOfGender(options?.gender);
    const equip = parseCostumeJson(scene.getMasterData(), options?.costume, body);
    const scale = options?.scale ?? PLAYER_SCALE;

    super(
      scene,
      avatarSkinTextureKey('overworld', body, equip),
      tileX,
      tileY,
      { text: options?.name || '', color: TEXTCOLOR.WHITE },
      100,
      { scale },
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
      scale,
      originY: 1,
      skinSprite: this.getSprite(),
    });
    this.avatarContainer.setDepth(this.tileY);
    this.body = body;
  }

  getAvatarContainer(): Phaser.GameObjects.Container {
    return this.avatarContainer!;
  }

  setCostume(costume: string): void {
    this.avatar?.setEquip(parseCostumeJson(this.getScene().getMasterData(), costume, this.body));
  }

  setFacingDirection(direction: MoveDir): void {
    this.lastDirection = direction;
    this.avatar?.setFrame(OtherPlayerObject.WALK_IDLE_FRAMES[direction]);
  }

  override stopSpriteAnimation(frameIndex: number): void {
    this.sprite.anims.stop();
    this.avatar?.setVehicle(vehicleOfMoveType(this.lastMoveType));
    this.avatar?.setFrame(frameIndex);
  }

  private static readonly RIDE_IDLE_FRAMES: Record<MoveDir, number> = {
    up: 44,
    down: 32,
    left: 36,
    right: 40,
  };
  private static readonly SURF_IDLE_FRAMES: Record<MoveDir, number> = {
    up: 60,
    down: 48,
    left: 52,
    right: 56,
  };
  private static readonly WALK_IDLE_FRAMES: Record<MoveDir, number> = {
    down: 0,
    up: 12,
    left: 4,
    right: 8,
  };

  private getIdleFrameIndex(direction: MoveDir, moveType?: string): number {
    if (moveType === 'ride') return OtherPlayerObject.RIDE_IDLE_FRAMES[direction];
    if (moveType === 'surf') return OtherPlayerObject.SURF_IDLE_FRAMES[direction];
    return OtherPlayerObject.WALK_IDLE_FRAMES[direction];
  }

  override setPosition(px: number, py: number): void {
    super.setPosition(px, py);
    this.avatar?.setPosition(px, py);
  }

  override refreshPosition(): void {
    super.refreshPosition();
    const [px, py] = calcOverworldTilePos(this.tileX, this.tileY);
    this.avatar?.setPosition(px, py);
    this.avatarContainer?.setDepth(this.tileY);
  }

  override setSpriteDepth(value: number): void {
    super.setSpriteDepth(value);
    this.avatarContainer?.setDepth(value);
  }

  moveToTile(
    tileX: number,
    tileY: number,
    durationMs?: number,
    options?: { moveType?: string; direction?: MoveDir },
  ): void {
    this.stopMoveTween();

    const dir = options?.direction ?? this.lastDirection;
    if (dir !== this.lastDirection) this.animStep = 0;
    this.lastDirection = dir;
    const moveType = options?.moveType;
    if (moveType) this.lastMoveType = moveType;

    const targetX = Math.floor(tileX);
    const targetY = Math.floor(tileY);
    const [px, py] = calcOverworldTilePos(targetX, targetY);
    const duration = durationMs ?? OtherPlayerObject.DEFAULT_MOVE_DURATION_MS;

    this.scene.events.emit('entity_tile_pending', {
      entity: this,
      tileX: targetX,
      tileY: targetY,
      direction: toDIRECTION(dir),
    });

    this.startMoveAnimation(moveType, dir);
    if (moveType && moveType !== 'jump') this.animStep++;

    const nonFieldMove = moveType === 'ride' || moveType === 'surf' || moveType === 'jump';
    if (this.pet) {
      if (nonFieldMove) {
        this.clearPet(false);
      } else {
        this.syncPetSpeed(moveType);
        this.pet.followStep(targetX, targetY, toDIRECTION(dir));
      }
    } else if (this.petOwnerSignature && !nonFieldMove) {
      const [pokedexId, shinyFlag] = this.petOwnerSignature.split('|');
      this.setPet(pokedexId, shinyFlag === '1', false);
      (this.pet as PetObject | null)?.followStep(targetX, targetY, toDIRECTION(dir));
    }

    const moveTargets = (): Phaser.GameObjects.Sprite[] => [
      this.shadow,
      ...(this.avatar?.getSprites() ?? [this.sprite]),
    ];

    if (moveType === 'jump') {
      const [startX, startY] = calcOverworldTilePos(this.tileX, this.tileY);
      this.moveTween = this.scene.tweens.addCounter({
        from: 0,
        to: 1,
        duration,
        ease: 'Linear',
        onUpdate: (tween) => {
          const progress = tween.progress;
          const linearX = startX + (px - startX) * progress;
          const linearY = startY + (py - startY) * progress;
          const arcY = -OtherPlayerObject.JUMP_ARC_HEIGHT * Math.sin(Math.PI * progress);
          const y = linearY + arcY;
          moveTargets().forEach((t) => t.setPosition(linearX, y));
          this.name.setPosition(linearX, y - this.nameOffsetY);
        },
        onComplete: () => {
          this.setTilePos(targetX, targetY);
          this.setSpriteDepth(targetY);
          this.refreshPosition();
          this.stopSpriteAnimation(this.getIdleFrameIndex(this.lastDirection, this.lastMoveType));
          this.moveTween = null;
          this.moveNameTween = null;
        },
      });
      this.moveNameTween = null;
      return;
    }

    const { x: fromX, y: fromY } = this.sprite;
    this.moveTween = this.scene.tweens.addCounter({
      from: 0,
      to: 1,
      duration,
      ease: 'Linear',
      onUpdate: (tween) => {
        const x = fromX + (px - fromX) * tween.progress;
        const y = fromY + (py - fromY) * tween.progress;
        moveTargets().forEach((t) => t.setPosition(x, y));
      },
      onComplete: () => {
        this.setTilePos(targetX, targetY);
        this.setSpriteDepth(targetY);
        this.refreshPosition();
        this.stopSpriteAnimation(this.getIdleFrameIndex(this.lastDirection, this.lastMoveType));
        this.moveTween = null;
        this.moveNameTween = null;
      },
    });

    this.moveNameTween = this.scene.tweens.add({
      targets: [this.name],
      x: px,
      y: py - this.nameOffsetY,
      duration,
      ease: Phaser.Math.Easing.Linear,
    });
  }

  private startMoveAnimation(moveType: string | undefined, direction: MoveDir): void {
    if (moveType) this.avatar?.setVehicle(vehicleOfMoveType(moveType));
    if (!moveType || moveType === 'jump') return;
    const dir = toDIRECTION(direction);
    const skinKey = this.sprite.texture.key;
    let key: string;
    switch (moveType) {
      case 'walk':
        key = getWalkAnimationKey(skinKey, dir, this.animStep);
        break;
      case 'running':
        key = getRunningAnimationKey(skinKey, dir, this.animStep);
        break;
      case 'ride':
        key = getRideAnimationKey(skinKey, dir, this.animStep);
        break;
      case 'surf':
        key = getSurfAnimationKey(skinKey, dir, this.animStep);
        break;
      default:
        return;
    }
    if (this.scene.anims.exists(key)) this.sprite.play(key);
  }

  private stopMoveTween(): void {
    if (this.moveTween) {
      this.moveTween.stop();
      this.moveTween = null;
    }
    if (this.moveNameTween) {
      this.moveNameTween.stop();
      this.moveNameTween = null;
    }
    this.stopSpriteAnimation(this.getIdleFrameIndex(this.lastDirection, this.lastMoveType));
  }

  setContainerAdd(addToContainer: (obj: Phaser.GameObjects.GameObject) => void): void {
    this.addToContainer = addToContainer;
  }

  getPet(): PetObject | null {
    return this.pet;
  }

  isInMotion(): boolean {
    return this.moveTween !== null;
  }

  setPet(pokedexId: string, isShiny: boolean, withFx: boolean): void {
    if (!this.addToContainer) return;
    // 이미 같은 포켓몬이면 무시.
    if (
      this.pet &&
      this.pet.getPokedexId?.() === pokedexId &&
      this.pet.getIsShiny?.() === isShiny
    ) {
      return;
    }

    this.petOwnerSignature = `${pokedexId}|${isShiny ? '1' : '0'}`;

    const spawn = () => {
      if (!this.addToContainer) return;
      const initDir = toDIRECTION(this.lastDirection);
      // OtherPlayer의 이동은 서버 권위(tween)로 보장되므로 펫은 맵/차단 검사 없이 따라가게 한다.
      if (withFx) {
        this.pet = PetObject.summon(
          this.scene,
          null,
          this.tileX,
          this.tileY,
          pokedexId,
          isShiny,
          initDir,
          [],
          this.addToContainer,
        );
      } else {
        this.pet = new PetObject(
          this.scene,
          null,
          this.tileX,
          this.tileY,
          pokedexId,
          isShiny,
          initDir,
          [],
          this.addToContainer,
        );
        this.addToContainer(this.pet.getShadow());
        this.addToContainer(this.pet.getSprite());
        const shiny = this.pet.getShinySprite();
        if (shiny) this.addToContainer(shiny);
      }
      this.pet.setBaseSpeed(this.lastPetSpeed);
    };

    if (this.pet) {
      this.clearPet(withFx, spawn);
    } else {
      spawn();
    }
  }

  clearPet(withFx: boolean, onComplete?: () => void): void {
    const pet = this.pet;
    if (!pet) {
      onComplete?.();
      return;
    }
    this.pet = null;
    if (withFx && this.addToContainer) {
      pet.recall(this.addToContainer, () => onComplete?.());
    } else {
      pet.destroy();
      onComplete?.();
    }
  }

  dismissPet(withFx: boolean): void {
    this.petOwnerSignature = null;
    this.clearPet(withFx);
  }

  update(delta: number): void {
    this.pet?.update(delta);
  }

  private syncPetSpeed(moveType?: string): void {
    if (!this.pet) return;
    const speed = moveType === 'running' ? MOVEMENT_SPEED.running : MOVEMENT_SPEED.walk;
    if (speed !== this.lastPetSpeed) {
      this.lastPetSpeed = speed;
      this.pet.setBaseSpeed(speed);
    }
  }

  override destroy(): void {
    this.stopMoveTween();
    this.pet?.destroy();
    this.pet = null;
    this.petOwnerSignature = null;
    this.avatar?.destroy();
    this.avatar = null;
    super.destroy();
    this.avatarContainer?.destroy();
    this.avatarContainer = null;
  }
}
