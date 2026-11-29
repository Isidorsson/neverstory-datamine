import { describe, expect, test } from "bun:test";
import { DEFAULT_BUILD, type Build } from "./build";
import { resolveCharacter } from "./character";
import { fixture, skill } from "./fixture";
import { buildOrder, ranksAfter, runnersUp, skippedSkills, tierName } from "./order";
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
function build(ranks: Record<string, number> = {}, level = 15): Build {
  const none = Object.fromEntries(data.skills.map((s) => [s.id, 0]));
  return { ...DEFAULT_BUILD, classKey: "CLS_warrior", level, weapon: 1, gear: "none", ranks: { ...none, ...ranks } };
}

const tierOf = (id: string) => (id === "eye" ? "novice" : "warrior");

describe("buildOrder", () => {
  const order = buildOrder(data, build({ slash: 4 }), target, "damage", "scratch");

  test("from scratch spends the points the level gives, each tier on its own skills", () => {
    expect(Object.values(order.startRanks).every((r) => r === 0)).toBe(true);
    expect(Object.keys(order.startRanks).sort()).toEqual(["cleave", "cry", "eye", "idle", "late", "slash", "tough"]);
    expect(order.budget.map((b) => [b.tier.entity.key, b.points])).toEqual([["CLS_novice", 8], ["CLS_warrior", 6]]);
    expect(order.steps.length + order.leftover).toBe(14);
    expect(order.steps.filter((s) => tierOf(s.skill.id) === "warrior").length).toBeLessThanOrEqual(6);
    expect(order.steps.filter((s) => tierOf(s.skill.id) === "novice").length).toBeLessThanOrEqual(8);
  });

  test("totals hold every goal before the first point and after each one", () => {
    expect(order.totals).toHaveLength(order.steps.length + 1);
    expect(order.totals[0]).toEqual(goalScores(data, { ...build(), ranks: order.startRanks }, target));
    const damage = order.totals.map((t) => t.damage);
    expect(damage.every((d, i) => i === 0 || d > (damage[i - 1] ?? 0))).toBe(true);
  });

  test("each step's gain is the change in the goal it was planned for", () => {
    for (const o of [order, buildOrder(data, build({}, 60), target, "damage", "scratch")]) {
      o.steps.forEach((step, i) => {
        expect(step.gain).toBeCloseTo(improvement(step.goal, o.totals[i]?.[step.goal] ?? 0, o.totals[i + 1]?.[step.goal] ?? 0), 6);
      });
    }
  });

  test("points the goal has no use for go to other goals, never at its cost", () => {
    const full = buildOrder(data, build({}, 60), target, "damage", "scratch");
    const fills = full.steps.filter((s) => s.goal !== "damage");
    expect(fills.map((s) => s.skill.id)).toContain("tough");
    expect(fills.every((s) => s.gain > 0)).toBe(true);
    full.steps.forEach((_, i) => expect(full.totals[i + 1]?.damage ?? 0).toBeGreaterThanOrEqual((full.totals[i]?.damage ?? 0) - 1e-9));
    expect(full.steps.some((s) => s.skill.id === "idle")).toBe(false);
  });

  test("each step names the pool its point came from", () => {
    const full = buildOrder(data, build({}, 60), target, "damage", "scratch");
    for (const step of full.steps) expect(step.tier).toBe(tierOf(step.skill.id) === "novice" ? "CLS_novice" : "CLS_warrior");
    const fill = full.steps.find((s) => s.goal !== "damage");
    expect(fill && tierName(full, fill)).toBe("Warrior");
  });

  test("from current ranks continues the build with the points still unspent", () => {
    const next = buildOrder(data, build({ slash: 4, eye: 2 }), target, "damage", "current");
    expect(next.startRanks.slash).toBe(4);
    expect(next.budget.map((b) => b.points)).toEqual([6, 2]);
    expect(next.steps.length).toBeGreaterThan(0);
    for (const id of new Set(next.steps.map((s) => s.skill.id))) {
      expect(next.steps.find((s) => s.skill.id === id)?.rank).toBe((next.startRanks[id] ?? 0) + 1);
    }
  });

  test("ranks beyond what the level gives leave no points to plan", () => {
    const over = buildOrder(data, build({ slash: 10 }), target, "damage", "current");
    expect(over.budget.find((b) => b.tier.entity.key === "CLS_warrior")?.points).toBe(0);
    expect(over.steps.some((s) => tierOf(s.skill.id) === "warrior")).toBe(false);
  });
});

describe("ranksAfter", () => {
  const order = buildOrder(data, build(), target, "survival", "scratch");

  test("replays the order one point at a time", () => {
    expect(ranksAfter(order, 0)).toEqual(order.startRanks);
    for (let k = 1; k <= order.steps.length; k++) {
      const before = ranksAfter(order, k - 1);
      const after = ranksAfter(order, k);
      const step = order.steps[k - 1];
      if (!step) throw new Error("missing step");
      expect(after[step.skill.id]).toBe((before[step.skill.id] ?? 0) + 1);
      expect(Object.keys(after).filter((id) => after[id] !== before[id])).toEqual([step.skill.id]);
    }
  });
});

describe("runnersUp", () => {
  const order = buildOrder(data, build(), target, "damage", "scratch");

  test("lists other skills that also help at that point, best first, never above the pick", () => {
    for (let k = 1; k <= order.steps.length; k++) {
      const picked = order.steps[k - 1];
      const others = runnersUp(data, build(), target, "damage", order, k);
      expect(others.some((r) => r.skill.id === picked?.skill.id)).toBe(false);
      expect(others.every((r) => r.gain > 0 && r.gain <= (picked?.gain ?? 0) + 1e-9)).toBe(true);
      expect(others.map((r) => r.gain)).toEqual([...others.map((r) => r.gain)].sort((a, b) => b - a));
    }
  });

  test("for a point that went to another goal, compares in that goal and never above the pick", () => {
    const full = buildOrder(data, build({}, 60), target, "damage", "scratch");
    const k = full.steps.findIndex((s) => s.goal !== "damage") + 1;
    expect(k).toBeGreaterThan(0);
    const picked = full.steps[k - 1];
    const others = runnersUp(data, build({}, 60), target, "damage", full, k);
    expect(others.every((r) => r.gain > 0 && r.gain <= (picked?.gain ?? 0) + 1e-9)).toBe(true);
  });

  test("never offers a skill whose tier has no points left", () => {
    const lastWarrior = order.steps.findLastIndex((s) => tierOf(s.skill.id) === "warrior") + 1;
    expect(lastWarrior).toBeGreaterThan(0);
    expect(lastWarrior).toBeLessThan(order.steps.length);
    expect(runnersUp(data, build(), target, "damage", order, lastWarrior + 1).every((r) => tierOf(r.skill.id) === "novice")).toBe(true);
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
    expect(reasons.tough).toBe("points");
    expect(reasons.slash).toBeUndefined();
    expect(reasons.bolt).toBeUndefined();
  });

  test("with points to spare, a skill that does not help is called out as such", () => {
    expect(reasonsAt(60).idle).toBe("no-gain");
    expect(reasonsAt(60).tough).toBeUndefined();
  });
});
