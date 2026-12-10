// Enchanting, copied from the client: stat gains from ItemInstance.cs (Enhanced), odds from the guide text in
// EnchantingWindow.cs. The odds and gold cost of a real attempt come from the server.
import { compareVersions } from "../versions";

export const MAX_ENCHANT = 10;

/** Chance to reach each level from the one before, +1 first, as the in-game guide states it. Lowered in 0.1.67. */
const ODDS_FROM_0_1_67: readonly number[] = [0.9, 0.75, 0.6, 0.5, 0.4, 0.3, 0.2, 0.15, 0.1, 0.05];
const ODDS_BEFORE_0_1_67: readonly number[] = [0.95, 0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25, 0.15, 0.05];

/** The guide's odds in a snapshot's version. */
export function enchantOdds(version: string): readonly number[] {
  return compareVersions(version, "0.1.67") >= 0 ? ODDS_FROM_0_1_67 : ODDS_BEFORE_0_1_67;
}

/** The stats an enchant raises. Rolled bonus lines and every other stat stay as they are. */
export const ENCHANTED_STATS = ["health", "attackPower", "meleePower", "rangedPower", "spellPower", "defense"] as const;
export type EnchantedStat = (typeof ENCHANTED_STATS)[number];

const WEAPON_RATE = 0.12;
const OTHER_RATE = 0.06;
const HAND_SLOTS = new Set(["MainHand", "OffHand"]);

const f = Math.fround;

/** ItemInstance.EnhanceRate: weapons and shields gain twice as much per level. */
export function enchantRate(slotName: string): number {
  return HAND_SLOTS.has(slotName) ? WEAPON_RATE : OTHER_RATE;
}

/** ItemInstance.Gain: what a base stat gains at an enchant level. Once enchanted, at least 1. */
export function enchantGain(base: number, level: number, rate: number): number {
  const capped = Math.min(MAX_ENCHANT, Math.max(0, level));
  if (base <= 0 || capped === 0) return 0;
  return Math.max(1, Math.floor(f(base * f(f(rate) * capped)) + 0.5));
}

/** The item's stats that an enchant raises. None: the enchanter turns the item away as cosmetic. */
export function enchantableStats(stats: Record<string, unknown>): [EnchantedStat, number][] {
  return ENCHANTED_STATS.flatMap((stat) => {
    const value = stats[stat];
    return typeof value === "number" && value > 0 ? [[stat, value] as [EnchantedStat, number]] : [];
  });
}

/** Average attempts from +0 to a level: a failure keeps the item and its level, so each step takes 1 / odds tries. */
export function averageAttempts(level: number, odds: readonly number[]): number {
  return odds.slice(0, level).reduce((sum, chance) => sum + 1 / chance, 0);
}
