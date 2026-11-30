import { BagItem, EquipData, Location, SignupEquip, UserPokemon, UserProfile } from './game';

export type LoginLocalUiInput = { username: string; password: string } | 'register';
export type RegisterLocalUiInput = { username: string; password: string } | 'login';
export type TitleUiInput = 'continue' | 'newgame' | 'mystery_gift' | 'option' | 'logout';
export type OptionUiInput = 'exit';

export interface LoginLocalReq {
  username: string;
  password: string;
}

export interface RegisterLocalReq {
  username: string;
  password: string;
}

/** @deprecated getMe()로 대체됨 */
export interface GetUserRes {
  profile: UserProfile;
  pc: Record<number, UserPokemon[]>;
  bag: Record<string, BagItem>;
  costume: string[];
}

// ── 게임 진입 API (GET /api/users/me) ──
export interface TrainerProgress {
  level: number;
  exp: number;
  expMax: number;
}

export interface UserExpReward extends TrainerProgress {
  gained: number;
  leveledUp: boolean;
}

export interface GetMeRes {
  profile: {
    nickname: string;
    gender: number;
    money: number;
    playtime: number;
    hasStarter: boolean;
    lastMapId: number;
    lastX: number;
    lastY: number;
    trainer: TrainerProgress;
  };
  equip: EquipData;
  party: {
    id: number;
    pokedexId: string;
    level: number;
    exp: number;
    friendship: number;
    gender: number;
    isShiny: boolean;
    nickname: string | null;
    tier?: string | null;
    abilityId: string;
    natureId: string;
    skills: unknown;
    heldItemId: string | null;
    partySlot: number | null;
    ballId: number;
    caughtLocation: string;
    caughtAt: string;
  }[];
  itemSlots: {
    itemId: string;
    quantity: number;
    register: boolean;
  }[];
  essentialItems: {
    itemId: string;
    quantity: number;
    register: boolean;
  }[];
  pokedex: {
    pokedexId: string;
    caughtCount: number;
  }[];
  pokedexRewards: string[];
  pokemonBoxCount: number;
  visitedMaps: string[];
  safariTicket: SafariTicketStatusRes;
}

export interface SafariTicketStatusRes {
  available: number;
  cap: number;
  nextTicketAt: number | null;
  nextTicketInMs: number | null;
}

export interface ClaimPokedexRewardsRes {
  claimedRewardIds: string[];
  items: { itemId: string; quantity: number }[];
  userExp: UserExpReward | null;
}

export interface QuestRewardItem {
  itemId: string;
  quantity: number;
}

export interface QuestReward {
  items: QuestRewardItem[];
  exp: number;
}

export type CatchProStar = 1 | 2 | 3 | 4 | 5;

export interface CatchProQuestView {
  star: CatchProStar;
  pokedexId: string;
  expiresAt: string;
  remainingMs: number;
}

export type CatchProTalkState = 'assigned' | 'active' | 'dailyDone' | 'unavailable';

export interface CatchProTalkRes {
  state: CatchProTalkState;
  expired: boolean;
  quest: CatchProQuestView | null;
  completedToday: number;
  dailyLimit: number;
  rerollCost: number | null;
}

export interface CatchProRerollRes {
  quest: CatchProQuestView;
  money: number;
  rerollCost: number;
}

export interface CatchProCompleteRes {
  star: CatchProStar;
  pokedexId: string;
  reward: { exp: number; item: QuestRewardItem | null };
  items: QuestRewardItem[];
  returnedHeldItemId: string | null;
  userExp: UserExpReward | null;
  completedToday: number;
  dailyLimit: number;
}

export interface SafariTicketClaimRes {
  claimed: number;
  itemId: string;
  quantity: number;
  available: number;
  cap: number;
  nextTicketAt: number | null;
  nextTicketInMs: number | null;
}

// ── 게임 진입 / 동접자 API ──
export type GameConnectRes = { ready: true; token: string } | { ready: false };

