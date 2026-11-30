import type { GameScene } from '@poposafari/scenes';
import type {
  AvatarDirection,
  CostumeBody,
  CostumeLayerZone,
  CostumeSlot,
  CostumeView,
  EquipData,
  VehicleLayerZone,
} from '@poposafari/types';
import { ensureOverworldAvatarAnims, frameDirection } from './avatar-anims';
import {
  applyCostumePalette,
  costumeTextureKey,
  isHairCoveredByHat,
  type CostumeTextureRequest,
} from './costume-textures';

const SLOT_ORDER: readonly CostumeSlot[] = ['skin', 'bottom', 'top', 'bag', 'hair', 'hat'];

const COSTUME_ZONE_RANK: Record<CostumeLayerZone, number> = { back: 0, default: 1, front: 2 };

const VEHICLE_ZONE_RANK: Record<VehicleLayerZone, number> = { back: -1, front: 3 };

const LEADER_FRAME_EVENTS = [
  Phaser.Animations.Events.ANIMATION_START,
  Phaser.Animations.Events.ANIMATION_UPDATE,
  Phaser.Animations.Events.ANIMATION_REPEAT,
  Phaser.Animations.Events.ANIMATION_RESTART,
];

const PLACEHOLDER_TEXTURE = '__DEFAULT';

export const BIKE_VEHICLE_ID = 'vehicle_0001';

type LayerKey = CostumeSlot | 'vehicle';

type Layer = {
  key: LayerKey;
  sprite: Phaser.GameObjects.Sprite;
  request: CostumeTextureRequest | null;
  colorA: string | null;
  colorB: string | null;
  loaded: boolean;
  owned: boolean;
};

export type AvatarLayersConfig = {
  view: CostumeView;
  body: CostumeBody;
  equip: EquipData;
  container: Phaser.GameObjects.Container;
  x: number;
  y: number;
  scale: number;
  originY: number;
  frame?: number;
  skinSprite?: Phaser.GameObjects.Sprite;
};

export function avatarSkinTextureKey(
  view: CostumeView,
  body: CostumeBody,
  equip: EquipData,
): string {
  const { skin } = equip;
  if (!skin) return PLACEHOLDER_TEXTURE;
  return costumeTextureKey({ view, costumeId: skin.costumeId, body, hatVariant: false });
}

export class AvatarLayers {
  private readonly layers = new Map<LayerKey, Layer>();

  private readonly leader: Phaser.GameObjects.Sprite;

  private frameIndex: number;

  private direction: AvatarDirection;

  private vehicleId: string | null = null;

  private destroyed = false;

  private readonly onLeaderFrame = (): void => this.copyLeaderFrame();

  constructor(
    private readonly scene: GameScene,
    private readonly config: AvatarLayersConfig,
  ) {
    this.frameIndex = config.frame ?? 0;
    this.direction = this.directionOf(this.frameIndex);

    const master = scene.getMasterData();
    const hairCovered = isHairCoveredByHat(config.equip, (id) => master.getCostumeMaster(id));

    SLOT_ORDER.forEach((slot) => {
      const data = config.equip[slot];
      if (!data && slot !== 'skin') return;
      const adopt = slot === 'skin' ? config.skinSprite : undefined;
      this.layers.set(slot, {
        key: slot,
        sprite: adopt ?? this.createSprite(),
        request: data
          ? {
              view: config.view,
              costumeId: data.costumeId,
              body: config.body,
              hatVariant: slot === 'hair' && hairCovered,
            }
          : null,
        colorA: data?.colorA ?? null,
        colorB: data?.colorB ?? null,
        loaded: false,
        owned: !adopt,
      });
    });

    this.leader = this.layers.get('skin')!.sprite;
    this.prepareSprite(this.leader);
    LEADER_FRAME_EVENTS.forEach((event) => this.leader.on(event, this.onLeaderFrame));

    this.layers.forEach((layer) => this.load(layer));
    this.reorder();
  }

  setFrame(frameIndex: number): void {
    this.applyFrame(frameIndex, true);
  }

