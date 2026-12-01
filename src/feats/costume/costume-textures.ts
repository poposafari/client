import type { MasterData } from '@poposafari/core/master.data.ts';
import type {
  CostumeBody,
  CostumeMasterEntry,
  CostumeSlot,
  CostumeView,
  EquipData,
  EquipSlotData,
  VehicleMasterEntry,
} from '@poposafari/types';
import { assetUrlSafe } from '@poposafari/utils/asset-url';
import { PALETTE_SWAP_PIPELINE_KEY, encodePaletteTint } from './palette-swap.pipeline';

export const COSTUME_VIEWS: readonly CostumeView[] = ['back', 'overworld'];

export const COSTUME_FRAME: Record<CostumeView, { frameWidth: number; frameHeight: number }> = {
  back: { frameWidth: 80, frameHeight: 75 },
  overworld: { frameWidth: 32, frameHeight: 32 },
};

const COSTUME_ASSET_FOLDER = 'ui/costume';

export const MASKED_SLOTS: readonly CostumeSlot[] = ['hair', 'acc'];

export type CostumeTextureRequest = {
  view: CostumeView;
  costumeId: string;
  body: CostumeBody | null;
  maskHatId: string | null;
  isMask?: boolean;
  frame?: { frameWidth: number; frameHeight: number };
};

export function costumeFileName(
  costumeId: string,
  body: CostumeBody | null,
  isMask = false,
): string {
  return `${costumeId}${body ? `_${body}` : ''}${isMask ? '_mask' : ''}`;
}

export function costumeTextureKey(req: CostumeTextureRequest): string {
  const base = `costume_${req.view}_${costumeFileName(req.costumeId, req.body, req.isMask)}`;
  return req.maskHatId ? `${base}__mask_${req.maskHatId}` : base;
}

export function costumeAssetPath(req: CostumeTextureRequest): string {
  return `${COSTUME_ASSET_FOLDER}/${req.view}/${costumeFileName(req.costumeId, req.body, req.isMask)}.png`;
}

export function genderToBody(gender: number): CostumeBody {
  return gender === 1 ? 'm' : 'f';
}

export function coveringHatId(
  equip: EquipData,
  getMaster: (id: string) => CostumeMasterEntry | null,
): string | null {
  const { hat } = equip;
  return hat && getMaster(hat.costumeId)?.coversHair ? hat.costumeId : null;
}

export function defaultCostumeRequests(
  costumeIds: string[],
  getMaster: (id: string) => CostumeMasterEntry | null,
): CostumeTextureRequest[] {
  return costumeIds.flatMap((costumeId) => {
    const entry = getMaster(costumeId);
    if (!entry?.isDefault) return [];
    const bodies: CostumeBody[] = entry.body === 'both' ? ['m', 'f'] : [entry.body];
    return COSTUME_VIEWS.flatMap((view) =>
      bodies.map((body) => ({ view, costumeId, body, maskHatId: null })),
    );
  });
}

export function equipCostumeRequests(
  equip: EquipData,
  body: CostumeBody,
  getMaster: (id: string) => CostumeMasterEntry | null,
): CostumeTextureRequest[] {
  const hatId = coveringHatId(equip, getMaster);
  return (Object.entries(equip) as [CostumeSlot, EquipSlotData | undefined][]).flatMap(
    ([slot, data]) => {
      if (!data) return [];
      const maskHatId = MASKED_SLOTS.includes(slot) ? hatId : null;
      return COSTUME_VIEWS.map((view) => ({ view, costumeId: data.costumeId, body, maskHatId }));
    },
  );
}

export function vehicleTextureRequest(
  view: CostumeView,
  vehicleId: string,
  entry: VehicleMasterEntry,
): CostumeTextureRequest {
  return {
    view,
    costumeId: vehicleId,
    body: null,
    maskHatId: null,
    frame: { frameWidth: entry.frameWidth, frameHeight: entry.frameHeight },
  };
}

export function applyCostumePalette(
  sprite: Phaser.GameObjects.Sprite | Phaser.GameObjects.Image,
  master: MasterData,
  colorA: string | null,
  colorB: string | null,
): void {
  sprite.setPipeline(PALETTE_SWAP_PIPELINE_KEY);
  sprite.setTint(encodePaletteTint(master.getPaletteIndex(colorA), master.getPaletteIndex(colorB)));
}

