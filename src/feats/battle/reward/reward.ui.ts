import i18next from 'i18next';
import { BaseUi, InputManager } from '@poposafari/core';
import type { GameScene } from '@poposafari/scenes/game.scene';
import {
  ANIMATION,
  DEPTH,
  GameAction,
  type GrowthGroup,
  PokemonData,
  type PokemonRank,
  SFX,
  SYMBOL_MALE,
  TEXTCOLOR,
  TEXTSHADOW,
  TEXTSTYLE,
  TEXTURE,
} from '@poposafari/types';
import {
  addImage,
  addText,
  addWindow,
  getPokedexId,
  getPokemonI18Name,
  getPokemonTexture,
  updatePokemonGenderIcon,
} from '@poposafari/utils';
import { PokemonTypeContainer } from '@poposafari/containers/pokemon-type.container';
import { ExpBarContainer } from '@poposafari/containers/exp-bar.container';
import type { CaughtPokemon, PartyExpReward, RewardItem } from '../battle.types';
import type { TrainerProgress, UserExpReward } from '@poposafari/types';
import { isRankChanged, trainerRankLabel } from '../../trainer/trainer-rank';
import {
  equippedCostumesToParts,
  getDefaultOverworldKeys,
  getHairTextureKey,
  getOutfitTextureKey,
  getSkinTextureKey,
} from '../../overworld/overworld-costume-keys';
import type { PartySnapshotEntry } from './reward.phase';
import { refreshBattleSpeed, scaled } from '../anim/timing';

export interface RewardDisplayData {
  pokemon: CaughtPokemon;
  rewards: RewardItem[];
  partySnapshot: PartySnapshotEntry[];
  partyExp: PartyExpReward[];
  userExp: UserExpReward | null;
  userSnapshot: {
    gender: 'male' | 'female';
    equippedCostumes: { costumeId: string }[];
    trainer: TrainerProgress | null;
  };
}

const CONST = {
  // ── 메인 컨테이너 (포켓몬 정보) ──────────────────────────────────
  main: {
    width: 1000,
    height: 600,
  },

  // 메인 내부 (컨테이너 로컬 좌표)
  tierX: -15,
  tierY: -190,
  spriteX: -235,
  spriteY: -30,
  spriteScale: 2.2,

  infoStartX: -10,
  infoDexNoY: -230,
  infoNameY: -140,
  infoTypeY: -40,
  infoType1OffX: +65,
  infoType2OffX: +200,
  infoRow1Y: +30, // 성격 | 특성
  infoRow2Y: +150, // 지닌물건 | 스킬
  infoColGap: 250,

  // ── 보상 컨테이너 (메인 바로 아래) ──────────────────────────────
  reward: {
    gapY: 5,
    height: 240,
  },
  // 보상 내부 (컨테이너 로컬 좌표)
  rwTitleY: -62,
  rwY: +36,
  rwIconOffY: -15,
  rwIconScale: 3,
  rwQtyOffY: +5,
  rwQtyFontSize: 40,
  rwNameOffY: +40,
  rwNameFontSize: 30,
  rwNameMinFontSize: 18,
  rwNameGapX: 10,
  rwPaddingX: 20,
  rwSlotWidth: 200,
  rwMaxItems: 4,
  rwMaxCols: 4,
  rwRowGap: 100,
  rwMultiRowScale: 0.75,

  // ── 파티 EXP 패널 (오른쪽 세로 리스트) ──────────────────────────
  partyPanel: {
    width: 760,
  },
  partyTitleY: -363,
  partyGridCols: 2,
  partyColCenterX: 180,
  partyRowStartY: -233,
  partyRowGap: 160,
  partyBoxY: -12,
  partyBoxWidth: 350,
  partyBoxHeight: 150,
  partyBoxScale: 2.4,
  partyBoxSlice: 8,
  partyIconX: -125,
  partyIconY: -40,
  partyIconScale: 1.5,
  partyNameX: -82,
  partyNameY: -40,
  partyNameFontSize: 36,
  partyNameMinFontSize: 20,
  partyNameMaxWidth: 216,
  partyGenderX: +160,
  partyGenderY: -40,
  partyBarX: -82,
  partyBarY: -5,
  partyBarWidth: 242,
  partyBarHeight: 22,
  partyLevelX: -160,
  partyLevelY: +30,
  partyLvIconScale: 2,
  partyLvIconGap: 4,
  partyGainedX: +160,
  partyGainedY: +30,

  // ── 트레이너 EXP (파티 EXP 패널 하단, 가로 중앙) ─────────────────
  playerTitleY: +200,
  trainerRowY: +338,
  trainerAvatarX: -170,
  trainerAvatarY: -45,
  trainerAvatarRadius: 50,
  trainerAvatarSpriteScale: 4.4,
  trainerLevelX: -220,
  trainerLevelY: +30,
  trainerLvIconScale: 2.4,
  trainerLvIconGap: 4,
  trainerTextFontSize: 38,
  trainerRankX: -100,
  trainerRankY: -55,
  trainerRankFontSize: 42,
  trainerRankMinFontSize: 20,
  trainerRankMaxWidth: 320,
  trainerGainedX: +220,
  trainerGainedY: +30,
  trainerBarX: -100,
  trainerBarY: -10,
  trainerBarWidth: 320,
  trainerBarHeight: 22,

  // ── 전체 블록 위치 (이 두 값만 바꾸면 모든 패널이 함께 이동) ─────
  block: {
    x: 0,
    top: -440,
    colGapX: 0,
  },

  // ── 힌트 (루트 기준) ─────────────────────────────────────────────
  hintY: +480,
} as const;

