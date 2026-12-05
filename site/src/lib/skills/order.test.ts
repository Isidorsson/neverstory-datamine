import { describe, expect, test } from "bun:test";
import { NO_ATTRIBUTES, type Attributes } from "./attributes";
import { DEFAULT_BUILD, type Build } from "./build";
import { resolveCharacter } from "./character";
import { fixture, skill } from "./fixture";
import { buildOrder, orderSteps, runnersUp, skippedSkills, stateAt, tierName } from "./order";
import { planLevels, type PlanStep, type SkillStep } from "./planner";
import { goalScores, improvement } from "./value";

const W = "MonoBehaviour:CLS_warrior";
const data = fixture({
  ClassDefinition: [{ m_Name: "CLS_mage", id: "mage", displayName: "Mage", parent: "MonoBehaviour:CLS_novice", requiredLevel: 10, weapons: [5] }],
  SkillDefinition: [
    skill("bolt", { requiredClass: "MonoBehaviour:CLS_mage", effect: 1, damage: 50, cooldown: 3 }),
    skill("tough", { requiredClass: W, effect: 7, passive: { hpPercent: 4 }, passivePerRank: { hpPercent: 1.5 } }),
    skill("late", { requiredClass: W, effect: 7, requiredLevel: 30, passive: { crit: 5 }, passivePerRank: { crit: 1 } }),
    skill("idle", { requiredClass: W, effect: 7 }),
  ],
});
const target = { defense: 0 };

/** Sword, no gear, everything unlearned except what the test names. Level 15: 8 novice and 6 warrior points. */
function build(ranks: Record<string, number> = {}, level = 15, attributes: Attributes = NO_ATTRIBUTES): Build {
  const none = Object.fromEntries(data.skills.map((s) => [s.id, 0]));
  return { ...DEFAULT_BUILD, classKey: "CLS_warrior", level, weapon: 1, gear: "none", ranks: { ...none, ...ranks }, attributes };
}

const tierOf = (id: string) => (id === "eye" ? "CLS_novice" : "CLS_warrior");
const isSkill = (s: PlanStep): s is SkillStep => s.kind === "skill";
const skillSteps = (steps: PlanStep[]) => steps.filter(isSkill);

describe("buildOrder from scratch", () => {
  const order = buildOrder(data, build({ slash: 4 }), target, "damage", "scratch");
  const steps = orderSteps(order);

  test("walks every level that gives points, from level 2 up to the build's level", () => {
    expect(order.startLevel).toBe(1);
    expect(order.columns.map((c) => c.level)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]);
    expect(Object.values(order.start.ranks).every((r) => r === 0)).toBe(true);
    expect(order.budget.map((b) => [b.tier.entity.key, b.points])).toEqual([["CLS_novice", 8], ["CLS_warrior", 6]]);
    expect(order.attributePoints).toBe(42);
  });

  test("a level's skill point goes to the tier you are in at that level, on a skill that level unlocks", () => {
    for (const column of order.columns) {
      for (const step of skillSteps(column.steps)) {
        expect(step.level).toBe(column.level);
        expect(step.skill.requiredLevel).toBeLessThanOrEqual(column.level);
        if (tierOf(step.skill.id) === "CLS_warrior") expect(column.level).toBeGreaterThanOrEqual(10);
      }
    }
    expect(skillSteps(steps).filter((s) => s.tier === "CLS_warrior").length).toBeLessThanOrEqual(6);
  });

  test("never spends more points than the levels so far gave", () => {
    let skillPoints = 0;
    let attributePoints = 0;
    for (const column of order.columns) {
      skillPoints += skillSteps(column.steps).length;
      attributePoints += column.steps.filter((s) => s.kind === "attribute").length;
      expect(skillPoints).toBeLessThanOrEqual(column.level - 1);
      expect(attributePoints).toBeLessThanOrEqual(3 * (column.level - 1));
    }
  });

  test("attribute points go where they help the goal: strength for a sword build's damage", () => {
    const attributes = order.columns[0]?.steps.filter((s) => s.kind === "attribute") ?? [];
    expect(attributes).toHaveLength(3);
    expect(attributes.every((s) => s.kind === "attribute" && s.attribute === "str" && s.goal === "damage")).toBe(true);
    expect(stateAt(order, order.columns.length).attributes.str).toBe(42);
  });

  test("totals hold every goal at the start and after each level", () => {
    expect(order.totals).toHaveLength(order.columns.length + 1);
    expect(order.totals[0]).toEqual(goalScores(data, { ...build({}, 1), ranks: order.start.ranks, attributes: order.start.attributes }, target));
    const last = order.columns.length;
    expect(order.totals[last]).toEqual(goalScores(data, { ...build({}, 15), ...stateAt(order, last) }, target));
  });

  test("each step's gain is positive and measured at its level", () => {
    expect(steps.length).toBeGreaterThan(0);
    expect(steps.every((s) => s.gain > 0)).toBe(true);
    const first = order.columns[0]?.steps[0];
    if (!first) throw new Error("no step");
    const before = goalScores(data, { ...build({}, 2), ...order.start }, target);
    const after = goalScores(data, { ...build({}, 2), ...stateAt(order, 0), ...afterFirst(first) }, target);
    expect(first.gain).toBeCloseTo(improvement(first.goal, before[first.goal], after[first.goal]), 6);
  });

  test("each skill step names the pool its point came from", () => {
    for (const step of skillSteps(steps)) expect(step.tier).toBe(tierOf(step.skill.id));
    expect(tierName(order, "CLS_warrior")).toBe("Warrior");
  });
});

