import { ApiManager } from '@poposafari/core';
import { UserManager } from '@poposafari/core/user.manager';
import type { BoxMetaItem, PokemonBoxItem } from '@poposafari/types/dto';

export async function loadBoxAndMeta(
  user: UserManager,
  api: ApiManager,
): Promise<{ boxPokemons: PokemonBoxItem[]; boxMeta: BoxMetaItem[] } | null> {
  const cachedBox = user.getPokemonBox();
  const cachedMeta = user.getBoxMeta();
  const [boxRes, metaRes] = await Promise.all([
    cachedBox ? Promise.resolve(cachedBox) : api.getPokemonBox(),
    cachedMeta ? Promise.resolve(cachedMeta) : api.getBoxMeta(),
  ]);
  if (!boxRes) return null;
  if (!cachedBox) user.setPokemonBox(boxRes);
  if (!cachedMeta && metaRes !== null) user.setBoxMeta(metaRes);
  return { boxPokemons: boxRes, boxMeta: metaRes ?? [] };
}
