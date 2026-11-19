import { BaseUi, EXP_CANDY_IDS, pokemonExpProgress } from '@poposafari/core';
import { partyMemberCaptureBonus } from '@poposafari/core/party-bonus';
import { GameScene } from '@poposafari/scenes';
import {
  DEPTH,
  EASE,
  GameAction,
  IMenuItem,
  KEY,
  PokemonHiddenMove,
  SFX,
  SYMBOL_MALE,
  TEXTCOLOR,
  TEXTFONT,
  TEXTSHADOW,
  TEXTSTYLE,
  TEXTURE,
  type GrowthGroup,
  type PokemonBoxItem,
  type PokemonRank,
} from '@poposafari/types';
import {
  addBackground,
  addImage,
  addSprite,
  addText,
  addWindow,
  getPokedexId,
  getPokemonI18Name,
  getPokemonTexture,
  getPokemonTypeFrame,
  screenFadeIn,
  showApiErrorAsTalk,
  updatePokemonGenderIcon,
} from '@poposafari/utils';
import i18next from 'i18next';
import { PokemonPcGridSelectUi } from './pokemon-pc-grid-select.ui';
import { PcLocalState } from './pc-local-state';
import { PC_MAX_BOX, PC_GRID_PER_BOX } from './pc.const';
import { MenuListUi } from '../menu/menu-list.ui';
import { MenuUi } from '../menu/menu-ui';
import { NameInputUi } from './name-input.ui';
import { EnhancePanelUi } from './enhance-panel.ui';
import { PartyBonusPreviewUi } from './party-bonus-preview.ui';
import { EvolveSelectUi, parseCostParts } from './evolve-select.ui';
import DayNightFilter from '@poposafari/utils/day-night-filter';
import { EvolveUi } from './evolve.ui';
import { resolveCryKey } from '@poposafari/core/master.data.ts';
import { PokemonTypeContainer } from '@poposafari/containers/pokemon-type.container';
import { PokemonSkillContainer } from '@poposafari/containers/pokemon-skill.container';
import { PokemonSlotContainer } from '@poposafari/containers/pokemon-slot.container';
import { KeyGuideBarContainer } from '@poposafari/containers/key-guide-bar.container';
import { ExpBarContainer } from '@poposafari/containers/exp-bar.container';
import { HudTooltipManager } from '@poposafari/feats/overworld/hud-tooltip.manager';
import { ALCREMIE_BASE_ID, isAlcremie } from '@poposafari/feats/alcremie-form/alcremie-form.const';

type PcFocusArea = 'grid' | 'party' | 'top' | 'grab' | 'sellButtons';
export type PcMode =
  | 'manage'
  | 'selectForGive'
  | 'selectForTeachMove'
  | 'selectForCatchPro'
  | 'selectForFormChange';
type PcSortKey = 'pokedex' | 'level' | 'caughtAt' | 'tier' | 'partyBonus';
type PcSortScope = 'currentBox' | 'all';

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

const TIER_ORDER: PokemonRank[] = [
  'common',
  'uncommon',
  'rare',
  'super-rare',
  'ultra-rare',
  'epic',
  'unique',
  'legendary',
];

const MAX_UPGRADE_TIER: PokemonRank = 'unique';
const UPGRADE_CANDY_BY_TIER: Partial<Record<PokemonRank, number>> = {
  uncommon: 25,
  rare: 50,
  'super-rare': 100,
  'ultra-rare': 200,
  epic: 400,
  unique: 800,
};

const tierRank = (tier: PokemonRank): number => TIER_ORDER.indexOf(tier);

// 파티 보너스는 ÷6 때문에 순환소수가 되어, 수학적으로 같은 값도 부동소수점 표현이 갈린다.
// (예: L1/ultra-rare와 L6/super-rare = 둘 다 0.007이지만 0.006999999999999999로도 나옴)
// 정렬 키를 백만분율 정수로 양자화해야 동점이 동점으로 판정되어 도감번호 타이브레이커가 걸린다.
const PARTY_BONUS_SORT_PRECISION = 1e6;

const nextTier = (tier: PokemonRank): PokemonRank | null => {
  const idx = TIER_ORDER.indexOf(tier);
  if (idx === -1 || idx >= TIER_ORDER.length - 1) return null;
  return TIER_ORDER[idx + 1];
};

const resolveTier = (stored: string | null | undefined, masterTier: PokemonRank): PokemonRank =>
  stored ? (stored as PokemonRank) : masterTier;

// 진화 후 적용될 실효 티어. 서버 evolve 로직(pokemon.service.ts)과 동일:
// 저장 티어가 없으면 진화체 기본 티어를 따르고, 저장 티어가 있으면
// 진화체 기본 티어가 저장 티어 이상일 때만 진화체 기본 티어로 승격(그 외엔 저장 티어 유지).
const predictEvolvedTier = (
  storedTier: string | null | undefined,
  evolvedMasterTier: PokemonRank,
): PokemonRank => {
  if (!storedTier) return evolvedMasterTier;
  const stored = storedTier as PokemonRank;
  return tierRank(evolvedMasterTier) >= tierRank(stored) ? evolvedMasterTier : stored;
};

export class PokemonPcUi extends BaseUi {
  scene: GameScene;
  private bg!: GImage;
  private inputGuide!: KeyGuideBarContainer;
  private pcBg!: GSprite;
  private pcBgFrame!: GWindow;
  private partyWindow!: GWindow;
  private partyTitle!: GText;

  private info!: GImage;
  private infoPokedex!: GText;
  private infoFront!: GImage;
  private infoPokemonName!: GText;
  private infoShinyIcon!: GImage;
  private infoCaptureLocation!: GText;
  private infoCaptureDate!: GText;
  private infoCaptureDateSymbol!: GText;
  private infoCaptureLocationSymbol!: GText;
  private infoGender!: GText;
  private infoAbility!: GText;
  private infoNature!: GText;
  private infoType1!: PokemonTypeContainer;
  private infoType2!: PokemonTypeContainer;
  private infoPartyBonusLabel!: GText;
  private infoPartyBonus!: GText;
  private heldItem!: GText;
  private infoPokedexSymbol!: GText;
  private infoNatureSymbol!: GText;
  private infoAbilitySymbol!: GText;
  private heldItemSymbol!: GText;
  private infoTier!: GText;
  private infoLevelSymbol!: GImage;
  private infoLevel!: GText;
  private infoCandySymbol!: GImage;
  private infoCandy!: GText;
  private infoFriendshipSymbol!: GImage;
  private infoFriendship!: GText;
  private infoSkills: PokemonSkillContainer[] = [];

  private topName!: GText;
  private topCursor!: GSprite;
  private topArrowLeft!: GImage;
  private topArrowRight!: GImage;

  private gridSelect!: PokemonPcGridSelectUi;
  private focusArea: PcFocusArea = 'grid';
  private partyCursorIndex = 0;
  private boxPokemons: PokemonBoxItem[] = [];
  private currentBoxIndex = 0;
  private totalBoxCount = 1;

  private pcState: PcLocalState;
  private gridMenu: MenuListUi;
  private partyMenu: MenuListUi;
  private topMenu: MenuUi;
  private confirmMenu: MenuUi;
  private wallpaperMenu: MenuListUi;
  private sortMenu: MenuListUi;
  private nameInput: NameInputUi;
  private enhancePanel!: EnhancePanelUi;
  private partyBonusPreview!: PartyBonusPreviewUi;
  private enhanceCandyMenu!: MenuListUi;
  private evolveSelect!: EvolveSelectUi;
  private evolveUi!: EvolveUi;
  private menuOpen = false;
  private inputLocked = false;

  // 하단 정보 페이지: 0=ability/nature/heldItem, 1=capture date/location, 2=exp
  private infoPage: 0 | 1 | 2 = 0;

  // EXP 바: infoLevel 위에 항상 표시 (페이지와 무관)
  private infoExpBar!: ExpBarContainer;

  // page 2 (exp) 전용 하단 표시 요소
  private infoExpTotalSymbol!: GText;
  private infoExpTotalValue!: GText;
  private infoExpCurrentSymbol!: GText;
  private infoExpCurrentValue!: GText;
  private infoExpRemainingSymbol!: GText;
  private infoExpRemainingValue!: GText;

  // bottomInfo 우측 하단에 표시되는 N: 다음 키 가이드
  private bottomInfoGuide!: KeyGuideBarContainer;

  private tooltipManager!: HudTooltipManager;
  private currentInfoPokemon: PokemonBoxItem | null = null;

  private partyBaseY = 0;

  // grab mode
  private grabbedPokemonId: number | null = null;
  private grabOrigin: {
    boxNumber: number | null;
    gridNumber: number | null;
    partySlot: number | null;
  } | null = null;
  private grabCursorInParty = false;
  private grabInTop = false;
  private grabGridIndex = 0;
  private grabPartyIndex = 0;
  private grabCursor!: GSprite;
  private grabIcon!: GImage;

  // party slot icons
  private partySlots: PokemonSlotContainer[] = [];
  private partyCursor!: GSprite;

  // PC set (bg frame + grid + top name): 하나로 묶어 함께 이동 가능
  private pcSet!: GContainer;
  private static readonly PC_SET_OFFSET_X = -80;
  private static readonly PC_SET_OFFSET_Y = +60;

  // Party set (partyWindow + partySlots + partyCursor): 하나로 묶어 함께 이동 가능
  private partySet!: GContainer;
  private static readonly PARTY_SET_OFFSET_X = +30;
  private static readonly PARTY_SET_OFFSET_Y = 0;

  // grabOverlay: grab cursor/icon을 담는 오버레이 컨테이너. pcSet 위치를 미러링.
  private grabOverlay!: GContainer;

  // bottomInfoSet: ability/nature/heldItem, capture date/location, exp page를 묶은 컨테이너.
  // 통째로 좌표 이동 가능.
  private bottomInfoSet!: GContainer;
  private static readonly BOTTOM_INFO_OFFSET_X = 0;
  private static readonly BOTTOM_INFO_OFFSET_Y = -20;

  private sellMode = false;
  private sellSelectedIds = new Set<number>();
  private sellGuideWindow!: GWindow;
  private sellGuideText!: GText;
  private sellTitle!: GText;
  private sellDecideWindow!: GWindow;
  private sellDecideText!: GText;
  private sellQuitWindow!: GWindow;
  private sellQuitText!: GText;
  private sellButtonCursor!: GSprite;
  private sellButtonIndex: 0 | 1 = 0; // 0 = 결정한다, 1 = 그만둔다
  private sellCheckIcons: GImage[] = [];
  private sellTopSet!: GContainer;
  private sellBottomSet!: GContainer;
  private partyDimWindow!: GWindow;

  onClose?: () => void;

  onFlush?: () => Promise<void>;

  /** selectForGive 모드에서 포켓몬이 선택되었을 때 호출 */
  onPokemonSelected?: (pokemon: PokemonBoxItem) => void;

  /** 박스 전환 시 호출 — 외부에서 해당 박스의 PokemonBoxItem[]을 반환 */
  onBoxChange?: (boxIndex: number) => void;

  private mode: PcMode;
  private selectTargetId: string | null = null;

