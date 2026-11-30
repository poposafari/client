import { IGamePhase } from '@poposafari/core';
import { GameEvent, GameScene } from '@poposafari/scenes';
import i18next from '@poposafari/i18n';
import { resolveErrorMessage } from '@poposafari/utils';
import type { EquipStation } from '@poposafari/types';
import { bodyOfGender, normalizeEquip, sameEquip } from '@poposafari/feats/costume/avatar-equip';
import { loadOwnedCostumes } from './owned-costumes';
import { WardrobeUi } from './wardrobe.ui';

const STATION_TEXT: Record<EquipStation, { greeting: string; saved: string }> = {
  boutique: { greeting: 'wardrobe:greeting', saved: 'wardrobe:saved' },
  salon: { greeting: 'wardrobe:salonGreeting', saved: 'wardrobe:salonSaved' },
};

export class WardrobePhase implements IGamePhase {
  private ui: WardrobeUi | null = null;

  private active = true;

  constructor(
    private scene: GameScene,
    private readonly station: EquipStation,
  ) {}

  async enter(): Promise<void> {
    await this.run();
    if (this.active) this.scene.popPhase();
  }

  exit(): void {
    this.active = false;
    this.closeUi();
  }

  onRefreshLanguage(): void {
    this.ui?.onRefreshLanguage();
  }

  private async run(): Promise<void> {
    const user = this.scene.getUser();
    if (!user) return;
    const talk = this.scene.getMessage('talk');
    await talk.showMessage(i18next.t(STATION_TEXT[this.station].greeting));
    if (!this.active) return;

    const owned = await loadOwnedCostumes(this.scene);
    if (!owned || !this.active) return;

    const body = bodyOfGender(user.getProfile().gender);
    const current = normalizeEquip(this.scene.getMasterData(), user.getEquip(), body).equip;
    const ui = new WardrobeUi(this.scene, this.station, body, current, owned);
    this.ui = ui;
    ui.show();

    while (this.ui === ui) {
      const chosen = await ui.waitForInput();
      if (this.ui !== ui) return;
      if (!chosen || sameEquip(chosen, current)) {
        this.closeUi();
        return;
      }

      let saved;
      try {
        saved = await this.scene.getApi().saveEquip(this.station, chosen);
      } catch (e) {
        if (this.ui === ui) ui.errorEffect(resolveErrorMessage(e));
        continue;
      }
      if (this.ui !== ui) return;
      if (!saved) {
        ui.errorEffect(i18next.t('error:INTERNAL_SERVER_ERROR'));
        continue;
      }

      user.setEquip(saved.equip);
      this.scene.events.emit(GameEvent.EQUIP_CHANGED);
      const socket = this.scene.getSocket();
      if (socket?.connected) socket.emit('costume-change');
      this.closeUi();
      await talk.showMessage(i18next.t(STATION_TEXT[this.station].saved));
      return;
    }
  }

  private closeUi(): void {
    this.ui?.hide();
    this.ui?.destroy();
    this.ui = null;
  }
}
