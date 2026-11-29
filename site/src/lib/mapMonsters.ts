// RegionMapDefinition.rooms[].monsters: plain rows ({ name, minLevel, maxLevel, count, boss }), not references.

import type { Entity } from "./model";

export type MapMonster = { name: string; minLevel: number; maxLevel: number; count: number; boss: boolean };

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

export function parseMapMonster(value: unknown): MapMonster | null {
  if (value === null || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.name !== "string" || !row.name) return null;
  return { name: row.name, minLevel: num(row.minLevel), maxLevel: num(row.maxLevel), count: num(row.count), boss: num(row.boss) > 0 };
}

/** The map names monsters by display name, so match on that; null when no enemy carries the name. */
export function enemyNamed(enemies: Entity[], name: string): Entity | undefined {
  return enemies.find((e) => e.label === name);
}

export function levelRange({ minLevel, maxLevel }: Pick<MapMonster, "minLevel" | "maxLevel">): string {
  return minLevel === maxLevel ? `Lv ${minLevel}` : `Lv ${minLevel}–${maxLevel}`;
}