  constructor(
    scene: GameScene,
    pcState: PcLocalState,
    mode: PcMode = 'manage',
    selectTargetId: string | null = null,
  ) {
    super(scene, scene.getInputManager(), DEPTH.MESSAGE - 1);

    this.scene = scene;
    this.pcState = pcState;
    this.mode = mode;
    this.selectTargetId = selectTargetId;

    this.createLayout();

    this.gridSelect = new PokemonPcGridSelectUi(scene, scene.getInputManager());
    this.gridSelect.onExitTop = () => this.switchFocus('top');
    this.gridSelect.onExitRight = () => {
      if (this.sellMode) return;
      const partyCount = this.pcState.getPartyCount();
      if (partyCount === 0) return;
      const gridCols = 6;
      const row = Math.floor(this.gridSelect.getSelectedIndex() / gridCols);
      this.partyCursorIndex = Math.min(row, partyCount - 1);
      this.switchFocus('party');
    };
    this.gridSelect.onExitBottom = () => {
      if (!this.sellMode) return false;
      this.switchFocus('sellButtons');
      return true;
    };
    this.gridSelect.onCursorMoved = (selectedKey) => this.updateInfo(selectedKey);
    this.gridSelect.onConfirm = () => {
      if (this.sellMode) this.toggleSellCheck();
      else this.openGridMenu();
    };
    this.gridSelect.onCancel = () => {
      if (this.sellMode) this.exitSellMode();
      else this.onClose?.();
    };
    this.gridSelect.onPageToggle = () => this.cycleInfoPage();
    this.gridSelect.onGrabKey = () => this.grabSelectedGridPokemon();

    this.gridMenu = new MenuListUi(scene, scene.getInputManager(), {
      x: +1540,
      y: +695,
      visibleCount: 6,
      itemHeight: 0,
      showCancel: false,
    });
    this.partyMenu = new MenuListUi(scene, scene.getInputManager(), {
      x: +1755,
      y: +695,
      visibleCount: 6,
      itemHeight: 0,
      showCancel: false,
    });
    this.topMenu = new MenuUi(scene, scene.getInputManager(), { y: +1070 });
    this.confirmMenu = new MenuUi(scene, scene.getInputManager(), { y: +805, itemHeight: 70 });
    this.wallpaperMenu = new MenuListUi(scene, scene.getInputManager(), {
      x: +1575,
      y: +695,
      visibleCount: 6,
      itemHeight: 0,
      showCancel: false,
    });
    this.sortMenu = new MenuListUi(scene, scene.getInputManager(), {
      x: +1575,
      y: +695,
      visibleCount: 6,
      itemHeight: 0,
      showCancel: false,
    });
    this.nameInput = new NameInputUi(scene);
    this.enhancePanel = new EnhancePanelUi(scene);
    this.partyBonusPreview = new PartyBonusPreviewUi(scene);
    this.enhanceCandyMenu = new MenuListUi(scene, scene.getInputManager(), {
      x: +1580,
      y: +748,
      visibleCount: 5,
      itemHeight: 0,
      showCancel: false,
    });
    this.evolveSelect = new EvolveSelectUi(scene);
    this.evolveUi = new EvolveUi(scene);

    // 이전 커서 상태 복원
    const user = this.scene.getUser();
    this.currentBoxIndex = user?.getPcBoxIndex() ?? 0;
    this.totalBoxCount = PC_MAX_BOX;
    this.refreshCurrentBox();
    const savedGridIndex = user?.getPcGridIndex() ?? 0;
    this.gridSelect.setCursorToIndex(savedGridIndex);
    this.updateInfo(this.gridSelect.getSelectedKey());

    this.pcSet = this.scene.add.container(PokemonPcUi.PC_SET_OFFSET_X, PokemonPcUi.PC_SET_OFFSET_Y);
    this.pcSet.add([
      this.pcBgFrame,
      this.pcBg,
      this.gridSelect,
      this.topName,
      this.topCursor,
      this.topArrowLeft,
      this.topArrowRight,
      ...this.sellCheckIcons,
    ]);

    this.partySet = this.scene.add.container(
      PokemonPcUi.PARTY_BASE_X + PokemonPcUi.PARTY_SET_OFFSET_X,
      this.partyBaseY + PokemonPcUi.PARTY_SET_OFFSET_Y,
    );

    this.partySet.add([
      this.partyWindow,
      this.partyTitle,
      ...[...this.partySlots].reverse(),
      this.partyCursor,
      this.partyDimWindow,
    ]);

    this.grabOverlay = this.scene.add.container(this.pcSet.x, this.pcSet.y);
    this.grabOverlay.add([this.grabIcon, this.grabCursor]);

    this.bottomInfoSet = this.scene.add.container(
      PokemonPcUi.BOTTOM_INFO_OFFSET_X,
      PokemonPcUi.BOTTOM_INFO_OFFSET_Y,
    );
    this.bottomInfoSet.add([
      // page 0: ability / nature / heldItem
      this.infoAbilitySymbol,
      this.infoAbility,
      this.infoNatureSymbol,
      this.infoNature,
      this.heldItemSymbol,
      this.heldItem,
      // page 1: capture date / location
      this.infoCaptureDateSymbol,
      this.infoCaptureDate,
      this.infoCaptureLocationSymbol,
      this.infoCaptureLocation,
      // page 2: total / current / remaining exp
      this.infoExpTotalSymbol,
      this.infoExpTotalValue,
      this.infoExpCurrentSymbol,
      this.infoExpCurrentValue,
      this.infoExpRemainingSymbol,
      this.infoExpRemainingValue,
      // 우측 하단 N: 다음 가이드
      this.bottomInfoGuide,
    ]);

    this.add([
      this.bg,
      this.pcSet,
      this.partySet,
      this.info,
      this.infoPokedex,
      this.infoFront,
      this.infoPokemonName,
      this.infoShinyIcon,
      this.infoGender,
      this.infoTier,
      this.infoPokedexSymbol,
      this.infoLevelSymbol,
      this.infoLevel,
      this.infoCandySymbol,
      this.infoCandy,
      this.infoFriendshipSymbol,
      this.infoFriendship,
      this.infoType1,
      this.infoType2,
      this.infoPartyBonusLabel,
      this.infoPartyBonus,
      this.infoSkills[0],
      this.infoSkills[1],
      this.infoSkills[2],
      this.infoSkills[3],
      this.infoExpBar,
      this.bottomInfoSet,
      this.grabOverlay,
      this.inputGuide,
      this.sellTopSet,
      this.sellBottomSet,
    ]);

    this.tooltipManager = new HudTooltipManager(this.scene, this);
    this.tooltipManager.register(this.infoLevelSymbol, 'etc:tooltip_level');
    this.tooltipManager.register(this.infoFriendshipSymbol, 'etc:tooltip_friendship');
    this.tooltipManager.register(this.infoCandySymbol, 'etc:tooltip_candy');
    this.tooltipManager.register(this.infoAbility, () => {
      const p = this.currentInfoPokemon;
      if (!p || !p.abilityId) return '';
      return `${i18next.t(`ability:${p.abilityId}`)}\n`;
    });
    this.tooltipManager.register(this.heldItem, () => {
      const p = this.currentInfoPokemon;
      if (!p || !p.heldItemId) return '';
      const name = i18next.t(`item:${p.heldItemId}.name`);
      const desc = i18next.t(`item:${p.heldItemId}.description`);
      return `${name}\n${desc}`;
    });

    this.once('destroy', () => {
      this.tooltipManager?.destroy();
    });
  }

  private isSelectable(pokemon: PokemonBoxItem): boolean {
    if (this.mode === 'selectForCatchPro') return pokemon.pokedexId === this.selectTargetId;
    if (this.mode === 'selectForFormChange') return isAlcremie(pokemon.pokedexId);
    if (this.mode !== 'selectForTeachMove' || !this.selectTargetId) return true;
    const data = this.scene.getMasterData().getPokemonData(pokemon.pokedexId);
    if (!data) return false;
    if (!(data.skills as readonly string[]).includes(this.selectTargetId)) return false;
    const skills = (pokemon.skills as string[] | null | undefined) ?? [];
    if (skills.includes(this.selectTargetId)) return false;
    return skills.length < 4;
  }

  private isSelectFilterMode(): boolean {
    return (
      this.mode === 'selectForTeachMove' ||
      this.mode === 'selectForCatchPro' ||
      this.mode === 'selectForFormChange'
    );
  }

  private applySelectFilterToGrid(): void {
    if (!this.isSelectFilterMode()) return;
    const selectable = new Set<string>();
    for (const p of this.boxPokemons) {
      if (this.isSelectable(p)) selectable.add(String(p.id));
    }
    this.gridSelect.applyAlphaFilter(selectable);
  }

  private applySelectFilterToParty(): void {
    if (!this.isSelectFilterMode()) return;
    const partyPokemons = this.pcState.getPartyPokemons();
    for (let i = 0; i < 6; i++) {
      const pokemon = partyPokemons[i];
      if (!pokemon || !this.partySlots[i]) continue;
      this.partySlots[i].setIconAlpha(this.isSelectable(pokemon) ? 1 : 0.3);
    }
  }

  private refreshCurrentBox(): void {
    const boxNumber = this.currentBoxIndex + 1;
    this.boxPokemons = this.pcState.getBoxPokemons(boxNumber);
    this.gridSelect.setPokemonItems(this.boxPokemons);
    this.applySelectFilterToGrid();

    const meta = this.pcState.getBoxMeta(boxNumber);
    const displayName = meta.name || `${i18next.t('pc:box')} ${boxNumber}`;
    this.topName.setText(displayName);
    this.pcBg.setFrame(`pc_bgs-${meta.wallpaper}`);
    this.refreshPartySlots();
    if (this.sellMode) this.refreshSellChecks();
    if (this.focusArea === 'top' || this.focusArea === 'grab') {
      this.clearInfo();
    } else if (this.focusArea === 'party') {
      this.updatePartySlotInfo();
    } else {
      // focusArea === 'grid' — 커서가 가리키는 슬롯 기준으로 갱신
      this.updateInfo(this.gridSelect.getSelectedKey());
    }
  }

  private refreshPartySlots(): void {
    const partyPokemons = this.pcState.getPartyPokemons();
    for (let i = 0; i < 6; i++) {
      this.partySlots[i]?.setPokemon(partyPokemons[i] ?? null);
    }
    this.applySelectFilterToParty();
  }

  private switchFocus(area: PcFocusArea): void {
    if (this.focusArea === area) return;

    // 이전 포커스의 입력만 해제 (visibility 유지)
    if (this.focusArea === 'grid') {
      this.inputManager.pop(this.gridSelect);
      this.gridSelect.setCursorVisible(false);
    } else {
      this.inputManager.pop(this);
    }

    this.focusArea = area;

    this.syncTopArrowAlpha();

    // 새 포커스의 입력만 활성화
    if (area === 'grid') {
      this.gridSelect.setCursorVisible(true);
      this.topCursor.setVisible(false);
      this.partyCursor.setVisible(false);
      this.sellButtonCursor.setVisible(false);
      this.updateInfo(this.gridSelect.getSelectedKey());
      this.inputManager.push(this.gridSelect);
    } else if (area === 'top') {
      this.topCursor.setVisible(true);
      this.partyCursor.setVisible(false);
      this.sellButtonCursor.setVisible(false);
      this.clearInfo();
      this.inputManager.push(this);
    } else if (area === 'party') {
      this.partyCursor.setVisible(true);
      this.topCursor.setVisible(false);
      this.updatePartyCursorPosition();
      this.updatePartySlotInfo();
      this.inputManager.push(this);
    } else if (area === 'sellButtons') {
      this.topCursor.setVisible(false);
      this.partyCursor.setVisible(false);
      this.sellButtonCursor.setVisible(true);
      this.updateSellButtonCursor();
      this.inputManager.push(this);
    }
  }

  show(): void {
    super.show();
    this.inputManager.pop(this);
    this.focusArea = 'grid';
    this.gridSelect.setVisible(true);
    this.inputManager.push(this.gridSelect);
    this.scene.getAudio().playEffect(SFX.PC_ACCESS);
    screenFadeIn(this.scene, { duration: 800 });
  }

  hide(): void {
    const user = this.scene.getUser();
    user?.setPcBoxIndex(this.currentBoxIndex);
    user?.setPcGridIndex(this.gridSelect.getSelectedIndex());

    if (this.focusArea === 'grid') {
      this.inputManager.pop(this.gridSelect);
    } else {
      this.inputManager.pop(this);
    }
    this.gridSelect.setVisible(false);
    this.scene.getAudio().playEffect(SFX.PC_CLOSE);
    super.hide();
  }

  onInput(key: string, action: GameAction | null): void {
    if (this.inputLocked) return;
    if (this.focusArea === 'party') {
      this.handlePartyInput(key, action);
    } else if (this.focusArea === 'top') {
      this.handleTopInput(key, action);
    } else if (this.focusArea === 'grab') {
      this.handleGrabInput(key, action);
    } else if (this.focusArea === 'sellButtons') {
      this.handleSellButtonsInput(key, action);
    }
  }

  public lockInput(): void {
    this.inputLocked = true;
  }

  private handlePartyInput(key: string, action: GameAction | null): void {
    if (action === GameAction.GRAB) {
      this.grabSelectedPartyPokemon();
      return;
    }
    if (action === GameAction.CONFIRM) {
      // 빈 슬롯이면 무시
      const slotPokemon = this.pcState.getPokemonAtPartySlot(this.partyCursorIndex);
      if (!slotPokemon) return;
      if (this.isSelectFilterMode() && !this.isSelectable(slotPokemon)) return;
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      this.openPartyMenu();
      return;
    }
    if (action === GameAction.CANCEL) {
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      this.onClose?.();
      return;
    }
    switch (key) {
      case KEY.LEFT:
        this.switchFocus('grid');
        this.scene.getAudio().playEffect(SFX.CURSOR_0);
        break;
      case KEY.UP:
        if (this.partyCursorIndex > 0) {
          this.partyCursorIndex--;
          this.updatePartyCursorPosition();
          this.updatePartySlotInfo();
          this.scene.getAudio().playEffect(SFX.CURSOR_0);
        }
        break;
      case KEY.DOWN: {
        const maxIdx = this.pcState.getPartyCount() - 1;
        if (this.partyCursorIndex < maxIdx) {
          this.partyCursorIndex++;
          this.updatePartyCursorPosition();
          this.updatePartySlotInfo();
          this.scene.getAudio().playEffect(SFX.CURSOR_0);
        }
        break;
      }
      case KEY.N:
        this.cycleInfoPage();
        break;
    }
  }

  private handleTopInput(key: string, action: GameAction | null): void {
    if (action === GameAction.CONFIRM) {
      if (this.sellMode) return;
      if (this.mode !== 'manage') return;
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      this.openTopMenu();
      return;
    }
    if (action === GameAction.CANCEL) {
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      if (this.sellMode) {
        this.exitSellMode();
        return;
      }
      this.onClose?.();
      return;
    }
    switch (key) {
      case KEY.DOWN:
        this.switchFocus('grid');
        this.topCursor.setVisible(false);
        this.scene.getAudio().playEffect(SFX.CURSOR_0);
        break;
      case KEY.LEFT:
        this.switchBox(-1);
        break;
      case KEY.RIGHT:
        this.switchBox(+1);
        break;
    }
  }

  private handleGrabInput(key: string, action: GameAction | null): void {
    if (!this.grabbedPokemonId) return;

    if (action === GameAction.CONFIRM || action === GameAction.GRAB) {
      if (this.grabInTop) return;
      this.placeGrabbedPokemon();
      return;
    }

    if (action === GameAction.CANCEL) {
      this.cancelGrab();
      return;
    }

    switch (key) {
      case KEY.UP:
        if (this.grabInTop) {
        } else if (this.grabCursorInParty) {
          if (this.grabPartyIndex > 0) this.grabPartyIndex--;
        } else {
          if (this.grabGridIndex < 6) {
            this.grabInTop = true;
          } else {
            this.grabGridIndex -= 6;
          }
        }
        this.updateGrabCursorPosition();
        this.scene.getAudio().playEffect(SFX.CURSOR_0);
        break;
      case KEY.DOWN:
        if (this.grabInTop) {
          this.grabInTop = false;
        } else if (this.grabCursorInParty) {
          const maxIdx = this.pcState.getPartyCount() - 1;
          if (this.grabPartyIndex < maxIdx) this.grabPartyIndex++;
        } else {
          if (this.grabGridIndex < 24) {
            this.grabGridIndex += 6;
          }
        }
        this.updateGrabCursorPosition();
        this.scene.getAudio().playEffect(SFX.CURSOR_0);
        break;
      case KEY.LEFT:
        if (this.grabInTop) {
          this.switchBoxWhileGrabbing(-1);
        } else if (this.grabCursorInParty) {
          this.grabCursorInParty = false;
          const row = Math.min(this.grabPartyIndex, 4);
          this.grabGridIndex = row * 6 + 5;
        } else {
          if (this.grabGridIndex % 6 > 0) this.grabGridIndex--;
        }
        this.updateGrabCursorPosition();
        this.scene.getAudio().playEffect(SFX.CURSOR_0);
        break;
      case KEY.RIGHT:
        if (this.grabInTop) {
          this.switchBoxWhileGrabbing(+1);
        } else if (this.grabCursorInParty) {
        } else {
          if (this.grabGridIndex % 6 < 5) {
            this.grabGridIndex++;
          } else {
            const partyCount = this.pcState.getPartyCount();
            if (partyCount > 0) {
              this.grabCursorInParty = true;
              this.grabPartyIndex = Math.min(Math.floor(this.grabGridIndex / 6), partyCount - 1);
            }
          }
        }
        this.updateGrabCursorPosition();
        this.scene.getAudio().playEffect(SFX.CURSOR_0);
        break;
    }
  }

