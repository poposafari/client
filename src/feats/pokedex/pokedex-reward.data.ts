import { MasterData } from '@poposafari/core/master.data.ts';
import { PokedexEntry } from '@poposafari/types';
import { buildCaughtSets, buildPokedexRows } from './pokedex.util';

export type PokedexRewardScope =
  | 'all'
  | 'gen1'
  | 'gen2'
  | 'gen3'
  | 'gen4'
  | 'gen5'
  | 'gen6'
  | 'gen7'
  | 'gen8'
  | 'gen9';

export const POKEDEX_REWARD_SCOPES: readonly PokedexRewardScope[] = [
  'all',
  'gen1',
  'gen2',
  'gen3',
  'gen4',
  'gen5',
  'gen6',
  'gen7',
  'gen8',
  'gen9',
];

export interface PokedexRewardItem {
  itemId: string;
  quantity: number;
}

export interface PokedexReward {
  items: PokedexRewardItem[];
  exp: number;
}

export interface PokedexRewardStep {
  id: string;
  scope: PokedexRewardScope;
  threshold: number;
}

export type PokedexRewardState = 'claimed' | 'claimable' | 'locked' | 'preparing';

export type PokedexScopeCounts = Record<PokedexRewardScope, number>;

export interface PokedexProgress {
  registered: PokedexScopeCounts;
  totals: PokedexScopeCounts;
}

const ALL_THRESHOLDS = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
const GEN_THRESHOLDS = [25, 50, 75, 100];

// 도감 보상 표의 client 복사본. 보상 창, 알림, 수령 문구에만 쓴다. 실제 지급은 server가 한다.
//
// 채우는 법
//   server `lib/constants/pokedex-reward.ts`의 POKEDEX_REWARDS와 똑같이 채운다. 규칙은 그 파일 주석에 있다.
//   'all-10': { items: [{ itemId: 'net-ball', quantity: 5 }], exp: 500 },
//
// client에서 따로 확인할 것
//   - 이 표는 키 타입이 string이라 키 오타를 tsc가 잡지 못한다. 키는 바꾸지 않는다.
//   - 아이템 이름은 `locales/*/item.ts`의 `<itemId>.name`에서 나온다. 없으면 itemId가 그대로 보인다.
//   - 아이콘은 itemId와 같은 이름의 텍스처를 쓴다. 없으면 사탕 아이콘이 대신 나온다.
//   - 배포는 server 먼저, client 나중.
export const POKEDEX_REWARDS: Record<string, PokedexReward> = {
  'all-10': { items: [], exp: 0 },
  'all-20': { items: [], exp: 0 },
  'all-30': { items: [], exp: 0 },
  'all-40': { items: [], exp: 0 },
  'all-50': { items: [], exp: 0 },
  'all-60': { items: [], exp: 0 },
  'all-70': { items: [], exp: 0 },
  'all-80': { items: [], exp: 0 },
  'all-90': { items: [], exp: 0 },
  'all-100': { items: [], exp: 0 },
  'gen1-25': { items: [], exp: 0 },
  'gen1-50': { items: [], exp: 0 },
  'gen1-75': { items: [], exp: 0 },
  'gen1-100': { items: [], exp: 0 },
  'gen2-25': { items: [], exp: 0 },
  'gen2-50': { items: [], exp: 0 },
  'gen2-75': { items: [], exp: 0 },
  'gen2-100': { items: [], exp: 0 },
  'gen3-25': { items: [], exp: 0 },
  'gen3-50': { items: [], exp: 0 },
  'gen3-75': { items: [], exp: 0 },
  'gen3-100': { items: [], exp: 0 },
  'gen4-25': { items: [], exp: 0 },
  'gen4-50': { items: [], exp: 0 },
  'gen4-75': { items: [], exp: 0 },
  'gen4-100': { items: [], exp: 0 },
  'gen5-25': { items: [], exp: 0 },
  'gen5-50': { items: [], exp: 0 },
  'gen5-75': { items: [], exp: 0 },
  'gen5-100': { items: [], exp: 0 },
  'gen6-25': { items: [], exp: 0 },
  'gen6-50': { items: [], exp: 0 },
  'gen6-75': { items: [], exp: 0 },
  'gen6-100': { items: [], exp: 0 },
  'gen7-25': { items: [], exp: 0 },
  'gen7-50': { items: [], exp: 0 },
  'gen7-75': { items: [], exp: 0 },
  'gen7-100': { items: [], exp: 0 },
  'gen8-25': { items: [], exp: 0 },
  'gen8-50': { items: [], exp: 0 },
  'gen8-75': { items: [], exp: 0 },
  'gen8-100': { items: [], exp: 0 },
  'gen9-25': { items: [], exp: 0 },
  'gen9-50': { items: [], exp: 0 },
  'gen9-75': { items: [], exp: 0 },
  'gen9-100': { items: [], exp: 0 },
};

