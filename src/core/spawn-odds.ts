export const ANY_BIOME = '*';

export interface SpawnRuleEntry {
  id: string;
  time: string[];
  weather: string[];
  biome: string[];
  minLevel: number;
  maxLevel: number;
}

export interface TierWeightEntry {
  id: string;
  weight: number;
}

export interface SpawnOdds {
  id: string;
  chance: number;
}

type TierPools = Map<string, string[]>;

function collectPools(
  rules: readonly SpawnRuleEntry[],
  time: string,
  weather: string,
  getTier: (pokedexId: string) => string | undefined,
): Map<string, TierPools> {
  const byBiome = new Map<string, TierPools>();
  for (const rule of rules) {
    if (!rule.time.includes(time) || !rule.weather.includes(weather)) continue;
    const tier = getTier(rule.id);
    if (tier === undefined) continue;
    for (const biome of rule.biome) {
      const pools = byBiome.get(biome) ?? new Map<string, string[]>();
      const list = pools.get(tier) ?? [];
      list.push(rule.id);
      pools.set(tier, list);
      byBiome.set(biome, pools);
    }
  }
  return byBiome;
}

export function computeSpawnOdds(
  rules: readonly SpawnRuleEntry[],
  tiers: readonly TierWeightEntry[],
  biomes: readonly string[],
  time: string,
  weather: string,
  getTier: (pokedexId: string) => string | undefined,
): SpawnOdds[] {
  const byBiome = collectPools(rules, time, weather, getTier);
  const anyPools = byBiome.get(ANY_BIOME);
  const totalWeight = tiers.reduce((s, t) => s + t.weight, 0);
  if (totalWeight <= 0) return [];

  const candidatesOf = (biome: string, tier: string): string[] => [
    ...(byBiome.get(biome)?.get(tier) ?? []),
    ...(anyPools?.get(tier) ?? []),
  ];

  const open = biomes.filter((b) => tiers.some((t) => candidatesOf(b, t.id).length > 0));
  if (open.length === 0) return [];

  const chances = new Map<string, number>();
  for (const biome of open) {
    for (let rolled = 0; rolled < tiers.length; rolled++) {
      const tierChance = tiers[rolled].weight / totalWeight;
      if (tierChance === 0) continue;
      for (let i = rolled; i >= 0; i--) {
        const list = candidatesOf(biome, tiers[i].id);
        if (list.length === 0) continue;
        const each = tierChance / open.length / list.length;
        for (const id of list) chances.set(id, (chances.get(id) ?? 0) + each);
        break;
      }
    }
  }

  return [...chances].map(([id, chance]) => ({ id, chance }));
}