  private switchBoxWhileGrabbing(delta: number): void {
    if (this.totalBoxCount <= 1) return;
    const next = (this.currentBoxIndex + delta + this.totalBoxCount) % this.totalBoxCount;
    if (next === this.currentBoxIndex) return;
    this.currentBoxIndex = next;
    this.refreshCurrentBox();
  }

  private openGridMenu(): void {
    if (this.gridSelect.isEmptySlot(this.gridSelect.getSelectedIndex())) return;
    const selectedKey = this.gridSelect.getSelectedKey();
    const pokemon = this.boxPokemons.find((p) => String(p.id) === selectedKey);
    if (!pokemon) return;

    if (this.mode === 'selectForGive') {
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      this.onPokemonSelected?.(pokemon);
      return;
    }

    if (this.isSelectFilterMode()) {
      if (!this.isSelectable(pokemon)) return;
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      this.onPokemonSelected?.(pokemon);
      return;
    }

    const items: IMenuItem[] = [];

    const partySlot = this.pcState.getNextFreePartySlot();
    items.push({
      key: 'pc:addToParty',
      label: i18next.t('pc:addToParty'),
      disabled: partySlot === null,
    });

    const hasHeldItem = pokemon.heldItemId !== null;
    const pokemonData = this.scene.getMasterData().getPokemonData(pokemon.pokedexId);
    const bag = this.scene.getUser()?.getItemBag();
    const hasExpCandy = EXP_CANDY_IDS.some((id) => (bag?.get(id)?.quantity ?? 0) > 0);
    const isMaxLevel = pokemon.level >= PokemonPcUi.POKEMON_MAX_LEVEL;
    const hasCandy = hasExpCandy && !isMaxLevel;
    const canEvolve = !!pokemonData && pokemonData.nextEvol.next.length > 0;
    const canUpgrade = this.getUpgradeInfo(pokemon) !== null;

    items.push(
      { key: 'pc:grab', label: i18next.t('pc:grab') },
      { key: 'pc:heldItem', label: i18next.t('pc:heldItem'), disabled: !hasHeldItem },
      { key: 'pc:evolve', label: i18next.t('pc:evolve'), disabled: !canEvolve },
      { key: 'pc:strengthen', label: i18next.t('pc:strengthen'), disabled: !hasCandy },
      { key: 'pc:promote', label: i18next.t('pc:promote'), disabled: !canUpgrade },
      { key: 'pc:rename', label: i18next.t('pc:rename') },
      { key: 'pc:sendToProfessor', label: i18next.t('pc:sendToProfessor') },
      { key: 'pc:cancel', label: i18next.t('pc:cancel') },
    );

    this.inputManager.pop(this.gridSelect);

    this.gridMenu.waitForSelect(items).then((selected) => {
      this.gridMenu.hide();

      if (!selected || selected.key === 'pc:cancel') {
        this.inputManager.push(this.gridSelect);
        return;
      }

      switch (selected.key) {
        case 'pc:addToParty': {
          const slot = this.pcState.getNextFreePartySlot();
          if (slot !== null) {
            this.pcState.moveToParty(pokemon.id, slot);
            this.refreshCurrentBox();
          }
          this.inputManager.push(this.gridSelect);
          break;
        }
        case 'pc:grab':
          this.startGrab(pokemon);
          break;
        case 'pc:rename':
          this.renamePokemon(pokemon);
          break;
        case 'pc:sendToProfessor':
          this.enterSellMode(pokemon.id);
          break;
        case 'pc:strengthen':
          this.enhancePokemon(pokemon).then(() => {
            this.inputManager.push(this.gridSelect);
          });
          break;
        case 'pc:promote':
          this.upgradePokemon(pokemon).then(() => {
            this.inputManager.push(this.gridSelect);
          });
          break;
        case 'pc:evolve':
          this.evolvePokemon(pokemon).then(() => {
            this.inputManager.push(this.gridSelect);
          });
          break;
        case 'pc:heldItem':
          this.takeHeldItem(pokemon).then(() => {
            this.inputManager.push(this.gridSelect);
          });
          break;
        default:
          this.inputManager.push(this.gridSelect);
          break;
      }
    });
  }

  private async takeHeldItem(pokemon: PokemonBoxItem): Promise<void> {
    const heldItemId = pokemon.heldItemId;
    if (!heldItemId) return;

    const questionUi = this.scene.getMessage('question');
    const itemName = i18next.t(`item:${heldItemId}.name`);

    await questionUi.showMessage(i18next.t('pc:confirmTakeHeldItem', { item: itemName }), {
      resolveWhen: 'displayed',
    });

    const YES_NO_ITEMS = [
      { key: 'yes', label: i18next.t('etc:yes') },
      { key: 'no', label: i18next.t('etc:no') },
    ];

    const choice = await this.confirmMenu.waitForSelect(YES_NO_ITEMS);
    this.confirmMenu.hide();
    questionUi.hide();

    if (choice?.key !== 'yes') return;

    const api = this.scene.getApi();
    const result = await api.takeHeldItem(pokemon.id);
    if (!result) return;

    this.pcState.setHeldItemId(result.pokemonId, null);

    const user = this.scene.getUser();
    if (user) {
      const bag = user.getItemBag();
      const existing = bag?.get(result.returnedItem);
      user.updateItemQuantity(result.returnedItem, (existing?.quantity ?? 0) + 1);

      const cachedBox = user.getPokemonBox();
      if (cachedBox) {
        const idx = cachedBox.findIndex((p) => p.id === result.pokemonId);
        if (idx >= 0) cachedBox[idx] = { ...cachedBox[idx], heldItemId: null };
      }
      const party = user.getParty();
      if (party) {
        const idx = party.findIndex((p) => p.id === result.pokemonId);
        if (idx >= 0) party[idx] = { ...party[idx], heldItemId: null };
      }
    }

    this.refreshCurrentBox();
    this.updateInfo(String(result.pokemonId));

    const talkUi = this.scene.getMessage('talk');
    await talkUi.showMessage(i18next.t('pc:obtainedHeldItem', { item: itemName }));
  }

  private openPartyMenu(): void {
    const partyPokemons = this.pcState.getPartyPokemons();
    const pokemon = partyPokemons[this.partyCursorIndex];
    if (!pokemon) return;

    if (this.mode === 'selectForGive') {
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      this.onPokemonSelected?.(pokemon);
      return;
    }

    if (this.isSelectFilterMode()) {
      if (!this.isSelectable(pokemon)) return;
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      this.onPokemonSelected?.(pokemon);
      return;
    }

    const hasHeldItem = pokemon.heldItemId !== null;
    const pokemonData = this.scene.getMasterData().getPokemonData(pokemon.pokedexId);
    const bag = this.scene.getUser()?.getItemBag();
    const hasExpCandy = EXP_CANDY_IDS.some((id) => (bag?.get(id)?.quantity ?? 0) > 0);
    const isMaxLevel = pokemon.level >= PokemonPcUi.POKEMON_MAX_LEVEL;
    const hasCandy = hasExpCandy && !isMaxLevel;
    const canEvolve = !!pokemonData && pokemonData.nextEvol.next.length > 0;
    const canUpgrade = this.getUpgradeInfo(pokemon) !== null;

    const currentBoxNumber = this.currentBoxIndex + 1;
    const isCurrentBoxFull = this.pcState.getNextFreeGridSlot(currentBoxNumber) === null;

    const items: IMenuItem[] = [
      {
        key: 'pc:removeFromParty',
        label: i18next.t('pc:removeFromParty'),
        disabled: isCurrentBoxFull,
      },
      { key: 'pc:grab', label: i18next.t('pc:grab') },
      { key: 'pc:heldItem', label: i18next.t('pc:heldItem'), disabled: !hasHeldItem },
      { key: 'pc:evolve', label: i18next.t('pc:evolve'), disabled: !canEvolve },
      { key: 'pc:strengthen', label: i18next.t('pc:strengthen'), disabled: !hasCandy },
      { key: 'pc:promote', label: i18next.t('pc:promote'), disabled: !canUpgrade },
      { key: 'pc:rename', label: i18next.t('pc:rename') },
      { key: 'pc:cancel', label: i18next.t('pc:cancel') },
    ];

    this.inputManager.pop(this);

    this.partyMenu.waitForSelect(items).then(async (selected) => {
      this.partyMenu.hide();

      if (!selected || selected.key === 'pc:cancel') {
        this.inputManager.push(this);
        return;
      }

      switch (selected.key) {
        case 'pc:removeFromParty': {
          const activeSurfId = this.scene.getUser()?.getActiveSurfPokemonId() ?? null;
          if (activeSurfId === pokemon.id) {
            const talkUi = this.scene.getMessage('talk');
            await talkUi.showMessage(i18next.t('pc:surfInUse'));
            this.inputManager.push(this);
            break;
          }
          const boxNumber = this.currentBoxIndex + 1;
          const freeGrid = this.pcState.getNextFreeGridSlot(boxNumber);
          if (freeGrid !== null) {
            this.pcState.moveToBox(pokemon.id, boxNumber, freeGrid);
            this.refreshCurrentBox();
            const partyCount = this.pcState.getPartyCount();
            if (partyCount === 0) {
              this.partyCursor.setVisible(false);
              this.focusArea = 'grid';
              this.gridSelect.setCursorVisible(true);
              this.updateInfo(this.gridSelect.getSelectedKey());
              this.inputManager.push(this.gridSelect);
              break;
            }
            if (this.partyCursorIndex >= partyCount) {
              this.partyCursorIndex = partyCount - 1;
            }
            this.updatePartyCursorPosition();
          }
          this.inputManager.push(this);
          break;
        }
        case 'pc:grab': {
          const activeSurfId = this.scene.getUser()?.getActiveSurfPokemonId() ?? null;
          if (activeSurfId === pokemon.id) {
            const talkUi = this.scene.getMessage('talk');
            await talkUi.showMessage(i18next.t('pc:surfInUse'));
            this.inputManager.push(this);
            break;
          }
          this.startGrab(pokemon);
          break;
        }
        case 'pc:heldItem':
          this.takeHeldItem(pokemon).then(() => {
            this.inputManager.push(this);
          });
          break;
        case 'pc:evolve':
          this.evolvePokemon(pokemon).then(() => {
            this.inputManager.push(this);
          });
          break;
        case 'pc:strengthen':
          this.enhancePokemon(pokemon).then(() => {
            this.inputManager.push(this);
          });
          break;
        case 'pc:promote':
          this.upgradePokemon(pokemon).then(() => {
            this.inputManager.push(this);
          });
          break;
        case 'pc:rename':
          this.renamePokemon(pokemon);
          break;
        default:
          this.inputManager.push(this);
          break;
      }
    });
  }

  private static readonly PC_BGS_FRAME_COUNT = 33;

  private openTopMenu(): void {
    const boxNumber = this.currentBoxIndex + 1;
    const boxMeta = this.pcState.getBoxMeta(boxNumber);
    const boxDisplayName = boxMeta.name || `${i18next.t('pc:box')} ${boxNumber}`;

    const items: IMenuItem[] = [
      { key: 'pc:sort', label: i18next.t('pc:sort', { name: boxDisplayName }) },
      { key: 'pc:sortAll', label: i18next.t('pc:sortAll') },
      { key: 'pc:changeWallpaper', label: i18next.t('pc:changeWallpaper') },
      { key: 'pc:rename', label: i18next.t('pc:rename') },
      { key: 'pc:cancel', label: i18next.t('pc:cancel') },
    ];

    this.inputManager.pop(this);

    this.topMenu.waitForSelect(items).then((selected) => {
      this.topMenu.hide();

      if (!selected || selected.key === 'pc:cancel') {
        this.inputManager.push(this);
        return;
      }

      switch (selected.key) {
        case 'pc:sort':
          void this.openSortFlow('currentBox');
          break;
        case 'pc:sortAll':
          void this.openSortFlow('all');
          break;
        case 'pc:changeWallpaper':
          this.openWallpaperMenu();
          break;
        case 'pc:rename':
          this.renameBox();
          break;
        default:
          this.inputManager.push(this);
          break;
      }
    });
  }

  private async openSortFlow(scope: PcSortScope): Promise<void> {
    const keyItems: IMenuItem[] = [
      { key: 'pokedex', label: i18next.t('pc:sortByPokedex') },
      { key: 'level', label: i18next.t('pc:sortByLevel') },
      { key: 'caughtAt', label: i18next.t('pc:sortByDate') },
      { key: 'tier', label: i18next.t('pc:sortByTier') },
      { key: 'partyBonus', label: i18next.t('pc:sortByPartyBonus') },
      { key: 'cancel', label: i18next.t('pc:cancel') },
    ];
    const keySel = await this.sortMenu.waitForSelect(keyItems);
    this.sortMenu.hide();
    if (!keySel || keySel.key === 'cancel') {
      this.inputManager.push(this);
      return;
    }

    const dirItems: IMenuItem[] = [
      { key: 'asc', label: i18next.t('pc:sortAsc') },
      { key: 'desc', label: i18next.t('pc:sortDesc') },
      { key: 'cancel', label: i18next.t('pc:cancel') },
    ];
    const dirSel = await this.sortMenu.waitForSelect(dirItems);
    this.sortMenu.hide();
    if (!dirSel || dirSel.key === 'cancel') {
      this.inputManager.push(this);
      return;
    }
    const asc = dirSel.key === 'asc';

    if (scope === 'all') {
      const questionUi = this.scene.getMessage('question');
      await questionUi.showMessage(i18next.t('pc:sortAllConfirm'), { resolveWhen: 'displayed' });
      const choice = await this.confirmMenu.waitForSelect([
        { key: 'yes', label: i18next.t('etc:yes') },
        { key: 'no', label: i18next.t('etc:no') },
      ]);
      this.confirmMenu.hide();
      questionUi.hide();
      if (choice?.key !== 'yes') {
        this.inputManager.push(this);
        return;
      }
    }

    this.applySort(keySel.key as PcSortKey, asc, scope);
    this.inputManager.push(this);
  }

