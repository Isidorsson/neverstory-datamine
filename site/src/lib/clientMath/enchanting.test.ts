import { describe, expect, test } from "bun:test";
import { averageAttempts, enchantableStats, enchantGain, enchantOdds, enchantRate, MAX_ENCHANT } from "./enchanting";

describe("enchanting", () => {
  test("weapons and shields gain 12% per level, other gear 6%", () => {
    expect([enchantRate("MainHand"), enchantRate("OffHand"), enchantRate("Head")]).toEqual([0.12, 0.12, 0.06]);
  });
  test("a gain is rounded, and at least 1 once enchanted", () => {
    expect([1, 5, 10].map((l) => enchantGain(25, l, 0.12))).toEqual([3, 15, 30]);
    expect([1, 10].map((l) => enchantGain(3, l, 0.06))).toEqual([1, 2]);
  });
  test("no gain at +0 or on a stat the item lacks, and none past the cap", () => {
    expect([enchantGain(25, 0, 0.12), enchantGain(0, 5, 0.12)]).toEqual([0, 0]);
    expect(enchantGain(25, 11, 0.12)).toBe(enchantGain(25, MAX_ENCHANT, 0.12));
  });
  test("only the stats an enchant raises count, so gear with none of them can't be enchanted", () => {
    expect(enchantableStats({ health: 5, critChance: 0.1, defense: 0, spellPower: 2 })).toEqual([["health", 5], ["spellPower", 2]]);
    expect(enchantableStats({ critChance: 0.1 })).toEqual([]);
  });
  test("one set of odds per level, and attempts add up from +0", () => {
    const odds = enchantOdds("0.1.67");
    expect(odds.length).toBe(MAX_ENCHANT);
    expect(averageAttempts(0, odds)).toBe(0);
    expect(averageAttempts(2, odds)).toBeCloseTo(1 / 0.9 + 1 / 0.75);
    expect(averageAttempts(10, odds)).toBeCloseTo(53.61, 2);
  });
  test("snapshots before 0.1.67 keep the old guide's odds", () => {
    expect(enchantOdds("0.1.66")[0]).toBe(0.95);
    expect(averageAttempts(10, enchantOdds("0.1.49"))).toBeCloseTo(42.67, 2);
    expect(enchantOdds("0.1.70")).toEqual(enchantOdds("0.1.67"));
  });
});
