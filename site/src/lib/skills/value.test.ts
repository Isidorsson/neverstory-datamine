import { describe, expect, test } from "bun:test";
import { DEFAULT_BUILD, type Build } from "./build";
import { availableWeapons, resolveCharacter, weaponHasItems } from "./character";
import { fixture, skill } from "./fixture";
import { nextPoints, planPoints } from "./planner";
import { bestWeapon, effectiveHp, goalScore, improvement, rankCurve, recoveryTime, upgrades, vitals } from "./value";

const W = "MonoBehaviour:CLS_warrior";
const data = fixture({
  SkillDefinition: [
    skill("tough", { requiredClass: W, effect: 7, passive: { hpPercent: 4, hpPer5: 0.4 }, passivePerRank: { hpPercent: 1.5 } }),
    skill("flow", { requiredClass: W, effect: 7, passive: { mpPercent: 10, mpPer5: 0.3 }, passivePerRank: { mpPercent: 3 } }),
    skill("rest", { requiredClass: W, effect: 4, maxRank: 5, cooldown: 1, restHp: 0.05, restHpPerRank: 0.01, restMp: 0.05, restMpPerRank: 0.01 }),
    skill("fire", { requiredClass: W, effect: 5, maxRank: 5, cooldown: 20, fireRestBonus: 0.5, fireRestBonusPerRank: 0.1 }),
    skill("guard", { requiredClass: W, effect: 2, cooldown: 48, statusEffect: "MonoBehaviour:SE_guard" }),
    skill("shield", { requiredClass: W, effect: 2, cooldown: 48, statusEffect: "MonoBehaviour:SE_shield" }),
  ],
  StatusEffectDefinition: [
    { m_Name: "SE_guard", displayName: "Guard", duration: 600, defensePercent: 20, damageTakenPercent: -10 },
    { m_Name: "SE_shield", displayName: "Shield", duration: 600, manaShield: 30 },
  ],
});

/** Level 10, no gear, everything unlearned except what the test names. */
function build(ranks: Record<string, number>, extra: Partial<Build> = {}): Build {
  const none = Object.fromEntries(data.skills.map((s) => [s.id, 0]));
  return { ...DEFAULT_BUILD, classKey: "CLS_warrior", level: 10, gear: "none", ranks: { ...none, ...ranks }, ...extra };
}

function vitalsOf(b: Build) {
  const c = resolveCharacter(data, b);
  if (!c) throw new Error("no character");
  return vitals(data, c);
}

// Level 10: 110 + 14*9 = 236 HP, 60 + 5*9 = 105 MP, 2 + 9 = 11 defense. Enemy level 10 -> K = 60.
describe("vitals", () => {
  test("base pools and passives", () => {
    expect(vitalsOf(build({})).maxHp).toBe(236);
    expect(vitalsOf(build({})).maxMp).toBe(105);
    expect(vitalsOf(build({ tough: 3 })).maxHp).toBeCloseTo(236 * 1.07);
    expect(vitalsOf(build({ flow: 1 })).maxMp).toBeCloseTo(115.5);
  });
  test("buff defense and damage reduction feed effective HP", () => {
    expect(effectiveHp(vitalsOf(build({})), 10)).toBeCloseTo(236 / (60 / 71));
    const guarded = vitalsOf(build({ guard: 1 }, { buffs: ["guard"] }));
    expect(guarded.defense).toBeCloseTo(13.2);
    expect(effectiveHp(guarded, 10)).toBeCloseTo(236 / ((60 / 73.2) * 0.9));
  });
  test("mana shield stretches health until mana runs out", () => {
    const shielded = vitalsOf(build({ shield: 1 }, { buffs: ["shield"] }));
    expect(effectiveHp(shielded, 10)).toBeCloseTo(Math.min(236 / 0.7, 236 + 105) / (60 / 71));
  });
  test("recovery: regen alone, then resting by the fire", () => {
    // Out of combat health regen scales with max mana in the client: 105 * 0.03 per 5 s.
    expect(recoveryTime(vitalsOf(build({})))).toBeCloseTo(236 / ((105 * 0.03) / 5));
    const resting = vitalsOf(build({ rest: 1 }));
    expect(resting.hpPerSecondResting).toBeCloseTo((105 * 0.03 + 236 * 0.05) / 5);
    const warm = vitalsOf(build({ rest: 1, fire: 1 }));
    expect(warm.hpPerSecondResting).toBeCloseTo((105 * 0.03 + 236 * 0.05 * 1.5) / 5);
  });
});