  setVehicle(vehicleId: string | null): void {
    if (vehicleId === this.vehicleId) return;
    this.vehicleId = vehicleId;
    const existing = this.layers.get('vehicle');
    if (!vehicleId) {
      if (existing) {
        existing.request = null;
        existing.loaded = false;
        existing.sprite.setVisible(false);
      }
      return;
    }
    const layer: Layer = existing ?? {
      key: 'vehicle',
      sprite: this.createSprite(),
      request: null,
      colorA: null,
      colorB: null,
      loaded: false,
      owned: true,
    };
    layer.request = { view: this.config.view, costumeId: vehicleId, body: null, hatVariant: false };
    layer.loaded = false;
    this.layers.set('vehicle', layer);
    this.load(layer);
    this.reorder();
  }

  setPosition(x: number, y: number): void {
    this.layers.forEach((layer) => layer.sprite.setPosition(x, y));
  }

  getSprites(): Phaser.GameObjects.Sprite[] {
    return Array.from(this.layers.values(), (layer) => layer.sprite);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    LEADER_FRAME_EVENTS.forEach((event) => this.leader.off(event, this.onLeaderFrame));
    this.layers.forEach((layer) => {
      if (layer.owned) layer.sprite.destroy();
    });
    this.layers.clear();
  }

  private createSprite(): Phaser.GameObjects.Sprite {
    const sprite = this.scene.add.sprite(this.config.x, this.config.y, PLACEHOLDER_TEXTURE);
    this.prepareSprite(sprite);
    return sprite;
  }

  private prepareSprite(sprite: Phaser.GameObjects.Sprite): void {
    sprite
      .setPosition(this.config.x, this.config.y)
      .setOrigin(0.5, this.config.originY)
      .setScale(this.config.scale)
      .setVisible(false);
    if (sprite.parentContainer !== this.config.container) this.config.container.add(sprite);
  }

  private load(layer: Layer): void {
    const { request } = layer;
    if (!request) return;
    const key = costumeTextureKey(request);
    if (this.scene.textures.exists(key)) {
      this.show(layer.key, key);
      return;
    }
    this.scene
      .getCostumeTextures()
      .ensure(request)
      .then((loadedKey) => {
        if (!loadedKey || this.destroyed || layer.request !== request || !layer.sprite.scene)
          return;
        this.show(layer.key, loadedKey);
      });
  }

  private show(layerKey: LayerKey, key: string): void {
    const layer = this.layers.get(layerKey);
    if (!layer) return;
    if (this.config.view === 'overworld' && layer.sprite === this.leader) {
      ensureOverworldAvatarAnims(this.scene, key);
    }
    layer.sprite.setTexture(key, this.frameIndex);
    applyCostumePalette(layer.sprite, this.scene.getMasterData(), layer.colorA, layer.colorB);
    layer.sprite.setVisible(true);
    layer.loaded = true;
  }

  private copyLeaderFrame(): void {
    const frameIndex = Number(this.leader.frame?.name);
    if (!Number.isInteger(frameIndex)) return;
    this.applyFrame(frameIndex, false);
  }

  private applyFrame(frameIndex: number, includeLeader: boolean): void {
    if (this.destroyed || frameIndex === this.frameIndex) return;
    this.frameIndex = frameIndex;
    this.layers.forEach((layer) => {
      if (!layer.loaded) return;
      if (!includeLeader && layer.sprite === this.leader) return;
      layer.sprite.setFrame(frameIndex);
    });
    const direction = this.directionOf(frameIndex);
    if (direction !== this.direction) {
      this.direction = direction;
      this.reorder();
    }
  }

  private directionOf(frameIndex: number): AvatarDirection {
    return this.config.view === 'back' ? 'up' : frameDirection(frameIndex);
  }

  private rankOf(layer: Layer): number {
    const master = this.scene.getMasterData();
    if (layer.key === 'vehicle') {
      const zone = this.vehicleId
        ? master.getVehicleMaster(this.vehicleId)?.layers[this.direction]
        : undefined;
      return VEHICLE_ZONE_RANK[zone ?? 'front'] * 10;
    }
    const costumeId = layer.request?.costumeId;
    const zone = costumeId ? master.getCostumeMaster(costumeId)?.layers[this.direction] : undefined;
    return COSTUME_ZONE_RANK[zone ?? 'default'] * 10 + SLOT_ORDER.indexOf(layer.key);
  }

  private reorder(): void {
    Array.from(this.layers.values())
      .map((layer) => ({ layer, rank: this.rankOf(layer) }))
      .sort((a, b) => a.rank - b.rank)
      .forEach(({ layer }) => this.config.container.bringToTop(layer.sprite));
  }
}
