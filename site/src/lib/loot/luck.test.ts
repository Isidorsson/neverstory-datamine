import { describe, expect, test } from "bun:test";
import {
  assumedDropChance,
  lineLevelScale,
  luckAppliesTo,
  luckLineChance,
  luckLineRange,
  rarityChance,
  RARITIES,
  slotLineScale,
  totalLuck,
} from "./luck";

const SLOT = { gloves: 4, boots: 5, mainHand: 6, offHand: 7, top: 2, ring: 13 };
const WEAPON = { none: 0, sword: 1, staff: 2, bow: 3, greatSword: 4, wand: 5, shield: 6 };

describe("totalLuck", () => {
  test("sums equipped pieces", () => {
    expect(totalLuck([0.05, 0.03, 0.12])).toBeCloseTo(0.2);
  });
  test("caps at 100% like PlayerStats.GearExtras", () => {
    expect(totalLuck([0.6, 0.7])).toBe(1);
  });
  test("no gear is zero, negatives floor at zero", () => {
    expect(totalLuck([])).toBe(0);
    expect(totalLuck([-0.1])).toBe(0);
  });
});

describe("assumedDropChance", () => {
  test("zero luck keeps the base chance", () => {
    expect(assumedDropChance(0.05, 0)).toBe(0.05);
  });
  test("luck scales the chance relatively", () => {
    expect(assumedDropChance(0.05, 0.24)).toBeCloseTo(0.062);
  });
  test("luck past the cap counts as the cap", () => {
    expect(assumedDropChance(0.1, 3)).toBeCloseTo(0.2);
  });
  test("never exceeds 100%", () => {
    expect(assumedDropChance(0.8, 1)).toBe(1);
  });
});

describe("luckAppliesTo", () => {
  test("normal tables take luck on every row", () => {
    expect(luckAppliesTo({ guaranteedGear: false, isGear: true })).toBe(true);
    expect(luckAppliesTo({ guaranteedGear: false, isGear: false })).toBe(true);
  });
  test("guaranteed-gear bosses skip luck on gear rows only", () => {
    expect(luckAppliesTo({ guaranteedGear: true, isGear: true })).toBe(false);
    expect(luckAppliesTo({ guaranteedGear: true, isGear: false })).toBe(true);
  });
});

describe("line scales", () => {
  test("level scale is 0.75 at level 1 and 1 at level 15", () => {
    expect(lineLevelScale(1)).toBe(0.75);
    expect(lineLevelScale(0)).toBe(0.75);
    expect(lineLevelScale(15)).toBe(1);
    expect(lineLevelScale(29)).toBe(1.25);
  });
  test("slot scale follows OfflineLoot.SlotLines and the one-hand cut", () => {
    expect(slotLineScale(SLOT.top, WEAPON.none)).toBe(1);
    expect(slotLineScale(SLOT.gloves, WEAPON.none)).toBe(0.5);
    expect(slotLineScale(SLOT.ring, WEAPON.none)).toBe(0.5);
    expect(slotLineScale(SLOT.offHand, WEAPON.shield)).toBe(0.75);
    expect(slotLineScale(SLOT.mainHand, WEAPON.sword)).toBe(0.75);
    expect(slotLineScale(SLOT.mainHand, WEAPON.wand)).toBe(0.75);
    expect(slotLineScale(SLOT.mainHand, WEAPON.greatSword)).toBe(1);
    expect(slotLineScale(SLOT.mainHand, WEAPON.bow)).toBe(1);
    expect(slotLineScale(SLOT.mainHand, WEAPON.staff)).toBe(1);
  });
});

describe("luckLineRange", () => {
  test("level 15 chest piece rolls the raw range", () => {
    const [min, max] = luckLineRange({ slot: SLOT.top, weaponType: WEAPON.none, requiredLevel: 15 }, "Abyss");
    expect(min).toBeCloseTo(0.09);
    expect(max).toBeCloseTo(0.15);
  });
  test("level 1 boots scale by 0.75 * 0.5", () => {
    const [min, max] = luckLineRange({ slot: SLOT.boots, weaponType: WEAPON.none, requiredLevel: 1 }, "Uncommon");
    expect(min).toBeCloseTo(0.01125);
    expect(max).toBeCloseTo(0.01875);
  });
  test("one-handed sword takes the 75% cut", () => {
    const [, max] = luckLineRange({ slot: SLOT.mainHand, weaponType: WEAPON.sword, requiredLevel: 15 }, "Legendary");
    expect(max).toBeCloseTo(0.09);
  });
});

describe("rarity odds", () => {
  test("rarity chances sum to 1", () => {
    const total = RARITIES.reduce((sum, r) => sum + rarityChance(r), 0);
    expect(total).toBeCloseTo(1);
  });
  test("Common is 40%, Uncommon is 0.6 * 1.5 / 2.95", () => {
    expect(rarityChance("Common")).toBeCloseTo(0.4);
    expect(rarityChance("Uncommon")).toBeCloseTo((0.6 * 1.5) / 2.95);
  });
  test("chance of at least one luck line grows with line count", () => {
    expect(luckLineChance("Uncommon")).toBeCloseTo(0.1);
    expect(luckLineChance("Rare")).toBeCloseTo(0.19);
    expect(luckLineChance("Abyss")).toBeCloseTo(1 - 0.9 ** 4);
  });
});