describe("goal scores", () => {
  test("buffs count for their uptime whatever the active ticks say", () => {
    const off = goalScore(data, build({ slash: 1 }), { defense: 0 }, "damage") ?? 0;
    const withCry = goalScore(data, build({ slash: 1, cry: 1 }), { defense: 0 }, "damage") ?? 0;
    const ticked = goalScore(data, build({ slash: 1, cry: 1 }, { buffs: ["cry"] }), { defense: 0 }, "damage") ?? 0;
    expect(withCry).toBeGreaterThan(off);
    expect(ticked).toBeCloseTo(withCry);
  });
  test("recovery improves when the time drops", () => {
    expect(improvement("recovery", 100, 80)).toBe(20);
    expect(improvement("damage", 100, 80)).toBe(-20);
  });
});

describe("upgrades", () => {
  test("next point, average to max and what a skill gives now", () => {
    const rows = upgrades(data, build({ tough: 2 }), { defense: 0 }, "survival");
    const tough = rows.find((r) => r.skill.id === "tough");
    const slash = rows.find((r) => r.skill.id === "slash");
    expect(tough?.next).toBeGreaterThan(0);
    expect(tough?.now).toBeGreaterThan(0);
    expect(tough?.perPointToMax).toBeCloseTo(tough?.next ?? 0);
    expect(slash?.next).toBe(0);
  });
  test("maxed skills have no next point", () => {
    const rows = upgrades(data, { ...build({}), ranks: {} }, { defense: 0 }, "survival");
    expect(rows.every((r) => r.next === null && r.perPointToMax === null)).toBe(true);
  });
  test("the planner follows the goal", () => {
    const plan = planPoints(data, build({}), 5, { defense: 0 }, "recovery");
    expect(plan.steps[0]?.skill.id).toBe("rest");
    const mana = planPoints(data, build({}), 3, { defense: 0 }, "mana");
    expect(mana.ranks.flow).toBe(3);
  });
  test("next points start from the current ranks and skip maxed skills", () => {
    const plan = nextPoints(data, build({ flow: 9 }), 3, { defense: 0 }, "mana");
    expect(plan.steps.map((s) => [s.skill.id, s.rank])).toEqual([["flow", 10]]);
    expect(plan.leftover).toBe(2);
  });
  test("rank curve starts at 0 and grows with rank", () => {
    const tough = data.skills.find((s) => s.id === "tough");
    if (!tough) throw new Error("no tough");
    const curve = rankCurve(data, build({}), { defense: 0 }, "survival", tough);
    expect(curve).toHaveLength(11);
    expect(curve[0]).toBe(0);
    expect(curve[10]).toBeGreaterThan(curve[1] ?? 0);
  });
});

describe("weapons", () => {
  const warriorClass = data.classes.find((c) => c.entity.key === "CLS_warrior");
  if (!warriorClass) throw new Error("no warrior");
  test("weapon types without items are not offered", () => {
    expect(weaponHasItems(data, 1)).toBe(true);
    expect(weaponHasItems(data, 2)).toBe(false);
    expect(availableWeapons(data, { ...warriorClass, weapons: [1, 2] })).toEqual([1]);
    expect(availableWeapons(data, { ...warriorClass, weapons: [2] })).toEqual([2]);
  });
  test("a build asking for an item-less weapon falls back to a real one", () => {
    const character = resolveCharacter(data, { ...build({}), classKey: "CLS_warrior", weapon: 2 });
    expect(character?.weapon).toBe(1);
  });
  test("best weapon is the one with more damage for the build", () => {
    // Slash needs a sword; with it learned the sword wins, with only cleave learned the greatsword wins.
    expect(bestWeapon(data, build({ slash: 10 }), warriorClass, { defense: 0 })).toBe(1);
    expect(bestWeapon(data, build({ cleave: 10 }), warriorClass, { defense: 0 })).toBe(4);
  });
});
