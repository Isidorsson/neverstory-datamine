import { describe, expect, test } from "bun:test";
import { inSideView, type EnemyStats } from "./enemyScaling";

const enemy = (level: number, health: number, damage: number, extra: Partial<EnemyStats> = {}): EnemyStats => ({ level, rank: 0, health, damage, prop: false, ...extra });

describe("side-view enemy stats", () => {
  test.each([
    ["red snail", enemy(1, 90, 12), { health: 49, damage: 14 }],
    ["goblin", enemy(5, 330, 31), { health: 114, damage: 37 }],
    ["skeleton miner", enemy(10, 640, 53), { health: 307, damage: 69 }],
    ["blue ogre", enemy(15, 1235, 102), { health: 503, damage: 140 }],
    ["boss", enemy(15, 11385, 151, { rank: 2 }), { health: 4099, damage: 180 }],
  ])("%s", (_, stats, expected) => expect(inSideView(stats)).toEqual(expected));

  test("a prop keeps its health, and something that does not attack stays at 0", () => {
    expect(inSideView(enemy(1, 999, 0, { prop: true }))).toEqual({ health: 999, damage: 0 });
  });
  test("past the last listed level the last share holds", () => {
    expect(inSideView(enemy(20, 1000, 100))).toEqual(inSideView(enemy(15, 1000, 100)));
  });
});
