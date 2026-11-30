import i18next from '@poposafari/i18n';
import { BaseUi, IInputHandler, IRefreshableLanguage } from '@poposafari/core';
import { GameScene } from '@poposafari/scenes';
import {
  CostumeBody,
  CreateUserReq,
  DEPTH,
  EquipSlotData,
  SignupEquip,
  SFX,
  SYMBOL_FEMALE,
  SYMBOL_MALE,
  TEXTSHADOW,
  TEXTSTYLE,
  TEXTURE,
} from '@poposafari/types';
import {
  addBackground,
  addContainer,
  addText,
  addTextInput,
  addWindow,
  getSessionBackgroundKey,
  runShakeEffect,
  validateNickname,
} from '@poposafari/utils';
import { SelectBoxContainer } from '@poposafari/containers/box-select.container';
import { ButtonContainer } from '@poposafari/containers/button.container';
import InputText from 'phaser3-rex-plugins/plugins/inputtext';
import { CostumePreview } from '@poposafari/containers/costume-preview.container';
import {
  SIGNUP_SLOTS,
  SignupSlot,
  bodyOfGender,
  randomSignupEquip,
  signupColorIds,
  signupCostumeIds,
  signupSlotWith,
} from '@poposafari/feats/costume/avatar-equip';

type ColorKey = 'colorA' | 'colorB';

type SlotRow = {
  shape: SelectBoxContainer;
  colorA: SelectBoxContainer;
  colorB: SelectBoxContainer;
};

const ROW_PITCH = 170;
const BOX_HEIGHT = 160;
const SHAPE_BOX_WIDTH = 380;
const COLOR_BOX_WIDTH = 300;
const BOX_GAP = 10;

export class CreateAvatarUi extends BaseUi implements IInputHandler, IRefreshableLanguage {
  scene: GameScene;
  private inputResolver: ((result: CreateUserReq) => void) | null = null;

  private bg!: GImage;
  private topContainer!: GContainer;
  private topWindow!: GWindow;
  private topTitle!: GText;

  private mainContainer!: GContainer;
  private mainLeftContainer!: GContainer;
  private mainWindow!: GWindow;

  private rows = new Map<SignupSlot, SlotRow>();

  private currentGender: 'male' | 'female' = 'male';
  private equip: SignupEquip | null = null;

  private mainRightContainer!: GContainer;
  private preview!: CostumePreview;
  private femaleBtn!: ButtonContainer;
  private maleBtn!: ButtonContainer;
  private createBtn!: ButtonContainer;
  private errorMsg!: GText;
  private mainRightNicknameInputWindow!: GWindow;
  private mainRightNicknameInput!: InputText;

  constructor(scene: GameScene) {
    super(scene, scene.getInputManager(), DEPTH.DEFAULT);
    this.scene = scene;
    this.createLayout();
  }

  onInput(key: string): void {}

  createLayout(): void {
    const { width, height } = this.scene.cameras.main;

    this.bg = addBackground(this.scene, TEXTURE.BG_1);
    this.createTopLayout(width);
    this.createMainLayout(width, height);

    this.topContainer.setVisible(false);
    this.mainContainer.setVisible(false);

    this.add([this.bg, this.topContainer, this.mainContainer]);

    this.femaleBtn.updateCursor(false);
    this.maleBtn.updateCursor(true);

    this.updateGender('male');
  }

  errorEffect(errorMsg: string): void {
    this.scene.getAudio().playEffect(SFX.BUZZER);

    runShakeEffect(this.scene, this.mainContainer);
    this.errorMsg.setText(errorMsg);
  }

  private createTopLayout(width: number) {
    this.topContainer = addContainer(this.scene, DEPTH.DEFAULT);
    this.topWindow = addWindow(
      this.scene,
      this.scene.getOption().getWindow(),
      0,
      0,
      width - 20,
      140,
      4,
      16,
      16,
      16,
      16,
    );
    this.topTitle = addText(
      this.scene,
      -910,
      0,
      i18next.t('etc:createAvatar'),
      80,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );

    this.topContainer.setY(-460);
    this.topContainer.add([this.topWindow, this.topTitle]);
  }

