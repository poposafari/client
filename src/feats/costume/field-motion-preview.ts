import i18next from '@poposafari/i18n';
import { GameScene } from '@poposafari/scenes';
import { DEPTH, SFX, TEXTSHADOW, TEXTSTYLE, TEXTURE } from '@poposafari/types';
import type { AvatarDirection, CostumeBody, EquipData } from '@poposafari/types';
import { addContainer, addImage, addText, addWindow } from '@poposafari/utils';
import {
  MOVEMENT_SPEED,
  PLAYER_SCALE,
  SURF_BOB_AMPLITUDE,
  SURF_BOB_PERIOD_MS,
  TILE_MOVE_BASE_MS,
} from '@poposafari/feats/overworld/overworld.constants';
import { AvatarLayers, BIKE_VEHICLE_ID, SURF_VEHICLE_ID } from './avatar-layers';
import { type AvatarMotion, avatarAnimKey, avatarStandFrame } from './avatar-anims';
import { vehicleTextureRequest } from './costume-textures';

export type FieldMotion = 'idle' | AvatarMotion;

export const FIELD_MOTIONS: readonly FieldMotion[] = ['idle', 'walk', 'running', 'surf', 'ride'];

const TURN_DIRECTIONS: readonly AvatarDirection[] = ['down', 'left', 'up', 'right'];

const TURN_MS = 900;

const MOTION_VEHICLE: Partial<Record<FieldMotion, string>> = {
  ride: BIKE_VEHICLE_ID,
  surf: SURF_VEHICLE_ID,
};

const BUTTON_SIZE = 48;
const BUTTON_GAP = 8;
const BUTTON_MARGIN = 16;
const ICON_SIZE = 34;
const CURSOR_SIZE = 50;
const LABEL_MARGIN = 32;
const AVATAR_OFFSET_Y = -10;
const LABEL_SIZE = 36;
const SELECTED_ALPHA = 1;
const IDLE_ALPHA = 0.55;

const SURF_ICON_FRAME = 4;
const SURF_ICON_ORIGIN = { x: 35 / 64, y: 42 / 64 };
const SURF_ICON_CONTENT = 42;

type IconSpec = { texture: string; content: number };

const ICONS: Record<Exclude<FieldMotion, 'surf'>, IconSpec> = {
  idle: { texture: TEXTURE.ICON_MOTION_IDLE, content: 23 },
  walk: { texture: TEXTURE.ICON_MOTION_WALK, content: 23 },
  running: { texture: TEXTURE.ICON_RUNNING, content: 24 },
  ride: { texture: 'bicycle', content: 22 },
};

type MotionButton = {
  hit: Phaser.GameObjects.Zone;
  cursor: GWindow;
  icon: Phaser.GameObjects.Image | null;
};

export type FieldMotionPreviewConfig = {
  x: number;
  y: number;
  windowSize: number;
  scale: number;
  body: CostumeBody;
  equip: EquipData;
  motion?: FieldMotion;
  turnIndex?: number;
};

export class FieldMotionPreview {
  readonly container: GContainer;

  private readonly holder: GContainer;

  private readonly label: GText;

  private readonly buttons = new Map<FieldMotion, MotionButton>();

  private layers: AvatarLayers | null = null;

  private body: CostumeBody;

  private equip: EquipData;

  private motion: FieldMotion;

  private turnIndex: number;

  private step = 0;

  private turnTimer: Phaser.Time.TimerEvent | null = null;

  private stepTimer: Phaser.Time.TimerEvent | null = null;

  private bobTween: Phaser.Tweens.Tween | null = null;

  private destroyed = false;

