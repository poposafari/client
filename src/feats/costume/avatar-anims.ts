import type { AvatarDirection } from '@poposafari/types';
import { createSpriteAnimation } from '@poposafari/utils';

const DIRECTION_BLOCKS: readonly AvatarDirection[] = ['down', 'left', 'right', 'up'];

type Motion = 'walk' | 'running' | 'ride' | 'surf';

const MOTION_BASE: Record<Motion, number> = { walk: 0, running: 16, ride: 32, surf: 48 };

const MOTION_STEPS: Record<Motion, [number, number][]> = {
  walk: [
    [1, 0],
    [3, 2],
  ],
  running: [
    [1, 0],
    [3, 2],
    [2, 2],
  ],
  ride: [
    [2, 2],
    [1, 0],
    [2, 2],
    [3, 2],
    [2, 2],
  ],
  surf: [
    [1, 0],
    [3, 2],
  ],
};

export function frameDirection(frameIndex: number): AvatarDirection {
  return DIRECTION_BLOCKS[Math.floor(frameIndex / 4) % 4];
}

export function ensureOverworldAvatarAnims(scene: Phaser.Scene, textureKey: string): void {
  (Object.keys(MOTION_STEPS) as Motion[]).forEach((motion) => {
    DIRECTION_BLOCKS.forEach((dir, dirIndex) => {
      const base = MOTION_BASE[motion] + dirIndex * 4;
      MOTION_STEPS[motion].forEach(([a, b], step) => {
        const key = `${textureKey}_${motion}_${dir}_${step}`;
        if (scene.anims.exists(key)) return;
        createSpriteAnimation(
          scene,
          key,
          `player_overworld_${motion}_${dir}_${step}`,
          scene.anims.generateFrameNumbers(textureKey, { frames: [base + a, base + b] }),
        );
      });
    });
  });
}

export function ensureDirectionLoopAnim(
  scene: Phaser.Scene,
  textureKey: string,
  direction: AvatarDirection,
  framesPerDirection: number,
  fps: number,
): string {
  const key = `${textureKey}_loop_${direction}`;
  if (!scene.anims.exists(key)) {
    const start = DIRECTION_BLOCKS.indexOf(direction) * framesPerDirection;
    scene.anims.create({
      key,
      frames: scene.anims.generateFrameNumbers(textureKey, {
        start,
        end: start + framesPerDirection - 1,
      }),
      frameRate: fps,
      repeat: -1,
    });
  }
  return key;
}
