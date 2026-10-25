import { BaseUi } from '@poposafari/core';
import { GameScene } from '@poposafari/scenes';
import {
  DEPTH,
  IMenuItem,
  KEY,
  SFX,
  TEXTCOLOR,
  TEXTSHADOW,
  TEXTSTYLE,
  TEXTURE,
} from '@poposafari/types';
import { addBlinkingBadge, addContainer, addImage, addText, addWindow } from '@poposafari/utils';
import i18next from '@poposafari/i18n';
import { MenuListUi } from '../menu/menu-list.ui';
import {
  POKEDEX_REWARDS,
  isPokedexRewardEmpty,
  sumPokedexRewards,
  type PokedexReward,
  type PokedexRewardState,
  type PokedexRewardStep,
} from './pokedex-reward.data';

export const CLAIM_ALL_KEY = 'claimAll';

const PANEL_WIDTH = 1600;
const PANEL_HEIGHT = 900;
const LIST_OFFSET_X = -340;
const LIST_OFFSET_Y = 95;
const LIST_WIDTH = 800;
const LIST_VISIBLE_COUNT = 5;
const DETAIL_X = 440;
const DETAIL_TOP_Y = -200;
const DETAIL_LINE_GAP = 110;
const DETAIL_ICON_X = 160;
const DETAIL_TEXT_X = 220;
const TITLE_ARROW_GAP = 50;
const BADGE_GAP = 6;

const STATE_LABEL_KEYS: Record<PokedexRewardState, string> = {
  claimed: 'etc:pokedexRewardClaimed',
  claimable: 'etc:pokedexRewardClaimable',
  locked: 'etc:pokedexRewardLocked',
  preparing: 'etc:pokedexRewardPreparing',
};

export interface PokedexRewardRow {
  step: PokedexRewardStep;
  state: PokedexRewardState;
}

export interface PokedexRewardContent {
  title: string;
  progress: string;
  rows: PokedexRewardRow[];
  pageBadges: { prev: boolean; next: boolean };
}

export type PokedexRewardSelection =
  | { type: 'claim'; rewardIds: string[]; cursorIndex: number }
  | { type: 'page'; delta: -1 | 1 };

class PokedexRewardListUi extends MenuListUi {
  private pageShift: -1 | 1 | null = null;

  protected handleCustomInput(key: string): void {
    if (key !== KEY.LEFT && key !== KEY.RIGHT) return;
    this.scene.getAudio().playEffect(SFX.CURSOR_0);
    this.pageShift = key === KEY.LEFT ? -1 : 1;
    this.finish(null);
  }

  consumePageShift(): -1 | 1 | null {
    const shift = this.pageShift;
    this.pageShift = null;
    return shift;
  }

  setItemsAt(items: IMenuItem[], cursorIndex: number): void {
    this.setItems(items);
    const index = Math.max(0, Math.min(items.length - 1, cursorIndex));
    this.cursorIndex = index;
    this.scrollIndex = Math.max(0, index - this.config.visibleCount + 1);
    this.refreshList();
  }

  getCursorIndex(): number {
    return this.cursorIndex;
  }
}

export class PokedexRewardUi extends BaseUi {
  scene: GameScene;

  private panel!: GWindow;
  private titleText!: GText;
  private arrowLeft!: GText;
  private arrowRight!: GText;
  private arrowLeftBadge!: GImage;
  private arrowRightBadge!: GImage;
  private progressText!: GText;
  private detailHeading!: GText;
  private detailContainer!: GContainer;
  private stepList: PokedexRewardListUi;

  private rows: PokedexRewardRow[] = [];

  constructor(scene: GameScene) {
    super(scene, scene.getInputManager(), DEPTH.MESSAGE);
    this.scene = scene;
    this.createLayout();

    this.stepList = new PokedexRewardListUi(scene, scene.getInputManager(), {
      x: scene.scale.width / 2 + LIST_OFFSET_X,
      y: scene.scale.height / 2 + LIST_OFFSET_Y,
      width: LIST_WIDTH,
      visibleCount: LIST_VISIBLE_COUNT,
      itemHeight: 0,
    });
    this.stepList.setWindowVisible(false);
    this.stepList.onCursorMove = (index) => this.updateDetail(index);
  }

  createLayout(): void {
    const scene = this.scene;

    this.panel = addWindow(
      scene,
      scene.getOption().getWindow(),
      0,
      0,
      PANEL_WIDTH,
      PANEL_HEIGHT,
      4,
      16,
      16,
      16,
      16,
    );

    this.titleText = addText(
      scene,
      0,
      -PANEL_HEIGHT / 2 + 65,
      '',
      70,
      '100',
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    ).setOrigin(0.5, 0.5);

    this.arrowLeft = this.createTitleText('←');
    this.arrowRight = this.createTitleText('→');
    this.arrowLeftBadge = this.createBadge();
    this.arrowRightBadge = this.createBadge();

    this.progressText = addText(
      scene,
      0,
      -PANEL_HEIGHT / 2 + 145,
      '',
      60,
      '100',
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    ).setOrigin(0.5, 0.5);

    this.detailHeading = addText(
      scene,
      DETAIL_X,
      DETAIL_TOP_Y,
      i18next.t('etc:pokedexReward'),
      60,
      '100',
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    ).setOrigin(0.5, 0.5);

    this.detailContainer = addContainer(scene, DEPTH.MESSAGE, 0, 0);

    this.add([
      this.panel,
      this.titleText,
      this.arrowLeft,
      this.arrowRight,
      this.arrowLeftBadge,
      this.arrowRightBadge,
      this.progressText,
      this.detailHeading,
      this.detailContainer,
    ]);
  }

