import { AvatarLayers } from '@poposafari/feats/costume/avatar-layers';
import { GameScene } from '@poposafari/scenes';
import type { CostumeBody, EquipData } from '@poposafari/types';

const PREVIEW_SCALE = 4.5;

export class CostumePreview extends Phaser.GameObjects.Container {
  scene: GameScene;

  private layers: AvatarLayers | null = null;

  constructor(scene: GameScene) {
    super(scene, 0, 0);
    this.scene = scene;
    this.setScrollFactor(0);
    this.setVisible(true);
    scene.add.existing(this);
  }

  setAvatar(body: CostumeBody, equip: EquipData): void {
    this.layers?.destroy();
    this.layers = new AvatarLayers(this.scene, {
      view: 'back',
      body,
      equip,
      container: this,
      x: 0,
      y: 0,
      scale: PREVIEW_SCALE,
      originY: 0.5,
    });
  }

  destroy(fromScene?: boolean): void {
    this.layers?.destroy();
    this.layers = null;
    super.destroy(fromScene);
  }
}