const BLOCK_WIDTH = CONST.main.width + CONST.block.colGapX + CONST.partyPanel.width;
const BLOCK_LEFT = CONST.block.x - BLOCK_WIDTH / 2;
const LEFT_STACK_HEIGHT = CONST.main.height + CONST.reward.gapY + CONST.reward.height;
const BOTTOM_ROW_Y =
  CONST.block.top + CONST.main.height + CONST.reward.gapY + CONST.reward.height / 2;

const LAYOUT = {
  main: {
    x: BLOCK_LEFT + CONST.main.width / 2,
    y: CONST.block.top + CONST.main.height / 2,
  },
  reward: {
    x: BLOCK_LEFT + CONST.main.width / 2,
    y: BOTTOM_ROW_Y,
    width: CONST.main.width,
  },
  party: {
    x: BLOCK_LEFT + CONST.main.width + CONST.block.colGapX + CONST.partyPanel.width / 2,
    y: CONST.block.top + LEFT_STACK_HEIGHT / 2,
    height: LEFT_STACK_HEIGHT,
  },
};

const RANK_COLOR: Record<PokemonRank, string> = {
  common: TEXTCOLOR.COMMON,
  uncommon: TEXTCOLOR.UNCOMMON,
  rare: TEXTCOLOR.RARE,
  'super-rare': TEXTCOLOR.SUPER_RARE,
  'ultra-rare': TEXTCOLOR.ULTRA_RARE,
  epic: TEXTCOLOR.EPIC,
  unique: TEXTCOLOR.UNIQUE,
  legendary: TEXTCOLOR.LEGENDARY,
};

const RANK_WINDOW: Record<PokemonRank, TEXTURE> = {
  common: TEXTURE.WINDOW_COMMON,
  uncommon: TEXTURE.WINDOW_UNCOMMON,
  rare: TEXTURE.WINDOW_RARE,
  'super-rare': TEXTURE.WINDOW_SUPER_RARE,
  'ultra-rare': TEXTURE.WINDOW_ULTRA_RARE,
  epic: TEXTURE.WINDOW_EPIC,
  unique: TEXTURE.WINDOW_UNIQUE,
  legendary: TEXTURE.WINDOW_LEGENDARY,
};

const RANK_LOCALE: Record<PokemonRank, string> = {
  common: 'etc:tierCommon',
  uncommon: 'etc:tierUncommon',
  rare: 'etc:tierRare',
  'super-rare': 'etc:tierSuperRare',
  'ultra-rare': 'etc:tierUltraRare',
  epic: 'etc:tierEpic',
  unique: 'etc:tierUnique',
  legendary: 'etc:tierLegendary',
};

interface TrainerExpRow {
  beforeLevel: number;
  afterLevel: number;
  afterExp: number;
  afterExpMax: number;
  gained: number;
  levelText: Phaser.GameObjects.Text;
  rankText: Phaser.GameObjects.Text;
  gainedText: Phaser.GameObjects.Text;
  expBar: ExpBarContainer;
}

interface PartyExpRow {
  id: number;
  group: GrowthGroup;
  beforeLevel: number;
  beforeExp: number;
  afterLevel: number;
  afterExp: number;
  gained: number;
  levelText: Phaser.GameObjects.Text;
  gainedText: Phaser.GameObjects.Text;
  expBar: ExpBarContainer;
}

export class RewardUi extends BaseUi {
  private resolver: (() => void) | null = null;

  // ── party exp panel runtime refs ────────────────────────────────
  private partyRows: PartyExpRow[] = [];
  private partyContainer: Phaser.GameObjects.Container | null = null;
  private trainerRow: TrainerExpRow | null = null;

  private animating = false;
  private skipRequested = false;