function afterFirst(step: PlanStep) {
  const none = Object.fromEntries(data.skills.map((s) => [s.id, 0]));
  return step.kind === "skill"
    ? { ranks: { ...none, [step.skill.id]: step.rank }, attributes: NO_ATTRIBUTES }
    : { ranks: none, attributes: { ...NO_ATTRIBUTES, [step.attribute]: step.total } };
}

describe("buildOrder from current ranks", () => {
  test("spends what is unspent at your level now, then plans every level up to the cap", () => {
    const next = buildOrder(data, build({ slash: 2, eye: 8 }, 12, { ...NO_ATTRIBUTES, str: 20 }), target, "damage", "current");
    expect(next.startLevel).toBe(12);
    expect(next.start.ranks.slash).toBe(2);
    expect(next.start.attributes.str).toBe(20);
    expect(next.columns[0]?.level).toBe(12);
    expect(next.columns[0]?.grant).toEqual({ skills: { CLS_novice: 0, CLS_warrior: 1 }, attributes: 13 });
    expect(next.columns.at(-1)?.level).toBe(data.maxLevel);
    expect(next.columns.map((c) => c.level)).toEqual(Array.from({ length: data.maxLevel - 11 }, (_, i) => 12 + i));
  });

  test("with nothing unspent, the order starts at the next level", () => {
    const over = buildOrder(data, build({ slash: 10, eye: 8 }, 12, { ...NO_ATTRIBUTES, vit: 99 }), target, "damage", "current");
    expect(over.columns[0]?.level).toBe(13);
  });

  test("at the cap with nothing unspent there is nothing to plan", () => {
    const capped = buildOrder(data, build({ slash: 10, eye: 8, cry: 10, tough: 10, idle: 10, late: 1 }, data.maxLevel, { ...NO_ATTRIBUTES, str: 999 }), target, "damage", "current");
    expect(capped.columns).toEqual([]);
  });
});

describe("planLevels", () => {
  test("a point nothing can use yet carries over to the level that unlocks a skill for it", () => {
    const b = build({ slash: 10, cry: 10, tough: 10 }, 30);
    const grant = { skills: { CLS_warrior: 1 }, attributes: 0 };
    const [early, late] = planLevels(data, b, target, "damage", { ranks: b.ranks, attributes: NO_ATTRIBUTES }, [{ level: 29, grant }, { level: 30, grant }]);
    expect(early?.steps).toEqual([]);
    expect(early?.left.skills.CLS_warrior).toBe(1);
    expect(late?.steps.map((s) => (s.kind === "skill" ? [s.skill.id, s.rank] : null))).toEqual([["late", 1], ["late", 2]]);
    expect(late?.left.skills.CLS_warrior).toBe(0);
  });
});

describe("stateAt", () => {
  const order = buildOrder(data, build(), target, "survival", "scratch");

  test("replays the order one level at a time", () => {
    expect(stateAt(order, 0)).toEqual(order.start);
    order.columns.forEach((column, c) => {
      const before = stateAt(order, c);
      const after = stateAt(order, c + 1);
      const ranks = skillSteps(column.steps).length;
      const changed = Object.keys(after.ranks).reduce((sum, id) => sum + (after.ranks[id] ?? 0) - (before.ranks[id] ?? 0), 0);
      expect(changed).toBe(ranks);
      expect(after).toEqual(column.after);
    });
  });
});

describe("runnersUp", () => {
  const order = buildOrder(data, build(), target, "damage", "scratch");

  test("lists other skills that also help at that level's skill point, best first, never above the pick", () => {
    order.columns.forEach((column, c) => {
      const picked = skillSteps(column.steps)[0];
      const others = runnersUp(data, build(), target, "damage", order, c);
      if (!picked) return expect(others).toEqual([]);
      expect(others.some((r) => r.skill.id === picked.skill.id)).toBe(false);
      expect(others.every((r) => r.gain > 0 && r.gain <= picked.gain + 1e-9 && r.skill.requiredLevel <= column.level)).toBe(true);
      expect(others.map((r) => r.gain)).toEqual([...others.map((r) => r.gain)].sort((a, b) => b - a));
    });
  });

  test("never offers a skill of a tier with no points at that level", () => {
    const novice = order.columns.findIndex((c) => c.level === 5);
    expect(runnersUp(data, build(), target, "damage", order, novice).every((r) => tierOf(r.skill.id) === "CLS_novice")).toBe(true);
  });
});

describe("skippedSkills", () => {
  const reasonsAt = (level: number) => {
    const b = build({}, level);
    const character = resolveCharacter(data, b);
    if (!character) throw new Error("no character");
    const order = buildOrder(data, b, target, "damage", "scratch");
    return Object.fromEntries(skippedSkills(data, character, order).map((s) => [s.skill.id, s.reason]));
  };

  test("says why a skill is not in the order", () => {
    const reasons = reasonsAt(15);
    expect(reasons.late).toBe("level");
    expect(reasons.cleave).toBe("weapon");
    expect(reasons.slash).toBeUndefined();
    expect(reasons.bolt).toBeUndefined();
  });

  test("with points to spare, a skill that does not help is called out as such", () => {
    const b = build({}, 15);
    const character = resolveCharacter(data, b);
    if (!character) throw new Error("no character");
    const order = buildOrder(data, b, target, "damage", "scratch");
    const spare = { ...order, left: { skills: { CLS_warrior: 5 }, attributes: 0 } };
    const reasons = Object.fromEntries(skippedSkills(data, character, spare).map((s) => [s.skill.id, s.reason]));
    expect(reasons.idle).toBe("no-gain");
  });
});
