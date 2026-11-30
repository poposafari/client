import type { MasterData } from '@poposafari/core/master.data.ts';
import type {
  CostumeBody,
  CostumeMasterEntry,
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

export type CostumeTextureRequest = {
  view: CostumeView;
  costumeId: string;
  body: CostumeBody | null;
  hatVariant: boolean;
  frame?: { frameWidth: number; frameHeight: number };
};

export function costumeFileName(
  costumeId: string,
  body: CostumeBody | null,
  hatVariant: boolean,
): string {
  return `${costumeId}${body ? `_${body}` : ''}${hatVariant ? '_hat' : ''}`;
}

export function costumeTextureKey(req: CostumeTextureRequest): string {
  return `costume_${req.view}_${costumeFileName(req.costumeId, req.body, req.hatVariant)}`;
}

export function costumeAssetPath(req: CostumeTextureRequest): string {
  return `${COSTUME_ASSET_FOLDER}/${req.view}/${costumeFileName(req.costumeId, req.body, req.hatVariant)}.png`;
}

export function genderToBody(gender: number): CostumeBody {
  return gender === 1 ? 'm' : 'f';
}

export function isHairCoveredByHat(
  equip: EquipData,
  getMaster: (id: string) => CostumeMasterEntry | null,
): boolean {
  const { hat } = equip;
  return !!hat && !!getMaster(hat.costumeId)?.coversHair;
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
      bodies.map((body) => ({ view, costumeId, body, hatVariant: false })),
    );
  });
}

export function equipCostumeRequests(
  equip: EquipData,
  body: CostumeBody,
  getMaster: (id: string) => CostumeMasterEntry | null,
): CostumeTextureRequest[] {
  const hairCovered = isHairCoveredByHat(equip, getMaster);
  return (Object.entries(equip) as [string, EquipSlotData | undefined][]).flatMap(
    ([slot, data]) => {
      if (!data) return [];
      const hatVariant = slot === 'hair' && hairCovered;
      return COSTUME_VIEWS.map((view) => ({ view, costumeId: data.costumeId, body, hatVariant }));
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
    hatVariant: false,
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
}
