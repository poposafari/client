import type { UserManager } from './user.manager';

export const CATCH_LEVEL_CAP_OFFSET = 15;

export function isCatchLevelCapped(
  user: UserManager | null | undefined,
  mapId: string,
  wildLevel: number,
): boolean {
  const profile = user?.getProfile();
  if (!profile) return false;
  if (mapId === 's000' && profile.hasStarter) return false;
  return wildLevel > profile.trainer.level + CATCH_LEVEL_CAP_OFFSET;
}
