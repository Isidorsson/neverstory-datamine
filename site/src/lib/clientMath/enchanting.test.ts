import { describe, expect, test } from "bun:test";
import { averageAttempts, ENCHANT_ODDS, enchantableStats, enchantGain, enchantRate, MAX_ENCHANT } from "./enchanting";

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
    expect(ENCHANT_ODDS.length).toBe(MAX_ENCHANT);
    expect(averageAttempts(0)).toBe(0);
    expect(averageAttempts(2)).toBeCloseTo(1 / 0.95 + 1 / 0.85);
    expect(averageAttempts(10)).toBeCloseTo(42.67, 2);
  });
});
