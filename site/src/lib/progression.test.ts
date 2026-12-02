import { describe, expect, test } from "bun:test";
import { buildSnapshot, makeAssetCatalog } from "./model";
import { enemyKillXp, killsToLevel, levelRows, roomsWithEnemy, sideViewStats, xpCurve } from "./progression";
import type { Placed, Scene } from "./schemas";
import { SCHEMA, versionEntry } from "./testing";
import { TypeInfo } from "./typeinfo";

const placed = (components: Placed["components"]): Placed => ({ path: "x", active: true, position: [0, 0, 0], rotation: [], components });
const scene = (name: string, objects: Placed[]): Scene => ({ scene: name, file: "", unity_path: name, object_count: 0, props: {}, placed: objects });
const camp = scene("camp", [placed({ EnemyController: { definition: "MonoBehaviour:EN_goblin" } }), placed({ EnemyController: { definition: "MonoBehaviour:EN_dummy" } })]);
const core = scene("core", [placed({ Experience: { baseXp: 100, maxLevel: 15 } }), placed({ BeltCamera: {} })]);
const withDefaults = new TypeInfo({
  ...SCHEMA,
  classes: { Experience: { base: null, fields: { baseXp: { type: "int", default: 50 }, maxLevel: { type: "int", default: 20 } } } },
});

const world = (scenes: Scene[], typeInfo = new TypeInfo(null)) =>
  buildSnapshot({
    entry: versionEntry("1"),
    data: new Map([
      ["RoomDefinition", [{ m_Name: "ROOM_camp", scenePath: "camp" }]],
      ["EnemyDefinition", [
        { m_Name: "EN_goblin", level: 5, maxHealth: 330, attackDamage: 31, rank: 0, xpMultiplier: 1 },
        { m_Name: "EN_dummy", level: 1, maxHealth: 9, attackDamage: 0, rank: 0, xpMultiplier: 0 },
        { m_Name: "EN_unplaced", level: 5, xpMultiplier: 1 },
      ]],
    ]),
    scenes,
    typeInfo,
    assets: makeAssetCatalog(null, new Map()),
  });
const full = world([core, camp]);
const goblin = full.types.get("EnemyDefinition")?.[0];
const dummy = full.types.get("EnemyDefinition")?.[1];
if (!goblin || !dummy) throw new Error("fixture");
const curve = { baseXp: 100, maxLevel: 15 };

describe("progression", () => {
  test("the curve comes from the scene, else the code defaults, else nowhere", () => {
    expect(xpCurve(full)).toEqual(curve);
    expect(xpCurve(world([], withDefaults))).toEqual({ baseXp: 50, maxLevel: 20 });
    expect(xpCurve(world([]))).toBeNull();
  });
  test("side-view stats need a side-view camera in the game", () => {
    expect(sideViewStats(full, goblin)).toEqual({ health: 114, damage: 37 });
    expect(sideViewStats(world([camp]), goblin)).toBeNull();
  });
  test("practice targets keep their own health", () => {
    const yard = scene("yard", [placed({ TrainingDummy: { definition: "MonoBehaviour:EN_dummy" } })]);
    expect(sideViewStats(world([core, yard]), dummy)).toBeNull();
    expect(sideViewStats(world([core, yard]), goblin)).not.toBeNull();
  });
  test("kills to level round up, and nothing comes of an enemy without XP", () => {
    expect([enemyKillXp(curve, 5, goblin), killsToLevel(curve, 5, goblin)]).toEqual([64, 38]);
    expect(killsToLevel(curve, 5, dummy)).toBeNull();
    expect(killsToLevel(curve, 15, goblin)).toBeNull();
  });
  test("a row per level, offering placed enemies near it, or the closest one", () => {
    const rows = levelRows(full, curve);
    expect(rows.length).toBe(15);
    expect(rows[4]?.fights.map((fight) => fight.enemy.key)).toEqual(["EN_goblin"]);
    expect(rows[12]?.fights.map((fight) => fight.enemy.key)).toEqual(["EN_goblin"]);
    expect(rows[14]).toMatchObject({ level: 15, toNext: 0, fights: [] });
  });
  test("where an enemy lives", () => expect(roomsWithEnemy(full, goblin).map((r) => r.key)).toEqual(["ROOM_camp"]));
});
