import type { SafariWildInfo } from '@poposafari/scenes/game.scene';
import type { UserExpReward } from '@poposafari/types';

export type BattleModifiers = { feed: string | null; mud: boolean; balm: boolean };
export type BattleAction = { type: 'ball' } | { type: 'feed' } | { type: 'tool' } | { type: 'run' };

export function applyItemToModifiers(modifiers: BattleModifiers, itemId: string): BattleModifiers {
  switch (itemId) {
    case 'mud':
      return { ...modifiers, mud: true };
    case 'balm':
      return { ...modifiers, balm: true };
    default:
      return { ...modifiers, feed: itemId };
  }
}

/** POST /api/safari/wilds/:uid/catch 응답 매핑.*/
export type RewardItem = { itemId: string; quantity: number };

export interface PartyExpReward {
  id: number;
  gained: number;
  level: number;
  exp: number;
  leveledUp: boolean;
}

export interface CaughtPokemon {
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

export type CatchResult =
  | {
      kind: 'caught';
      pokemon: CaughtPokemon;
      rewards: RewardItem[];
      partyExp: PartyExpReward[];
      userExp: UserExpReward | null;
      pokemonBoxCount: number;
    }
  | { kind: 'fail' }
  | { kind: 'flee' }
  | { kind: 'level_cap' };

export type BattleState =
  | { kind: 'intro' }
  | { kind: 'appear' }
  | { kind: 'idle' }
  | { kind: 'throwing'; ballId: string }
  | { kind: 'result'; outcome: CatchResult; ballId: string }
  | { kind: 'exiting'; reason: 'catch' | 'flee_wild' | 'flee_player' };

/** BattlePhase 진입 시 오버월드로부터 넘겨받는 컨텍스트. */
export interface BattleContext {
  wild: SafariWildInfo;
  /** 배경/플랫폼 텍스처 선택용. `bg_${area}_${time}` 형태. */
  area: string;
  time: 'dawn' | 'day' | 'dusk' | 'night';
  /** HUD 우상단에 표시되는 장소명(i18n 적용된 문자열). */
  locationLabel: string;
  /**
   * BattlePhase 종료 시(성공/도망/실패 무관) 호출되어 오버월드 측 정리에 사용된다.
   * - 'caught' 또는 'flee_wild': 야생 오브젝트 제거
   * - 'flee_player': 야생 잠금/freeze 해제 후 랜덤 워크 재개
   */
  onResolved?: (reason: 'catch' | 'flee_wild' | 'flee_player') => void;
}

/** 서버 safari catch 응답 DTO. ApiManager.safariCatch 에서 사용. */
export type SafariCatchRes =
  | {
      result: 'caught';
      pokemon: CaughtPokemon;
      rewards: RewardItem[];
      partyExp?: PartyExpReward[];
      userExp?: UserExpReward;
      pokemonBoxCount: number;
    }
  | { result: 'fail' }
  | { result: 'flee' }
  | { result: 'level_cap' };

export function toCatchResult(res: SafariCatchRes): CatchResult {
  switch (res.result) {
    case 'caught':
      return {
        kind: 'caught',
        pokemon: res.pokemon,
        rewards: res.rewards ?? [],
        partyExp: res.partyExp ?? [],
        userExp: res.userExp ?? null,
        pokemonBoxCount: res.pokemonBoxCount,
      };
    case 'fail':
      return { kind: 'fail' };
    case 'flee':
      return { kind: 'flee' };
    case 'level_cap':
      return { kind: 'level_cap' };
  }
}
