import { expect, test } from "bun:test";
import { buildSnapshot, makeAssetCatalog } from "./model";
import { score, searchEverything } from "./palette";
import { typeInfo, versionEntry } from "./testing";

test("score ranks exact, prefix, word prefix, then substring", () => {
  expect(score("Goblin", "goblin")).toBe(100);
  expect(score("Goblin Chief", "gob")).toBe(80);
  expect(score("Blue Ogre", "ogre")).toBe(60);
  expect(score("Hobgoblin", "goblin")).toBe(40);
  expect(score("Snail", "goblin")).toBe(0);
});

test("searchEverything finds entities, pages and scenes, best first", () => {
  const snapshot = buildSnapshot({
    entry: versionEntry("1"),
    data: new Map([["EnemyDefinition", [{ m_Name: "EN_goblin", displayName: "Goblin" }, { m_Name: "EN_hob", displayName: "Hobgoblin" }]]]),
    scenes: [{ scene: "Rosetta_GoblinCamp", file: "level8", unity_path: "x", object_count: 1, placed: [], props: {} }],
    typeInfo,
    assets: makeAssetCatalog(null, new Map()),
  });
  const results = searchEverything(snapshot, "goblin");
  expect(results.map((r) => r.title)).toEqual(["Goblin", "Rosetta GoblinCamp", "Hobgoblin"]);
  expect(results[0]?.route).toEqual({ view: "type", type: "EnemyDefinition", key: "EN_goblin" });
  expect(searchEverything(snapshot, "").some((r) => r.title === "Equipment")).toBe(true);
  expect(searchEverything(snapshot, "equip")[0]?.title).toBe("Equipment");
});
