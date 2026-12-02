// RegionMapDefinition.rooms[].monsters: plain rows ({ name, minLevel, maxLevel, count, boss }), not references.

import type { Entity } from "./model";
import type { LevelRange } from "./rooms";
import type { Rec } from "./schemas";

export type MapMonster = { name: string; minLevel: number; maxLevel: number; count: number; boss: boolean };

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

export function parseMapMonster(value: unknown): MapMonster | null {
  if (value === null || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.name !== "string" || !row.name) return null;
  return { name: row.name, minLevel: num(row.minLevel), maxLevel: num(row.maxLevel), count: num(row.count), boss: num(row.boss) > 0 };
}

/** The monsters a map marker lists. A marker can stand for more than one room, such as a place and its cave. */
export function markerMonsters(marker: Rec): MapMonster[] {
  return (Array.isArray(marker.monsters) ? marker.monsters : []).flatMap((m) => parseMapMonster(m) ?? []);
}

export function monsterSpan(monsters: MapMonster[]): LevelRange | null {
  if (!monsters.length) return null;
  return { min: Math.min(...monsters.map((m) => m.minLevel)), max: Math.max(...monsters.map((m) => m.maxLevel)) };
}

/** The map names monsters by display name, so match on that; null when no enemy carries the name. */
export function enemyNamed(enemies: Entity[], name: string): Entity | undefined {
  return enemies.find((e) => e.label === name);
}

export function levelRange({ minLevel, maxLevel }: Pick<MapMonster, "minLevel" | "maxLevel">): string {
  return minLevel === maxLevel ? `Lv ${minLevel}` : `Lv ${minLevel}–${maxLevel}`;
}
