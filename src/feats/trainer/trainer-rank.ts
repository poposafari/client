import i18next from 'i18next';

export type TrainerRankKey =
  | 'apprentice'
  | 'researcher'
  | 'seniorResearcher'
  | 'explorer'
  | 'veteranExplorer'
  | 'expeditionLeader'
  | 'safariAuthority';

const RANK_STEPS: ReadonlyArray<{ minLevel: number; key: TrainerRankKey }> = [
  { minLevel: 100, key: 'safariAuthority' },
  { minLevel: 81, key: 'expeditionLeader' },
  { minLevel: 61, key: 'veteranExplorer' },
  { minLevel: 41, key: 'explorer' },
  { minLevel: 26, key: 'seniorResearcher' },
  { minLevel: 11, key: 'researcher' },
  { minLevel: 1, key: 'apprentice' },
];

export function trainerRankOf(level: number): TrainerRankKey {
  return RANK_STEPS.find((s) => level >= s.minLevel)?.key ?? 'apprentice';
}

export function trainerRankLabel(level: number): string {
  return i18next.t(`trainer:rank.${trainerRankOf(level)}`);
}

export function isRankChanged(prevLevel: number, nextLevel: number): boolean {
  return trainerRankOf(prevLevel) !== trainerRankOf(nextLevel);
}