export const POKEDEX_REWARD_STEPS: readonly PokedexRewardStep[] = POKEDEX_REWARD_SCOPES.flatMap(
  (scope) =>
    (scope === 'all' ? ALL_THRESHOLDS : GEN_THRESHOLDS).map((threshold) => ({
      id: `${scope}-${threshold}`,
      scope,
      threshold,
    })),
);

function emptyCounts(): PokedexScopeCounts {
  const counts = {} as PokedexScopeCounts;
  for (const scope of POKEDEX_REWARD_SCOPES) counts[scope] = 0;
  return counts;
}

export function computePokedexProgress(
  masterData: MasterData,
  pokedex: PokedexEntry[],
): PokedexProgress {
  const rows = buildPokedexRows(masterData.getPokemonDataKeys());
  const { keySet } = buildCaughtSets(pokedex);
  const registered = emptyCounts();
  const totals = emptyCounts();
  for (const { key, gen } of rows) {
    const scope = POKEDEX_REWARD_SCOPES[gen];
    totals[scope]++;
    totals.all++;
    if (keySet.has(key)) {
      registered[scope]++;
      registered.all++;
    }
  }
  return { registered, totals };
}

export function floorPercent(registered: number, total: number): number {
  return total > 0 ? Math.floor((registered * 100) / total) : 0;
}

export function isPokedexRewardEmpty(reward: PokedexReward | undefined): boolean {
  return !reward || (reward.items.length === 0 && reward.exp === 0);
}

export function sumPokedexRewards(rewardIds: readonly string[]): PokedexReward {
  const items = new Map<string, number>();
  let exp = 0;
  for (const id of rewardIds) {
    const reward = POKEDEX_REWARDS[id];
    if (!reward) continue;
    for (const { itemId, quantity } of reward.items) {
      items.set(itemId, (items.get(itemId) ?? 0) + quantity);
    }
    exp += reward.exp;
  }
  return { items: [...items].map(([itemId, quantity]) => ({ itemId, quantity })), exp };
}

export function getPokedexRewardSteps(scope: PokedexRewardScope): PokedexRewardStep[] {
  return POKEDEX_REWARD_STEPS.filter((s) => s.scope === scope);
}

export function getPokedexRewardState(
  step: PokedexRewardStep,
  progress: PokedexProgress,
  claimed: ReadonlySet<string>,
): PokedexRewardState {
  if (claimed.has(step.id)) return 'claimed';
  if (isPokedexRewardEmpty(POKEDEX_REWARDS[step.id])) return 'preparing';
  const reached =
    progress.registered[step.scope] * 100 >= progress.totals[step.scope] * step.threshold;
  return reached ? 'claimable' : 'locked';
}

export function hasClaimablePokedexReward(
  scope: PokedexRewardScope,
  progress: PokedexProgress,
  claimed: ReadonlySet<string>,
): boolean {
  return getPokedexRewardSteps(scope).some(
    (step) => getPokedexRewardState(step, progress, claimed) === 'claimable',
  );
}

export function hasAnyClaimablePokedexReward(
  progress: PokedexProgress,
  claimed: ReadonlySet<string>,
): boolean {
  return POKEDEX_REWARD_STEPS.some(
    (step) => getPokedexRewardState(step, progress, claimed) === 'claimable',
  );
}
