import { describe, expect, test } from "bun:test";
import { buildSnapshot, makeAssetCatalog } from "./model";
import { levelSpan, levelText, roomEnemies, roomExits, roomNpcs, roomOfScene, roomQuests } from "./rooms";
import type { Placed, Scene } from "./schemas";
import { typeInfo, versionEntry } from "./testing";

const placed = (components: Placed["components"], active = true): Placed => ({ path: "x", active, position: [0, 0, 0], rotation: [], components });
const enemy = (key: string, levelOverride = 0, active = true) => placed({ EnemyController: { definition: `MonoBehaviour:${key}`, levelOverride } }, active);
const npc = (key: string, active = true) => placed({ Npc: { definition: `MonoBehaviour:${key}` } }, active);

const scene: Scene = {
  scene: "Camp",
  file: "Camp.json",
  unity_path: "Assets/Camp.unity",
  object_count: 0,
  props: {},
  placed: [enemy("EN_boar"), enemy("EN_goblin"), enemy("EN_goblin", 7), enemy("EN_goblin", 0, false), npc("NPC_ada"), npc("NPC_bo", false), placed({ TrainingDummy: {} }), placed({ BountyBoard: { definition: "MonoBehaviour:NPC_board" } })],
};

const world = (scenes: Scene[]) => buildSnapshot({
  entry: versionEntry("1"),
  data: new Map([
    ["RoomDefinition", [
      { m_Name: "ROOM_camp", id: "camp", displayName: "Camp", scenePath: "Assets/Camp.unity", exits: [{ side: 1, destination: "MonoBehaviour:ROOM_quarry" }, { side: 0, destination: null }] },
      { m_Name: "ROOM_quarry", id: "black_quarry", displayName: "Quarry", scenePath: "Assets/Quarry.unity", exits: [] },
      { m_Name: "ROOM_grotto", id: "black_grotto", displayName: "Quarry", scenePath: "Assets/Grotto.unity", exits: [] },
    ]],
    ["EnemyDefinition", [
      { m_Name: "EN_goblin", displayName: "Goblin", level: 5, lootTable: "MonoBehaviour:LT_goblin" },
      { m_Name: "EN_boar", displayName: "Boar", level: 8 },
    ]],
    ["NpcDefinition", [
      { m_Name: "NPC_ada", displayName: "Ada", homeRoom: "MonoBehaviour:ROOM_camp" },
      { m_Name: "NPC_bo", displayName: "Bo" },
      { m_Name: "NPC_board", displayName: "Board" },
    ]],
    ["LootTable", [{ m_Name: "LT_goblin", entries: [{ item: "MonoBehaviour:IT_dagger" }, { item: null }] }]],
    ["RegionMapDefinition", [{ m_Name: "MAP", rooms: [
      { room: "MonoBehaviour:ROOM_camp", alsoRooms: ["MonoBehaviour:ROOM_grotto"], monsters: [{ name: "Goblin", minLevel: 5, maxLevel: 6, count: 4, boss: 0 }, { name: "Nobody", minLevel: 1, maxLevel: 1, count: 1, boss: 0 }] },
    ] }]],
    ["QuestDefinition", [
      { m_Name: "Q_collect", giver: null, objectives: [{ enemy: null, item: "MonoBehaviour:IT_dagger" }] },
      { m_Name: "Q_hunt", giver: null, objectives: [{ enemy: "MonoBehaviour:EN_goblin" }] },
      { m_Name: "Q_given", giver: "MonoBehaviour:NPC_ada", objectives: [{ enemy: "MonoBehaviour:EN_boar" }] },
      { m_Name: "Q_bounty", giver: "MonoBehaviour:NPC_board", objectives: [] },
      { m_Name: "Q_talk", giver: null, turnIn: "MonoBehaviour:NPC_ada", objectives: [{ npc: "MonoBehaviour:NPC_ada" }] },
      { m_Name: "Q_absent", giver: "MonoBehaviour:NPC_bo", objectives: [{ npc: "MonoBehaviour:NPC_bo" }] },
      { m_Name: "Q_hit", giver: null, objectives: [{ kind: 3 }] },
      { m_Name: "Q_away", giver: "MonoBehaviour:NPC_ada", turnIn: "MonoBehaviour:NPC_elsewhere", objectives: [] },
      { m_Name: "Q_other", giver: null, turnIn: null, objectives: [{ enemy: null, item: null, npc: null }] },
    ]],
  ]),
  scenes,
  typeInfo,
  assets: makeAssetCatalog(null, new Map()),
});
const snapshot = world([scene]);
const room = (key: string, from = snapshot) => {
  const found = from.byKey.get(key);
  if (!found) throw new Error(key);
  return found;
};
const camp = room("ROOM_camp");

describe("room contents", () => {
  test("enemies are counted per kind, weakest first, without disabled ones", () => {
    expect(roomEnemies(snapshot, camp).map((e) => [e.enemy.key, e.count, e.levels])).toEqual([
      ["EN_goblin", 2, { min: 5, max: 7 }],
      ["EN_boar", 1, { min: 8, max: 8 }],
    ]);
    expect(levelSpan(roomEnemies(snapshot, camp))).toEqual({ min: 5, max: 8 });
  });
  test("a room without a scene has nobody in it", () => {
    expect(roomEnemies(snapshot, room("ROOM_grotto"))).toEqual([]);
    expect(levelSpan([])).toBeNull();
  });
  test("NPCs keep whether the scene starts with them on", () => {
    expect(roomNpcs(snapshot, camp).map((n) => [n.npc.label, n.active])).toEqual([["Ada", true], ["Bo", false], ["Board", true]]);
  });
  test("exits without a destination are left out", () => {
    expect(roomExits(snapshot, camp).map((e) => e.room.key)).toEqual(["ROOM_quarry"]);
  });
  test("quests start here, target what is here, or end here, those that start here first", () => {
    expect(roomQuests(snapshot, camp).map((q) => [q.quest.key, ...q.links])).toEqual([
      ["Q_given", "starts", "targets", "ends"],
      ["Q_bounty", "starts", "ends"],
      ["Q_away", "starts"],
      ["Q_collect", "targets"],
      ["Q_hunt", "targets"],
      ["Q_talk", "targets", "ends"],
      ["Q_hit", "targets"],
    ]);
  });
  test("without scenes, the region map and home rooms say who is here", () => {
    const bare = world([]);
    const bareCamp = room("ROOM_camp", bare);
    expect(roomEnemies(bare, bareCamp).map((e) => [e.enemy.key, e.count, e.levels])).toEqual([["EN_goblin", 4, { min: 5, max: 6 }]]);
    expect(roomNpcs(bare, bareCamp).map((n) => n.npc.key)).toEqual(["NPC_ada"]);
    expect(roomEnemies(bare, room("ROOM_grotto", bare)).map((e) => e.enemy.key)).toEqual(["EN_goblin"]);
    expect(roomEnemies(bare, room("ROOM_quarry", bare))).toEqual([]);
  });
  test("a scene leads back to its room", () => expect(roomOfScene(snapshot, scene)?.key).toBe("ROOM_camp"));
  test("rooms sharing a name are told apart by their id", () => {
    expect([camp.label, room("ROOM_quarry").label, room("ROOM_grotto").label]).toEqual(["Camp", "Quarry (quarry)", "Quarry (grotto)"]);
  });
  test("level text", () => expect([levelText({ min: 5, max: 5 }), levelText({ min: 3, max: 6 })]).toEqual(["Lv 5", "Lv 3–6"]));
});
