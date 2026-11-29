import { describe, expect, test } from "bun:test";
import { bossUniqueCount, bossUniqueShare, isBossUnique, isGuaranteedGear } from "./bossPick";

const grimtusk = { guaranteedGear: 1, bossUniqueChance: 0.3 };
const entries = [{ bossUnique: 0 }, { bossUnique: 1 }, { bossUnique: 1 }, { bossUnique: 1 }, { bossUnique: 1 }];

describe("bossUniqueShare", () => {
  test("a guaranteed-gear boss splits its boss-unique chance evenly over its own items", () => {
    expect(bossUniqueShare(grimtusk, entries)).toBeCloseTo(0.075);
  });
  test("flags read Unity's 0/1 booleans", () => {
    expect(isGuaranteedGear(grimtusk)).toBe(true);
    expect(isGuaranteedGear({ guaranteedGear: 0 })).toBe(false);
    expect(isBossUnique({ bossUnique: 1 })).toBe(true);
    expect(isBossUnique({})).toBe(false);
    expect(bossUniqueCount(entries)).toBe(4);
  });
  test("no share without guaranteed gear or without boss-unique items", () => {
    expect(bossUniqueShare({ ...grimtusk, guaranteedGear: 0 }, entries)).toBeNull();
    expect(bossUniqueShare(grimtusk, [{ bossUnique: 0 }])).toBeNull();
    expect(bossUniqueShare({}, entries)).toBeNull();
  });
});
