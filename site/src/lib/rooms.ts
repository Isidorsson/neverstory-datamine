// What is in a room: the scene it loads says which enemies and NPCs stand there, its exits say where it leads.
// A snapshot without scenes falls back to what the region map and the NPCs' home rooms say.
import { enemyNamed, markerMonsters } from "./mapMonsters";
import type { Entity, Snapshot } from "./model";
import { records } from "./records";
import { parseRef } from "./refs";
import type { Placed, Rec, Scene } from "./schemas";

export type RoomEnemy = { enemy: Entity; count: number; levels: LevelRange };
export type RoomNpc = { npc: Entity; active: boolean };
/** How a quest involves a room. */
export type QuestLink = "starts" | "targets" | "ends";
export type RoomQuest = { quest: Entity; links: QuestLink[] };
export type RoomExit = { room: Entity; side: number };
export type LevelRange = { min: number; max: number };

type World = Pick<Snapshot, "scenes" | "byKey" | "types">;

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

/** Without scenes, a room with nobody listed is one we know nothing about, not an empty one. */
export function hasScenes(world: Pick<Snapshot, "scenes">): boolean {
  return world.scenes.length > 0;
}

export function sceneOfRoom(world: Pick<Snapshot, "scenes">, room: Entity): Scene | undefined {
  return world.scenes.find((s) => s.unity_path === room.record.scenePath);
}

export function roomOfScene(world: Pick<Snapshot, "types">, scene: Scene): Entity | undefined {
  return (world.types.get("RoomDefinition") ?? []).find((r) => r.record.scenePath === scene.unity_path);
}

/** Enemies placed and enabled in the room, weakest first. A placement's levelOverride beats the enemy's own level. */
export function roomEnemies(world: World, room: Entity): RoomEnemy[] {
  if (!hasScenes(world)) return mapEnemies(world, room);
  const found = new Map<string, RoomEnemy>();
  for (const placed of sceneOfRoom(world, room)?.placed ?? []) {
    const enemy = definitionOf(world, placed, "EnemyController");
    if (!enemy || !placed.active) continue;
    const level = num(placed.components.EnemyController?.levelOverride) || num(enemy.record.level);
    const seen = found.get(enemy.key);
    found.set(enemy.key, {
      enemy,
      count: (seen?.count ?? 0) + 1,
      levels: { min: Math.min(seen?.levels.min ?? level, level), max: Math.max(seen?.levels.max ?? level, level) },
    });
  }
  return [...found.values()].sort((a, b) => a.levels.min - b.levels.min || a.enemy.label.localeCompare(b.enemy.label));
}

/** What the room's map marker lists. A marker can cover more rooms than its own, without saying who stands in which. */
function mapEnemies(world: World, room: Entity): RoomEnemy[] {
  const markers = (world.types.get("RegionMapDefinition") ?? []).flatMap((map) => records(map.record.rooms));
  return markers
    .filter(({ room: own, alsoRooms }) => [own, ...(Array.isArray(alsoRooms) ? alsoRooms : [])].some((ref) => refKey(ref) === room.key))
    .flatMap(markerMonsters)
    .flatMap(({ name, count, minLevel, maxLevel }) => {
      const enemy = enemyNamed(world.types.get("EnemyDefinition") ?? [], name);
      return enemy ? [{ enemy, count, levels: { min: minLevel, max: maxLevel } }] : [];
    });
}

/** NPCs and bounty boards placed in the room. active is false for those the scene starts with switched off. */
export function roomNpcs(world: World, room: Entity): RoomNpc[] {
  if (!hasScenes(world)) return residents(world, room);
  const found = new Map<string, RoomNpc>();
  for (const placed of sceneOfRoom(world, room)?.placed ?? []) {
    const npc = definitionOf(world, placed, "Npc") ?? definitionOf(world, placed, "BountyBoard");
    if (npc) found.set(npc.key, { npc, active: placed.active || (found.get(npc.key)?.active ?? false) });
  }
  return [...found.values()].sort((a, b) => a.npc.label.localeCompare(b.npc.label));
}

