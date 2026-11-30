import type { GameScene } from '@poposafari/scenes/game.scene';
import { DEPTH, EASE, TEXTURE } from '@poposafari/types';
import { addContainer, addImage, addSprite } from '@poposafari/utils';
import { getPokemonTexture } from '@poposafari/utils/string';
import { AvatarLayers } from '@poposafari/feats/costume/avatar-layers';
import { bodyOfGender, normalizeEquip } from '@poposafari/feats/costume/avatar-equip';
import type { BattleContext } from '../battle.types';
import {
  PLAYER_BASE,
  PLAYER_CONTAINER,
  PLAYER_SPRITE,
  THROW_ITEM,
  WILD_BASE,
  WILD_CONTAINER,
  WILD_SHADOW,
  WILD_SPRITE,
  resolveBattleTime,
} from '../battle.constants';
import { scaled } from '../anim/timing';
import { SAFARI_BALL_ID, ballThrowTexture } from '../ball-rules';

export class BattleSpriteUi extends Phaser.GameObjects.Container {
  private playerContainer!: Phaser.GameObjects.Container;
  private wildContainer!: Phaser.GameObjects.Container;

  private playerBase!: Phaser.GameObjects.Image;
  private playerAvatar: AvatarLayers | null = null;

  private wildBase!: Phaser.GameObjects.Image;
  private wildShadow!: Phaser.GameObjects.Image;
  private wildSprite!: Phaser.GameObjects.Image;
  private throwItem!: Phaser.GameObjects.Sprite;

  constructor(scene: GameScene) {
    super(scene, 0, 0);
    this.setScrollFactor(0);
    this.setDepth(DEPTH.HUD + 1);
    scene.add.existing(this);
  }

  override destroy(fromScene?: boolean): void {
    this.playerAvatar?.destroy();
    this.playerAvatar = null;
    super.destroy(fromScene);
  }

  build(ctx: BattleContext): void {
    const scene = this.scene as GameScene;
    const { height } = scene.cameras.main;

    // ── 야생 컨테이너 ─────────────────────────────────
    this.wildContainer = addContainer(
      scene,
      0,
      WILD_CONTAINER.x,
      height / 2 + WILD_CONTAINER.yOffset,
    );

    const time = resolveBattleTime(ctx.locationLabel, ctx.time);

    const wildBaseKey = `eb_${ctx.area}_${time}`;
    this.wildBase = addImage(scene, wildBaseKey, undefined, WILD_BASE.x, WILD_BASE.y).setScale(
      WILD_BASE.scale,
    );
    this.wildContainer.add(this.wildBase);

    const wildTex = getPokemonTexture(
      'sprite',
      ctx.wild.pokedexId,
      { isShiny: ctx.wild.isShiny, isFemale: ctx.wild.gender === 2 },
      scene,
    );

    this.wildSprite = addImage(
      scene,
      wildTex.key,
      wildTex.frame,
      WILD_SPRITE.x,
      WILD_SPRITE.y,
    ).setScale(WILD_SPRITE.scale);

    this.applyVisibleFeetOrigin(this.wildSprite);

    this.wildShadow = addImage(scene, wildTex.key, wildTex.frame, WILD_BASE.x, WILD_BASE.y)
      .setScale(WILD_SPRITE.scale, WILD_SPRITE.scale * 0.3)
      .setOrigin(0.5, 0.5)
      .setFlipY(true)
      .setTintFill(0x000000)
      .setAlpha(WILD_SHADOW.alpha);

    this.wildContainer.add(this.wildShadow);
    this.wildContainer.add(this.wildSprite);

    this.add(this.wildContainer);

    // ── 플레이어 컨테이너 ─────────────────────────────
    this.playerContainer = addContainer(
      scene,
      0,
      PLAYER_CONTAINER.x,
      height / 2 + PLAYER_CONTAINER.yOffset,
    );

    const platformKey = `pb_${ctx.area}_${time}`;
    this.playerBase = addImage(
      scene,
      platformKey,
      undefined,
      PLAYER_BASE.x,
      PLAYER_BASE.y,
    ).setScale(PLAYER_BASE.scale);
    this.playerContainer.add(this.playerBase);

    const user = scene.getUser();
    const body = bodyOfGender(user?.getProfile()?.gender);
    this.playerAvatar = new AvatarLayers(scene, {
      view: 'back',
      body,
      equip: normalizeEquip(scene.getMasterData(), user?.getEquip(), body).equip,
      container: this.playerContainer,
      x: PLAYER_SPRITE.x,
      y: PLAYER_SPRITE.y,
      scale: PLAYER_SPRITE.scale,
      originY: 0.5,
      frame: 0,
    });

    this.add(this.playerContainer);

    // ── 던질 아이템 (볼/먹이/돌 공용 슬롯). 시작 위치 = throw start. ──
    this.throwItem = addSprite(
      scene,
      ballThrowTexture(SAFARI_BALL_ID),
      undefined,
      THROW_ITEM.startX,
      THROW_ITEM.startY,
    )
      .setScale(2.4)
      .setVisible(false)
      .setOrigin(0.5, 1);
    this.wildContainer.add(this.throwItem);

    this.setVisible(false);
  }

  show(): void {
    this.setVisible(true);
  }