  private applySort(key: PcSortKey, asc: boolean, scope: PcSortScope): void {
    const comparator = this.buildSortComparator(key, asc);

    if (scope === 'currentBox') {
      const boxNumber = this.currentBoxIndex + 1;
      const ordered = this.pcState.getBoxPokemons(boxNumber).sort(comparator);
      this.pcState.applyBoxOrder(
        ordered.map((p) => p.id),
        { box: boxNumber },
      );
    } else {
      const ordered = this.pcState.getAllBoxPokemons().sort(comparator);
      this.pcState.applyBoxOrder(
        ordered.map((p) => p.id),
        'all',
      );
    }

    this.scene.getAudio().playEffect(SFX.PC_PUT_DOWN);
    this.refreshCurrentBox();
    this.gridSelect.setCursorToIndex(0);
  }

  private buildSortComparator(
    key: PcSortKey,
    asc: boolean,
  ): (a: PokemonBoxItem, b: PokemonBoxItem) => number {
    const master = this.scene.getMasterData();
    const dir = asc ? 1 : -1;

    const pokedexNum = (p: PokemonBoxItem): number =>
      parseInt(p.pokedexId.match(/^\d+/)?.[0] ?? '0', 10);

    const primary = (p: PokemonBoxItem): number | string => {
      switch (key) {
        case 'pokedex':
          return pokedexNum(p);
        case 'level':
          return p.level;
        case 'caughtAt':
          return p.caughtAt;
        case 'tier': {
          const masterTier = (master.getPokemonData(p.pokedexId)?.rank ?? 'common') as PokemonRank;
          return tierRank(resolveTier(p.tier, masterTier));
        }
        case 'partyBonus': {
          const masterTier = (master.getPokemonData(p.pokedexId)?.rank ?? 'common') as PokemonRank;
          const bonus = partyMemberCaptureBonus(
            p.level,
            p.isShiny,
            resolveTier(p.tier, masterTier),
          );
          return Math.round(bonus * PARTY_BONUS_SORT_PRECISION);
        }
      }
    };

    return (a, b) => {
      const pa = primary(a);
      const pb = primary(b);
      let c = pa < pb ? -1 : pa > pb ? 1 : 0;
      c *= dir;
      if (c !== 0) return c;

      const na = pokedexNum(a);
      const nb = pokedexNum(b);
      if (na !== nb) return na - nb;
      return a.id - b.id;
    };
  }

  private openWallpaperMenu(): void {
    const items: IMenuItem[] = [];
    for (let i = 0; i < PokemonPcUi.PC_BGS_FRAME_COUNT; i++) {
      const nameKey = `pc:wallpaperName_${i}`;
      const label = i18next.exists(nameKey)
        ? i18next.t(nameKey)
        : `${i18next.t('pc:wallpaper')} ${i + 1}`;
      items.push({
        key: `wallpaper_${i}`,
        label,
      });
    }

    this.wallpaperMenu.waitForSelect(items).then((selected) => {
      this.wallpaperMenu.hide();

      if (!selected) {
        this.inputManager.push(this);
        return;
      }

      const index = Number(selected.key.split('_')[1]);
      const boxNumber = this.currentBoxIndex + 1;
      this.pcState.setBoxWallpaper(boxNumber, index);
      this.pcBg.setFrame(`pc_bgs-${index}`);
      this.inputManager.push(this);
    });
  }

  private renameBox(): void {
    const boxNumber = this.currentBoxIndex + 1;
    const meta = this.pcState.getBoxMeta(boxNumber);
    const defaultName = meta.name || `${i18next.t('pc:box')} ${boxNumber}`;

    this.nameInput.open(i18next.t('pc:enterBoxName'), defaultName).then((result) => {
      if (result.confirmed) {
        const newName = result.value || '';
        this.pcState.setBoxName(boxNumber, newName);
        const displayName = newName || `${i18next.t('pc:box')} ${boxNumber}`;
        this.topName.setText(displayName);
      }
      this.inputManager.push(this);
    });
  }

  private renamePokemon(pokemon: PokemonBoxItem): void {
    const defaultName = pokemon.nickname ?? getPokemonI18Name(pokemon.pokedexId);

    this.nameInput.open(i18next.t('pc:enterPokemonName'), defaultName).then((result) => {
      if (result.confirmed) {
        const i18Name = getPokemonI18Name(pokemon.pokedexId);
        const newNickname = result.value === i18Name || result.value === '' ? null : result.value;
        this.pcState.setNickname(pokemon.id, newNickname);
        this.refreshCurrentBox();
        this.updateInfo(String(pokemon.id));
      }
      this.restoreFocusInput();
    });
  }

  private restoreFocusInput(): void {
    if (this.focusArea === 'party') {
      this.inputManager.push(this);
    } else {
      this.inputManager.push(this.gridSelect);
    }
  }

  private grabSelectedGridPokemon(): void {
    if (this.mode !== 'manage' || this.sellMode) return;
    if (this.gridSelect.isEmptySlot(this.gridSelect.getSelectedIndex())) return;
    const selectedKey = this.gridSelect.getSelectedKey();
    const pokemon = this.boxPokemons.find((p) => String(p.id) === selectedKey);
    if (!pokemon) return;

    this.inputManager.pop(this.gridSelect);
    this.startGrab(pokemon);
  }

  private async grabSelectedPartyPokemon(): Promise<void> {
    if (this.mode !== 'manage' || this.sellMode) return;
    const pokemon = this.pcState.getPokemonAtPartySlot(this.partyCursorIndex);
    if (!pokemon) return;

    const activeSurfId = this.scene.getUser()?.getActiveSurfPokemonId() ?? null;
    this.inputManager.pop(this);
    if (activeSurfId === pokemon.id) {
      await this.scene.getMessage('talk').showMessage(i18next.t('pc:surfInUse'));
      this.inputManager.push(this);
      return;
    }
    this.startGrab(pokemon);
  }

  private startGrab(pokemon: PokemonBoxItem): void {
    const slotState = this.pcState.getSlotState(pokemon.id);
    if (!slotState) return;

    this.scene.getAudio().playEffect(SFX.PC_PICK_UP);
    this.grabbedPokemonId = pokemon.id;
    this.grabOrigin = {
      boxNumber: slotState.boxNumber,
      gridNumber: slotState.gridNumber,
      partySlot: slotState.partySlot,
    };
    this.grabCursorInParty = slotState.partySlot !== null;
    this.grabInTop = false;
    this.grabGridIndex = slotState.gridNumber ?? 0;
    this.grabPartyIndex = slotState.partySlot ?? 0;

    // pcState에서 포켓몬을 떼어냄 (원래 자리 비움)
    this.pcState.detachPokemon(pokemon.id);

    // 빈 파티 슬롯에 잡기 커서가 머물지 않도록 보정
    if (this.grabCursorInParty) {
      const partyCount = this.pcState.getPartyCount();
      if (partyCount === 0) {
        this.grabCursorInParty = false;
        this.grabGridIndex = this.gridSelect.getSelectedIndex();
      } else if (this.grabPartyIndex > partyCount - 1) {
        this.grabPartyIndex = partyCount - 1;
      }
    }

    this.refreshCurrentBox();

    // 잡은 포켓몬 아이콘 설정
    const pokedexKey = pokemon.pokedexId;
    const tex = getPokemonTexture('icon', pokedexKey, { isShiny: pokemon.isShiny });
    this.grabIcon
      .setTexture(tex.key, tex.frame + '_0')
      .setScale(3)
      .setVisible(true);
    this.grabCursor.setVisible(true);

    this.playGrabFingerAnim(this.grabCursor);

    this.focusArea = 'grab';
    this.gridSelect.setCursorVisible(false);
    this.topCursor.setVisible(false);
    this.partyCursor.setVisible(false);
    this.updateGrabCursorPosition();

    const cellY = this.getGrabDropY();
    this.grabIcon.setY(cellY);
    this.scene.tweens.add({
      targets: this.grabIcon,
      y: cellY - PokemonPcUi.GRAB_ICON_LIFT,
      duration: 200,
      ease: EASE.LINEAR,
    });

    this.updateInfo(String(pokemon.id));
    this.inputManager.push(this);
  }

  private async placeGrabbedPokemon(): Promise<void> {
    if (!this.grabbedPokemonId || !this.grabOrigin) return;

    if (this.grabCursorInParty) {
      const targetPokemon = this.pcState.getPokemonAtPartySlot(this.grabPartyIndex);
      const activeSurfId = this.scene.getUser()?.getActiveSurfPokemonId() ?? null;
      if (targetPokemon && activeSurfId === targetPokemon.id) {
        const talkUi = this.scene.getMessage('talk');
        await talkUi.showMessage(i18next.t('pc:surfInUse'));
        return;
      }
    }

    this.scene.getAudio().playEffect(SFX.PC_PUT_DOWN);
    const boxNumber = this.currentBoxIndex + 1;

    if (this.grabCursorInParty) {
      const targetPokemon = this.pcState.getPokemonAtPartySlot(this.grabPartyIndex);
      if (targetPokemon) {
        this.pcState.attachPokemon(
          targetPokemon.id,
          this.grabOrigin.boxNumber,
          this.grabOrigin.gridNumber,
          this.grabOrigin.partySlot,
        );
        this.pcState.moveToParty(this.grabbedPokemonId, this.grabPartyIndex);
      } else {
        this.pcState.moveToParty(this.grabbedPokemonId, this.grabPartyIndex);
      }
    } else {
      const targetPokemon = this.pcState.getPokemonAt(boxNumber, this.grabGridIndex);
      if (targetPokemon) {
        this.pcState.attachPokemon(
          targetPokemon.id,
          this.grabOrigin.boxNumber,
          this.grabOrigin.gridNumber,
          this.grabOrigin.partySlot,
        );
        this.pcState.movePokemon(this.grabbedPokemonId, boxNumber, this.grabGridIndex);
      } else {
        this.pcState.movePokemon(this.grabbedPokemonId, boxNumber, this.grabGridIndex);
        // 파티 → 빈 그리드 셀 이동 시, 비게 된 파티 슬롯 이후를 앞으로 당김
        if (this.grabOrigin.partySlot !== null) {
          this.pcState.compactPartyAfter(this.grabOrigin.partySlot);
        }
      }
    }

    if (!this.grabCursorInParty) {
      this.endGrab(this.grabGridIndex);
    } else {
      this.endGrab(null, this.grabPartyIndex);
    }
  }

  private cancelGrab(): void {
    this.scene.getAudio().playEffect(SFX.PC_PUT_DOWN);
    if (this.grabbedPokemonId && this.grabOrigin) {
      this.pcState.attachPokemon(
        this.grabbedPokemonId,
        this.grabOrigin.boxNumber,
        this.grabOrigin.gridNumber,
        this.grabOrigin.partySlot,
      );
    }
    if (this.grabOrigin?.partySlot !== null && this.grabOrigin?.partySlot !== undefined) {
      this.endGrab(null, this.grabOrigin.partySlot);
    } else {
      this.endGrab(this.grabOrigin?.gridNumber);
    }
  }

  private endGrab(toGridIndex?: number | null, toPartyIndex?: number | null): void {
    this.grabbedPokemonId = null;
    this.grabOrigin = null;
    this.grabInTop = false;
    this.syncTopArrowAlpha();

    this.inputManager.pop(this);

    let animDone = false;
    let tweenDone = false;

    const onAllDone = () => {
      if (!animDone || !tweenDone) return;

      this.grabCursor.setVisible(false);
      this.grabIcon.setVisible(false);
      this.refreshCurrentBox();

      if (toPartyIndex !== undefined && toPartyIndex !== null) {
        this.partyCursorIndex = toPartyIndex;
        this.focusArea = 'party';
        this.partyCursor.setVisible(true);
        this.gridSelect.setCursorVisible(false);
        this.updatePartyCursorPosition();
        this.updatePartySlotInfo();
        this.inputManager.push(this);
      } else {
        this.focusArea = 'grid';
        if (toGridIndex !== undefined && toGridIndex !== null) {
          this.gridSelect.setCursorToIndex(toGridIndex);
        }
        this.gridSelect.setCursorVisible(true);
        this.updateInfo(this.gridSelect.getSelectedKey());
        this.inputManager.push(this.gridSelect);
      }
    };

    this.playReleaseFingerAnim(this.grabCursor, () => {
      animDone = true;
      onAllDone();
    });

    const dropY = this.getGrabDropY();
    this.scene.tweens.add({
      targets: this.grabIcon,
      y: dropY,
      duration: 200,
      ease: EASE.LINEAR,
      onComplete: () => {
        tweenDone = true;
        onAllDone();
      },
    });
  }

  private static readonly SELL_GUIDE_X = +260;
  private static readonly SELL_GUIDE_Y = -490;
  private static readonly SELL_BUTTON_Y = +480;
  private static readonly SELL_DECIDE_X = +90;
  private static readonly SELL_QUIT_X = +430;
  private static readonly SELL_BUTTON_CURSOR_OFFSET_Y = -58;
  private static readonly SELL_SLIDE_DISTANCE = 320;
  private static readonly SELL_SLIDE_DURATION = 220;
  private static readonly PARTY_DIM_ALPHA = 0.6;

