import { PokedexEntry } from '@poposafari/types';
import { getPokedexBaseId } from '@poposafari/utils';

export const TOTAL_POKEDEX = 1025;

export const POKEDEX_GEN_RANGES: ReadonlyArray<{ from: number; to: number }> = [
  { from: 1, to: 151 },
  { from: 152, to: 251 },
  { from: 252, to: 386 },
  { from: 387, to: 493 },
  { from: 494, to: 649 },
  { from: 650, to: 721 },
  { from: 722, to: 809 },
  { from: 810, to: 905 },
  { from: 906, to: TOTAL_POKEDEX },
];

const HYPHEN_FORM_BASES = new Set([
  '0128',
  '0201',
  '0422',
  '0423',
  '0585',
  '0586',
  '0669',
  '0670',
  '0671',
  '0745',
  '0892',
]);
const HIDDEN_FORM_PATTERN = /-(mega|gmax)\b/;

export interface PokedexRow {
  key: string;
  gen: number;
}

export interface CaughtSets {
  keySet: Set<string>;
  baseSet: Set<string>;
}

export function buildPokedexRows(pokemonKeys: Iterable<string>): PokedexRow[] {
  const keys = new Set(pokemonKeys);

  const variantsByBase = new Map<string, string[]>();
  for (const key of keys) {
    const m = key.match(/^(\d{4})([-_])/);
    if (!m) continue;
    const base = m[1];
    const sep = m[2];

    if (sep === '-' && !HYPHEN_FORM_BASES.has(base)) continue;
    if (HIDDEN_FORM_PATTERN.test(key)) continue;
    const arr = variantsByBase.get(base);
    if (arr) arr.push(key);
    else variantsByBase.set(base, [key]);
  }
  for (const arr of variantsByBase.values()) arr.sort();

  const rows: PokedexRow[] = [];
  POKEDEX_GEN_RANGES.forEach((range, idx) => {
    const gen = idx + 1;
    for (let i = range.from; i <= range.to; i++) {
      const id = String(i).padStart(4, '0');
      if (keys.has(id)) rows.push({ key: id, gen });
      for (const vKey of variantsByBase.get(id) ?? []) rows.push({ key: vKey, gen });
    }
  });
  return rows;
}

export function buildCaughtSets(pokedex: PokedexEntry[]): CaughtSets {
  const keySet = new Set<string>();
  const baseSet = new Set<string>();
  for (const entry of pokedex) {
    if (entry.caughtCount <= 0) continue;
    keySet.add(entry.pokedexId);
    baseSet.add(getPokedexBaseId(entry.pokedexId));
  }
  return { keySet, baseSet };
}

export function isPokedexSeen(pokedexKey: string, sets: CaughtSets): boolean {
  const base = getPokedexBaseId(pokedexKey);
  return pokedexKey === base ? sets.baseSet.has(base) : sets.keySet.has(pokedexKey);
}