export class CostumeTextures {
  private readonly pending = new Map<string, Promise<string | null>>();

  private readonly failed = new Set<string>();

  constructor(private readonly scene: Phaser.Scene) {}

  has(req: CostumeTextureRequest): boolean {
    return this.scene.textures.exists(costumeTextureKey(req));
  }

  ensure(req: CostumeTextureRequest): Promise<string | null> {
    return this.request(req, true);
  }

  queue(reqs: CostumeTextureRequest[]): void {
    reqs.forEach((req) => this.request(req, false));
  }

  preload(reqs: CostumeTextureRequest[]): Promise<(string | null)[]> {
    return Promise.all(reqs.map((req) => this.request(req, true)));
  }

  private request(req: CostumeTextureRequest, startLoader: boolean): Promise<string | null> {
    if (req.maskHatId) return this.bake(req, req.maskHatId, startLoader);
    const key = costumeTextureKey(req);
    if (this.scene.textures.exists(key)) return Promise.resolve(key);
    if (this.failed.has(key)) return Promise.resolve(null);

    const inflight = this.pending.get(key);
    if (inflight) {
      if (startLoader) this.scene.load.start();
      return inflight;
    }

    const url = assetUrlSafe(costumeAssetPath(req));
    if (!url) {
      this.failed.add(key);
      console.warn(`[CostumeTextures] asset not found: ${costumeAssetPath(req)}`);
      return Promise.resolve(null);
    }

    const { load } = this.scene;
    const completeEvent = `${Phaser.Loader.Events.FILE_KEY_COMPLETE}spritesheet-${key}`;

    const promise = new Promise<string | null>((resolve) => {
      const listeners: { complete?: () => void; error?: (file: Phaser.Loader.File) => void } = {};
      const finish = (result: string | null) => {
        load.off(completeEvent, listeners.complete);
        load.off(Phaser.Loader.Events.FILE_LOAD_ERROR, listeners.error);
        this.pending.delete(key);
        resolve(result);
      };
      listeners.complete = () => finish(key);
      listeners.error = (file) => {
        if (file.key === key) finish(null);
      };
      load.once(completeEvent, listeners.complete);
      load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, listeners.error);
      load.spritesheet(key, url, req.frame ?? COSTUME_FRAME[req.view]);
    });

    this.pending.set(key, promise);
    if (startLoader) load.start();
    return promise;
  }

  private bake(
    req: CostumeTextureRequest,
    maskHatId: string,
    startLoader: boolean,
  ): Promise<string | null> {
    const key = costumeTextureKey(req);
    if (this.scene.textures.exists(key)) return Promise.resolve(key);

    const inflight = this.pending.get(key);
    if (inflight) {
      if (startLoader) this.scene.load.start();
      return inflight;
    }

    const promise = Promise.all([
      this.request({ ...req, maskHatId: null }, startLoader),
      this.request(
        { view: req.view, costumeId: maskHatId, body: req.body, maskHatId: null, isMask: true },
        startLoader,
      ),
    ]).then(([sourceKey, maskKey]) => {
      this.pending.delete(key);
      if (!sourceKey) return null;
      if (!maskKey) {
        console.warn(`[CostumeTextures] mask missing, drawing unmasked: ${key}`);
        return sourceKey;
      }
      return this.composeMasked(key, sourceKey, maskKey, req.frame ?? COSTUME_FRAME[req.view]);
    });

    this.pending.set(key, promise);
    return promise;
  }

  private composeMasked(
    key: string,
    sourceKey: string,
    maskKey: string,
    frame: { frameWidth: number; frameHeight: number },
  ): string {
    const { textures } = this.scene;
    if (textures.exists(key)) return key;
    const source = textures.get(sourceKey).getSourceImage() as CanvasImageSource & {
      width: number;
      height: number;
    };
    const mask = textures.get(maskKey).getSourceImage() as CanvasImageSource;
    const canvas = document.createElement('canvas');
    canvas.width = source.width;
    canvas.height = source.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return sourceKey;
    ctx.drawImage(source, 0, 0);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(mask, 0, 0);
    const texture = textures.addCanvas(key, canvas);
    if (!texture) return sourceKey;
    textures.addSpriteSheet(key, texture, frame);
    return key;
  }
}
