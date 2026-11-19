import { getPokedexBaseId } from '@poposafari/utils';

export const ALCREMIE_FORM_PRICE = 500;

export const ALCREMIE_BASE_ID = '0869';

export const ALCREMIE_CREAMS: readonly string[] = [
  'vanilla',
  'ruby',
  'matcha',
  'mint',
  'lemon',
  'salted',
  'ruby-swirl',
  'caramel-swirl',
  'rainbow-swirl',
];

export const ALCREMIE_SWEETS: readonly string[] = [
  'strawberry-sweet',
  'berry-sweet',
  'love-sweet',
  'star-sweet',
  'clover-sweet',
  'flower-sweet',
  'ribbon-sweet',
];

export function toAlcremieFormId(cream: number, sweet: number): string {
  const index = cream * ALCREMIE_SWEETS.length + sweet;
  return index === 0 ? ALCREMIE_BASE_ID : `${ALCREMIE_BASE_ID}-${index}`;
}

export function isAlcremie(pokedexId: string): boolean {
  return getPokedexBaseId(pokedexId) === ALCREMIE_BASE_ID && !pokedexId.endsWith('-gmax');
}

export function fromAlcremieFormId(pokedexId: string): { cream: number; sweet: number } | null {
  if (!isAlcremie(pokedexId)) return null;
  const suffix = pokedexId.split('-')[1];
  const index = suffix === undefined ? 0 : Number(suffix);
  if (
    !Number.isInteger(index) ||
    index < 0 ||
    index >= ALCREMIE_CREAMS.length * ALCREMIE_SWEETS.length
  ) {
    return null;
  }
  return {
    cream: Math.floor(index / ALCREMIE_SWEETS.length),
    sweet: index % ALCREMIE_SWEETS.length,
  };
}
