import { ItemCategory } from '@poposafari/types';

export type BagPocket = Exclude<ItemCategory, 'gummi' | 'tool'>;

export const BAG_CATEGORIES: BagPocket[] = ['pokeball', 'candy', 'etc', 'sellable', 'tms_hms', 'key'];

export function toBagPocket(category: ItemCategory): BagPocket {
  return category === 'gummi' || category === 'tool' ? 'etc' : category;
}

export interface BagAction {
  key: 'give' | 'use' | 'register' | 'deregister' | 'cancel';
  i18n: string;
}

export const BAG_ACTIONS: Record<BagPocket, BagAction[]> = {
  pokeball: [
    { key: 'give', i18n: 'bag:action.give' },
    { key: 'cancel', i18n: 'bag:action.cancel' },
  ],
  candy: [
    { key: 'give', i18n: 'bag:action.give' },
    { key: 'cancel', i18n: 'bag:action.cancel' },
  ],
  etc: [
    { key: 'give', i18n: 'bag:action.give' },
    { key: 'cancel', i18n: 'bag:action.cancel' },
  ],
  sellable: [
    { key: 'give', i18n: 'bag:action.give' },
    { key: 'cancel', i18n: 'bag:action.cancel' },
  ],
  tms_hms: [
    { key: 'use', i18n: 'bag:action.use' },
    { key: 'give', i18n: 'bag:action.give' },
    { key: 'cancel', i18n: 'bag:action.cancel' },
  ],
  key: [
    { key: 'use', i18n: 'bag:action.use' },
    { key: 'register', i18n: 'bag:action.register' },
    { key: 'deregister', i18n: 'bag:action.deregister' },
    { key: 'cancel', i18n: 'bag:action.cancel' },
  ],
};