  private createSellLayout(): void {
    // const windowTexture = this.scene.getOption().getWindow();
    const windowTexture = TEXTURE.WINDOW_PC;

    this.sellTitle = addText(
      this.scene,
      0,
      PokemonPcUi.SELL_GUIDE_Y - 20,
      `${i18next.t('pc:sellSelectTitle')}`,
      50,
      100,
      'center',
      TEXTSTYLE.YELLOW,
      TEXTSHADOW.GRAY,
    );

    this.sellGuideText = addText(
      this.scene,
      0,
      PokemonPcUi.SELL_GUIDE_Y + 20,
      `(${i18next.t('pc:sellSelectGuide', {
        confirmKey: this.scene.getKeybind().getLabel(GameAction.CONFIRM),
        cancelKey: this.scene.getKeybind().getLabel(GameAction.CANCEL),
      })})`,
      30,
      100,
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );
    this.sellGuideWindow = addWindow(
      this.scene,
      TEXTURE.WINDOW_SYS,
      0,
      PokemonPcUi.SELL_GUIDE_Y - 8,
      this.bg.displayWidth + 40,
      100,
      1,
      16,
      16,
      16,
      16,
    );
    this.setSellGuideVisible(false);

    this.sellDecideText = addText(
      this.scene,
      PokemonPcUi.SELL_DECIDE_X,
      PokemonPcUi.SELL_BUTTON_Y,
      i18next.t('pc:decide'),
      60,
      100,
      'center',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.sellDecideWindow = addWindow(
      this.scene,
      windowTexture,
      PokemonPcUi.SELL_DECIDE_X,
      PokemonPcUi.SELL_BUTTON_Y,
      this.sellDecideText.displayWidth + 90,
      this.sellDecideText.displayHeight + 50,
      1.4,
      16,
      16,
      16,
      16,
    );

    this.sellQuitText = addText(
      this.scene,
      PokemonPcUi.SELL_QUIT_X,
      PokemonPcUi.SELL_BUTTON_Y,
      i18next.t('pc:cancel'),
      60,
      100,
      'center',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.sellQuitWindow = addWindow(
      this.scene,
      windowTexture,
      PokemonPcUi.SELL_QUIT_X,
      PokemonPcUi.SELL_BUTTON_Y,
      this.sellQuitText.displayWidth + 90,
      this.sellQuitText.displayHeight + 50,
      1.4,
      16,
      16,
      16,
      16,
    );

    this.sellButtonCursor = addSprite(
      this.scene,
      TEXTURE.PC_FINGER_0,
      'pc_finger_0-0',
      PokemonPcUi.SELL_DECIDE_X,
      PokemonPcUi.SELL_BUTTON_Y + PokemonPcUi.SELL_BUTTON_CURSOR_OFFSET_Y,
    )
      .setScale(3.4)
      .setVisible(false);
    this.playFingerAnim(this.sellButtonCursor);

    this.setSellButtonsVisible(false);

    for (let i = 0; i < PC_GRID_PER_BOX; i++) {
      const { x, y } = this.getGridCellLocalPosition(i);
      const icon = addImage(this.scene, TEXTURE.ICON_CHECK, undefined, x, y)
        .setScale(4)
        .setVisible(false);
      this.sellCheckIcons.push(icon);
    }

    // 상단(안내창)·하단(버튼+커서) 요소를 각각 컨테이너로 묶어 통째로 슬라이드시킨다.
    // 컨테이너 자체는 (0,0)에 두고, 자식들은 기존 절대 좌표를 그대로 유지한다.
    this.sellTopSet = this.scene.add.container(0, 0);
    this.sellTopSet.add([this.sellGuideWindow, this.sellTitle, this.sellGuideText]);

    this.sellBottomSet = this.scene.add.container(0, 0);
    this.sellBottomSet.add([
      this.sellDecideWindow,
      this.sellDecideText,
      this.sellQuitWindow,
      this.sellQuitText,
      this.sellButtonCursor,
    ]);
  }

  private enterSellMode(preselectId?: number): void {
    this.sellMode = true;
    this.sellSelectedIds.clear();
    if (preselectId != null) this.sellSelectedIds.add(preselectId);
    this.sellButtonIndex = 0;

    this.inputGuide.setVisible(false);
    this.setSellGuideVisible(true);
    this.setSellButtonsVisible(true);
    this.slideInSellWindows();
    this.setPartyDimVisible(true);

    this.focusArea = 'grid';
    this.gridSelect.setCursorVisible(true);
    this.topCursor.setVisible(false);
    this.partyCursor.setVisible(false);
    this.sellButtonCursor.setVisible(false);

    this.refreshSellChecks();
    this.updateInfo(this.gridSelect.getSelectedKey());
    this.inputManager.push(this.gridSelect);
  }

  private exitSellMode(): void {
    this.sellMode = false;
    this.sellSelectedIds.clear();
    this.slideOutSellWindows();
    this.setPartyDimVisible(false);
    for (const icon of this.sellCheckIcons) icon.setVisible(false);
    this.inputGuide.setVisible(true);

    if (this.focusArea !== 'grid') {
      this.inputManager.pop(this);
      this.inputManager.push(this.gridSelect);
    }
    this.focusArea = 'grid';
    this.gridSelect.setCursorVisible(true);
    this.topCursor.setVisible(false);
    this.sellButtonCursor.setVisible(false);
    this.updateInfo(this.gridSelect.getSelectedKey());
  }

  private toggleSellCheck(): void {
    const idx = this.gridSelect.getSelectedIndex();
    if (this.gridSelect.isEmptySlot(idx)) {
      this.scene.getAudio().playEffect(SFX.BUZZER);
      return;
    }
    const id = Number(this.gridSelect.getSelectedKey());
    if (this.sellSelectedIds.has(id)) this.sellSelectedIds.delete(id);
    else this.sellSelectedIds.add(id);
    this.scene.getAudio().playEffect(SFX.CURSOR_0);
    this.refreshSellChecks();
  }

  private refreshSellChecks(): void {
    const boxNumber = this.currentBoxIndex + 1;
    for (let i = 0; i < this.sellCheckIcons.length; i++) {
      const pokemon = this.pcState.getPokemonAt(boxNumber, i);
      const show = this.sellMode && !!pokemon && this.sellSelectedIds.has(pokemon.id);
      this.sellCheckIcons[i].setVisible(show);
    }
  }

  private handleSellButtonsInput(key: string, action: GameAction | null): void {
    if (action === GameAction.CONFIRM) {
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      if (this.sellButtonIndex === 0) this.confirmAndSell();
      else this.exitSellMode();
      return;
    }
    if (action === GameAction.CANCEL) {
      this.scene.getAudio().playEffect(SFX.CURSOR_0);
      this.exitSellMode();
      return;
    }
    switch (key) {
      case KEY.LEFT:
        if (this.sellButtonIndex !== 0) {
          this.sellButtonIndex = 0;
          this.updateSellButtonCursor();
          this.scene.getAudio().playEffect(SFX.CURSOR_0);
        }
        break;
      case KEY.RIGHT:
        if (this.sellButtonIndex !== 1) {
          this.sellButtonIndex = 1;
          this.updateSellButtonCursor();
          this.scene.getAudio().playEffect(SFX.CURSOR_0);
        }
        break;
      case KEY.UP:
        this.scene.getAudio().playEffect(SFX.CURSOR_0);
        this.switchFocus('grid');
        break;
    }
  }

  private updateSellButtonCursor(): void {
    const x = this.sellButtonIndex === 0 ? PokemonPcUi.SELL_DECIDE_X : PokemonPcUi.SELL_QUIT_X;
    this.sellButtonCursor.setPosition(
      x,
      PokemonPcUi.SELL_BUTTON_Y + PokemonPcUi.SELL_BUTTON_CURSOR_OFFSET_Y,
    );
  }

  private setSellButtonsVisible(visible: boolean): void {
    this.sellDecideWindow.setVisible(visible);
    this.sellDecideText.setVisible(visible);
    this.sellQuitWindow.setVisible(visible);
    this.sellQuitText.setVisible(visible);
    if (!visible) this.sellButtonCursor.setVisible(false);
  }

  private setSellGuideVisible(visible: boolean): void {
    this.sellGuideWindow.setVisible(visible);
    this.sellGuideText.setVisible(visible);
    this.sellTitle.setVisible(visible);
  }

  /** 파티 목록 비활성화 오버레이를 페이드 인/아웃 */
  private setPartyDimVisible(visible: boolean): void {
    this.scene.tweens.killTweensOf(this.partyDimWindow);
    if (visible) {
      this.partyDimWindow.setVisible(true);
      this.scene.tweens.add({
        targets: this.partyDimWindow,
        alpha: PokemonPcUi.PARTY_DIM_ALPHA,
        duration: PokemonPcUi.SELL_SLIDE_DURATION,
        ease: EASE.LINEAR,
      });
    } else {
      this.scene.tweens.add({
        targets: this.partyDimWindow,
        alpha: 0,
        duration: PokemonPcUi.SELL_SLIDE_DURATION,
        ease: EASE.LINEAR,
        onComplete: () => this.partyDimWindow.setVisible(false),
      });
    }
  }

  private slideInSellWindows(): void {
    this.scene.tweens.killTweensOf(this.sellTopSet);
    this.scene.tweens.killTweensOf(this.sellBottomSet);

    this.sellTopSet.setY(-PokemonPcUi.SELL_SLIDE_DISTANCE);
    this.sellBottomSet.setY(+PokemonPcUi.SELL_SLIDE_DISTANCE);

    this.scene.tweens.add({
      targets: this.sellTopSet,
      y: 0,
      duration: PokemonPcUi.SELL_SLIDE_DURATION,
      ease: EASE.BACK_EASEOUT,
    });
    this.scene.tweens.add({
      targets: this.sellBottomSet,
      y: 0,
      duration: PokemonPcUi.SELL_SLIDE_DURATION,
      ease: EASE.BACK_EASEOUT,
    });
  }

  /** 상단 안내창은 아래→위로, 하단 버튼은 위→아래로 슬라이드하며 퇴장 */
  private slideOutSellWindows(): void {
    this.scene.tweens.killTweensOf(this.sellTopSet);
    this.scene.tweens.killTweensOf(this.sellBottomSet);

    let topDone = false;
    let bottomDone = false;
    const finish = () => {
      if (!topDone || !bottomDone) return;
      this.setSellGuideVisible(false);
      this.setSellButtonsVisible(false);
      this.sellTopSet.setY(0);
      this.sellBottomSet.setY(0);
    };

    this.scene.tweens.add({
      targets: this.sellTopSet,
      y: -PokemonPcUi.SELL_SLIDE_DISTANCE,
      duration: PokemonPcUi.SELL_SLIDE_DURATION,
      ease: EASE.LINEAR,
      onComplete: () => {
        topDone = true;
        finish();
      },
    });
    this.scene.tweens.add({
      targets: this.sellBottomSet,
      y: +PokemonPcUi.SELL_SLIDE_DISTANCE,
      duration: PokemonPcUi.SELL_SLIDE_DURATION,
      ease: EASE.LINEAR,
      onComplete: () => {
        bottomDone = true;
        finish();
      },
    });
  }

  private async confirmAndSell(): Promise<void> {
    if (this.sellSelectedIds.size === 0) {
      this.scene.getAudio().playEffect(SFX.BUZZER);
      return;
    }

    this.inputManager.pop(this);

    const questionUi = this.scene.getMessage('question');
    await questionUi.showMessage(i18next.t('pc:confirmSendSelectedToProfessor'), {
      resolveWhen: 'displayed',
    });

    const YES_NO_ITEMS = [
      { key: 'yes', label: i18next.t('etc:yes') },
      { key: 'no', label: i18next.t('etc:no') },
    ];

    const choice = await this.confirmMenu.waitForSelect(YES_NO_ITEMS);
    this.confirmMenu.hide();
    questionUi.hide();

    if (choice?.key !== 'yes') {
      this.inputManager.push(this);
      return;
    }

    const ids = [...this.sellSelectedIds];
    const api = this.scene.getApi();

    try {
      await this.onFlush?.();
    } catch (err) {
      await showApiErrorAsTalk(this.scene, err);
      this.inputManager.push(this);
      return;
    }

    let result;
    try {
      result = await api.sellPokemons(ids);
    } catch (err) {
      await showApiErrorAsTalk(this.scene, err);
      this.inputManager.push(this);
      return;
    }
    if (!result) {
      this.inputManager.push(this);
      return;
    }

    for (const id of ids) this.pcState.removePokemon(id);

    const user = this.scene.getUser();
    if (user) {
      const soldSet = new Set(ids);
      const cachedBox = user.getPokemonBox();
      if (cachedBox) {
        user.setPokemonBox(cachedBox.filter((p) => !soldSet.has(p.id)));
      }
      user.setPokemonBoxCount(result.pokemonBoxCount);

      const bag = user.getItemBag();
      for (const reward of result.rewards) {
        const existing = bag?.get(reward.itemId);
        user.updateItemQuantity(reward.itemId, (existing?.quantity ?? 0) + reward.quantity);
      }
    }

    this.sellMode = false;
    this.sellSelectedIds.clear();
    this.slideOutSellWindows();
    this.setPartyDimVisible(false);
    for (const icon of this.sellCheckIcons) icon.setVisible(false);
    this.inputGuide.setVisible(true);
    this.focusArea = 'grid';
    this.gridSelect.setCursorVisible(true);
    this.topCursor.setVisible(false);
    this.sellButtonCursor.setVisible(false);

    this.refreshCurrentBox();
    this.clearInfo();
    this.inputManager.push(this.gridSelect);

    const talkUi = this.scene.getMessage('talk');
    const messages = result.rewards.map((reward) => {
      const itemName = i18next.t(`item:${reward.itemId}.name`);
      const key = reward.itemId.startsWith('experience-candy-')
        ? 'pc:obtainedExpCandy'
        : 'pc:obtainedCandy';
      return i18next.t(key, { item: itemName, quantity: reward.quantity });
    });
    await talkUi.showMessage(messages);
  }

  private static readonly POKEMON_MAX_LEVEL = 100;

  private async enhancePokemon(pokemon: PokemonBoxItem): Promise<void> {
    const masterPokemon = this.scene.getMasterData().getPokemonData(pokemon.pokedexId);
    if (!masterPokemon) return;
    if (pokemon.level >= PokemonPcUi.POKEMON_MAX_LEVEL) return;

    const user = this.scene.getUser();
    const group = masterPokemon.growthGroup;
    const questionUi = this.scene.getMessage('question');

    let chosenCandy: { itemId: string; count: number } | null = null;
    candyLoop: while (true) {
      const candyChoice = await this.openEnhanceCandyMenu();
      if (!candyChoice) return;

      const candyMax = user?.getItemBag()?.get(candyChoice)?.quantity ?? 0;
      if (candyMax <= 0) {
        continue;
      }

      const amountResult = await this.enhancePanel.open({
        candyId: candyChoice,
        candyMax,
        currentLevel: pokemon.level,
        currentExp: pokemon.exp ?? 0,
        group,
        isShiny: pokemon.isShiny,
        rank: resolveTier(pokemon.tier, masterPokemon.rank),
      });
      if (!amountResult.confirmed) {
        continue;
      }

      // 확인 다이얼로그
      await questionUi.showMessage(i18next.t('pc:confirmEnhance'), { resolveWhen: 'displayed' });
      const YES_NO_ITEMS = [
        { key: 'yes', label: i18next.t('etc:yes') },
        { key: 'no', label: i18next.t('etc:no') },
      ];
      const choice = await this.confirmMenu.waitForSelect(YES_NO_ITEMS);
      this.confirmMenu.hide();
      questionUi.hide();

      if (choice?.key === 'yes') {
        chosenCandy = { itemId: candyChoice, count: amountResult.amount };
        break candyLoop;
      }
      // 아니오 → 사탕 선택으로 복귀
    }

    // 애니메이션 종료 전까지 어떤 입력도 받지 못하도록 잠금
    this.inputLocked = true;
    this.inputManager.push(this);

    const api = this.scene.getApi();
    const resp = await api.enhancePokemon(pokemon.id, [chosenCandy]);
    if (!resp) {
      this.inputManager.pop(this);
      this.inputLocked = false;
      return;
    }

    const prevQty = user?.getItemBag()?.get(chosenCandy.itemId)?.quantity ?? 0;
    user?.updateItemQuantity(chosenCandy.itemId, Math.max(0, prevQty - chosenCandy.count));

    // 로컬 상태 동기화
    const oldLevel = pokemon.level;
    const oldExp = pokemon.exp ?? 0;
    this.pcState.setLevel(resp.id, resp.level);
    this.pcState.setExp(resp.id, resp.exp);

    const cachedBox = user?.getPokemonBox();
    if (cachedBox) {
      const idx = cachedBox.findIndex((p) => p.id === resp.id);
      if (idx >= 0) cachedBox[idx] = { ...cachedBox[idx], level: resp.level, exp: resp.exp };
    }
    const party = user?.getParty();
    if (party) {
      const idx = party.findIndex((p) => p.id === resp.id);
      if (idx >= 0) {
        party[idx] = { ...party[idx], level: resp.level, exp: resp.exp };
        // 파티원 강화 시 오버월드 HUD 파티 보너스(레벨 의존)를 즉시 갱신하기 위해 setParty로 리스너 통지.
        user?.setParty(party);
      }
    }

    await this.playEnhanceAnimation(oldLevel, oldExp, resp.level, resp.exp, group);

    this.refreshCurrentBox();
    this.updateInfo(String(resp.id));

    const displayName = pokemon.nickname ?? getPokemonI18Name(pokemon.pokedexId);
    const expGained = Math.max(0, resp.exp - oldExp);
    const talkUi = this.scene.getMessage('talk');
    const messages = [i18next.t('pc:enhanceGainedExp', { name: displayName, exp: expGained })];
    if (resp.leveledUp) {
      messages.push(i18next.t('pc:enhanceLeveledUp', { name: displayName, level: resp.level }));
    }
    await talkUi.showMessage(messages, {
      onPageStart: (i) => {
        if (resp.leveledUp && i === messages.length - 1) {
          this.scene.getAudio().playEffect(SFX.LEVEL_UP);
        }
      },
    });

    this.inputManager.pop(this);
    this.inputLocked = false;
  }

  /**
   * 승급 가능 여부와 비용 정보를 계산한다. 승급 불가면 null.
   * 서버(pokemon.service.ts upgrade)의 게이트와 동일: 레벨 100 + 다음 티어가 존재하고 유니크 이하.
   */
  private getUpgradeInfo(
    pokemon: PokemonBoxItem,
  ): { nextTier: PokemonRank; candyId: string; candyCost: number } | null {
    const pokemonData = this.scene.getMasterData().getPokemonData(pokemon.pokedexId);
    if (!pokemonData) return null;
    if (pokemon.level < PokemonPcUi.POKEMON_MAX_LEVEL) return null;

    const currentTier = resolveTier(pokemon.tier, pokemonData.rank);
    const upgraded = nextTier(currentTier);
    if (!upgraded || tierRank(upgraded) > tierRank(MAX_UPGRADE_TIER)) return null;

    const candyCost = UPGRADE_CANDY_BY_TIER[upgraded];
    if (candyCost === undefined) return null;

    return { nextTier: upgraded, candyId: `${pokemonData.type1}-candy`, candyCost };
  }

  private async upgradePokemon(pokemon: PokemonBoxItem): Promise<void> {
    const info = this.getUpgradeInfo(pokemon);
    if (!info) return;

    const { nextTier: upgraded, candyId, candyCost } = info;
    const tierName = i18next.t(RANK_LOCALE[upgraded]);
    const candyName = i18next.t(`item:${candyId}.name`);

    const pokemonData = this.scene.getMasterData().getPokemonData(pokemon.pokedexId);
    const currentRank = resolveTier(pokemon.tier, pokemonData?.rank ?? 'common');
    const currentBonus = partyMemberCaptureBonus(pokemon.level, pokemon.isShiny, currentRank);
    const upgradedBonus = partyMemberCaptureBonus(pokemon.level, pokemon.isShiny, upgraded);
    this.partyBonusPreview.show(currentBonus, upgradedBonus);

    // 확인 메시지: "{다음 티어}로 승급하시겠습니까?\n비용은 {사탕} x{개수}"
    const questionUi = this.scene.getMessage('question');
    await questionUi.showMessage(
      i18next.t('pc:confirmUpgrade', { tier: tierName, candy: candyName, count: candyCost }),
      { resolveWhen: 'displayed' },
    );
    const YES_NO_ITEMS = [
      { key: 'yes', label: i18next.t('etc:yes') },
      { key: 'no', label: i18next.t('etc:no') },
    ];
    const choice = await this.confirmMenu.waitForSelect(YES_NO_ITEMS);
    this.confirmMenu.hide();
    questionUi.hide();
    this.partyBonusPreview.hide();

    if (choice?.key !== 'yes') return;

    // 입력 잠금
    this.inputLocked = true;
    this.inputManager.push(this);

    const api = this.scene.getApi();
    let resp: { id: number; tier: string } | null = null;
    try {
      resp = await api.upgradePokemon(pokemon.id);
    } catch (err) {
      await showApiErrorAsTalk(this.scene, err);
      this.inputManager.pop(this);
      this.inputLocked = false;
      return;
    }
    if (!resp) {
      this.inputManager.pop(this);
      this.inputLocked = false;
      return;
    }

    // 로컬 상태 동기화
    this.pcState.setTier(resp.id, resp.tier);

    const user = this.scene.getUser();
    user?.decreaseItemQuantity(candyId, candyCost);

    const cachedBox = user?.getPokemonBox();
    if (cachedBox) {
      const idx = cachedBox.findIndex((p) => p.id === resp.id);
      if (idx >= 0) cachedBox[idx] = { ...cachedBox[idx], tier: resp.tier };
    }
    const party = user?.getParty();
    if (party) {
      const idx = party.findIndex((p) => p.id === resp.id);
      if (idx >= 0) {
        party[idx] = { ...party[idx], tier: resp.tier };
        // 파티원 승급 시 오버월드 HUD 파티 보너스(티어 의존)를 즉시 갱신하기 위해 setParty로 리스너 통지.
        user?.setParty(party);
      }
    }

    this.refreshCurrentBox();
    this.updateInfo(String(resp.id));

    const displayName = pokemon.nickname ?? getPokemonI18Name(pokemon.pokedexId);
    const newTierName = i18next.t(RANK_LOCALE[resp.tier as PokemonRank]);
    const talkUi = this.scene.getMessage('talk');
    await talkUi.showMessage(
      i18next.t('pc:promoteSuccess', { name: displayName, tier: newTierName }),
    );

    this.inputManager.pop(this);
    this.inputLocked = false;
  }

  private async openEnhanceCandyMenu(): Promise<string | null> {
    const bag = this.scene.getUser()?.getItemBag();
    const items: IMenuItem[] = EXP_CANDY_IDS.map((id) => {
      const qty = bag?.get(id)?.quantity ?? 0;
      const disabled = qty <= 0;
      return {
        key: id,
        label: i18next.t(`item:${id}.name`),
        count: `x${qty}`,
        disabled,
        color: disabled ? TEXTCOLOR.GRAY : undefined,
      };
    });

    const selected = await this.enhanceCandyMenu.waitForSelect(items);
    this.enhanceCandyMenu.hide();
    if (!selected) return null;
    return selected.key;
  }

  private async evolvePokemon(pokemon: PokemonBoxItem): Promise<void> {
    const masterPokemon = this.scene.getMasterData().getPokemonData(pokemon.pokedexId);
    if (!masterPokemon || masterPokemon.nextEvol.next.length === 0) return;

    // 진화 옵션 구성
    const options = masterPokemon.nextEvol.next.map((nextId, i) => ({
      cost: masterPokemon.nextEvol.cost[i],
      nextPokedexId: nextId,
      type1: masterPokemon.type1,
    }));

    // 진화 선택 UI 열기
    const selectedIndex = await this.evolveSelect.open(options, {
      pokemonFriendship: pokemon.friendship ?? 0,
      currentTimeOfDay: DayNightFilter.getCurrentTimeLabel(),
      pokemonGender: pokemon.gender ?? 0,
    });
    if (selectedIndex === null) return;

    const selectedOption = options[selectedIndex];

    const currentName = pokemon.nickname ?? getPokemonI18Name(pokemon.pokedexId);
    const nextName = getPokemonI18Name(selectedOption.nextPokedexId);

    const evolvedMaster = this.scene.getMasterData().getPokemonData(selectedOption.nextPokedexId);
    const currentRank = resolveTier(pokemon.tier, masterPokemon.rank);
    const resultRank = predictEvolvedTier(pokemon.tier, evolvedMaster?.rank ?? currentRank);
    const currentBonus = partyMemberCaptureBonus(pokemon.level, pokemon.isShiny, currentRank);
    const resultBonus = partyMemberCaptureBonus(pokemon.level, pokemon.isShiny, resultRank);
    this.partyBonusPreview.show(currentBonus, resultBonus);

    // 확인 메시지
    const questionUi = this.scene.getMessage('question');
    await questionUi.showMessage(
      i18next.t('pc:confirmEvolve', { from: currentName, to: nextName }),
      { resolveWhen: 'displayed' },
    );
    const YES_NO_ITEMS = [
      { key: 'yes', label: i18next.t('etc:yes') },
      { key: 'no', label: i18next.t('etc:no') },
    ];
    const choice = await this.confirmMenu.waitForSelect(YES_NO_ITEMS);
    this.confirmMenu.hide();
    questionUi.hide();
    this.partyBonusPreview.hide();

    if (choice?.key !== 'yes') return;

    // 입력 잠금
    this.inputLocked = true;
    this.inputManager.push(this);

    const api = this.scene.getApi();
    let resp: { id: number; pokedexId: string; tier: string | null; abilityId?: string } | null =
      null;
    try {
      resp = await api.evolvePokemon(pokemon.id, selectedOption.cost, selectedOption.nextPokedexId);
    } catch (err) {
      await showApiErrorAsTalk(this.scene, err);
      this.inputManager.pop(this);
      this.inputLocked = false;
      return;
    }
    if (!resp) {
      this.inputManager.pop(this);
      this.inputLocked = false;
      return;
    }

    await this.ensureCriesLoaded(pokemon.pokedexId, resp.pokedexId);

    // 진화 애니메이션 재생
    await this.evolveUi.play(pokemon.pokedexId, resp.pokedexId, {
      isShiny: pokemon.isShiny,
      isFemale: pokemon.gender === 2,
    });

    // 로컬 상태 동기화 (진화체에 맞춰 서버가 재계산한 tier도 반영)
    this.pcState.setPokedexId(resp.id, resp.pokedexId);
    this.pcState.setTier(resp.id, resp.tier);
    const abilityId = resp.abilityId ?? pokemon.abilityId;
    this.pcState.setAbilityId(resp.id, abilityId);

    const user = this.scene.getUser();

    user?.incrementPokedexCount(resp.pokedexId);
    if (isAlcremie(resp.pokedexId) && resp.pokedexId !== ALCREMIE_BASE_ID) {
      user?.incrementPokedexCount(ALCREMIE_BASE_ID);
    }

    // 진화 비용(아이템) 로컬 차감
    const costParts = parseCostParts(selectedOption.cost, selectedOption.type1);
    for (const p of costParts) {
      if (p.itemId === null) continue;
      user?.decreaseItemQuantity(p.itemId, p.count ?? 1);
    }

    const cachedBox = user?.getPokemonBox();
    if (cachedBox) {
      const idx = cachedBox.findIndex((p) => p.id === resp.id);
      if (idx >= 0)
        cachedBox[idx] = {
          ...cachedBox[idx],
          pokedexId: resp.pokedexId,
          tier: resp.tier,
          abilityId,
        };
    }
    const party = user?.getParty();
    if (party) {
      const idx = party.findIndex((p) => p.id === resp.id);
      if (idx >= 0) {
        party[idx] = { ...party[idx], pokedexId: resp.pokedexId, tier: resp.tier, abilityId };
        user?.setParty(party);
      }
    }

    this.refreshCurrentBox();
    this.updateInfo(String(resp.id));

    this.inputManager.pop(this);
    this.inputLocked = false;
  }

  private async ensureCriesLoaded(...pokedexIds: string[]): Promise<void> {
    const keysToLoad = new Set<string>();
    for (const id of pokedexIds) {
      const key = resolveCryKey(id);
      if (!key) continue;
      if (this.scene.cache.audio.has(key)) continue;
      keysToLoad.add(key);
    }
    if (keysToLoad.size === 0) return;

    const waits = [...keysToLoad].map(
      (key) =>
        new Promise<void>((resolve) => {
          const event = `filecomplete-audio-${key}`;
          const handler = () => resolve();
          this.scene.load.once(event, handler);
          this.scene.time.delayedCall(5000, () => {
            this.scene.load.off(event, handler);
            resolve();
          });
          this.scene.loadAudio(key, 'audio/pokemon', key, 'ogg');
        }),
    );
    this.scene.load.start();
    await Promise.all(waits);
  }

  private async playEnhanceAnimation(
    fromLevel: number,
    fromExp: number,
    toLevel: number,
    toExp: number,
    group: GrowthGroup,
  ): Promise<void> {
    const expDelta = toExp - fromExp;
    const levelDelta = toLevel - fromLevel;
    if (expDelta <= 0 && levelDelta <= 0) return;

    const leveledUp = levelDelta > 0;
    if (leveledUp) {
      this.infoLevel.setTint(0xfff28a);
    }

    this.infoExpBar.setProgress(fromLevel, fromExp, group);

    const audio = this.scene.getAudio();
    const expGainLoop = audio.playEffectLoop(SFX.EXP_GAIN);
    try {
      await this.infoExpBar.animate({
        beforeLevel: fromLevel,
        beforeExp: fromExp,
        afterLevel: toLevel,
        afterExp: toExp,
        group,
        totalDuration: 1500,
        onLevelUp: (newLevel) => {
          this.infoLevel.setText(`${newLevel}`);
          audio.playEffect(SFX.EXP_FULL);
        },
      });
    } finally {
      audio.stopEffectLoop(expGainLoop);
    }

    // 최종 표시 정리
    this.infoLevel.setText(`${toLevel}`);
    this.infoLevel.clearTint();
    this.updateInfoExpBar(toLevel, toExp, group);
  }

  private switchBox(delta: number): void {
    if (this.totalBoxCount <= 1) return;
    const next = (this.currentBoxIndex + delta + this.totalBoxCount) % this.totalBoxCount;
    if (next === this.currentBoxIndex) return;
    this.currentBoxIndex = next;
    this.scene.getAudio().playEffect(SFX.CURSOR_0);
    this.refreshCurrentBox();
  }

  setTotalBoxCount(count: number): void {
    this.totalBoxCount = Math.max(1, count);
  }

  getCurrentBoxIndex(): number {
    return this.currentBoxIndex;
  }

  errorEffect(errorMsg: string): void {}

  waitForInput(): Promise<any> {
    throw new Error('Method not implemented.');
  }

  createLayout(): void {
    this.bg = addBackground(this.scene, TEXTURE.BG_PC);

    this.createPcLayout();
    this.createPartySlotLayout();
    this.createInfoLayout();
    this.createTopLayout();
    this.createGrabLayout();
    this.createSellLayout();
  }

  getGridSelect(): PokemonPcGridSelectUi {
    return this.gridSelect;
  }

  private createPcLayout() {
    // this.pcBg = addSprite(this.scene, `pc_bgs`, undefined, +290, -60).setScale(2.9);
    this.pcBg = addSprite(this.scene, TEXTURE.PC_BGS, undefined, +338, -65).setScale(5.8);
    this.pcBgFrame = addWindow(
      this.scene,
      TEXTURE.WINDOW_PC,
      +338,
      -65,
      this.pcBg.displayWidth + 70,
      this.pcBg.displayHeight + 70,
      1.6,
      16,
      16,
      16,
      16,
    );
    this.partyBaseY = 25;
    this.partyWindow = addWindow(
      this.scene,
      TEXTURE.WINDOW_PC,
      0,
      0,
      170,
      840,
      1.6,
      16,
      16,
      16,
      16,
    );

    this.partyTitle = addText(
      this.scene,
      0,
      -460,
      i18next.t('pc:party'),
      60,
      100,
      'center',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    );

    this.partyDimWindow = addWindow(
      this.scene,
      TEXTURE.WINDOW_PC,
      0,
      0,
      170,
      840,
      1.6,
      16,
      16,
      16,
      16,
    );
    this.partyDimWindow.setTintFill(0x000000).setAlpha(0).setVisible(false);

    this.info = addImage(this.scene, TEXTURE.PC_INFO, undefined, -445, 0).setScale(3.17);

    // 바를 화면 우측에 배치. align: 'right' → setPosition(x,y) 의 (x,y) 가 바의 우측 끝.
    // maxWidth 는 BaseUi 좌측 끝(- cameraHalfWidth) + 좌측 패딩 30 ~ 우측 끝 사이의 가용 폭.
    const barRightX = +930; // 화면 우측(+960) 안쪽 30px
    const leftPadding = 30;
    const cameraHalfWidth = this.scene.cameras.main.width / 2; // BaseUi 원점 = 카메라 중심
    const barMaxWidth = barRightX - (-cameraHalfWidth + leftPadding);

    this.inputGuide = new KeyGuideBarContainer(this.scene);
    this.inputGuide.create({
      entries: [
        { keys: [i18next.t('etc:arrowKey')], description: i18next.t('etc:move') },
        { actions: [GameAction.CONFIRM], description: i18next.t('etc:confirm') },
        { actions: [GameAction.GRAB], description: i18next.t('pc:grab') },
        { actions: [GameAction.CANCEL], description: i18next.t('etc:saveAndQuit') },
      ],
      keycapTextSize: 30,
      keycapPaddingX: 50,
      keycapPaddingY: 40,
      keycapScale: 2,
      keycapTextYOffset: -5,
      descriptionTextSize: 40,
      gapKeyToDescription: 5,
      gapBetweenEntries: 25,
      gapInsideEntry: 4,
      align: 'right',
      maxWidth: barMaxWidth, // 콘텐츠 총 폭이 이보다 길면 자동 축소(setScale).
    });

    this.inputGuide.setPosition(barRightX, +500);
  }

  private createInfoLayout() {
    this.infoPokedexSymbol = addText(
      this.scene,
      -950,
      -490,
      ``,
      70,
      100,
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    ).setFontFamily(TEXTFONT.DP);
    this.infoPokedex = addText(
      this.scene,
      -860,
      -495,
      `0000`,
      85,
      100,
      'left',
      TEXTSTYLE.WHITE,
      TEXTSHADOW.GRAY,
    ).setFontFamily(TEXTFONT.DP);
    this.infoFront = addImage(
      this.scene,
      getPokemonTexture('sprite', '0006', { isShiny: true, isFemale: false }).key,
      undefined,
      -640,
      -20,
    ).setScale(2.6);

    this.infoShinyIcon = addImage(this.scene, TEXTURE.ICON_SHINY, undefined, -395, -265).setScale(
      3.4,
    );

    this.infoPokemonName = addText(
      this.scene,
      -950,
      -413,
      ``,
      75,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.infoGender = addText(
      this.scene,
      -390,
      -412,
      SYMBOL_MALE,
      90,
      100,
      'center',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.infoTier = addText(
      this.scene,
      -365,
      -350,
      '',
      50,
      '100',
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.SIG_0,
    ).setOrigin(1, 0);

    this.infoLevelSymbol = addImage(this.scene, TEXTURE.ICON_LV, undefined, -930, -305).setScale(
      2.4,
    );
    this.infoLevel = addText(
      this.scene,
      -890,
      -305,
      ``,
      55,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.infoCandySymbol = addImage(this.scene, 'fire-candy', undefined, -930, -260).setScale(2.6);
    this.infoCandy = addText(
      this.scene,
      -890,
      -260,
      `x100`,
      55,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.infoFriendshipSymbol = addImage(this.scene, 'soothe-bell', undefined, -930, -208).setScale(
      2.6,
    );
    this.infoFriendship = addText(
      this.scene,
      -890,
      -206,
      ` 100`,
      55,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.infoCaptureDateSymbol = addText(
      this.scene,
      -940,
      +385,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.infoCaptureDate = addText(
      this.scene,
      -750,
      +385,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.infoCaptureLocationSymbol = addText(
      this.scene,
      -940,
      +445,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.infoCaptureLocation = addText(
      this.scene,
      -750,
      +445,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.heldItemSymbol = addText(
      this.scene,
      -940,
      +505,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.heldItem = addText(
      this.scene,
      -750,
      +505,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.infoAbilitySymbol = addText(
      this.scene,
      -940,
      +385,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.infoAbility = addText(
      this.scene,
      -750,
      +385,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.infoNatureSymbol = addText(
      this.scene,
      -940,
      +445,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.infoNature = addText(
      this.scene,
      -750,
      +445,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    this.infoExpBar = new ExpBarContainer(this.scene, -800, -343, {
      width: 320,
      height: 22,
    });

    this.infoExpTotalSymbol = addText(
      this.scene,
      -940,
      +385,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.infoExpTotalValue = addText(
      this.scene,
      -750,
      +385,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.infoExpCurrentSymbol = addText(
      this.scene,
      -940,
      +445,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.infoExpCurrentValue = addText(
      this.scene,
      -750,
      +445,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.infoExpRemainingSymbol = addText(
      this.scene,
      -940,
      +505,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.infoExpRemainingValue = addText(
      this.scene,
      -750,
      +505,
      ``,
      60,
      100,
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );

    // this.infoType1 = addImage(this.scene, TEXTURE.TYPES, undefined, -890, +240).setScale(2);
    // this.infoType2 = addImage(this.scene, TEXTURE.TYPES, undefined, -755, +240).setScale(2);

    this.infoPartyBonusLabel = addText(
      this.scene,
      -945,
      +210,
      i18next.t('pc:enhancePartyBonus'),
      50,
      '100',
      'left',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    ).setOrigin(0, 1);

    this.infoPartyBonus = addText(
      this.scene,
      0,
      +210,
      '',
      50,
      '100',
      'left',
      TEXTSTYLE.SIG_0,
      TEXTSHADOW.GRAY,
    ).setOrigin(0, 1);
    this.infoPartyBonus.setX(
      this.infoPartyBonusLabel.x + this.infoPartyBonusLabel.displayWidth + 10,
    );

    this.infoType1 = new PokemonTypeContainer(this.scene, -890, +245);
    this.infoType2 = new PokemonTypeContainer(this.scene, -755, +245);

    this.infoSkills.push(new PokemonSkillContainer(this.scene, -460, +250));
    this.infoSkills.push(new PokemonSkillContainer(this.scene, -460, +205));
    this.infoSkills.push(new PokemonSkillContainer(this.scene, -460, +160));
    this.infoSkills.push(new PokemonSkillContainer(this.scene, -460, +115));

    this.bottomInfoGuide = new KeyGuideBarContainer(this.scene);
    this.bottomInfoGuide.create({
      entries: [{ keys: ['N'], description: i18next.t('etc:next') }],
      keycapTextSize: 32,
      keycapPaddingX: 40,
      keycapPaddingY: 30,
      keycapScale: 2,
      keycapTextYOffset: -4,
      descriptionTextSize: 32,
      gapKeyToDescription: 2,
      gapInsideEntry: 4,
      align: 'right',
    });
    this.bottomInfoGuide.setPosition(-330, +535);

    this.setSymbol();
  }

  setSymbol() {
    this.infoPokedexSymbol.setText(`No.`);
    this.infoNatureSymbol.setText(i18next.t(`etc:natureSymbol`));
    this.infoAbilitySymbol.setText(i18next.t(`etc:abilitySymbol`));
    this.heldItemSymbol.setText(i18next.t(`etc:heldItemSymbol`));
    this.infoExpTotalSymbol.setText(i18next.t(`etc:expSymbol`));
    this.infoExpCurrentSymbol.setText(i18next.t(`etc:currentExpSymbol`));
    this.infoExpRemainingSymbol.setText(i18next.t(`etc:remainingExpSymbol`));
    this.infoCaptureDateSymbol.setText(i18next.t(`etc:captureDateSymbol`));
    this.infoCaptureLocationSymbol.setText(i18next.t(`etc:captureLocationSymbol`));
    this.infoPartyBonusLabel.setText(i18next.t('pc:enhancePartyBonus'));
    this.infoPartyBonus.setX(
      this.infoPartyBonusLabel.x + this.infoPartyBonusLabel.displayWidth + 10,
    );

    const GAP = 30;
    const placeValue = (symbol: GText, value: GText) => {
      value.setX(symbol.x + symbol.displayWidth + GAP);
    };
    placeValue(this.infoAbilitySymbol, this.infoAbility);
    placeValue(this.infoNatureSymbol, this.infoNature);
    placeValue(this.heldItemSymbol, this.heldItem);
    placeValue(this.infoExpTotalSymbol, this.infoExpTotalValue);
    placeValue(this.infoExpCurrentSymbol, this.infoExpCurrentValue);
    placeValue(this.infoExpRemainingSymbol, this.infoExpRemainingValue);
    placeValue(this.infoCaptureDateSymbol, this.infoCaptureDate);
    placeValue(this.infoCaptureLocationSymbol, this.infoCaptureLocation);
  }

  setBoxPokemons(pokemons: PokemonBoxItem[]): void {
    this.boxPokemons = pokemons;
    this.gridSelect.setPokemonItems(pokemons);
    if (pokemons.length > 0) {
      this.updateInfo(String(pokemons[0].id));
    }
  }

  private pokedexIdToKey(pokedexId: string): string {
    return getPokedexId(pokedexId);
  }

  private updateInfoExpBar(level: number, exp: number, group: GrowthGroup): void {
    this.infoExpBar.setProgress(level, exp, group);
    const prog = pokemonExpProgress(level, exp, group);
    this.infoExpTotalValue.setText(`${prog.next}`);
    this.infoExpCurrentValue.setText(`${exp}`);
    this.infoExpRemainingValue.setText(`${prog.remaining}`);
  }

  private clearInfo(): void {
    this.currentInfoPokemon = null;
    this.infoPokedex.setText('');
    this.infoPokedexSymbol.setText('');
    this.infoPokemonName.setText('');
    this.infoLevel.setText('');
    this.infoFront.setVisible(false);
    this.infoGender.setText('');
    this.infoTier.setText('');
    this.infoShinyIcon.setVisible(false);
    this.infoCaptureDate.setText('');
    this.infoCaptureLocation.setText('');
    this.infoAbility.setText('');
    this.infoNature.setText('');
    this.infoAbilitySymbol.setText('');
    this.infoNatureSymbol.setText('');
    this.infoType1.setVisible(false);
    this.infoType2.setVisible(false);
    this.infoPartyBonusLabel.setText('');
    this.infoPartyBonus.setText('');
    for (const skill of this.infoSkills) skill.clear();
    this.heldItemSymbol.setVisible(false);
    this.heldItem.setVisible(false);
    this.infoLevelSymbol.setVisible(false);
    this.infoCandySymbol.setVisible(false);
    this.infoCandy.setVisible(false);
    this.infoFriendshipSymbol.setVisible(false);
    this.infoFriendship.setVisible(false);
    this.infoCaptureDate.setVisible(false);
    this.infoCaptureLocation.setVisible(false);
    this.infoCaptureDateSymbol.setVisible(false);
    this.infoCaptureLocationSymbol.setVisible(false);
    this.infoExpBar.setVisible(false);
    this.infoExpTotalSymbol.setVisible(false);
    this.infoExpTotalValue.setVisible(false);
    this.infoExpCurrentSymbol.setVisible(false);
    this.infoExpCurrentValue.setVisible(false);
    this.infoExpRemainingSymbol.setVisible(false);
    this.infoExpRemainingValue.setVisible(false);
  }

  private restoreInfoSymbols(): void {
    this.infoFront.setVisible(true);
    this.infoLevelSymbol.setVisible(true);
    this.infoFriendshipSymbol.setVisible(true);
    this.infoFriendship.setVisible(true);
    this.infoExpBar.setVisible(true);
    this.setSymbol();
    this.applyInfoPageVisibility();
  }

  private applyInfoPageVisibility(): void {
    const page = this.infoPage;
    // page 0: ability / nature / held item
    const show0 = page === 0;
    this.infoAbilitySymbol.setVisible(show0);
    this.infoAbility.setVisible(show0);
    this.infoNatureSymbol.setVisible(show0);
    this.infoNature.setVisible(show0);
    this.heldItemSymbol.setVisible(show0);
    this.heldItem.setVisible(show0);

    const show1 = page === 1;
    this.infoCaptureDateSymbol.setVisible(show1);
    this.infoCaptureDate.setVisible(show1);
    this.infoCaptureLocationSymbol.setVisible(show1);
    this.infoCaptureLocation.setVisible(show1);

    const show2 = page === 2;
    this.infoExpTotalSymbol.setVisible(show2);
    this.infoExpTotalValue.setVisible(show2);
    this.infoExpCurrentSymbol.setVisible(show2);
    this.infoExpCurrentValue.setVisible(show2);
    this.infoExpRemainingSymbol.setVisible(show2);
    this.infoExpRemainingValue.setVisible(show2);
  }

  private cycleInfoPage(): void {
    this.infoPage = ((this.infoPage + 1) % 3) as 0 | 1 | 2;
    if (this.focusArea === 'grid') {
      this.updateInfo(this.gridSelect.getSelectedKey());
    } else if (this.focusArea === 'party') {
      this.updatePartySlotInfo();
    } else {
      this.applyInfoPageVisibility();
    }
    this.scene.getAudio().playEffect(SFX.CURSOR_0);
  }

  updateInfo(selectedKey: string): void {
    if (selectedKey.startsWith('__empty_')) {
      this.clearInfo();
      return;
    }

    this.restoreInfoSymbols();

    const pokemon =
      this.boxPokemons.find((p) => String(p.id) === selectedKey) ??
      this.pcState.getPokemonById(Number(selectedKey));
    if (!pokemon) {
      this.currentInfoPokemon = null;
      return;
    }

    this.currentInfoPokemon = pokemon;

    const pokedexKey = pokemon.pokedexId;

    this.infoPokedex.setText(getPokedexId(pokemon.pokedexId));

    const name = pokemon.nickname ?? getPokemonI18Name(pokedexKey);
    this.infoPokemonName.setText(name);
    this.infoLevel.setText(`${pokemon.level}`);
    this.infoFriendship.setText(`${pokemon.friendship ?? 0}`);

    const spriteTexture = getPokemonTexture(
      'sprite',
      pokedexKey,
      { isShiny: pokemon.isShiny, isFemale: pokemon.gender === 2 },
      this.scene,
    );
    this.infoFront.setTexture(spriteTexture.key, spriteTexture.frame);
    updatePokemonGenderIcon(pokemon.gender, this.infoGender);
    this.infoShinyIcon.setVisible(pokemon.isShiny);
    const caught = pokemon.caughtAt ? new Date(pokemon.caughtAt) : null;
    this.infoCaptureDate.setText(
      caught && !isNaN(caught.getTime())
        ? `${caught.getFullYear()}-${String(caught.getMonth() + 1).padStart(2, '0')}-${String(caught.getDate()).padStart(2, '0')}`
        : '',
    );
    this.infoCaptureLocation.setText(i18next.t(`map:${pokemon.caughtLocation}`));
    this.infoAbility.setText(i18next.t(`ability:${pokemon.abilityId}`));
    this.infoNature.setText(i18next.t(`nature:${pokemon.natureId}`));
    this.heldItem.setText(pokemon.heldItemId ? i18next.t(`item:${pokemon.heldItemId}.name`) : '-');

    const pokemonData = this.scene.getMasterData().getPokemonData(pokedexKey);
    this.updateInfoExpBar(
      pokemon.level,
      pokemon.exp ?? 0,
      pokemonData?.growthGroup ?? 'medium_fast',
    );
    if (pokemonData) {
      // this.infoType1.setFrame(getPokemonTypeFrame(pokemonData.type1)).setVisible(true);
      this.infoType1.setType(pokemonData.type1);
      if (pokemonData.type2) {
        // this.infoType2.setFrame(getPokemonTypeFrame(pokemonData.type2)).setVisible(true);
        this.infoType2.setType(pokemonData.type2);
      } else {
        this.infoType2.setVisible(false);
      }
    } else {
      this.infoType1.setVisible(false);
      this.infoType2.setVisible(false);
    }

    if (pokemonData) {
      const rank = resolveTier(pokemon.tier, pokemonData.rank);
      this.infoTier.setText(i18next.t(RANK_LOCALE[rank])).setStyle({ color: RANK_COLOR[rank] });
      this.infoPokemonName.setColor(RANK_COLOR[rank]);

      const bonus = partyMemberCaptureBonus(pokemon.level, pokemon.isShiny, rank);
      this.infoPartyBonus.setText(`+${(bonus * 100).toFixed(1)}%`);
    } else {
      this.infoTier.setText('');
      this.infoPokemonName.setColor(TEXTCOLOR.BLACK);
      this.infoPartyBonus.setText('');
    }

    // this.infoLevel.setX(this.infoPokemonName.x + this.infoPokemonName.displayWidth + 10);

    const skills = (pokemon.skills as PokemonHiddenMove[] | null | undefined) ?? [];
    for (let i = 0; i < this.infoSkills.length; i++) {
      if (i < skills.length) {
        this.infoSkills[i].setType(skills[i]);
      } else {
        this.infoSkills[i].clear();
      }
    }

    if (pokemonData) {
      const candyKey = `${pokemonData.type1}-candy`;
      this.infoCandySymbol.setTexture(candyKey).setVisible(true);
      const user = this.scene.getUser();
      const bag = user?.getItemBag();
      const entry = bag?.get(candyKey);
      const quantity = entry?.quantity ?? 0;
      this.infoCandy.setText(`x${quantity}`).setVisible(true);
    } else {
      this.infoCandySymbol.setVisible(false);
      this.infoCandy.setVisible(false);
    }
  }

  private createTopLayout() {
    this.topName = addText(
      this.scene,
      +335,
      -425,
      `${i18next.t('pc:box')} 1`,
      70,
      100,
      'center',
      TEXTSTYLE.BLACK,
      TEXTSHADOW.GRAY,
    );
    this.topCursor = addSprite(this.scene, TEXTURE.PC_FINGER_0, 'pc_finger_0-0', +335, -465)
      .setScale(3.8)
      .setVisible(false);
    this.playFingerAnim(this.topCursor);

    this.topArrowLeft = addImage(
      this.scene,
      TEXTURE.CURSOR_BLACK,
      undefined,
      this.topName.x - PokemonPcUi.TOP_ARROW_OFFSET_X,
      this.topName.y - 10,
    )
      .setScale(5)
      .setFlipX(true)
      .setAlpha(PokemonPcUi.TOP_ARROW_DIM_ALPHA);
    this.topArrowRight = addImage(
      this.scene,
      TEXTURE.CURSOR_BLACK,
      undefined,
      this.topName.x + PokemonPcUi.TOP_ARROW_OFFSET_X,
      this.topName.y - 10,
    )
      .setScale(5)
      .setAlpha(PokemonPcUi.TOP_ARROW_DIM_ALPHA);
  }

  private static readonly TOP_ARROW_OFFSET_X = 420;
  private static readonly TOP_ARROW_DIM_ALPHA = 0.6;

  private static readonly PARTY_BASE_X = 830;
  private static readonly PARTY_SLOT_GAP = 120;
  private static readonly PARTY_CURSOR_OFFSET_Y = -50;

  // partySet 컨테이너 내부 로컬 좌표
  private getPartySlotLocalPosition(partyIndex: number): { x: number; y: number } {
    const centerOffset = (6 - 1) / 2;
    return {
      x: 0,
      y: (partyIndex - centerOffset) * PokemonPcUi.PARTY_SLOT_GAP,
    };
  }

  private createPartySlotLayout() {
    for (let i = 0; i < 6; i++) {
      const { x, y } = this.getPartySlotLocalPosition(i);
      const slot = new PokemonSlotContainer(this.scene, x, y);
      slot.create({
        iconScale: 2.4,
        showLevel: true,
        levelOffsetY: 60,
        levelSize: 50,
        levelWeight: 100,
        levelIconScale: 2,
        heldItemScale: 2.4,
        heldItemOffset: { x: 30, y: 35 },
        showPartyBonus: true,
        partyBonusOffsetX: 0,
        partyBonusOffsetY: -22,
        partyBonusSize: 35,
      });
      this.partySlots.push(slot);
    }

    const first = this.getPartySlotLocalPosition(0);
    this.partyCursor = addSprite(
      this.scene,
      TEXTURE.PC_FINGER_0,
      'pc_finger_0-0',
      first.x,
      first.y + PokemonPcUi.PARTY_CURSOR_OFFSET_Y,
    )
      .setScale(3.8)
      .setVisible(false);
    this.playFingerAnim(this.partyCursor);
  }

  private updatePartyCursorPosition(): void {
    const { x, y } = this.getPartySlotLocalPosition(this.partyCursorIndex);
    this.partyCursor.setX(x);
    this.partyCursor.setY(y + PokemonPcUi.PARTY_CURSOR_OFFSET_Y);
  }

  private updatePartySlotInfo(): void {
    const pokemon = this.pcState.getPokemonAtPartySlot(this.partyCursorIndex);
    if (pokemon) {
      this.updateInfo(String(pokemon.id));
    } else {
      this.clearInfo();
    }
  }

  private playFingerAnim(sprite: GSprite): void {
    const animKey = 'pc_finger_0_anim';
    if (!this.scene.anims.exists(animKey)) {
      this.scene.anims.create({
        key: animKey,
        frames: this.scene.anims.generateFrameNames(TEXTURE.PC_FINGER_0, {
          prefix: 'pc_finger_0-',
          start: 0,
          end: 1,
        }),
        duration: 500,
        repeat: -1,
      });
    }
    sprite.play(animKey);
  }

  private playGrabFingerAnim(sprite: GSprite): void {
    const animKey = 'pc_finger_1_grab_anim';
    if (!this.scene.anims.exists(animKey)) {
      this.scene.anims.create({
        key: animKey,
        frames: this.scene.anims.generateFrameNames(TEXTURE.PC_FINGER_1, {
          prefix: 'pc_finger_1-',
          start: 0,
          end: 1,
        }),
        duration: 300,
        repeat: 0,
      });
    }
    sprite.play(animKey);
  }

  private playReleaseFingerAnim(sprite: GSprite, onComplete?: () => void): void {
    const reverseAnimKey = 'pc_finger_1_release_anim';
    if (!this.scene.anims.exists(reverseAnimKey)) {
      this.scene.anims.create({
        key: reverseAnimKey,
        frames: this.scene.anims.generateFrameNames(TEXTURE.PC_FINGER_1, {
          prefix: 'pc_finger_1-',
          start: 1,
          end: 0,
        }),
        duration: 300,
        repeat: 0,
      });
    }
    sprite.play(reverseAnimKey);
    sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      this.playFingerAnim(sprite);
      onComplete?.();
    });
  }

  private createGrabLayout(): void {
    this.grabCursor = addSprite(this.scene, TEXTURE.PC_FINGER_0, 'pc_finger_0-0', 0, 0)
      .setScale(4)
      .setVisible(false);
    this.playFingerAnim(this.grabCursor);
    this.grabIcon = addImage(this.scene, TEXTURE.BLANK, undefined, 0, 0)
      .setScale(3)
      .setVisible(false);
  }

  // pcSet(=grabOverlay) 로컬 좌표 기준 그리드 셀 위치
  private getGridCellLocalPosition(gridIndex: number): { x: number; y: number } {
    const gridX = 340; // GridSelectUi config.x
    const gridY = -5; // GridSelectUi config.y
    const cols = 6;
    const cellW = 80;
    const cellH = 80;
    const gapW = 70;
    const gapH = 60;
    const totalContentW = cols * cellW + (cols - 1) * gapW;
    const rows = 5;
    const totalContentH = rows * cellH + (rows - 1) * gapH;

    const startX = -totalContentW / 2 + cellW / 2;
    const startY = -totalContentH / 2 + cellH / 2;
    const row = Math.floor(gridIndex / cols);
    const col = gridIndex % cols;
    return {
      x: gridX + startX + col * (cellW + gapW),
      y: gridY + startY + row * (cellH + gapH),
    };
  }

  // grabOverlay 로컬 기준 파티 슬롯 위치 (partySet 씬 좌표를 grabOverlay 로컬로 변환)
  private getPartySlotGrabLocalPosition(partyIndex: number): { x: number; y: number } {
    const partyLocal = this.getPartySlotLocalPosition(partyIndex);
    return {
      x: this.partySet.x - this.grabOverlay.x + partyLocal.x,
      y: this.partySet.y - this.grabOverlay.y + partyLocal.y,
    };
  }

  private static readonly GRAB_ICON_LIFT = 40;

  private updateGrabCursorPosition(): void {
    this.grabOverlay.setPosition(this.pcSet.x, this.pcSet.y);

    let pos: { x: number; y: number };
    if (this.grabInTop) {
      pos = { x: 285, y: -420 };
    } else if (this.grabCursorInParty) {
      pos = this.getPartySlotGrabLocalPosition(this.grabPartyIndex);
    } else {
      pos = this.getGridCellLocalPosition(this.grabGridIndex);
    }
    this.grabCursor.setPosition(pos.x, pos.y - 90);
    this.grabIcon.setPosition(pos.x, pos.y - PokemonPcUi.GRAB_ICON_LIFT);

    this.syncTopArrowAlpha();
  }

  private syncTopArrowAlpha(): void {
    const active = this.focusArea === 'top' || this.grabInTop;
    const alpha = active ? 1 : PokemonPcUi.TOP_ARROW_DIM_ALPHA;
    this.topArrowLeft.setAlpha(alpha);
    this.topArrowRight.setAlpha(alpha);
  }

  private getGrabDropY(): number {
    if (this.grabInTop) return -40;
    if (this.grabCursorInParty) return this.getPartySlotGrabLocalPosition(this.grabPartyIndex).y;
    return this.getGridCellLocalPosition(this.grabGridIndex).y;
  }
}
