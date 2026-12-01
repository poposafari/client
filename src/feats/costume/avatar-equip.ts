import type { MasterData } from '@poposafari/core/master.data.ts';
import type {
  CostumeBody,
  CostumeMasterEntry,
  CostumeSlot,
  EquipData,
  EquipSlotData,
  SignupEquip,
  UserGender,
} from '@poposafari/types';

export const COSTUME_SLOTS: readonly CostumeSlot[] = [
  'skin',
  'hair',
  'top',
  'bottom',
  'bag',
  'acc',
  'hat',
];

const REQUIRED_SLOTS: readonly CostumeSlot[] = ['skin', 'hair', 'top', 'bottom'];

export type SignupSlot = keyof SignupEquip;

export const SIGNUP_SLOTS: readonly SignupSlot[] = ['skin', 'hair', 'top', 'bottom', 'bag', 'acc'];

export function genderOfSocket(value: string | undefined): UserGender | undefined {
  if (value === '1') return 'male';
  if (value === '2') return 'female';
  return undefined;
}

export function bodyOfGender(gender: UserGender | undefined): CostumeBody {
  return gender === 'female' ? 'f' : 'm';
}

export function isWearable(entry: CostumeMasterEntry, body: CostumeBody): boolean {
  return entry.body === 'both' || entry.body === body;
}

function defaultSlot(
  master: MasterData,
  slot: CostumeSlot,
  body: CostumeBody,
): EquipSlotData | null {
  const costumeId = master
    .getCostumeMasterIds()
    .sort()
    .find((id) => {
      const entry = master.getCostumeMaster(id);
      return !!entry && entry.slot === slot && entry.isDefault && isWearable(entry, body);
    });
  const entry = costumeId ? master.getCostumeMaster(costumeId) : null;
  if (!costumeId || !entry) return null;
  return { costumeId, colorA: entry.defaultA, colorB: entry.defaultB };
}

function pickColor(
  master: MasterData,
  value: unknown,
  needed: boolean,
  fallback: string | null,
): string | null {
  if (!needed) return null;
  if (typeof value === 'string' && master.getPaletteIndex(value) !== null) return value;
  return fallback;
}

function readSlot(
  master: MasterData,
  slot: CostumeSlot,
  raw: unknown,
  body: CostumeBody,
): EquipSlotData | null {
  if (!raw || typeof raw !== 'object') return null;
  const { costumeId, colorA, colorB } = raw as Record<string, unknown>;
  if (typeof costumeId !== 'string') return null;
  const entry = master.getCostumeMaster(costumeId);
  if (!entry || entry.slot !== slot || !isWearable(entry, body)) return null;
  return {
    costumeId,
    colorA: pickColor(master, colorA, entry.ramps >= 1, entry.defaultA),
    colorB: pickColor(master, colorB, entry.ramps === 2, entry.defaultB),
  };
}

export function normalizeEquip(
  master: MasterData,
  raw: unknown,
  body: CostumeBody,
): { equip: EquipData; invalidSlots: CostumeSlot[] } {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const invalidSlots: CostumeSlot[] = [];
  const equip = COSTUME_SLOTS.reduce<EquipData>((acc, slot) => {
    const read = readSlot(master, slot, source[slot], body);
    if (source[slot] !== undefined && !read) invalidSlots.push(slot);
    const data = read ?? (REQUIRED_SLOTS.includes(slot) ? defaultSlot(master, slot, body) : null);
    if (data) acc[slot] = data;
    return acc;
  }, {});
  return { equip, invalidSlots };
}

export function parseCostumeJson(
  master: MasterData,
  json: string | undefined,
  body: CostumeBody,
): EquipData {
  let raw: unknown = null;
  try {
    raw = json ? JSON.parse(json) : null;
  } catch {
    raw = null;
  }
  const { equip, invalidSlots } = normalizeEquip(master, raw, body);
  if (!raw || typeof raw !== 'object' || invalidSlots.length > 0) {
    console.warn('[AvatarEquip] costume fell back to defaults', { json, invalidSlots });
  }
  return equip;
}

export function signupCostumeIds(
  master: MasterData,
  slot: SignupSlot,
  body: CostumeBody,
): string[] {
  return master
    .getCostumeMasterIds()
    .sort()
    .filter((id) => {
      const entry = master.getCostumeMaster(id);
      return !!entry && entry.slot === slot && entry.isDefault && isWearable(entry, body);
    });
}

export function wardrobeCostumeIds(
  master: MasterData,
  slot: CostumeSlot,
  body: CostumeBody,
  owned: ReadonlySet<string>,
): string[] {
  return master
    .getCostumeMasterIds()
    .sort()
    .filter((id) => {
      const entry = master.getCostumeMaster(id);
      return (
        !!entry &&
        entry.slot === slot &&
        (entry.isDefault || owned.has(id)) &&
        isWearable(entry, body)
      );
    });
}

export function sameEquip(a: EquipData, b: EquipData): boolean {
  return COSTUME_SLOTS.every((slot) => {
    const x = a[slot];
    const y = b[slot];
    if (!x || !y) return !x && !y;
    return x.costumeId === y.costumeId && x.colorA === y.colorA && x.colorB === y.colorB;
  });
}

export function signupColorIds(master: MasterData, slot: CostumeSlot): string[] {
  return master.getPaletteIdsOfGroup(slot === 'skin' ? 'skin' : 'dye');
}

function pickRandom<T>(list: readonly T[]): T | null {
  return list.length > 0 ? list[Math.floor(Math.random() * list.length)] : null;
}

export function signupSlotWith(
  master: MasterData,
  slot: CostumeSlot,
  costumeId: string,
  previous: EquipSlotData | null,
): EquipSlotData | null {
  const entry = master.getCostumeMaster(costumeId);
  if (!entry) return null;
  const colors = signupColorIds(master, slot);
  const keep = (color: string | null | undefined): string | null =>
    color && colors.includes(color) ? color : pickRandom(colors);
  return {
    costumeId,
    colorA: entry.ramps >= 1 ? keep(previous?.colorA) : null,
    colorB: entry.ramps === 2 ? keep(previous?.colorB) : null,
  };
}

export function randomSignupEquip(master: MasterData, body: CostumeBody): SignupEquip | null {
  const equip: Partial<SignupEquip> = {};
  const complete = SIGNUP_SLOTS.filter((slot) => slot !== 'acc').every((slot) => {
    const costumeId = pickRandom(signupCostumeIds(master, slot, body));
    const data = costumeId ? signupSlotWith(master, slot, costumeId, null) : null;
    if (data) equip[slot] = data;
    return !!data;
  });
  return complete ? (equip as SignupEquip) : null;
}
