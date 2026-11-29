import { describe, expect, test } from "bun:test";
import { MAX_TARGETS } from "./build";
import { attackLine, compareAttacks, damageByRank, placeOf, standings, valueAt, type CompareSettings } from "./compare";
import { basicAttackRow } from "./damage";
import { resolveCharacter } from "./character";
import type { Skill, SkillData } from "./data";
import { fixture, skill } from "./fixture";
import { rankPower } from "./formulas";
import { skillBuild } from "./skillDamage";

const data = fixture();
const settings: CompareSettings = { level: 20, gear: "none", belt: true, target: null, rankPower: true };
const none = { defense: 0 };
const find = (d: SkillData, id: string): Skill => {
  const found = d.skills.find((s) => s.id === id);
  if (!found) throw new Error(`no skill ${id}`);
  return found;
};

describe("compare attacks", () => {
  test("lists every attack skill, each at max rank unless given a rank", () => {
    const lines = compareAttacks(data, settings, {}, none);
    expect(lines.map((l) => l.skill.id).sort()).toEqual(["cleave", "slash"]);
    expect(lines.every((l) => l.rank === 10)).toBe(true);
    expect(compareAttacks(data, settings, { slash: 3 }, none).find((l) => l.skill.id === "slash")?.rank).toBe(3);
  });
  test("a lower rank deals less, by the tooltip's 8% a rank", () => {
    const slash = find(data, "slash");
    const top = attackLine(data, slash, settings, 10, none);
    const low = attackLine(data, slash, settings, 1, none);
    expect(low?.rows[0]?.perCast).toBeCloseTo((top?.rows[0]?.perCast ?? 0) / rankPower(10));
  });
  test("carries the skill's target cap, class and its weapon's basic attack", () => {
    const line = attackLine(data, find(data, "slash"), settings, 10, none);
    expect(line?.cap).toBe(3);
    expect(line?.className).toBe("Warrior");
    expect(line?.basicPerSecond).toHaveLength(MAX_TARGETS);
    const build = skillBuild(data, find(data, "slash"), { level: 20, rank: 10, gear: "none", belt: true, target: null });
    const character = build && resolveCharacter(data, { ...build, targets: 2 });
    if (!character) throw new Error("no character");
    expect(line?.basicPerSecond[1]).toBeCloseTo(basicAttackRow(character, data.constants, none).perCooldown ?? 0);
  });
  test("marks skills the level does not reach yet", () => {
    const later = fixture({ SkillDefinition: [skill("late", { requiredClass: "MonoBehaviour:CLS_warrior", effect: 1, damage: 10, damagePercent: 100, cooldown: 4, requiredLevel: 40, requiredWeapons: [1] })] });
    const line = attackLine(later, find(later, "late"), settings, 10, none);
    expect(line?.locked).toBe(true);
    expect(attackLine(data, find(data, "slash"), settings, 10, none)?.locked).toBe(false);
  });
});

describe("standings", () => {
  test("ranks by the chosen metric at an enemy count, best first", () => {
    const lines = compareAttacks(data, settings, {}, none);
    for (const enemies of [1, 5]) {
      const values = standings(lines, enemies, "perCast").map((l) => valueAt(l, enemies, "perCast"));
      expect(values).toEqual([...values].sort((a, b) => b - a));
    }
  });
  test("an area skill gains on a single-target one as the crowd grows", () => {
    const lines = compareAttacks(data, settings, {}, none);
    const ratio = (enemies: number) => {
      const slash = lines.find((l) => l.skill.id === "slash");
      const cleave = lines.find((l) => l.skill.id === "cleave");
      if (!slash || !cleave) throw new Error("missing line");
      return valueAt(cleave, enemies, "perCast") / valueAt(slash, enemies, "perCast");
    };
    expect(ratio(5)).toBeCloseTo((ratio(1) * 5) / 3);
  });
  test("gives a skill's place among the others", () => {
    const lines = compareAttacks(data, settings, {}, none);
    const best = standings(lines, 1, "perSecond")[0];
    if (!best) throw new Error("no lines");
    expect(placeOf(lines, best.skill.id, 1, "perSecond")).toEqual({ place: 1, of: 2 });
  });
});

describe("damage by rank", () => {
  test("one row of 1 to 8 enemies per rank, computed at that rank", () => {
    const grid = damageByRank(data, find(data, "slash"), settings, none);
    expect(grid).toHaveLength(10);
    expect(grid[0]?.rank).toBe(1);
    expect(grid[9]?.rows).toHaveLength(MAX_TARGETS);
    expect(grid[9]?.rows[0]?.perCast).toBeCloseTo((grid[0]?.rows[0]?.perCast ?? 0) * rankPower(10));
  });
  test("without the tooltip's rank power, damage only moves where cooldown does", () => {
    const quick = fixture({ SkillDefinition: [skill("quick", { requiredClass: "MonoBehaviour:CLS_warrior", effect: 1, damage: 10, damagePercent: 100, cooldown: 10, cooldownPerRank: 0.05, minCooldownFraction: 0.5, requiredWeapons: [1] })] });
    const flat = { ...settings, rankPower: false };
    const grid = damageByRank(quick, find(quick, "quick"), flat, none);
    expect(grid[9]?.rows[0]?.perCast).toBeCloseTo(grid[0]?.rows[0]?.perCast ?? 0);
    expect(grid[9]?.rows[0]?.perSecond ?? 0).toBeGreaterThan(grid[0]?.rows[0]?.perSecond ?? 0);
  });
});
