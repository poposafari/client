import type { GameScene } from '@poposafari/scenes';
import i18next from '@poposafari/i18n';
import { showApiErrorAsTalk } from '@poposafari/utils';

export async function loadOwnedCostumes(scene: GameScene): Promise<Set<string> | null> {
  const user = scene.getUser();
  if (!user) return null;
  const cached = user.getCostumeList();
  if (cached) return new Set(cached.map((c) => c.costumeId));

  try {
    const list = await scene.getApi().getCostumeList();
    if (!list) {
      await scene.getMessage('talk').showMessage(i18next.t('error:INTERNAL_SERVER_ERROR'));
      return null;
    }
    user.setCostumeList(list);
    return new Set(list.map((c) => c.costumeId));
  } catch (e) {
    await showApiErrorAsTalk(scene, e);
    return null;
  }
}