export interface OnlineCountRes {
  count: number;
}

// ── Lazy Load API 응답 타입 ──
export interface PokemonBoxItem {
  id: number;
  pokedexId: string;
  level: number;
  exp: number;
  friendship: number;
  gender: number;
  isShiny: boolean;
  nickname: string | null;
  tier?: string | null;
  abilityId: string;
  natureId: string;
  skills: unknown;
  heldItemId: string | null;
  boxNumber: number | null;
  gridNumber: number | null;
  ballId: number;
  caughtLocation: string;
  caughtAt: string;
}

export interface BoxMetaItem {
  boxNumber: number;
  wallpaper: number;
  name: string;
}

export interface PcSlotState {
  id: number;
  boxNumber: number | null;
  gridNumber: number | null;
  partySlot: number | null;
}

export interface NicknameChange {
  id: number;
  nickname: string | null;
}

export interface ItemBagItem {
  itemId: string;
  quantity: number;
  register: boolean;
}

export interface PokedexEntry {
  pokedexId: string;
  caughtCount: number;
  registeredAt?: string;
}

export interface TownMapEntry {
  mapId: number;
  visitedAt: string;
}

export interface CostumeEntry {
  costumeId: string;
}

export interface CostumeShopItem {
  costumeId: string;
  price: number;
}

export interface BuyCostumeRes {
  costumeId: string;
  money: number;
}

export interface SaveEquipRes {
  equip: EquipData;
}

export interface CreateUserReq {
  nickname: string;
  gender: 'male' | 'female';
  costume: SignupEquip;
}

// ── 사파리 먹이/도구 (POST /api/safari/wilds/:uid/feed|use) ──
export type SafariFeedRes = { result: 'flee' | 'stay'; itemId: string; quantity: number };
export type SafariUseItemRes = { result: 'flee' | 'stay'; itemId: string; quantity: number };

export interface SafariBallGrant {
  itemId: string;
  quantity: number;
  newQuantity: number;
}

export interface SafariCatchCaughtPokemon {
  id: number;
  pokedexId: string;
  level: number;
  gender: number;
  isShiny: boolean;
  nickname: string | null;
  natureId: string;
  abilityId: string;
  heldItemId: string | null;
  skills: string[];
  boxNumber: number | null;
  gridNumber: number | null;
  partySlot: number | null;
  ballId: number;
  friendship: number;
  caughtLocation: string;
}

export interface SafariPartyExp {
  id: number;
  gained: number;
  level: number;
  exp: number;
  leveledUp: boolean;
}

export interface SafariRewardItem {
  itemId: string;
  quantity: number;
}

export interface SafariPartyFriendship {
  id: number;
  friendship: number;
}

export type SafariCatchRes =
  | {
      result: 'caught';
      pokemon: SafariCatchCaughtPokemon;
      rewards: SafariRewardItem[];
      partyExp?: SafariPartyExp[];
      partyFriendship?: SafariPartyFriendship[];
      userExp?: UserExpReward;
      pokemonBoxCount: number;
    }
  | { result: 'fail'; partyFriendship?: SafariPartyFriendship[] }
  | { result: 'flee'; partyFriendship?: SafariPartyFriendship[] };

// ── 화석 복원 (POST /api/users/me/fossils/:fossilId/restore) ──

export interface RestoreFossilPokemon {
  id: number;
  pokedexId: string;
  level: number;
  friendship: number;
  gender: number;
  isShiny: boolean;
  nickname: string | null;
  natureId: string;
  abilityId: string;
  heldItemId: string | null;
  skills: unknown;
  boxNumber: number | null;
  gridNumber: number | null;
  partySlot: number | null;
  ballId: number;
  caughtLocation: string;
  caughtAt: string;
}

export interface RestoreFossilRes {
  pokemon: RestoreFossilPokemon;
  pokemonBoxCount: number;
}

export interface ChangePokemonFormRes {
  pokemon: { id: number; pokedexId: string; isShiny: boolean };
  money: number;
}