  constructor(
    scene: GameScene,
    private readonly inputManager2: InputManager,
  ) {
    super(scene, inputManager2, DEPTH.HUD + 10);
  }

  createLayout(): void {}

  onInput(_key: string, action: GameAction | null): void {
    if (action !== GameAction.CONFIRM) return;
    if (this.animating) {
      this.skipRequested = true;
      return;
    }
    this.resolveAndHide();
  }

  errorEffect(_msg: string): void {}

  waitForInput(): Promise<void> {
    return new Promise<void>((resolve) => {
      this.resolver = resolve;
    });
  }

  async build(data: RewardDisplayData): Promise<void> {
    refreshBattleSpeed(this.scene as GameScene);
    this.removeAll(true);
    this.buildLayout(data);
    this.setAlpha(0);
    this.animating = true;
    super.show();
    await this.slideUpReveal();
    await this.animateExpGain();
  }

  private buildLayout(data: RewardDisplayData): void {
    const scene = this.scene as GameScene;
    const { pokemon, rewards } = data;
    const pokemonData = scene.getMasterData().getPokemonData(pokemon.pokedexId);
    const rank: PokemonRank = pokemonData?.rank ?? 'common';

    // ── 배경 오버레이 (검정 반투명) ───────────────────────────────
    const { width: camW, height: camH } = scene.cameras.main;
    const backdrop = scene.add
      .rectangle(0, 0, camW * 2, camH * 2, 0x000000, 0.6)
      .setOrigin(0.5, 0.5)
      .setScrollFactor(0);
    this.add(backdrop);

    // ── 메인 컨테이너: 포켓몬 정보 ─────────────────────────────────
    const mainContainer = scene.add.container(LAYOUT.main.x, LAYOUT.main.y);
    this.add(mainContainer);
    mainContainer.add(
      addWindow(
        scene,
        TEXTURE.WINDOW_3,
        0,
        0,
        CONST.main.width,
        CONST.main.height,
        2.4,
        16,
        16,
        16,
        16,
      ),
    );

    // Tier 배지
    const tierText = addText(
      this.scene,
      CONST.tierX,
      CONST.tierY,
      i18next.t(RANK_LOCALE[rank]),
      50,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.NONE,
    );
    tierText.setStyle({ color: RANK_COLOR[rank] });
    mainContainer.add(tierText);

    // 포켓몬 스프라이트
    const tex = getPokemonTexture(
      'sprite',
      pokemon.pokedexId,
      { isShiny: pokemon.isShiny, isFemale: pokemon.gender === 2 },
      scene,
    );
    mainContainer.add(
      addImage(scene, tex.key, tex.frame, CONST.spriteX, CONST.spriteY).setScale(CONST.spriteScale),
    );

    this.buildPokemonInfoColumn(pokemon, pokemonData, mainContainer);

    // ── 보상 컨테이너: 보상 아이템 윈도우 ──────────────────────────
    const rewardContainer = scene.add.container(LAYOUT.reward.x, LAYOUT.reward.y);
    this.add(rewardContainer);
    rewardContainer.add(
      addWindow(
        scene,
        TEXTURE.WINDOW_3,
        0,
        0,
        LAYOUT.reward.width,
        CONST.reward.height,
        2.4,
        16,
        16,
        16,
        16,
      ),
    );
    this.addSectionTitle(rewardContainer, CONST.rwTitleY, i18next.t('battle:rewardItems'));
    this.buildRewardGrid(rewards, rewardContainer);

    // ── 파티 EXP 패널 (세로 리스트) ─────────────────────────────────
    const partyContainer = scene.add.container(LAYOUT.party.x, LAYOUT.party.y);
    this.add(partyContainer);
    this.partyContainer = partyContainer;
    partyContainer.add(
      addWindow(
        scene,
        TEXTURE.WINDOW_3,
        0,
        0,
        CONST.partyPanel.width,
        LAYOUT.party.height,
        2.4,
        16,
        16,
        16,
        16,
      ),
    );
    this.buildPartySection(data, partyContainer);

    // ── 트레이너 EXP 패널 ───────────────────────────────────────────
    if (data.userExp && data.userSnapshot.trainer) {
      this.addSectionTitle(partyContainer, CONST.playerTitleY, i18next.t('battle:rewardPlayerExp'));
      const trainerContainer = scene.add.container(0, CONST.trainerRowY);
      partyContainer.add(trainerContainer);
      this.buildTrainerAvatar(
        data.userSnapshot.gender,
        data.userSnapshot.equippedCostumes,
        trainerContainer,
      );
      this.trainerRow = this.buildTrainerRow(
        data.userSnapshot.trainer,
        data.userExp,
        trainerContainer,
      );
    }

    // ── Z/Enter 힌트 (루트) ────────────────────────────────────────
    const hintText = addText(
      scene,
      0,
      CONST.hintY,
      'Z / Enter',
      80,
      '120',
      'center',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.GRAY,
    );
    hintText.setAlpha(1);
    this.add(hintText);
    this.scene.time.addEvent({
      delay: 450,
      loop: true,
      callback: () => {
        if (!hintText.active) return;
        hintText.setAlpha(hintText.alpha > 0 ? 0 : 1);
      },
    });
  }

