import { describe, expect, test } from "bun:test";
import { DEFAULT_BUILD, type Build } from "./build";
import { availableWeapons, resolveCharacter, weaponHasItems } from "./character";
import { fixture, skill } from "./fixture";
import { NO_ATTRIBUTES } from "./attributes";
import { planLevels, type PlanStep, type SkillStep } from "./planner";
import { buildDamage, effectiveHp, goalScore, improvement, recoveryTime, upgrades, vitals } from "./value";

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

function buildDamageOf(b: Build) {
  const c = resolveCharacter(data, b);
  if (!c) throw new Error("no character");
  return buildDamage(data, c, { defense: 0 });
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
  test("out-of-combat health regen uses the data's regenPer5", () => {
    const c = resolveCharacter(data, build({}));
    if (!c) throw new Error("no character");
    const slow = vitals({ ...data, constants: { ...data.constants, player: { ...data.constants.player, hpRegenPer5: 0.02 } } }, c);
    expect(slow.hpPerSecondResting).toBeCloseTo((105 * 0.02) / 5);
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
  test("buffs count for their uptime, whatever build.buffs holds", () => {
    const off = goalScore(data, build({ slash: 1 }), { defense: 0 }, "damage") ?? 0;
    const withCry = goalScore(data, build({ slash: 1, cry: 1 }), { defense: 0 }, "damage") ?? 0;
    const ticked = goalScore(data, build({ slash: 1, cry: 1 }, { buffs: ["cry"] }), { defense: 0 }, "damage") ?? 0;
    expect(withCry).toBeGreaterThan(off);
    expect(ticked).toBeCloseTo(withCry);
  });
  test("mana limits damage: a long fight runs on regen, a short one on the full pool", () => {
    // Slash costs 10 MP per 5 s = 2 MP/s. 105 MP and 0.315 MP/s of regen pay for it over 30 s, not over 5 min.
    const short = buildDamageOf(build({ slash: 1 }, { fight: 30 }));
    const long = buildDamageOf(build({ slash: 1 }, { fight: 300 }));
    const basicOnly = buildDamageOf(build({}, { fight: 300 }));
    expect(long).toBeLessThan(short);
    expect(long).toBeGreaterThan(basicOnly);
    const slashShare = (0.315 + 105 / 300) / 2;
    expect(long - basicOnly).toBeCloseTo((short - basicOnly) * slashShare);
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
    const maxed = Object.fromEntries(data.skills.map((s) => [s.id, s.maxRank]));
    const rows = upgrades(data, { ...build({}), ranks: maxed }, { defense: 0 }, "survival");
    expect(rows.every((r) => r.next === null && r.perPointToMax === null)).toBe(true);
  });
  test("the planner follows the goal", () => {
    const plan = spend(build({}), { CLS_warrior: 5 }, "recovery");
    expect(skillSteps(plan.steps)[0]?.skill.id).toBe("rest");
    const mana = spend(build({}), { CLS_warrior: 3 }, "mana");
    expect(mana.after.ranks.flow).toBe(3);
  });
  test("next points start from the given ranks and skip maxed skills", () => {
    const plan = spend(build({ flow: 9 }), { CLS_warrior: 3 }, "mana");
    expect(plan.steps[0]).toMatchObject({ skill: { id: "flow" }, rank: 10, goal: "mana" });
    expect(skillSteps(plan.steps.slice(1)).every((s) => s.skill.id !== "flow")).toBe(true);
  });
  test("once the goal has no use for a point, it goes to the skill that helps another goal most", () => {
    const fills = skillSteps(spend(build({ flow: 9 }), { CLS_warrior: 3 }, "mana").steps).slice(1);
    expect(fills).toHaveLength(2);
    expect(fills.every((s) => s.goal !== "mana" && s.gain > 0)).toBe(true);
  });
  test("a tier's points only go to that tier's skills", () => {
    const plan = spend(build({}), { CLS_novice: 5, CLS_warrior: 0 }, "damage");
    expect(skillSteps(plan.steps).every((s) => s.skill.id === "eye")).toBe(true);
    expect(plan.after.ranks.eye).toBe(5);
    expect(plan.left.skills).toEqual({ CLS_novice: 0, CLS_warrior: 0 });
  });
  test("attribute points for mana, which no attribute raises, go to another goal without costing mana", () => {
    const plan = planLevels(data, build({}), { defense: 0 }, "mana", { ranks: build({}).ranks, attributes: NO_ATTRIBUTES }, [{ level: 10, grant: { skills: {}, attributes: 3 } }])[0];
    expect(plan?.steps).toHaveLength(3);
    expect(plan?.steps.every((s) => s.kind === "attribute" && s.goal !== "mana" && s.gain > 0)).toBe(true);
  });
});

/** One level-10 column with the given skill points and no attribute points. */
function spend(b: Build, skills: Record<string, number>, goal: "damage" | "survival" | "mana" | "recovery") {
  const plan = planLevels(data, b, { defense: 0 }, goal, { ranks: b.ranks, attributes: NO_ATTRIBUTES }, [{ level: 10, grant: { skills, attributes: 0 } }])[0];
  if (!plan) throw new Error("no plan");
  return plan;
}

const skillSteps = (steps: PlanStep[]) => steps.filter((s): s is SkillStep => s.kind === "skill");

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
});
