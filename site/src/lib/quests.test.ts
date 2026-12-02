import { describe, expect, test } from "bun:test";
import { buildSnapshot, makeAssetCatalog } from "./model";
import { chainRun, chainSize, questChains, questRequires, questUnlocks, type QuestNode } from "./quests";
import { typeInfo, versionEntry } from "./testing";

function world(quests: Record<string, string[]>, levels: Record<string, number> = {}) {
  return buildSnapshot({
    entry: versionEntry("1"),
    data: new Map([
      ["QuestDefinition", Object.entries(quests).map(([key, needs]) => ({
        m_Name: key,
        requiredLevel: levels[key] ?? 1,
        prerequisites: needs.map((n) => `MonoBehaviour:${n}`),
      }))],
    ]),
    scenes: [],
    typeInfo,
    assets: makeAssetCatalog(null, new Map()),
  });
}
const shape = (nodes: QuestNode[]): unknown[] => nodes.map((n) => (n.next.length ? [n.quest.key, shape(n.next)] : n.quest.key));

describe("quest chains", () => {
  test("requires and unlocks read the same link from both ends", () => {
    const w = world({ a: [], b: ["a"], c: ["a", "missing"] });
    const quest = (key: string) => {
      const found = w.byKey.get(key);
      if (!found) throw new Error(key);
      return found;
    };
    expect(questRequires(w, quest("c")).map((q) => q.key)).toEqual(["a"]);
    expect(questUnlocks(w, quest("a")).map((q) => q.key)).toEqual(["b", "c"]);
  });
  test("quests nest under what they need, lowest level first", () => {
    expect(shape(questChains(world({ a: [], b: ["a"], c: ["a"], d: ["b"], solo: [] }, { b: 5, c: 2 })))).toEqual([["a", ["c", ["b", ["d"]]]], "solo"]);
  });
  test("with several prerequisites it hangs under the deepest and names the rest", () => {
    const [root] = questChains(world({ a: [], b: ["a"], c: ["a", "b"] }));
    const c = root?.next[0]?.next[0];
    expect(c?.quest.key).toBe("c");
    expect(c?.alsoNeeds.map((q) => q.key)).toEqual(["a"]);
  });
  test("a run stops where the chain branches or ends", () => {
    const [root] = questChains(world({ a: [], b: ["a"], c: ["b"], d: ["b"] }));
    expect(root && chainRun(root).map((n) => n.quest.key)).toEqual(["a", "b"]);
  });
  test("a loop still shows every quest once", () => {
    const chains = questChains(world({ a: ["b"], b: ["a"], c: [] }));
    expect(chains.reduce((sum, n) => sum + chainSize(n), 0)).toBe(3);
  });
});
