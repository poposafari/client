import { GameScene } from '@poposafari/scenes';
import { GameAction, KEY, SFX, TEXTCOLOR, TEXTURE } from '@poposafari/types';
import { MenuListUi } from '../menu/menu-list.ui';

export class PokedexListUi extends MenuListUi {
  public onFilterShift?: (delta: -1 | 1) => void;
  public onMenuRequested?: () => void;

  constructor(scene: GameScene) {
    super(scene, scene.getInputManager(), {
      width: 861,
      x: 1470,
      y: 622,
      visibleCount: 7,
      itemHeight: 0,
      itemGap: 0,
      cursorWindowTexture: TEXTURE.WINDOW_CURSOR_R,
      enableOwnedIcon: true,
    });
    this.setWindowVisible(false);
    this.setDefaultColor(TEXTCOLOR.BLACK);
    this.setHighlightColor(null);
  }

  onInput(key: string, action: GameAction | null): void {
    if (action === GameAction.MENU) {
      this.onMenuRequested?.();
      return;
    }
    super.onInput(key, action);
  }

  protected handleCustomInput(key: string): void {
    if (key === KEY.LEFT) {
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      this.onFilterShift?.(-1);
    } else if (key === KEY.RIGHT) {
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      this.onFilterShift?.(1);
    }
  }
}
