import type { GameScene } from '@poposafari/scenes/game.scene';
import { ItemDetailContainer } from '@poposafari/containers/item-detail.container';
import { DEPTH } from '@poposafari/types';
import { addWindow } from '@poposafari/utils';
import { ITEM_DETAIL } from '../battle.constants';

export class BattleItemDetailUi extends Phaser.GameObjects.Container {
  private readonly window: GWindow;
  private readonly detail: ItemDetailContainer;

  constructor(scene: GameScene) {
    const { width, height } = scene.cameras.main;
    super(scene, width / 2, height / 2);
    this.setScrollFactor(0);
    this.setDepth(DEPTH.MESSAGE_TOP + 1);
    this.setVisible(false);
    scene.add.existing(this);

    this.window = addWindow(
      scene,
      scene.getOption().getWindow(),
      0,
      ITEM_DETAIL.y,
      width,
      ITEM_DETAIL.height,
      3,
      16,
      16,
      16,
      16,
    );
    this.detail = new ItemDetailContainer(scene, {
      icon: { x: ITEM_DETAIL.icon.x, y: ITEM_DETAIL.y, scale: ITEM_DETAIL.icon.scale },
      name: { x: 0, y: 0, fontSize: ITEM_DETAIL.fontSize, visible: false },
      desc: {
        x: ITEM_DETAIL.desc.x,
        y: ITEM_DETAIL.y,
        fontSize: ITEM_DETAIL.fontSize,
        visible: true,
      },
    });
    this.detail.getDesc().setOrigin(0, 0.5).setWordWrapWidth(ITEM_DETAIL.desc.wrapWidth);
    this.add([this.window, this.detail]);
  }

  showItem(itemId: string): void {
    const scene = this.scene as GameScene;
    const zoom = scene.cameras.main.zoom;
    this.setScale(zoom > 0 ? 1 / zoom : 1);
    this.window.setTexture(scene.getOption().getWindow());
    this.detail.update(itemId);
    this.setVisible(true);
  }

  hide(): void {
    this.setVisible(false);
  }
}