  private createMainLayout(width: number, height: number) {
    this.mainContainer = addContainer(this.scene, DEPTH.DEFAULT);
    this.mainWindow = addWindow(
      this.scene,
      this.scene.getOption().getWindow(),
      0,
      0,
      width - 20,
      900,
      4,
      16,
      16,
      16,
      16,
    );

    this.createMainLeftLayout();
    this.createMainRightLayout();

    this.mainContainer.setY(+75);
    this.mainContainer.add([this.mainWindow, this.mainLeftContainer, this.mainRightContainer]);
  }

  private createMainLeftLayout() {
    this.mainLeftContainer = addContainer(this.scene, DEPTH.DEFAULT);

    const createBox = (x: number, y: number, width: number, onChange: (id: string) => void) => {
      const box = new SelectBoxContainer(this.scene);
      box.create(width, BOX_HEIGHT, '');
      box.setPosition(x, y);
      box.onChange = onChange;
      this.mainLeftContainer.add(box);
      return box;
    };

    const colorAX = SHAPE_BOX_WIDTH / 2 + BOX_GAP + COLOR_BOX_WIDTH / 2;
    const colorBX = colorAX + COLOR_BOX_WIDTH + BOX_GAP;

    SIGNUP_SLOTS.forEach((slot, i) => {
      const y = i * ROW_PITCH;
      this.rows.set(slot, {
        shape: createBox(0, y, SHAPE_BOX_WIDTH, (id) => this.changeShape(slot, id)),
        colorA: createBox(colorAX, y, COLOR_BOX_WIDTH, (id) =>
          this.changeColor(slot, 'colorA', id),
        ),
        colorB: createBox(colorBX, y, COLOR_BOX_WIDTH, (id) =>
          this.changeColor(slot, 'colorB', id),
        ),
      });
    });

    const rowsHeight = (SIGNUP_SLOTS.length - 1) * ROW_PITCH;
    this.mainLeftContainer.setPosition(-930 + SHAPE_BOX_WIDTH / 2, -rowsHeight / 2);
  }

  private createMainRightLayout() {
    this.mainRightContainer = addContainer(this.scene, DEPTH.DEFAULT);
    this.femaleBtn = new ButtonContainer(this.scene);
    this.maleBtn = new ButtonContainer(this.scene);
    this.createBtn = new ButtonContainer(this.scene);

    this.preview = new CostumePreview(this.scene);
    this.preview.setY(-235);

    this.femaleBtn.create(TEXTURE.WINDOW_0, 3, SYMBOL_FEMALE, 80, true, () => {
      this.updateGender('female');
      this.femaleBtn.updateCursor(true);
      this.maleBtn.updateCursor(false);
    });
    this.maleBtn.create(TEXTURE.WINDOW_0, 3, SYMBOL_MALE, 80, true, () => {
      this.updateGender('male');
      this.maleBtn.updateCursor(true);
      this.femaleBtn.updateCursor(false);
    });
    this.createBtn.create(TEXTURE.WINDOW_0, 2, i18next.t('etc:create'), 50, false, () => {
      this.validateAndSubmit();
    });

    this.maleBtn.setPosition(-80, +5);
    this.femaleBtn.setPosition(+80, +5);
    this.createBtn.setY(+360);

    this.errorMsg = addText(
      this.scene,
      -210,
      +200,
      '',
      40,
      '100',
      'left',
      TEXTSTYLE.ERROR,
      TEXTSHADOW.ERROR,
    ).setOrigin(0, 0);

    this.mainRightNicknameInputWindow = addWindow(
      this.scene,
      this.scene.getOption().getWindow(),
      0,
      +140,
      450,
      80,
      2.4,
      16,
      16,
      16,
      16,
    );
    this.mainRightNicknameInput = addTextInput(
      this.scene,
      -185,
      +140,
      30,
      '100',
      350,
      70,
      TEXTSTYLE.WHITE,
      {
        type: 'text',
        placeholder: i18next.t('etc:enterYourNickname'),
        minLength: 2,
        maxLength: 12,
      },
    );

    this.mainRightContainer.setX(+540);
    this.mainRightContainer.add([
      this.maleBtn,
      this.femaleBtn,
      this.createBtn,
      this.errorMsg,
      this.mainRightNicknameInputWindow,
      this.mainRightNicknameInput,
      this.preview,
    ]);
  }

