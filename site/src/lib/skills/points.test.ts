import { describe, expect, test } from "bun:test";
import { DEFAULT_BUILD } from "./build";
import { resolveCharacter, skillsFor } from "./character";
import { fixture } from "./fixture";
import { attributePointsAt, earnedPoints, pointsLeft, spentPoints, tierAt, tierRanges, totalPoints } from "./points";

const data = fixture();

function characterAt(level: number) {
  const character = resolveCharacter(data, { ...DEFAULT_BUILD, classKey: "CLS_warrior", level });
  if (!character) throw new Error("no character");
  return character;
}

describe("earnedPoints", () => {
  test("levels 2 to 9 go to the root tier, level 10 on to the first job", () => {
    expect(earnedPoints(characterAt(1))).toEqual({ CLS_novice: 0, CLS_warrior: 0 });
    expect(earnedPoints(characterAt(5))).toEqual({ CLS_novice: 4, CLS_warrior: 0 });
    expect(earnedPoints(characterAt(10))).toEqual({ CLS_novice: 8, CLS_warrior: 1 });
    expect(earnedPoints(characterAt(15))).toEqual({ CLS_novice: 8, CLS_warrior: 6 });
  });
});

describe("tierAt and tierRanges", () => {
  const { lineage } = characterAt(15);
  test("a level belongs to the deepest tier it reaches", () => {
    expect(tierAt(lineage, 2)?.entity.key).toBe("CLS_novice");
    expect(tierAt(lineage, 9)?.entity.key).toBe("CLS_novice");
    expect(tierAt(lineage, 10)?.entity.key).toBe("CLS_warrior");
  });
  test("each tier's levels, from the class's required level, up to the given level", () => {
    const ranges = tierRanges(lineage, 15).map((r) => [r.tier.entity.key, r.from, r.to, r.points]);
    expect(ranges).toEqual([["CLS_novice", 2, 9, 8], ["CLS_warrior", 10, 15, 6]]);
    expect(tierRanges(lineage, 6).map((r) => r.points)).toEqual([5, 0]);
  });
});

describe("attributePointsAt", () => {
  test("3 per level from level 2", () => {
    expect(attributePointsAt(1)).toBe(0);
    expect(attributePointsAt(2)).toBe(3);
    expect(attributePointsAt(15)).toBe(42);
  });
});

describe("spentPoints and pointsLeft", () => {
  test("ranks count against the tier of the class that teaches the skill", () => {
    const character = characterAt(15);
    const skills = skillsFor(data, character.lineage);
    const spent = spentPoints(character, skills, { slash: 4, cry: 1, eye: 3 });
    expect(spent).toEqual({ CLS_novice: 3, CLS_warrior: 5 });
    expect(pointsLeft(earnedPoints(character), spent)).toEqual({ CLS_novice: 5, CLS_warrior: 1 });
  });
  test("overspending leaves zero, not a negative count", () => {
    expect(pointsLeft({ a: 2, b: 5 }, { a: 9 })).toEqual({ a: 0, b: 5 });
    expect(totalPoints({ a: 2, b: 5 })).toBe(7);
  });
});