function residents(world: World, room: Entity): RoomNpc[] {
  return (world.types.get("NpcDefinition") ?? [])
    .filter((npc) => refKey(npc.record.homeRoom) === room.key)
    .map((npc) => ({ npc, active: true }));
}

export function roomExits(world: World, room: Entity): RoomExit[] {
  return records(room.record.exits).flatMap((exit) => {
    const destination = world.byKey.get(refKey(exit.destination));
    return destination ? [{ room: destination, side: num(exit.side) }] : [];
  });
}

/** ObjectiveKind.Hit: the training dummy, which the objective does not reference. */
const HIT_OBJECTIVE = 3;

/**
 * Quests that bring you to this room: given by someone here, handed in to someone here (the giver unless turnIn names
 * another), or with an objective here (an enemy to kill, an item its enemies drop, someone to talk or deliver to, or
 * a training dummy to hit).
 */
export function roomQuests(world: World, room: Entity): RoomQuest[] {
  const people = new Set(roomNpcs(world, room).flatMap((n) => (n.active ? [n.npc.key] : [])));
  const enemies = roomEnemies(world, room).map((e) => e.enemy);
  const targets = new Set([...people, ...enemies.map((e) => e.key), ...enemies.flatMap((e) => dropsOf(world, e))]);
  const hasDummy = (sceneOfRoom(world, room)?.placed ?? []).some((p) => p.active && p.components.TrainingDummy);
  const isHere = (o: Rec) => (hasDummy && o.kind === HIT_OBJECTIVE) || [o.enemy, o.item, o.npc].some((ref) => targets.has(refKey(ref)));
  const found = (world.types.get("QuestDefinition") ?? []).flatMap((quest): RoomQuest[] => {
    const { giver, turnIn, objectives } = quest.record;
    const links: QuestLink[] = [];
    if (people.has(refKey(giver))) links.push("starts");
    if (records(objectives).some(isHere)) links.push("targets");
    if (people.has(refKey(turnIn) || refKey(giver))) links.push("ends");
    return links.length ? [{ quest, links }] : [];
  });
  const startsElsewhere = (q: RoomQuest) => Number(!q.links.includes("starts"));
  return found.sort((a, b) => startsElsewhere(a) - startsElsewhere(b));
}

function dropsOf(world: World, enemy: Entity): string[] {
  const table = world.byKey.get(refKey(enemy.record.lootTable));
  return records(table?.record.entries).map((entry) => refKey(entry.item)).filter(Boolean);
}

export function levelSpan(enemies: RoomEnemy[]): LevelRange | null {
  if (!enemies.length) return null;
  return { min: Math.min(...enemies.map((e) => e.levels.min)), max: Math.max(...enemies.map((e) => e.levels.max)) };
}

export function levelText({ min, max }: LevelRange): string {
  return min === max ? `Lv ${min}` : `Lv ${min}–${max}`;
}

/** Rooms that share a display name get the end of their id added: "Blackwater Quarry (grotto)". */
export function withDistinctLabels(rooms: Entity[]): Entity[] {
  const uses = new Map<string, number>();
  for (const room of rooms) uses.set(room.label, (uses.get(room.label) ?? 0) + 1);
  return rooms.map((room) => {
    const suffix = String(room.record.id ?? "").split("_").at(-1);
    return (uses.get(room.label) ?? 0) > 1 && suffix ? { ...room, label: `${room.label} (${suffix})` } : room;
  });
}

function definitionOf(world: World, placed: Placed, component: "EnemyController" | "Npc" | "BountyBoard"): Entity | undefined {
  return world.byKey.get(refKey(placed.components[component]?.definition));
}

function refKey(value: unknown): string {
  return parseRef(value)?.name ?? "";
}
