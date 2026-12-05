import { ForegroundConfig, LayerConfig } from '@poposafari/core/map.registry';
import { DEPTH, TILE } from '@poposafari/types';

interface MapLayout {
  tilesets: string[];
  layers: LayerConfig[];
  foreground: ForegroundConfig[];
}

const layersOf = (textures: string[]): LayerConfig[] =>
  textures.map((texture, idx) => ({ idx, texture, depth: DEPTH.GROUND + idx }));

const foregroundOf = (indices: number[], texture: string[]): ForegroundConfig[] =>
  indices.map((idx) => ({ idx, texture, depth: DEPTH.FOREGROUND }));

const OUTDOOR_TILESETS = [
  TILE.OUTDOOR_FLOOR,
  TILE.OUTDOOR_EDGE,
  TILE.OUTDOOR_URBAN,
  TILE.OUTDOOR_OBJECT,
  TILE.OUTDOOR_OBJECT_URBAN,
];

export const OUTDOOR_LAYOUT: MapLayout = {
  tilesets: OUTDOOR_TILESETS,
  layers: layersOf([
    TILE.OUTDOOR_FLOOR,
    TILE.OUTDOOR_FLOOR,
    TILE.OUTDOOR_EDGE,
    TILE.OUTDOOR_EDGE,
    TILE.OUTDOOR_EDGE,
    TILE.OUTDOOR_EDGE,
    TILE.OUTDOOR_URBAN,
    TILE.OUTDOOR_URBAN,
    TILE.OUTDOOR_OBJECT,
    TILE.OUTDOOR_OBJECT,
    TILE.OUTDOOR_OBJECT,
    TILE.OUTDOOR_OBJECT,
    TILE.OUTDOOR_OBJECT_URBAN,
    TILE.OUTDOOR_OBJECT_URBAN,
  ]),
  foreground: foregroundOf([16, 17, 18, 19], OUTDOOR_TILESETS),
};

export const INDOOR_LAYOUT: MapLayout = {
  tilesets: [TILE.INDOOR_FLOOR, TILE.INDOOR_OBJECT],
  layers: layersOf([TILE.INDOOR_FLOOR, TILE.INDOOR_FLOOR, TILE.INDOOR_OBJECT, TILE.INDOOR_OBJECT]),
  foreground: foregroundOf([6, 7], [TILE.INDOOR_OBJECT]),
};
