export const STAR_FILLED = '★';

export function formatStars(star: number): string {
  return STAR_FILLED.repeat(star);
}
