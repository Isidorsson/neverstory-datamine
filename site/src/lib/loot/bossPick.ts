// Boss gear on guaranteedGear tables. The client holds only the rule, in tooltips (LootTable.guaranteedGear,
// LootEntry.bossUnique): every player the boss rewards gets exactly one piece of gear, one of the boss's own items
// bossUniqueChance of the time, otherwise normal gear for its level. The realm server makes the pick, so the
// per-item share below assumes "picked at random" means an even pick. The stored chance on boss-unique rows is 0.

/** Unity serializes bools as 0/1. */
const flag = (value: unknown) => typeof value === "number" && value > 0;

export const isGuaranteedGear = (table: Record<string, unknown>) => flag(table.guaranteedGear);
export const isBossUnique = (entry: Record<string, unknown>) => flag(entry.bossUnique);
export const bossUniqueCount = (entries: Record<string, unknown>[]) => entries.filter(isBossUnique).length;

/** One boss-unique item's share of the guaranteed pick, or null when the table has no such pick. */
export function bossUniqueShare(table: Record<string, unknown>, entries: Record<string, unknown>[]): number | null {
  if (!isGuaranteedGear(table) || typeof table.bossUniqueChance !== "number") return null;
  const uniques = bossUniqueCount(entries);
  return uniques > 0 ? table.bossUniqueChance / uniques : null;
}
