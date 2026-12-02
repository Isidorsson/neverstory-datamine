// Leveling as one snapshot has it: the XP curve's inputs, enemies' side-view stats, and what is worth fighting per level.
import { killXp, totalXp, xpToNext, type XpCurve } from "./clientMath/experience";
import { inSideView } from "./clientMath/enemyScaling";
import type { Entity, Snapshot } from "./model";
import { parseRef } from "./refs";
import { roomEnemies } from "./rooms";

type World = Pick<Snapshot, "scenes" | "types" | "byKey" | "typeInfo">;

export type Fight = { enemy: Entity; xp: number; kills: number };
export type LevelRow = { level: number; toNext: number; total: number; fights: Fight[] };

/** Enemies within this many levels of yours are offered as a fight. */
export const FIGHT_LEVEL_GAP = 2;

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** The Player's Experience component in the scenes, else the code defaults. null when the snapshot has neither. */
export function xpCurve(world: Pick<Snapshot, "scenes" | "typeInfo">): XpCurve | null {
  const placed = world.scenes.flatMap((s) => s.placed).find((p) => p.components.Experience);
  const value = (field: string) => placed?.components.Experience?.[field] ?? world.typeInfo.fieldDefault("Experience", field);
  const baseXp = value("baseXp");
  const maxLevel = value("maxLevel");
  return typeof baseXp === "number" && typeof maxLevel === "number" && maxLevel > 0 ? { baseXp, maxLevel } : null;
}

/**
 * Health and damage in side-view rooms, or null when this snapshot's game has no side-view camera. Also null for
 * practice targets: a TrainingDummy brings its own Health, and the client scales an EnemyController's only.
 */
export function sideViewStats(world: Pick<Snapshot, "scenes">, enemy: Entity): { health: number; damage: number } | null {
  const placed = world.scenes.flatMap((s) => s.placed);
  const sideView = placed.some((p) => p.active && p.components.BeltCamera);
  const practice = placed.some((p) => parseRef(p.components.TrainingDummy?.definition)?.name === enemy.key);
  if (!sideView || practice) return null;
  const r = enemy.record;
  return inSideView({ level: num(r.level), rank: num(r.rank), health: num(r.maxHealth), damage: num(r.attackDamage), prop: num(r.prop) > 0 });
}

export function enemyKillXp(curve: XpCurve, playerLevel: number, enemy: Entity): number {
  return killXp(curve, playerLevel, num(enemy.record.level), num(enemy.record.xpMultiplier));
}

/** Kills of an enemy that fill a level, or null when it gives no XP there. */
export function killsToLevel(curve: XpCurve, playerLevel: number, enemy: Entity): number | null {
  const xp = enemyKillXp(curve, playerLevel, enemy);
  return xp > 0 ? Math.ceil(xpToNext(curve, playerLevel) / xp) : null;
}

/** Every level up to the cap, with the enemies near it, best XP first. */
export function levelRows(world: World, curve: XpCurve): LevelRow[] {
  const enemies = placedEnemies(world);
  return Array.from({ length: curve.maxLevel }, (_, i) => {
    const level = i + 1;
    return { level, toNext: xpToNext(curve, level), total: totalXp(curve, level), fights: fightsAt(curve, level, enemies) };
  });
}

export function roomsWithEnemy(world: World, enemy: Entity): Entity[] {
  return (world.types.get("RoomDefinition") ?? []).filter((room) => roomEnemies(world, room).some((e) => e.enemy === enemy));
}

function fightsAt(curve: XpCurve, level: number, enemies: Entity[]): Fight[] {
  const gap = (e: Entity) => Math.abs(num(e.record.level) - level);
  const near = enemies.filter((e) => gap(e) <= FIGHT_LEVEL_GAP);
  const closest = Math.min(...enemies.map(gap));
  const offered = near.length ? near : enemies.filter((e) => gap(e) === closest);
  return offered
    .flatMap((enemy) => {
      const kills = killsToLevel(curve, level, enemy);
      return kills === null ? [] : [{ enemy, xp: enemyKillXp(curve, level, enemy), kills }];
    })
    .sort((a, b) => b.xp - a.xp);
}

/** Enemies that stand in some room: the ones a player can go and fight. */
function placedEnemies(world: World): Entity[] {
  const rooms = world.types.get("RoomDefinition") ?? [];
  return [...new Set(rooms.flatMap((room) => roomEnemies(world, room).map((e) => e.enemy)))];
}