  hide(): void {
    this.setVisible(false);
  }

  /** 플랫폼 이미지를 새 시간대로 크로스페이드 전환한다. */
  crossfadePlatforms(area: string, newTime: string, duration: number = 2000): void {
    const scene = this.scene as GameScene;
    this.crossfadeImage(
      this.playerContainer,
      this.playerBase,
      `pb_${area}_${newTime}`,
      duration,
      (img) => {
        this.playerBase = img;
      },
    );
    this.crossfadeImage(
      this.wildContainer,
      this.wildBase,
      `eb_${area}_${newTime}`,
      duration,
      (img) => {
        this.wildBase = img;
      },
    );
  }

  private crossfadeImage(
    container: Phaser.GameObjects.Container,
    oldImg: Phaser.GameObjects.Image,
    newKey: string,
    duration: number,
    setter: (img: Phaser.GameObjects.Image) => void,
  ): void {
    const scene = this.scene as GameScene;
    if (!scene.textures.exists(newKey)) return;
    if (oldImg.texture.key === newKey) return;

    const newImg = addImage(scene, newKey, undefined, oldImg.x, oldImg.y).setScale(
      oldImg.scaleX,
      oldImg.scaleY,
    );
    newImg.setAlpha(0);
    const idx = container.getIndex(oldImg);
    container.addAt(newImg, idx + 1);

    scene.tweens.add({
      targets: newImg,
      alpha: 1,
      duration,
      ease: 'Linear',
      onUpdate: () => {
        newImg.x = oldImg.x;
        newImg.y = oldImg.y;
        newImg.setScale(oldImg.scaleX, oldImg.scaleY);
      },
      onComplete: () => {
        oldImg.destroy();
        setter(newImg);
      },
    });
  }

  // Step 3 연출에서 직접 다룰 핸들들 노출.
  getPlayerContainer() {
    return this.playerContainer;
  }
  getPlayerBase() {
    return this.playerBase;
  }
  getPlayerSpriteLayers(): Phaser.GameObjects.Sprite[] {
    return this.playerAvatar?.getSprites() ?? [];
  }
  getWildContainer() {
    return this.wildContainer;
  }
  getWildSprite() {
    return this.wildSprite;
  }
  getWildShadow() {
    return this.wildShadow;
  }
  getWildBase() {
    return this.wildBase;
  }
  getThrowItem() {
    return this.throwItem;
  }

  resetWildOrigin(): void {
    this.applyVisibleFeetOrigin(this.wildSprite);
  }

  private applyVisibleFeetOrigin(img: Phaser.GameObjects.Image, originX: number = 0.5): void {
    const f = img.frame as Phaser.Textures.Frame;
    if (f.trimmed && f.realWidth > 0 && f.realHeight > 0) {
      const ox = (f.x + f.width * originX) / f.realWidth;
      const oy = (f.y + f.height) / f.realHeight;
      img.setOrigin(ox, oy);
    } else {
      img.setOrigin(originX, 1);
    }
  }

  async playPlayerBackThrowAnim(duration: number = 650): Promise<void> {
    const scene = this.scene as GameScene;
    const avatar = this.playerAvatar;
    if (!avatar) return;

    const frameCount = 5;

    const proxy = { t: 0 };
    let lastIdx = -1;

    await new Promise<void>((resolve) => {
      scene.tweens.add({
        targets: proxy,
        t: 1,
        duration: scaled(duration),
        // ease,
        onUpdate: () => {
          // ease 로 구부러진 t 를 정수 프레임 인덱스(0..frameCount-1)에 매핑.
          const idx = Math.min(frameCount - 1, Math.max(0, Math.floor(proxy.t * frameCount)));
          if (idx === lastIdx) return;
          lastIdx = idx;
          avatar.setFrame(idx);
        },
        onComplete: () => {
          // 마지막 프레임 유지 — 이 상태에서 아이템이 throw 된다.
          // 투척 완료 후 `resetPlayerBackFrame()` 으로 복귀.
          avatar.setFrame(frameCount - 1);
          resolve();
        },
      });
    });
  }

  /** 플레이어 뒷모습을 정지 프레임(0)으로 되돌린다. 투척 완료 후 호출. */
  resetPlayerBackFrame(): void {
    this.playerAvatar?.setFrame(0);
  }

  async playWildEatAnim(): Promise<void> {
    const scene = this.scene as GameScene;
    const sprite = this.wildSprite;
    const origY = sprite.y;
    await new Promise<void>((resolve) => {
      scene.tweens.add({
        targets: sprite,
        y: origY - 30,
        duration: scaled(200),
        yoyo: true,
        repeat: 3,
        onComplete: () => {
          sprite.y = origY;
          resolve();
        },
      });
    });
  }

  async playWildAngryAnim(): Promise<void> {
    const scene = this.scene as GameScene;
    const sprite = this.wildSprite;
    const origX = sprite.x;

    sprite.setTint(0xff6666);
    await new Promise<void>((resolve) => {
      scene.tweens.add({
        targets: sprite,
        x: origX - 20,
        duration: scaled(60),
        yoyo: true,
        repeat: 5,
        onComplete: () => {
          sprite.x = origX;
          sprite.clearTint();
          resolve();
        },
      });
    });
  }
}