  private buildPokemonInfoColumn(
    pokemon: CaughtPokemon,
    pokemonData: PokemonData | null,
    target: Phaser.GameObjects.Container,
  ): void {
    const scene = this.scene as GameScene;
    const xBase = CONST.infoStartX;

    // No.XXXX
    target.add(
      addText(
        scene,
        xBase,
        CONST.infoDexNoY,
        `No.${getPokedexId(pokemon.pokedexId)}`,
        40,
        '100',
        'left',
        TEXTSTYLE.WHITE,
        TEXTSHADOW.GRAY,
      ),
    );

    // Name + Gender + Lv + Shiny
    const pokemonName = getPokemonI18Name(pokemon.pokedexId);
    const nameText = addText(
      scene,
      xBase - 5,
      CONST.infoNameY,
      pokemonName,
      80,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    nameText.setColor(RANK_COLOR[pokemonData?.rank ?? 'common']);
    target.add(nameText);

    let cursorX = nameText.displayWidth + nameText.x;
    const genderText = addText(
      scene,
      cursorX,
      CONST.infoNameY,
      SYMBOL_MALE,
      70,
      '100',
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    ).setOrigin(0, 0.5);
    updatePokemonGenderIcon(pokemon.gender, genderText);
    target.add(genderText);

    const genderCursorX = genderText.displayWidth + genderText.x;
    const lvIcon = addImage(
      scene,
      TEXTURE.ICON_LV,
      undefined,
      CONST.infoStartX - 10,
      CONST.infoNameY + 50,
    )
      .setOrigin(0, 0.5)
      .setScale(2.4);
    target.add(lvIcon);
    const lvText = addText(
      scene,
      CONST.infoStartX + lvIcon.displayWidth + 5,
      CONST.infoNameY + 50,
      `${pokemon.level}`,
      40,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.NONE,
    ).setOrigin(0, 0.5);
    target.add(lvText);
    cursorX += lvIcon.displayWidth + 8 + lvText.width + 14;

    if (pokemon.isShiny) {
      const shinyInline = addImage(
        scene,
        TEXTURE.ICON_SHINY,
        undefined,
        genderCursorX + 30,
        CONST.infoNameY - 5,
      ).setScale(3.2);
      target.add(shinyInline);
    }

    // Type1 Type2
    const infoType1 = new PokemonTypeContainer(scene, xBase + CONST.infoType1OffX, CONST.infoTypeY);
    const infoType2 = new PokemonTypeContainer(scene, xBase + CONST.infoType2OffX, CONST.infoTypeY);
    target.add(infoType1);
    target.add(infoType2);

    if (pokemonData) {
      infoType1.setType(pokemonData.type1);
      if (pokemonData.type2) {
        infoType2.setType(pokemonData.type2);
      } else {
        infoType2.setVisible(false);
      }
    } else {
      infoType1.setVisible(false);
      infoType2.setVisible(false);
    }

    // Row1: 성격 | 특성
    // Row2: 지닌물건 | 스킬 (단일 텍스트)
    const heldItem = pokemon.heldItemId
      ? i18next.t(`item:${pokemon.heldItemId}.name`, { defaultValue: pokemon.heldItemId })
      : i18next.t('etc:noneSymbol');
    const skillText =
      pokemon.skills.length > 0
        ? i18next.t(`pokemonHiddenMove:${pokemon.skills[0]}`, { defaultValue: pokemon.skills[0] })
        : i18next.t('etc:noneSymbol');

    this.addInfoPair(
      xBase,
      CONST.infoRow1Y,
      i18next.t('etc:natureSymbol'),
      i18next.t(`nature:${pokemon.natureId}`, { defaultValue: pokemon.natureId }),
      target,
    );
    this.addInfoPair(
      xBase + CONST.infoColGap,
      CONST.infoRow1Y,
      i18next.t('etc:abilitySymbol'),
      i18next.t(`ability:${pokemon.abilityId}`, { defaultValue: pokemon.abilityId }),
      target,
    );

    this.addInfoPair(xBase, CONST.infoRow2Y, i18next.t('etc:heldItemSymbol'), heldItem, target);
    this.addInfoPair(
      xBase + CONST.infoColGap,
      CONST.infoRow2Y,
      i18next.t('etc:skillSymbol'),
      skillText,
      target,
    );
  }

  private addInfoPair(
    x: number,
    y: number,
    label: string,
    value: string,
    target: Phaser.GameObjects.Container,
  ): void {
    const scene = this.scene as GameScene;
    const lbl = addText(
      scene,
      x,
      y,
      label,
      50,
      '100',
      'left',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.GRAY,
    ).setOrigin(0, 0.5);
    const val = addText(
      scene,
      x,
      y + 50,
      value,
      50,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    ).setOrigin(0, 0.5);
    target.add(lbl);
    target.add(val);
  }

  private buildRewardGrid(rewards: RewardItem[], target: Phaser.GameObjects.Container): void {
    const scene = this.scene as GameScene;
    const count = Math.min(rewards.length, CONST.rwMaxItems);
    if (count === 0) return;

    const cols = Math.min(count, CONST.rwMaxCols);
    const rows = Math.ceil(count / cols);
    const k = rows > 1 ? CONST.rwMultiRowScale : 1;
    const slotWidth = Math.min(
      CONST.rwSlotWidth,
      (LAYOUT.reward.width - CONST.rwPaddingX * 2) / cols,
    );

    for (let i = 0; i < count; i++) {
      const rw = rewards[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const inRow = Math.min(cols, count - row * cols);
      const slotX = (col - (inRow - 1) / 2) * slotWidth;
      const rowY = CONST.rwY + (row - (rows - 1) / 2) * CONST.rwRowGap;

      // itemId 가 그대로 텍스처 키. 없으면 기본 아이콘으로 대체.
      const iconKey = scene.textures.exists(rw.itemId) ? rw.itemId : TEXTURE.ICON_CANDY;
      target.add(
        addImage(scene, iconKey, undefined, slotX, rowY + CONST.rwIconOffY * k).setScale(
          CONST.rwIconScale * k,
        ),
      );
      target.add(
        addText(
          scene,
          slotX + 8,
          rowY + CONST.rwQtyOffY * k,
          `x${rw.quantity}`,
          Math.round(CONST.rwQtyFontSize * k),
          '100',
          'left',
          TEXTSTYLE.WHITE,
          TEXTSHADOW.GRAY,
        ),
      );
      const itemName = i18next.t(`item:${rw.itemId}.name`, { defaultValue: rw.itemId });
      const nameFontSize = Math.round(CONST.rwNameFontSize * k);
      const nameText = addText(
        scene,
        slotX,
        rowY + CONST.rwNameOffY * k,
        '',
        nameFontSize,
        '100',
        'center',
        TEXTSTYLE.WHITE,
        TEXTSHADOW.GRAY,
      );
      this.setFittedText(
        nameText,
        itemName,
        nameFontSize,
        CONST.rwNameMinFontSize,
        slotWidth - CONST.rwNameGapX,
      );
      target.add(nameText);
    }
  }

  private buildPartySection(data: RewardDisplayData, target: Phaser.GameObjects.Container): void {
    const scene = this.scene as GameScene;
    this.partyRows = [];

    // 패널 타이틀
    this.addSectionTitle(target, CONST.partyTitleY, i18next.t('battle:rewardPartyExp'));

    const expById = new Map((data.partyExp ?? []).map((e) => [e.id, e]));
    if (expById.size === 0) return;

    data.partySnapshot.forEach((snap, index) => {
      const entry = expById.get(snap.id);
      if (!entry) return;
      const col = index % CONST.partyGridCols;
      const gridRow = Math.floor(index / CONST.partyGridCols);
      const cellX = (col - (CONST.partyGridCols - 1) / 2) * 2 * CONST.partyColCenterX;
      const rowY = CONST.partyRowStartY + gridRow * CONST.partyRowGap;
      const row = this.buildPartyRow(snap, entry, cellX, rowY, target);
      if (row) this.partyRows.push(row);
    });
  }

  private addSectionTitle(target: Phaser.GameObjects.Container, y: number, label: string): void {
    target.add(
      addText(
        this.scene,
        0,
        y,
        label,
        56,
        '120',
        'center',
        TEXTSTYLE.YELLOW,
        TEXTSHADOW.DARK_YELLOW,
      ),
    );
  }

  private buildPartyRow(
    snap: PartySnapshotEntry,
    entry: PartyExpReward,
    cellX: number,
    rowY: number,
    target: Phaser.GameObjects.Container,
  ): PartyExpRow | null {
    const scene = this.scene as GameScene;
    const pokemonData = scene.getMasterData().getPokemonData(snap.pokedexId);
    const rank: PokemonRank = snap.tier
      ? (snap.tier as PokemonRank)
      : (pokemonData?.rank ?? 'common');

    target.add(
      addWindow(
        scene,
        RANK_WINDOW[rank],
        cellX,
        rowY + CONST.partyBoxY,
        CONST.partyBoxWidth,
        CONST.partyBoxHeight,
        CONST.partyBoxScale,
        CONST.partyBoxSlice,
        CONST.partyBoxSlice,
        CONST.partyBoxSlice,
        CONST.partyBoxSlice,
      ),
    );

    // 포켓몬 아이콘 (icon atlas는 ${pokedex}_0 형태의 첫 프레임을 사용)
    const tex = getPokemonTexture('icon', snap.pokedexId, { isShiny: snap.isShiny }, scene);
    const icon = addImage(
      scene,
      tex.key,
      tex.frame + '_0',
      cellX + CONST.partyIconX,
      rowY + CONST.partyIconY,
    ).setScale(
      CONST.partyIconScale,
    );
    target.add(icon);

    const nameText = addText(
      scene,
      cellX + CONST.partyNameX,
      rowY + CONST.partyNameY,
      '',
      CONST.partyNameFontSize,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.setFittedText(
      nameText,
      snap.nickname ?? getPokemonI18Name(snap.pokedexId),
      CONST.partyNameFontSize,
      CONST.partyNameMinFontSize,
      CONST.partyNameMaxWidth,
    );
    nameText.setColor(RANK_COLOR[rank]);
    target.add(nameText);

    const genderText = addText(
      scene,
      cellX + CONST.partyGenderX,
      rowY + CONST.partyGenderY,
      SYMBOL_MALE,
      CONST.partyNameFontSize,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    ).setOrigin(1, 0.5);
    updatePokemonGenderIcon(snap.gender, genderText);
    target.add(genderText);

    // 레벨 라벨 (시작값 = 캡쳐 직전 레벨)
    const lvIcon = addImage(
      scene,
      TEXTURE.ICON_LV,
      undefined,
      cellX + CONST.partyLevelX,
      rowY + CONST.partyLevelY,
    )
      .setOrigin(0, 0.5)
      .setScale(CONST.partyLvIconScale);
    target.add(lvIcon);
    const levelText = addText(
      scene,
      cellX + CONST.partyLevelX + lvIcon.displayWidth + CONST.partyLvIconGap,
      rowY + CONST.partyLevelY,
      `${snap.level}`,
      32,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    target.add(levelText);

    // +N EXP 텍스트
    const gainedText = addText(
      scene,
      cellX + CONST.partyGainedX,
      rowY + CONST.partyGainedY,
      entry.gained > 0 ? `+${entry.gained}` : '',
      32,
      '100',
      'center',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.GRAY,
    ).setOrigin(1, 0.5);
    target.add(gainedText);

    const group: GrowthGroup = pokemonData?.growthGroup ?? 'medium_fast';

    const expBar = new ExpBarContainer(
      scene,
      cellX + CONST.partyBarX + CONST.partyBarWidth / 2,
      rowY + CONST.partyBarY,
      { width: CONST.partyBarWidth, height: CONST.partyBarHeight },
    );
    expBar.setProgress(snap.level, snap.exp, group);
    target.add(expBar);

    return {
      id: entry.id,
      group,
      beforeLevel: snap.level,
      beforeExp: snap.exp,
      afterLevel: entry.level,
      afterExp: entry.exp,
      gained: entry.gained,
      levelText,
      gainedText,
      expBar,
    };
  }

  private buildTrainerAvatar(
    gender: 'male' | 'female',
    equipped: { costumeId: string }[],
    target: Phaser.GameObjects.Container,
  ): void {
    const scene = this.scene as GameScene;
    const parts = equipped.length ? equippedCostumesToParts(equipped) : null;
    const defaults = getDefaultOverworldKeys(scene, gender);
    const skinKey = parts?.skin ? getSkinTextureKey(parts.skin) : defaults.skin;
    const hairKey = parts?.hair ? getHairTextureKey(gender, parts.hair) : defaults.hair;
    const outfitKey = parts?.outfit ? getOutfitTextureKey(gender, parts.outfit) : defaults.outfit;

    const bg = scene.add.graphics();
    bg.fillStyle(0x000000, 0.5);
    bg.fillCircle(0, 0, CONST.trainerAvatarRadius);
    bg.lineStyle(4, 0x5aa7ff, 1);
    bg.strokeCircle(0, 0, CONST.trainerAvatarRadius);

    const frameName = `${ANIMATION.PLAYER_OVERWORLD_SKIN}-0`;
    const makeSprite = (key: string): Phaser.GameObjects.Sprite => {
      const sprite = scene.add.sprite(0, -5, key);
      sprite.setOrigin(0.5, 0.5);
      sprite.setScale(CONST.trainerAvatarSpriteScale);
      if (scene.textures.exists(key) && scene.textures.get(key).has(frameName)) {
        sprite.setFrame(frameName);
      }
      return sprite;
    };

    const avatar = scene.add.container(CONST.trainerAvatarX, CONST.trainerAvatarY);
    avatar.add([bg, makeSprite(skinKey), makeSprite(outfitKey), makeSprite(hairKey)]);
    target.add(avatar);
  }

  private buildTrainerRow(
    before: TrainerProgress,
    reward: UserExpReward,
    target: Phaser.GameObjects.Container,
  ): TrainerExpRow {
    const scene = this.scene as GameScene;

    const lvIcon = addImage(
      scene,
      TEXTURE.ICON_LV,
      undefined,
      CONST.trainerLevelX,
      CONST.trainerLevelY,
    )
      .setOrigin(0, 0.5)
      .setScale(CONST.trainerLvIconScale);
    target.add(lvIcon);
    const levelText = addText(
      scene,
      CONST.trainerLevelX + lvIcon.displayWidth + CONST.trainerLvIconGap,
      CONST.trainerLevelY,
      `${before.level}`,
      CONST.trainerTextFontSize,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    target.add(levelText);

    const rankText = addText(
      scene,
      CONST.trainerRankX,
      CONST.trainerRankY,
      '',
      CONST.trainerRankFontSize,
      '100',
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.setFittedRankText(rankText, trainerRankLabel(before.level));
    target.add(rankText);

    const gainedText = addText(
      scene,
      CONST.trainerGainedX,
      CONST.trainerGainedY,
      reward.gained > 0 ? `+${reward.gained}` : '',
      CONST.trainerTextFontSize,
      '100',
      'center',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.GRAY,
    ).setOrigin(1, 0.5);
    target.add(gainedText);

    const expBar = new ExpBarContainer(
      scene,
      CONST.trainerBarX + CONST.trainerBarWidth / 2,
      CONST.trainerBarY,
      { width: CONST.trainerBarWidth, height: CONST.trainerBarHeight },
    );
    const beforeAtMax = before.expMax <= 0;
    expBar.setRatio(beforeAtMax ? 1 : before.exp / before.expMax, beforeAtMax);
    target.add(expBar);

    return {
      beforeLevel: before.level,
      afterLevel: reward.level,
      afterExp: reward.exp,
      afterExpMax: reward.expMax,
      gained: reward.gained,
      levelText,
      rankText,
      gainedText,
      expBar,
    };
  }

  private async animateExpGain(): Promise<void> {
    const trainer = this.trainerRow;
    const hasPartyGain = this.partyRows.some((r) => r.gained > 0);
    const hasTrainerGain = trainer !== null && trainer.gained > 0;

    if (!hasPartyGain && !hasTrainerGain) {
      for (const row of this.partyRows) this.snapRowToFinal(row);
      if (trainer) this.snapTrainerToFinal(trainer);
      this.animating = false;
      return;
    }

    const audio = (this.scene as GameScene).getAudio();

    if (hasPartyGain) {
      const expGainLoop = audio.playEffectLoop(SFX.EXP_GAIN);
      try {
        await Promise.all(this.partyRows.map((row) => this.animateRow(row)));
      } finally {
        audio.stopEffectLoop(expGainLoop);
      }
    }
    for (const row of this.partyRows) this.snapRowToFinal(row);

    if (trainer) {
      if (hasTrainerGain && !this.skipRequested) {
        const expGainLoop = audio.playEffectLoop(SFX.EXP_GAIN);
        try {
          await this.animateTrainer(trainer);
        } finally {
          audio.stopEffectLoop(expGainLoop);
        }
      }
      this.snapTrainerToFinal(trainer);
    }

    this.animating = false;
    this.skipRequested = false;
  }

  private async animateRow(row: PartyExpRow): Promise<void> {
    if (row.gained <= 0) {
      this.snapRowToFinal(row);
      return;
    }

    await row.expBar.animate({
      beforeLevel: row.beforeLevel,
      beforeExp: row.beforeExp,
      afterLevel: row.afterLevel,
      afterExp: row.afterExp,
      group: row.group,
      totalDuration: scaled(1500),
      shouldSkip: () => this.skipRequested,
      onLevelUp: async (newLevel) => {
        await this.flashLevelUp(row.levelText, newLevel);
      },
    });
  }

  private async animateTrainer(row: TrainerExpRow): Promise<void> {
    const afterAtMax = row.afterExpMax <= 0;
    await row.expBar.animate({
      beforeLevel: row.beforeLevel,
      beforeExp: 0,
      afterLevel: row.afterLevel,
      afterExp: row.afterExp,
      afterRatio: afterAtMax ? 1 : row.afterExp / row.afterExpMax,
      totalDuration: scaled(1500),
      shouldSkip: () => this.skipRequested,
      onLevelUp: async (newLevel) => {
        await this.flashLevelUp(row.levelText, newLevel);
        if (isRankChanged(newLevel - 1, newLevel)) {
          await this.playRankChange(row, newLevel);
        }
      },
    });
  }

  private snapRowToFinal(row: PartyExpRow): void {
    row.levelText.setText(`${row.afterLevel}`);
    row.expBar.setProgress(row.afterLevel, row.afterExp, row.group);
  }

  private setFittedRankText(text: Phaser.GameObjects.Text, label: string): void {
    this.setFittedText(
      text,
      label,
      CONST.trainerRankFontSize,
      CONST.trainerRankMinFontSize,
      CONST.trainerRankMaxWidth,
    );
  }

  private setFittedText(
    text: Phaser.GameObjects.Text,
    label: string,
    fontSize: number,
    minFontSize: number,
    maxWidth: number,
  ): void {
    let size = fontSize;
    text.setFontSize(size);
    text.setText(label);
    while (text.width > maxWidth && size > minFontSize) {
      size -= 2;
      text.setFontSize(size);
    }
    let chars = Array.from(label);
    while (text.width > maxWidth && chars.length > 1) {
      chars = chars.slice(0, -1);
      text.setText(`${chars.join('')}…`);
    }
  }

  private snapTrainerToFinal(row: TrainerExpRow): void {
    this.scene.tweens.killTweensOf([row.levelText, row.rankText]);
    row.levelText.setScale(1);
    row.rankText.setScale(1).setAlpha(1).setY(CONST.trainerRankY).setColor(TEXTCOLOR.WHITE);
    row.levelText.setText(`${row.afterLevel}`);
    this.setFittedRankText(row.rankText, trainerRankLabel(row.afterLevel));
    const atMax = row.afterExpMax <= 0;
    row.expBar.setRatio(atMax ? 1 : row.afterExp / row.afterExpMax, atMax);
  }

  private async flashLevelUp(levelText: Phaser.GameObjects.Text, newLevel: number): Promise<void> {
    const scene = this.scene as GameScene;
    scene.getAudio().playEffect(SFX.EXP_FULL);
    levelText.setText(`${newLevel}`);
    await new Promise<void>((resolve) => {
      this.scene.tweens.add({
        targets: levelText,
        scale: { from: 1.35, to: 1.0 },
        duration: scaled(240),
        ease: 'Back.easeOut',
        onComplete: () => resolve(),
      });
    });
  }

  private async playRankChange(row: TrainerExpRow, newLevel: number): Promise<void> {
    const text = row.rankText;
    await new Promise<void>((resolve) => {
      this.scene.tweens.add({
        targets: text,
        y: CONST.trainerRankY - 20,
        alpha: 0,
        duration: scaled(200),
        ease: 'Cubic.easeIn',
        onComplete: () => resolve(),
      });
    });

    (this.scene as GameScene).getAudio().playEffect(SFX.LEVEL_UP);
    this.setFittedRankText(text, trainerRankLabel(newLevel));
    text.setY(CONST.trainerRankY);
    text.setAlpha(1);
    text.setColor(TEXTCOLOR.YELLOW);

    const from = Phaser.Display.Color.HexStringToColor(TEXTCOLOR.YELLOW);
    const to = Phaser.Display.Color.HexStringToColor(TEXTCOLOR.WHITE);
    await new Promise<void>((resolve) => {
      this.scene.tweens.addCounter({
        from: 0,
        to: 100,
        duration: scaled(360),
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

  private async slideUpReveal(): Promise<void> {
    const scene = this.scene as GameScene;
    const slideOffset = 80;
    this.y += slideOffset;

    const overlay = addWindow(
      scene,
      TEXTURE.WINDOW_0,
      0,
      0,
      CONST.main.width,
      CONST.main.height,
      3,
      16,
      16,
      16,
      16,
    );
    overlay.setTintFill(0xffffff);
    this.add(overlay);

    await new Promise<void>((resolve) => {
      this.scene.tweens.add({
        targets: this,
        y: this.y - slideOffset,
        alpha: 1,
        duration: scaled(500),
        ease: 'Cubic.easeOut',
      });
      this.scene.tweens.add({
        targets: overlay,
        alpha: 0,
        duration: scaled(600),
        ease: 'Linear',
        onComplete: () => {
          overlay.destroy();
          resolve();
        },
      });
    });
  }

  private resolveAndHide(): void {
    if (!this.resolver) return;
    const r = this.resolver;
    this.resolver = null;
    this.hide();
    r();
  }
}
