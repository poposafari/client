import { GameScene } from '@poposafari/scenes';
import { SFX, TEXTCOLOR } from '@poposafari/types';

export type DurationScaler = (ms: number) => number;

const keepDuration: DurationScaler = (ms) => ms;

export function playLevelUpFlash(
  scene: GameScene,
  levelText: Phaser.GameObjects.Text,
  newLevel: number,
  scaleDuration: DurationScaler = keepDuration,
): Promise<void> {
  scene.getAudio().playEffect(SFX.EXP_FULL);
  levelText.setText(`${newLevel}`);
  return new Promise<void>((resolve) => {
    scene.tweens.add({
      targets: levelText,
      scale: { from: 1.35, to: 1.0 },
      duration: scaleDuration(240),
      ease: 'Back.easeOut',
      onComplete: () => resolve(),
    });
  });
}

export interface RankChangeEffectOptions {
  baseY: number;
  applyLabel: () => void;
  scaleDuration?: DurationScaler;
}

export async function playRankChangeEffect(
  scene: GameScene,
  text: Phaser.GameObjects.Text,
  options: RankChangeEffectOptions,
): Promise<void> {
  const scaleDuration = options.scaleDuration ?? keepDuration;

  await new Promise<void>((resolve) => {
    scene.tweens.add({
      targets: text,
      y: options.baseY - 20,
      alpha: 0,
      duration: scaleDuration(200),
      ease: 'Cubic.easeIn',
      onComplete: () => resolve(),
    });
  });

  scene.getAudio().playEffect(SFX.LEVEL_UP);
  options.applyLabel();
  text.setY(options.baseY);
  text.setAlpha(1);
  text.setColor(TEXTCOLOR.YELLOW);

  const from = Phaser.Display.Color.HexStringToColor(TEXTCOLOR.YELLOW);
  const to = Phaser.Display.Color.HexStringToColor(TEXTCOLOR.WHITE);
  await new Promise<void>((resolve) => {
    scene.tweens.addCounter({
      from: 0,
      to: 100,
      duration: scaleDuration(360),
      ease: 'Back.easeOut',
      onUpdate: (tween) => {
        const t = Phaser.Math.Clamp(tween.getValue() ?? 0, 0, 100);
        text.setScale(1.6 - 0.6 * (t / 100));
        const c = Phaser.Display.Color.Interpolate.ColorWithColor(from, to, 100, t);
        text.setColor(Phaser.Display.Color.RGBToString(c.r, c.g, c.b, 255, '#'));
      },
      onComplete: () => {
        text.setScale(1);
        text.setColor(TEXTCOLOR.WHITE);
        resolve();
      },
    });
  });
}
