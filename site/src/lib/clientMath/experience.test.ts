import { describe, expect, test } from "bun:test";
import { killXp, totalXp, xpToNext, type XpCurve } from "./experience";

const curve: XpCurve = { baseXp: 100, maxLevel: 15 };

describe("XP", () => {
  test("XP to the next level follows the client's curve", () => {
    expect([1, 2, 5, 10, 14].map((l) => xpToNext(curve, l))).toEqual([64, 216, 2426, 27671, 94887]);
  });
  test("the cap needs no more XP", () => expect(xpToNext(curve, 15)).toBe(0));
  test("total XP sums the levels before", () => {
    expect([1, 2, 3].map((l) => totalXp(curve, l))).toEqual([0, 64, 280]);
  });
  test("a kill at your own level", () => {
    const own = (level: number) => killXp(curve, level, level, 1);
    expect([1, 3, 5, 8, 10, 12].map(own)).toEqual([6, 32, 64, 116, 149, 182]);
  });
  test("a boss's multiplier, and its level capped at one below the cap", () => {
    expect(killXp(curve, 14, 15, 25)).toBe(5345);
    expect(killXp(curve, 14, 15, 1.35)).toBe(288);
  });
  test("rewards shrink 20% per level beyond two above the enemy, to a 10% floor", () => {
    expect([7, 8, 9, 14].map((player) => killXp(curve, player, 5, 1))).toEqual([64, 51, 38, 6]);
  });
  test("an enemy far above you counts as five levels above", () => {
    expect(killXp(curve, 1, 14, 1)).toBe(killXp(curve, 1, 6, 1));
  });
  test("no XP at the cap, or from things that give none", () => {
    expect([killXp(curve, 15, 15, 1), killXp(curve, 5, 5, 0)]).toEqual([0, 0]);
  });
});