  constructor(
    private readonly scene: GameScene,
    private readonly config: FieldMotionPreviewConfig,
  ) {
    this.body = config.body;
    this.equip = config.equip;
    this.motion = config.motion ?? 'idle';
    this.turnIndex = config.turnIndex ?? 0;
    this.container = addContainer(scene, DEPTH.DEFAULT);
    this.holder = addContainer(scene, DEPTH.DEFAULT, config.x, this.avatarY());
    this.label = addText(
      scene,
      config.x,
      config.y + config.windowSize / 2 - LABEL_MARGIN,
      '',
      LABEL_SIZE,
      '100',
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.container.add([this.holder, this.label]);
    this.createButtons();
    this.buildLayers();
    this.turnTimer = scene.time.addEvent({
      delay: TURN_MS,
      loop: true,
      callback: () => {
        this.turnIndex = (this.turnIndex + 1) % TURN_DIRECTIONS.length;
        this.applyPose();
      },
    });
    this.applyMotion();
  }

  getMotion(): FieldMotion {
    return this.motion;
  }

  getTurnIndex(): number {
    return this.turnIndex;
  }

  refreshLanguage(): void {
    this.label.setText(i18next.t(`wardrobe:motion_${this.motion}`));
  }

  setAvatar(body: CostumeBody, equip: EquipData): void {
    this.body = body;
    this.equip = equip;
    this.buildLayers();
    this.applyMotion();
  }

  setEquip(equip: EquipData): void {
    this.equip = equip;
    this.layers?.setEquip(equip);
  }

  setMotion(motion: FieldMotion): void {
    if (motion === this.motion) return;
    this.motion = motion;
    this.applyMotion();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.turnTimer?.remove();
    this.turnTimer = null;
    this.stepTimer?.remove();
    this.stepTimer = null;
    this.bobTween?.remove();
    this.bobTween = null;
    this.layers?.destroy();
    this.layers = null;
    this.container.destroy();
  }

  private buildLayers(): void {
    this.layers?.destroy();
    this.layers = new AvatarLayers(this.scene, {
      view: 'overworld',
      body: this.body,
      equip: this.equip,
      container: this.holder,
      x: 0,
      y: 0,
      scale: this.config.scale,
      originY: 0.5,
      frame: avatarStandFrame(this.direction()),
    });
  }

  private avatarY(): number {
    return this.config.y + AVATAR_OFFSET_Y;
  }

  private direction(): AvatarDirection {
    return TURN_DIRECTIONS[this.turnIndex];
  }

  private applyMotion(): void {
    this.refreshButtons();
    this.refreshLanguage();
    this.layers?.setVehicle(MOTION_VEHICLE[this.motion] ?? null);
    this.stepTimer?.remove();
    this.stepTimer = null;
    this.step = 0;
    const { motion } = this;
    if (motion !== 'idle') {
      this.stepTimer = this.scene.time.addEvent({
        delay: TILE_MOVE_BASE_MS / MOVEMENT_SPEED[motion],
        loop: true,
        callback: () => {
          this.step += 1;
          this.applyPose();
        },
      });
    }
    this.applyBob();
    this.applyPose();
  }

  private applyPose(): void {
    const { layers, motion } = this;
    if (!layers) return;
    const direction = this.direction();
    if (motion === 'idle') {
      layers.stopAnim(avatarStandFrame(direction));
      return;
    }
    const key = avatarAnimKey(layers.getLeaderTextureKey(), motion, direction, this.step);
    if (!layers.playAnim(key)) layers.stopAnim(avatarStandFrame(direction));
  }

  private applyBob(): void {
    this.bobTween?.remove();
    this.bobTween = null;
    const baseY = this.avatarY();
    this.holder.y = baseY;
    if (this.motion !== 'surf') return;
    const amplitude = (SURF_BOB_AMPLITUDE / PLAYER_SCALE) * this.config.scale;
    this.holder.y = baseY - amplitude;
    this.bobTween = this.scene.tweens.add({
      targets: this.holder,
      y: baseY + amplitude,
      duration: SURF_BOB_PERIOD_MS / 2,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
  }

  private createButtons(): void {
    const { x, y, windowSize } = this.config;
    const top = y - windowSize / 2 + BUTTON_MARGIN + BUTTON_SIZE / 2;
    const right = x + windowSize / 2 - BUTTON_MARGIN - BUTTON_SIZE / 2;
    FIELD_MOTIONS.forEach((motion, i) => {
      const bx = right - (FIELD_MOTIONS.length - 1 - i) * (BUTTON_SIZE + BUTTON_GAP);
      const hit = this.scene.add.zone(bx, top, BUTTON_SIZE, BUTTON_SIZE);
      const cursor = addWindow(
        this.scene,
        TEXTURE.WINDOW_CURSOR,
        bx,
        top,
        CURSOR_SIZE,
        CURSOR_SIZE,
        2,
        8,
        8,
        8,
        8,
      );
      hit
        .setScrollFactor(0)
        .setInteractive({ cursor: 'pointer' })
        .on('pointerup', () => this.onButton(motion));
      const icon = motion === 'surf' ? null : this.createIcon(ICONS[motion], bx, top);
      this.container.add(icon ? [hit, icon, cursor] : [hit, cursor]);
      this.buttons.set(motion, { hit, cursor, icon });
      if (motion === 'surf') this.createSurfIcon(bx, top, cursor);
    });
  }

  private createIcon(spec: IconSpec, x: number, y: number): Phaser.GameObjects.Image | null {
    if (!this.scene.textures.exists(spec.texture)) return null;
    return addImage(this.scene, spec.texture, undefined, x, y).setScale(ICON_SIZE / spec.content);
  }

  private createSurfIcon(x: number, y: number, cursor: GWindow): void {
    const entry = this.scene.getMasterData().getVehicleMaster(SURF_VEHICLE_ID);
    if (!entry) return;
    this.scene
      .getCostumeTextures()
      .ensure(vehicleTextureRequest('overworld', SURF_VEHICLE_ID, entry))
      .then((key) => {
        const button = this.buttons.get('surf');
        if (!key || this.destroyed || !button) return;
        const icon = addImage(this.scene, key, SURF_ICON_FRAME, x, y)
          .setOrigin(SURF_ICON_ORIGIN.x, SURF_ICON_ORIGIN.y)
          .setScale(ICON_SIZE / SURF_ICON_CONTENT);
        this.container.addAt(icon, this.container.getIndex(cursor));
        button.icon = icon;
        this.refreshButtons();
      });
  }

  private onButton(motion: FieldMotion): void {
    if (motion === this.motion) return;
    this.scene.getAudio().playEffect(SFX.CURSOR_0);
    this.setMotion(motion);
  }

  private refreshButtons(): void {
    this.buttons.forEach((button, motion) => {
      const selected = motion === this.motion;
      button.cursor.setVisible(selected);
      button.icon?.setAlpha(selected ? SELECTED_ALPHA : IDLE_ALPHA);
    });
  }
}
