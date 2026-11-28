// Luck, mirrored from the client (DesertRPG.Runtime, 0.1.50). File references point into snapshots/<v>/code.
//
// What the client confirms: luck is a float on StatBlock (1 = 100%), it only comes from random bonus lines on
// rolled gear (every EquipmentDefinition has stats.luck = 0), it is summed over equipped gear, and offline it is
// capped at 100%. What it does NOT confirm: any effect on drops. OfflineLoot.Roll compares Random.value with the
// raw entry chance and never reads luck, and online the realm server rolls drops (EnemyDefinition.lootTable
// tooltip, OnlineSession "loot_drop"), so the server's luck formula is not in the client.

/** ItemRarity enum order (DesertRPG.Equipment/ItemRarity.cs). */
export const RARITIES = ["Common", "Uncommon", "Rare", "Epic", "Legendary", "Haven", "Abyss"] as const;
export type Rarity = (typeof RARITIES)[number];
export type RolledRarity = Exclude<Rarity, "Common">;
export const ROLLED_RARITIES: readonly RolledRarity[] = ["Uncommon", "Rare", "Epic", "Legendary", "Haven", "Abyss"];

/** PlayerStats.GearExtras: result.luck = Mathf.Min(1f, result.luck) (PlayerStats.cs:100). */
export const LUCK_CAP = 1;

/** LootRules.RarityRollChance: 60% of dropped gear rolls a rarity, the rest stays Common (OfflineLoot.RollRarity). */
export const RARITY_ROLL_CHANCE = 0.6;
/** LootRules.RarityWeights (LootRules.cs:30). */
export const RARITY_WEIGHTS: Record<RolledRarity, number> = { Uncommon: 1.5, Rare: 0.75, Epic: 0.45, Legendary: 0.17, Haven: 0.06, Abyss: 0.02 };
/** LootRules.BonusLines: bonus lines rolled per rarity (LootRules.cs:40). */
export const BONUS_LINES: Record<RolledRarity, number> = { Uncommon: 1, Rare: 2, Epic: 2, Legendary: 3, Haven: 3, Abyss: 4 };
/** LootRules.Ranges: the luck range per rarity, in percent points before scaling (LootRules.cs:52-57, last tuple). */
export const LUCK_LINE_RANGE: Record<RolledRarity, readonly [number, number]> = {
  Uncommon: [3, 5],
  Rare: [4, 7],
  Epic: [5, 9],
  Legendary: [7, 12],
  Haven: [8, 13],
  Abyss: [9, 15],
};
/** LootRules.Ranges keys: each line picks one of these 10 stats uniformly, with repeats (OfflineLoot.RollLines). */
export const BONUS_STAT_COUNT = 10;

/** EquipmentSlot enum values that roll fewer line points (OfflineLoot.SlotLines). */
const SLOT_OFF_HAND = 7;
const SLOT_MAIN_HAND = 6;
const HALF_LINE_SLOTS = new Set([4, 5, 8, 13, 14]); // Gloves, Boots, Cape, Ring, Necklace
export const OFF_HAND_LINE_SCALE = 0.75;
export const SMALL_SLOT_LINE_SCALE = 0.5;
/** OfflineLoot.RollLines: one-handed main-hand weapons roll lines at 75%. */
export const ONE_HAND_LINE_SCALE = 0.75;
/** WeaponRules.IsTwoHanded: GreatSword (4), Bow (3), Staff (2). */
const TWO_HANDED_WEAPONS = new Set([2, 3, 4]);

/** Total luck from the luck values on each equipped piece (PlayerInventory.TotalStats sums them), capped. */
export function totalLuck(pieces: readonly number[]): number {
  const sum = pieces.reduce((total, luck) => total + luck, 0);
  return Math.min(LUCK_CAP, Math.max(0, sum));
}

/**
 * ASSUMED, not in the client: luck multiplies an item entry's drop chance, so +20% luck turns 5% into 6%.
 * The game labels the stat "+X% Luck" (BonusLine.ToString), which reads as a relative bonus, but the realm
 * server's real formula is unknown. Gold, quantity and rarity are left unchanged.
 */
export function assumedDropChance(baseChance: number, luck: number): number {
  const clampedLuck = Math.min(LUCK_CAP, Math.max(0, luck));
  return Math.min(1, Math.max(0, baseChance) * (1 + clampedLuck));
}

/**
 * A guaranteedGear boss gives every player exactly one piece of gear (LootTable.guaranteedGear tooltip), so luck
 * cannot raise its gear rows: they are shares of one pick. Other rows on such tables roll on their own.
 */
export function luckAppliesTo(row: { guaranteedGear: boolean; isGear: boolean }): boolean {
  return !(row.guaranteedGear && row.isGear);
}

/** OfflineLoot.LineLevelScale: 0.75 at level 1, +0.25 per 14 levels, not capped above. */
export function lineLevelScale(requiredLevel: number): number {
  return 0.75 + (0.25 * (Math.max(1, requiredLevel) - 1)) / 14;
}

/** OfflineLoot.SlotLines times the one-hand cut for main-hand weapons. */
export function slotLineScale(slot: number, weaponType: number): number {
  if (slot === SLOT_MAIN_HAND) return TWO_HANDED_WEAPONS.has(weaponType) ? 1 : ONE_HAND_LINE_SCALE;
  if (slot === SLOT_OFF_HAND) return OFF_HAND_LINE_SCALE;
  return HALF_LINE_SLOTS.has(slot) ? SMALL_SLOT_LINE_SCALE : 1;
}

export type GearShape = { slot: number; weaponType: number; requiredLevel: number };

/** The luck one bonus line can roll on this item at this rarity, as fractions (0.05 = +5% Luck). */
export function luckLineRange(gear: GearShape, rarity: RolledRarity): [number, number] {
  const scale = lineLevelScale(gear.requiredLevel) * slotLineScale(gear.slot, gear.weaponType);
  const [min, max] = LUCK_LINE_RANGE[rarity];
  return [toLineValue(min * scale), toLineValue(max * scale)];
}

/** Chance that an item of this rarity rolls at least one luck line (lines pick stats with repeats). */
export function luckLineChance(rarity: RolledRarity): number {
  return 1 - ((BONUS_STAT_COUNT - 1) / BONUS_STAT_COUNT) ** BONUS_LINES[rarity];
}

/** LootRules.RarityChance: the share of dropped gear that comes out at this rarity. */
export function rarityChance(rarity: Rarity): number {
  if (rarity === "Common") return 1 - RARITY_ROLL_CHANCE;
  const total = ROLLED_RARITIES.reduce((sum, r) => sum + RARITY_WEIGHTS[r], 0);
  return (RARITY_ROLL_CHANCE * RARITY_WEIGHTS[rarity]) / total;
}

/** OfflineLoot.RollLines: percent stats are stored as Mathf.Round(num * 1000) / 100000. */
function toLineValue(points: number): number {
  return roundHalfEven(points * 1000) / 100000;
}

/** Mathf.Round is System.Math.Round, which rounds halves to even. */
function roundHalfEven(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (Math.abs(diff - 0.5) > 1e-9) return Math.round(value);
  return floor % 2 === 0 ? floor : floor + 1;
}
