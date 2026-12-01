import { TEXTURE } from './texture';

export const SYMBOL_FEMALE = '♀';
export const SYMBOL_MALE = '♂';
export const MONEY_SYMBOL = '';
export const SYMBOL_ARROW_UP = '▲';
export const SYMBOL_ARROW_DOWN = '▼';
export const SYMBOL_ARROW_LEFT = '←';
export const SYMBOL_ARROW_RIGHT = '→';

export const PC_BG_CNT = 39;

export const OPTION_KEY = 'option';
export const LANGUAGE_KEY = 'i18nextLng';
export enum OptionKey {
  TEXT_SPEED = 'text_speed',
  MASTER_VOLUME = 'master_volume',
  SFX_VOLUME = 'sfx_volume',
  BGM_VOLUME = 'bgm_volume',
  WINDOW = 'window',
  WILD_SPAWN_CRY = 'wild_spawn_cry',
  BATTLE_TUTORIAL = 'battle_tutorial',
  PC_TUTORIAL = 'pc_tutorial',
  BATTLE_BGM = 'battle_bgm',
  BATTLE_BGM_SPEED = 'battle_bgm_speed',
  BATTLE_SPEED = 'battle_speed',
  WEATHER_EFFECT = 'weather_effect',
}

export enum Language {
  KOREAN = 'ko',
  ENGLISH = 'en',
  JAPANESE = 'jp',
  FRENCH = 'fr',
  SPANISH = 'es',
}

/** 오버월드 플레이어 움직임 상태 (UserManager에서 관리) */
export enum OverworldMovementState {
  WALK = 'walk',
  RUNNING = 'running',
  RIDE = 'ride',
  JUMP = 'jump',
  FISHING = 'fishing',
  SURF = 'surf',
}

/** 오버월드 마지막 바라본 방향 (UserManager 저장, 플레이어 생성 시 초기 방향으로 사용) */
export enum OverworldDirection {
  UP = 'up',
  DOWN = 'down',
  LEFT = 'left',
  RIGHT = 'right',
}

export interface Location {
  x: number;
  y: number;
  map: string;
}

export type UserGender = 'male' | 'female';
export interface UserPcSettingsData {
  background: [number, number][]; // [[boxId, backgroundId], ...]
  name: [number, string][]; // [[boxId, "BoxName"], ...]
}

export interface UserPokemon {
  id: string;
  pokemonId: string;
  box: number;
  slot: number;
  gender: PokemonGender;
  region: PokemonRegion;
  form: string;
  held: string;
  catchCount: number;
  friendShip: number;
  shiny: boolean;
  enteredBoxAt: Date;
}

// 가방 아이템 데이터
export interface BagItem {
  id: string;
  quantity: number;
}

export interface UserProfile {
  nickname: string;
  money: number;
  candy: number;
  playTime: number;
  isNewbie: boolean;
  gender: UserGender;
  lastLocation: Location;
  lastParty: string[];
  lastQuickslot: string[];
  lastTownmap: string[];
  pcSettings: UserPcSettingsData;
  createdAt: string;
}

export type ItemTier = 'common' | 'rare' | 'epic' | 'legendary';
export type ItemCategory =
  | 'pokeball'
  | 'tms_hms'
  | 'etc'
  | 'key'
  | 'candy'
  | 'sellable'
  | 'gummi'
  | 'tool';
export type ItemData = {
  id: string;
  comment: string;
  category: ItemCategory;
  buyPrice: number;
  sellPrice: number;
  purchasable: boolean;
  sellable: boolean;
  tier: ItemTier;
};

export enum PokemonGender {
  NONE = 0,
  MALE = 1,
  FEMALE = 2,
}
export enum PokemonRegion {
  NONE = '',
  ALOLA = 'alola',
  GALAR = 'galar',
  HISUI = 'hisui',
  PALDEA = 'paldea',
}

export type PokemonRank =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'super-rare'
  | 'ultra-rare'
  | 'epic'
  | 'unique'
  | 'legendary';
export type PokemonType =
  | 'normal'
  | 'fire'
  | 'water'
  | 'electric'
  | 'grass'
  | 'ice'
  | 'fighting'
  | 'poison'
  | 'ground'
  | 'flying'
  | 'psychic'
  | 'bug'
  | 'rock'
  | 'ghost'
  | 'dragon'
  | 'dark'
  | 'steel'
  | 'fairy';
export type PokemonSpawn = 'land' | 'water';
export type PokemonHiddenMove =
  | 'move_cut'
  | 'move_fly'
  | 'move_surf'
  | 'move_strength'
  | 'move_flash'
  | 'move_rock-smash'
  | 'move_waterfall'
  | 'move_dive'
  | 'move_mean-look'
  | 'move_defog'
  | 'move_ancient-power'
  | 'move_double-hit'
  | 'move_dragon-pulse'
  | 'move_hyper-drill'
  | 'move_mimic'
  | 'move_rollout'
  | 'move_stomp'
  | 'move_taunt'
  | 'move_twin-beam'
  | 'move_rage-fist'
  | 'move_barb-barrage'
  | 'move_psyshield-bash'
  | 'move_double-edge'
  | 'move_dragon-cheer';
export type GrowthGroup =
  | 'fast'
  | 'medium_fast'
  | 'medium_slow'
  | 'slow'
  | 'erratic'
  | 'fluctuating';

export type PokemonData = {
  formName: string;
  nextEvol: {
    next: string[];
    cost: string[];
  };
  rate: {
    spawn: number;
    capture: number;
    flee: number;
    male: number;
    female: number;
  };
  rank: PokemonRank;
  type1: PokemonType;
  type2: PokemonType | null;
  spawn: PokemonSpawn[];
  skills: PokemonHiddenMove[];
  ability: string[];
  generation: string;
  height_m: string;
  weight_kg: string;
  growthGroup: GrowthGroup;
  baseExp: number;
};

export type CostumeSlot = 'skin' | 'hair' | 'top' | 'bottom' | 'bag' | 'acc' | 'hat';
export type CostumeBody = 'm' | 'f';
export type CostumeView = 'back' | 'overworld';
export type AvatarDirection = 'up' | 'down' | 'left' | 'right';
export type CostumeLayerZone = 'back' | 'default' | 'front';
export type VehicleLayerZone = 'back' | 'front';

export type CostumeMasterEntry = {
  slot: CostumeSlot;
  body: CostumeBody | 'both';
  ramps: 0 | 1 | 2;
  coversHair: boolean;
  isDefault: boolean;
  price: number | null;
  defaultA: string | null;
  defaultB: string | null;
  layers: Record<AvatarDirection, CostumeLayerZone>;
};

export type VehicleMasterEntry = {
  layers: Record<AvatarDirection, VehicleLayerZone>;
  frameWidth: number;
  frameHeight: number;
  scale: number;
  offsetY: number;
  animFrames: number;
  animFps: number;
};

export type PaletteEntry = {
  group: 'skin' | 'dye';
  colors: [string, string, string, string];
};

export type EquipSlotData = {
  costumeId: string;
  colorA: string | null;
  colorB: string | null;
};

export type EquipData = Partial<Record<CostumeSlot, EquipSlotData>>;

export type EquipStation = 'boutique' | 'salon';

export const STATION_SLOTS: Record<EquipStation, readonly CostumeSlot[]> = {
  boutique: ['top', 'bottom', 'bag', 'acc', 'hat'],
  salon: ['skin', 'hair'],
};

export type SignupEquip = Record<'skin' | 'hair' | 'top' | 'bottom' | 'bag', EquipSlotData> & {
  acc?: EquipSlotData;
};
