import i18next from '@poposafari/i18n';
import { BaseUi, IInputHandler, IRefreshableLanguage } from '@poposafari/core';
import { GameScene } from '@poposafari/scenes';
import {
  CreateUserReq,
  DEPTH,
  SignupEquip,
  SFX,
  GameAction,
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
import { ButtonContainer } from '@poposafari/containers/button.container';
import InputText from 'phaser3-rex-plugins/plugins/inputtext';
import {
  SIGNUP_SLOTS,
  SignupSlot,
  bodyOfGender,
  randomSignupEquip,
  signupCostumeIds,
} from '@poposafari/feats/costume/avatar-equip';
import {
  BACK_PREVIEW_X,
  CostumeEditor,
  FIELD_PREVIEW_X,
  NO_COSTUME,
  OPTIONAL_SHAPE_SLOTS,
} from '@poposafari/feats/costume/costume-editor';

const RIGHT_X = (BACK_PREVIEW_X + FIELD_PREVIEW_X) / 2;

export class CreateAvatarUi extends BaseUi implements IInputHandler, IRefreshableLanguage {
  scene: GameScene;
  private inputResolver: ((result: CreateUserReq) => void) | null = null;

  private bg!: GImage;
  private topContainer!: GContainer;
  private topWindow!: GWindow;
  private topTitle!: GText;

  private mainContainer!: GContainer;
  private mainWindow!: GWindow;

  private editor: CostumeEditor | null = null;

  private currentGender: 'male' | 'female' = 'male';

  private mainRightContainer!: GContainer;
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

  onInput(_key: string, action: GameAction | null): void {
    if (action === GameAction.UP) this.editor?.moveTab(-1);
    else if (action === GameAction.DOWN) this.editor?.moveTab(1);
  }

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

    this.createMainRightLayout();

    this.mainContainer.setY(+75);
    this.mainContainer.add([this.mainWindow, this.mainRightContainer]);
  }

  private createMainRightLayout() {
    this.mainRightContainer = addContainer(this.scene, DEPTH.DEFAULT);
    this.femaleBtn = new ButtonContainer(this.scene);
    this.maleBtn = new ButtonContainer(this.scene);
    this.createBtn = new ButtonContainer(this.scene);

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

    this.maleBtn.setPosition(-80, +110);
    this.femaleBtn.setPosition(+80, +110);
    this.createBtn.setY(+360);

    this.errorMsg = addText(
      this.scene,
      -210,
      +260,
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
      +210,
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
      +210,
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

    this.mainRightContainer.setX(RIGHT_X);
    this.mainRightContainer.add([
      this.maleBtn,
      this.femaleBtn,
      this.createBtn,
      this.errorMsg,
      this.mainRightNicknameInputWindow,
      this.mainRightNicknameInput,
    ]);
  }

  waitForInput(): Promise<CreateUserReq> {
    return new Promise((resolve) => {
      this.inputResolver = resolve;
    });
  }

  private updateGender(newGender: 'male' | 'female') {
    if (this.currentGender === newGender && this.editor) return;

    this.currentGender = newGender;
    const body = bodyOfGender(newGender);
    const equip = randomSignupEquip(this.scene.getMasterData(), body);
    if (!equip) return;
    if (this.editor) {
      this.editor.setAvatar(body, equip);
      return;
    }
    this.editor = new CostumeEditor(this.scene, {
      slots: SIGNUP_SLOTS,
      body,
      equip,
      shapeIds: (slot, avatarBody) => {
        const ids = signupCostumeIds(this.scene.getMasterData(), slot as SignupSlot, avatarBody);
        return OPTIONAL_SHAPE_SLOTS.includes(slot) ? [NO_COSTUME, ...ids] : ids;
      },
    });
    this.mainContainer.addAt(this.editor.container, 1);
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

    if (!this.editor) {
      this.errorEffect(i18next.t('error:INVALID_COSTUME'));
      return;
    }

    this.inputResolver({
      nickname: nickname,
      gender: this.currentGender,
      costume: this.editor.getEquip() as SignupEquip,
    });
    this.inputResolver = null;
  }

  onRefreshLanguage(): void {
    this.topTitle.setText(i18next.t('etc:createAvatar'));
    this.errorMsg.setText(i18next.t('error:EMPTY_NICKNAME'));
    this.mainRightNicknameInput.placeholder = i18next.t('etc:enterYourNickname');
    this.editor?.refreshLanguage();
  }

  show(): void {
    this.bg.setTexture(getSessionBackgroundKey());
    super.show();
  }

  destroy(fromScene?: boolean): void {
    this.editor?.destroy();
    this.editor = null;
    super.destroy(fromScene);
  }
}