  private createTitleText(text: string): GText {
    return addText(
      this.scene,
      0,
      this.titleText.y,
      text,
      70,
      '100',
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    ).setOrigin(0.5, 0.5);
  }

  private createBadge(): GImage {
    return addBlinkingBadge(this.scene, 0, this.titleText.y).setVisible(false);
  }

  private layoutTitleArrows(pageBadges: PokedexRewardContent['pageBadges']): void {
    const halfTitle = this.titleText.displayWidth / 2;
    this.arrowLeft.setX(-halfTitle - TITLE_ARROW_GAP - this.arrowLeft.displayWidth / 2);
    this.arrowRight.setX(halfTitle + TITLE_ARROW_GAP + this.arrowRight.displayWidth / 2);
    this.arrowLeftBadge
      .setX(this.arrowLeft.x + this.arrowLeft.displayWidth / 2 + BADGE_GAP)
      .setVisible(pageBadges.prev);
    this.arrowRightBadge
      .setX(this.arrowRight.x + this.arrowRight.displayWidth / 2 + BADGE_GAP)
      .setVisible(pageBadges.next);
  }

  setContent(content: PokedexRewardContent, cursorIndex: number): void {
    this.rows = content.rows;
    this.panel.setTexture(this.scene.getOption().getWindow());
    this.titleText.setText(content.title);
    this.layoutTitleArrows(content.pageBadges);
    this.progressText.setText(content.progress);
    this.detailHeading.setText(i18next.t('etc:pokedexReward'));

    const hasClaimable = content.rows.some((r) => r.state === 'claimable');
    const items: IMenuItem[] = content.rows.map(({ step, state }) => ({
      key: step.id,
      label: `${step.threshold}%`,
      valueParts: [
        {
          text: i18next.t(STATE_LABEL_KEYS[state]),
          color: state === 'claimable' ? TEXTCOLOR.SIG_0 : TEXTCOLOR.LIGHT_GRAY,
        },
      ],
      disabled: state !== 'claimable',
    }));
    items.push({
      key: CLAIM_ALL_KEY,
      label: i18next.t('etc:pokedexRewardClaimAll'),
      disabled: !hasClaimable,
    });

    this.stepList.setItemsAt(items, cursorIndex);
    this.updateDetail(this.stepList.getCursorIndex());
  }

  async waitForSelect(): Promise<PokedexRewardSelection | null> {
    const selected = await this.stepList.waitForSelect();
    this.inputManager.pop(this.stepList);
    const pageShift = this.stepList.consumePageShift();
    if (pageShift) return { type: 'page', delta: pageShift };
    if (!selected) return null;

    const cursorIndex = this.stepList.getCursorIndex();
    if (selected.key === CLAIM_ALL_KEY) {
      const rewardIds = this.rows.filter((r) => r.state === 'claimable').map((r) => r.step.id);
      return { type: 'claim', rewardIds, cursorIndex };
    }
    return { type: 'claim', rewardIds: [selected.key], cursorIndex };
  }

  private updateDetail(index: number): void {
    this.detailContainer.removeAll(true);

    const row = this.rows[index];
    let reward: PokedexReward;
    if (row) {
      const stepReward = POKEDEX_REWARDS[row.step.id];
      if (isPokedexRewardEmpty(stepReward)) {
        this.addDetailLine(0, null, i18next.t('etc:pokedexRewardPreparing'));
        return;
      }
      reward = stepReward;
    } else {
      reward = sumPokedexRewards(
        this.rows.filter((r) => r.state === 'claimable').map((r) => r.step.id),
      );
    }

    reward.items.forEach(({ itemId, quantity }, i) => {
      const name = i18next.t(`item:${itemId}.name`, { defaultValue: itemId });
      const iconKey = this.scene.textures.exists(itemId) ? itemId : TEXTURE.ICON_CANDY;
      this.addDetailLine(i, iconKey, `${name} x${quantity}`);
    });
    if (reward.exp > 0) {
      this.addDetailLine(
        reward.items.length,
        TEXTURE.ICON_LV,
        `${i18next.t('trainer:rewardTitle')} ${reward.exp.toLocaleString()}`,
      );
    }
  }

  private addDetailLine(index: number, iconKey: string | null, text: string): void {
    const y = DETAIL_TOP_Y + DETAIL_LINE_GAP * (index + 1);
    if (iconKey) {
      this.detailContainer.add(
        addImage(this.scene, iconKey, undefined, DETAIL_ICON_X, y).setScale(3),
      );
    }
    const label = addText(
      this.scene,
      iconKey ? DETAIL_TEXT_X : DETAIL_X,
      y,
      text,
      50,
      '100',
      iconKey ? 'left' : 'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    label.setOrigin(iconKey ? 0 : 0.5, 0.5);
    this.detailContainer.add(label);
  }

  hide(): void {
    this.stepList.hide();
    super.hide();
  }

  destroy(fromScene?: boolean): void {
    this.stepList.destroy(fromScene);
    super.destroy(fromScene);
  }

  onInput(_key: string): void {}

  errorEffect(_errorMsg: string): void {}

  waitForInput(): Promise<never> {
    return new Promise(() => {});
  }
}
