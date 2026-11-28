import { describe, expect, test } from "bun:test";
import { DEFAULT_BUILD } from "./build";
import { resolveCharacter, skillsFor } from "./character";
import { fixture } from "./fixture";
import { earnedPoints, pointsLeft, spentPoints, totalPoints } from "./points";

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
