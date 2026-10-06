import type { MapConfig } from '@poposafari/core/map.registry';
import { GameScene } from '@poposafari/scenes';
import { OptionKey, TEXTURE } from '@poposafari/types';
import { addImage } from '@poposafari/utils';
import { OVERWORLD_DOOR } from './maps/door';

const MINIMAP_RADIUS = 12;
const MINIMAP_CELL = 11;
const MINIMAP_CIRCLE_RADIUS = MINIMAP_RADIUS + 0.5;
const MINIMAP_SCALE = 0.8;

export const HUD_CIRCLE_HOLE_RADIUS = 22.5;
const FRAME_SCALE = 5;
const BG_RADIUS = (HUD_CIRCLE_HOLE_RADIUS * FRAME_SCALE) / MINIMAP_SCALE;

const BG_COLOR = 0x000000;
const BG_ALPHA = 0.5;

const WALL_COLOR = 0xffffff;
const WALL_ALPHA = 0.8;
const WALL_SIZE = 9;
const TILE_KEY_STRIDE = 4096;

const DOOR_COLOR = 0xffd93b;
const WILD_COLOR = 0xff4040;
const ITEM_COLOR = 0x4cd964;
const OTHER_COLOR = 0x5ac8fa;
const SELF_COLOR = 0xffffff;
const SELF_OUTLINE_COLOR = 0x000000;

const DOOR_HALF = 4;
const DOT_RADIUS = 4;
const SELF_RADIUS = 5;
const SELF_OUTLINE_WIDTH = 2;

export type MinimapPoint = { x: number; y: number };
export type MinimapPointProvider = () => ReadonlyArray<MinimapPoint>;

function tileKey(x: number, y: number): number {
  return y * TILE_KEY_STRIDE + x;
}

function withinWindow(dx: number, dy: number): boolean {
  return dx * dx + dy * dy <= MINIMAP_CIRCLE_RADIUS * MINIMAP_CIRCLE_RADIUS;
}

export function collectDoorTiles(config: MapConfig): MinimapPoint[] {
  const tiles: MinimapPoint[] = [];
  for (const door of config.doors) {
    const pos = OVERWORLD_DOOR[door.startId];
    if (pos) tiles.push({ x: pos.x, y: pos.y });
  }
  return tiles;
}

export class MinimapContainer extends Phaser.GameObjects.Container {
  scene: GameScene;
  private graphics: Phaser.GameObjects.Graphics;
  private doorCache = new Map<string, MinimapPoint[]>();
  private wallCache = new Map<string, Set<number>>();
  private otherPlayerProvider: MinimapPointProvider = () => [];
  private blockingTileProvider: MinimapPointProvider = () => [];

  constructor(scene: GameScene, x = 0, y = 0) {
    super(scene, x, y);
    this.scene = scene;
    this.setScrollFactor(0);

    this.setScale(MINIMAP_SCALE);

    this.graphics = scene.add.graphics();
    const frame = addImage(scene, TEXTURE.HUD_CIRCLE, undefined, 0, 0).setScale(
      FRAME_SCALE / MINIMAP_SCALE,
    );
    this.add([this.graphics, frame]);

    scene.add.existing(this);
  }

  setOtherPlayerProvider(provider: MinimapPointProvider): void {
    this.otherPlayerProvider = provider;
  }

  setBlockingTileProvider(provider: MinimapPointProvider): void {
    this.blockingTileProvider = provider;
    this.wallCache.clear();
  }

  refresh(mapKey: string, tileX: number, tileY: number): void {
    const option = this.scene.getOption();
    if (option.getOption(OptionKey.MINIMAP) === 1) {
      this.setVisible(false);
      return;
    }
    this.setVisible(true);

    const g = this.graphics;
    g.clear();
    this.drawBackground(g);

    const inside = (p: MinimapPoint): boolean => withinWindow(p.x - tileX, p.y - tileY);
    const toLocal = (p: MinimapPoint): MinimapPoint => ({
      x: (p.x - tileX) * MINIMAP_CELL,
      y: (p.y - tileY) * MINIMAP_CELL,
    });

    this.drawWalls(g, mapKey, tileX, tileY);

    g.fillStyle(DOOR_COLOR, 1);
    for (const door of this.getDoorTiles(mapKey)) {
      if (!inside(door)) continue;
      const l = toLocal(door);
      g.fillRect(l.x - DOOR_HALF, l.y - DOOR_HALF, DOOR_HALF * 2, DOOR_HALF * 2);
    }

    const info = this.scene.getSafariInfo().get(mapKey);

    g.fillStyle(ITEM_COLOR, 1);
    for (const item of info?.items ?? []) {
      if (item.picked || item.x === undefined || item.y === undefined) continue;
      const p = { x: item.x, y: item.y };
      if (!inside(p)) continue;
      const l = toLocal(p);
      g.fillCircle(l.x, l.y, DOT_RADIUS);
    }

    g.fillStyle(WILD_COLOR, 1);
    for (const wild of info?.wilds ?? []) {
      if (wild.caught !== 0 || wild.x === undefined || wild.y === undefined) continue;
      const p = { x: wild.x, y: wild.y };
      if (!inside(p)) continue;
      const l = toLocal(p);
      g.fillCircle(l.x, l.y, DOT_RADIUS);
    }

    g.fillStyle(OTHER_COLOR, 1);
    for (const other of this.otherPlayerProvider()) {
      if (!inside(other)) continue;
      const l = toLocal(other);
      g.fillCircle(l.x, l.y, DOT_RADIUS);
    }

    g.fillStyle(SELF_COLOR, 1);
    g.fillCircle(0, 0, SELF_RADIUS);
    g.lineStyle(SELF_OUTLINE_WIDTH, SELF_OUTLINE_COLOR, 1);
    g.strokeCircle(0, 0, SELF_RADIUS);
  }

  private drawBackground(g: Phaser.GameObjects.Graphics): void {
    g.fillStyle(BG_COLOR, BG_ALPHA);
    g.fillCircle(0, 0, BG_RADIUS);
  }

  private drawWalls(
    g: Phaser.GameObjects.Graphics,
    mapKey: string,
    tileX: number,
    tileY: number,
  ): void {
    const walls = this.getWallTiles(mapKey);
    if (walls.size === 0) return;

    g.fillStyle(WALL_COLOR, WALL_ALPHA);
    const half = WALL_SIZE / 2;
    for (let dy = -MINIMAP_RADIUS; dy <= MINIMAP_RADIUS; dy++) {
      const y = tileY + dy;
      if (y < 0) continue;
      for (let dx = -MINIMAP_RADIUS; dx <= MINIMAP_RADIUS; dx++) {
        const x = tileX + dx;
        if (x < 0 || !withinWindow(dx, dy)) continue;
        if (!walls.has(tileKey(x, y))) continue;
        g.fillRect(dx * MINIMAP_CELL - half, dy * MINIMAP_CELL - half, WALL_SIZE, WALL_SIZE);
      }
    }
  }

  private getWallTiles(mapKey: string): Set<number> {
    const cached = this.wallCache.get(mapKey);
    if (cached) return cached;
    const walls = new Set<number>();
    for (const tile of this.blockingTileProvider()) walls.add(tileKey(tile.x, tile.y));
    this.wallCache.set(mapKey, walls);
    return walls;
  }

  private getDoorTiles(mapKey: string): MinimapPoint[] {
    const cached = this.doorCache.get(mapKey);
    if (cached) return cached;
    const config = this.scene.getMapRegistry().get(mapKey);
    const tiles = config ? collectDoorTiles(config) : [];
    this.doorCache.set(mapKey, tiles);
    return tiles;
  }
}
