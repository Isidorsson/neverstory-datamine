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
  test("the target's defense comes from its record", () => {
    expect(targetFromRecord({ defense: 20, level: 15, attackDamage: 102 })).toEqual({ defense: 20, level: 15, attackDamage: 102 });
    expect(targetFromRecord(undefined)).toEqual({ defense: 0, level: undefined, attackDamage: undefined });
  });
});