  waitForInput(): Promise<CreateUserReq> {
    return new Promise((resolve) => {
      this.inputResolver = resolve;
    });
  }

  private get avatarBody(): CostumeBody {
    return bodyOfGender(this.currentGender);
  }

  private updateGender(newGender: 'male' | 'female') {
    if (this.currentGender === newGender && this.equip) return;

    this.currentGender = newGender;
    this.equip = randomSignupEquip(this.scene.getMasterData(), this.avatarBody);
    this.refreshRows();
    this.refreshPreview();
  }

  private changeShape(slot: SignupSlot, costumeId: string) {
    if (!this.equip) return;
    const data = signupSlotWith(this.scene.getMasterData(), slot, costumeId, this.equip[slot]);
    if (!data) return;
    this.equip[slot] = data;
    this.refreshRow(slot);
    this.refreshPreview();
  }

  private changeColor(slot: SignupSlot, key: ColorKey, colorId: string) {
    if (!this.equip) return;
    this.equip[slot][key] = colorId;
    this.refreshPreview();
  }

  private refreshRows() {
    SIGNUP_SLOTS.forEach((slot) => this.refreshRow(slot));
  }

  private refreshRow(slot: SignupSlot) {
    const row = this.rows.get(slot);
    if (!row) return;
    const data = this.equip?.[slot] ?? null;
    const master = this.scene.getMasterData();

    const shapeIds = signupCostumeIds(master, slot, this.avatarBody);
    row.shape.setTitle(i18next.t(`costume:${slot}`));
    row.shape.setOptionsWithIds(shapeIds, this.translateIds(shapeIds), false, data?.costumeId);

    this.refreshColorBox(slot, row.colorA, data, 'colorA');
    this.refreshColorBox(slot, row.colorB, data, 'colorB');
  }

  private refreshColorBox(
    slot: SignupSlot,
    box: SelectBoxContainer,
    data: EquipSlotData | null,
    key: ColorKey,
  ) {
    const selected = data?.[key] ?? null;
    box.setVisible(!!selected);
    if (!selected || !data) return;

    const ramps = this.scene.getMasterData().getCostumeMaster(data.costumeId)?.ramps ?? 0;
    let title = i18next.t('costume:color');
    if (ramps === 2) {
      title = i18next.t(`costume:${data.costumeId}_${key}`, {
        defaultValue: i18next.t(`costume:${key}`),
      });
    }
    if (slot === 'skin') title = i18next.t('costume:skinColor');
    const colorIds = signupColorIds(this.scene.getMasterData(), slot);
    box.setTitle(title);
    box.setOptionsWithIds(colorIds, this.translateIds(colorIds), false, selected);
  }

  private translateIds(ids: string[]): string[] {
    return ids.map((id) => i18next.t(`costume:${id}`));
  }

  private refreshPreview() {
    if (this.equip) this.preview.setAvatar(this.avatarBody, this.equip);
  }

  async showGuideMsg() {
    const talk = this.scene.getMessage('talk');
    await talk.showMessage(i18next.t('etc:createAvatar_intro'), { name: '테스트맨' });
    this.showContent();
  }

  private showContent() {
    this.topContainer.setVisible(true);
    this.mainContainer.setVisible(true);
  }

  private validateAndSubmit() {
    if (!this.inputResolver) return;

    const nickname = this.mainRightNicknameInput.text;

    const nicknameError = validateNickname(nickname);
    if (nicknameError) {
      this.errorEffect(i18next.t(`error:${nicknameError}`));
      return;
    }

    if (!this.equip) {
      this.errorEffect(i18next.t('error:INVALID_COSTUME'));
      return;
    }

    this.inputResolver({
      nickname: nickname,
      gender: this.currentGender,
      costume: structuredClone(this.equip),
    });
    this.inputResolver = null;
  }

  onRefreshLanguage(): void {
    this.topTitle.setText(i18next.t('etc:createAvatar'));
    this.errorMsg.setText(i18next.t('error:EMPTY_NICKNAME'));
    this.mainRightNicknameInput.placeholder = i18next.t('etc:enterYourNickname');
    this.refreshRows();
  }

  show(): void {
    this.bg.setTexture(getSessionBackgroundKey());
    super.show();
  }
}
