import { describe, expect, test } from "bun:test";
import { enemyNamed, levelRange, markerMonsters, monsterSpan, parseMapMonster } from "./mapMonsters";
import { toEntity } from "./model";

describe("world map monsters", () => {
  test("reads the map's monster rows", () => {
    expect(parseMapMonster({ name: "Goblin", minLevel: 5, maxLevel: 5, count: 5, boss: 0 })).toEqual({ name: "Goblin", minLevel: 5, maxLevel: 5, count: 5, boss: false });
    expect(parseMapMonster({ name: "Grimtusk", minLevel: 15, maxLevel: 15, count: 1, boss: 1 })?.boss).toBe(true);
    expect(parseMapMonster({ count: 3 })).toBeNull();
    expect(parseMapMonster("MonoBehaviour:EN_goblin")).toBeNull();
  });
  test("matches a row to its enemy by display name", () => {
    const enemies = [toEntity("EnemyDefinition", { m_Name: "EN_cloud_stag", displayName: "Nimbus Stag" }), toEntity("EnemyDefinition", { m_Name: "EN_goblin", displayName: "Goblin" })];
    expect(enemyNamed(enemies, "Nimbus Stag")?.key).toBe("EN_cloud_stag");
    expect(enemyNamed(enemies, "Ghost")).toBeUndefined();
  });
  test("a marker's monsters give its level range", () => {
    const monsters = markerMonsters({ monsters: [{ name: "Bat", minLevel: 12, maxLevel: 13 }, { name: "Rat", minLevel: 4, maxLevel: 4 }, null] });
    expect(monsters.map((m) => m.name)).toEqual(["Bat", "Rat"]);
    expect(monsterSpan(monsters)).toEqual({ min: 4, max: 13 });
    expect(monsterSpan(markerMonsters({}))).toBeNull();
  });
  test("level range reads as one level or a span", () => {
    expect(levelRange({ minLevel: 5, maxLevel: 5 })).toBe("Lv 5");
    expect(levelRange({ minLevel: 3, maxLevel: 6 })).toBe("Lv 3–6");
  });
});
