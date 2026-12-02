import { describe, expect, test } from "bun:test";
import { targetFromRecord } from "./damage";
import type { Skill } from "./data";
import { fixture, skill } from "./fixture";
import { damageByEnemies, skillBuild } from "./skillDamage";

const data = fixture();
const find = (id: string): Skill => {
  const found = data.skills.find((s) => s.id === id);
  if (!found) throw new Error(`no skill ${id}`);
  return found;
};
const options = { level: 10, rank: 1, gear: "none", belt: true, target: null } as const;

describe("skill build", () => {
  test("uses the skill's class and a weapon it allows", () => {
    expect(skillBuild(data, find("slash"), options)).toMatchObject({ classKey: "CLS_warrior", weapon: 1, level: 10, ranks: { slash: 1 }, gear: "none" });
    expect(skillBuild(data, find("cleave"), options)?.weapon).toBe(4);
  });
  test("a skill of the root class goes to a class that descends from it", () => {
    expect(skillBuild(data, find("eye"), options)?.classKey).toBe("CLS_warrior");
  });
});

describe("damage by enemies", () => {
  test("per cast grows with each enemy up to the skill's own cap", () => {
    const build = skillBuild(data, find("slash"), options);
    if (!build) throw new Error("no build");
    const table = damageByEnemies(data, build, find("slash"), { defense: 0 });
    expect(table.cap).toBe(3);
    expect(table.rows.map((r) => r.enemies)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    const one = table.rows[0]?.perCast ?? 0;
    expect(one).toBeCloseTo(table.single.perHit);
    expect(table.rows[2]?.perCast).toBeCloseTo(one * 3);
    expect(table.rows[7]?.perCast).toBeCloseTo(one * 3);
    expect(table.rows[2]?.perSecond).toBeCloseTo((one * 3) / 5);
  });
  test("an uncapped strike stops at 5 in side-view rooms and keeps growing elsewhere", () => {
    const spinData = fixture({ SkillDefinition: [skill("spin", { requiredClass: "MonoBehaviour:CLS_warrior", effect: 1, damage: 30, damagePercent: 100, cooldown: 8 })] });
    const spin = spinData.skills.find((s) => s.id === "spin");
    const side = spin && skillBuild(spinData, spin, options);
    const free = spin && skillBuild(spinData, spin, { ...options, belt: false });
    if (!spin || !side || !free) throw new Error("no build");
    const sideTable = damageByEnemies(spinData, side, spin, { defense: 0 });
    expect(sideTable.cap).toBe(5);
    expect(sideTable.rows[7]?.perCast).toBeCloseTo((sideTable.rows[0]?.perCast ?? 0) * 5);
    const freeTable = damageByEnemies(spinData, free, spin, { defense: 0 });
    expect(freeTable.cap).toBe(Number.POSITIVE_INFINITY);
    expect(freeTable.rows[0]?.perCast).toBeGreaterThan(0);
    expect(freeTable.rows[7]?.perCast).toBeCloseTo((freeTable.rows[0]?.perCast ?? 0) * 8);
  });
  test("a skill that splashes like the wand bolt adds its rounded share per enemy, in side-view rooms only", () => {
    const clawSkill = (fields: Record<string, unknown>) =>
      skill("claw", { requiredClass: "MonoBehaviour:CLS_warrior", effect: 6, damage: 30, damagePercent: 60, hits: 2, cooldown: 5, requiredWeapons: [1], splashesLikeBolt: 1, ...fields });
    const tableOf = (fields: Record<string, unknown>, belt: boolean) => {
      const clawData = fixture({ SkillDefinition: [clawSkill(fields)] });
      const claw = clawData.skills.find((s) => s.id === "claw");
      const build = claw && skillBuild(clawData, claw, { ...options, rank: 3, belt });
      if (!claw || !build) throw new Error("no build");
      const table = damageByEnemies(clawData, build, claw, { defense: 0 });
      const one = table.rows[0]?.perCast ?? 0;
      return { cap: table.cap, ratios: table.rows.map((r) => r.perCast / one) };
    };
    // Sword 12 at 60% is a hit of 7; SplashNear deals RoundToInt(7 * 0.5) = 4 to each splashed enemy.
    const side = tableOf({ splashTargets: 1 }, true);
    expect(side.cap).toBe(2);
    expect(side.ratios[1]).toBeCloseTo(11 / 7);
    expect(side.ratios[7]).toBeCloseTo(11 / 7);
    // 0 splash targets falls back to beltWandSplashTargets (2).
    const fallback = tableOf({ splashTargets: 0 }, true);
    expect(fallback.cap).toBe(3);
    expect(fallback.ratios[7]).toBeCloseTo(15 / 7);
    const free = tableOf({ splashTargets: 2 }, false);
    expect(free.cap).toBe(1);
    expect(free.ratios[7]).toBeCloseTo(1);
  });
  test("the target's defense comes from its record", () => {
    expect(targetFromRecord({ defense: 20, level: 15, attackDamage: 102 })).toEqual({ defense: 20, level: 15, attackDamage: 102 });
    expect(targetFromRecord(undefined)).toEqual({ defense: 0, level: undefined, attackDamage: undefined });
  });
});
