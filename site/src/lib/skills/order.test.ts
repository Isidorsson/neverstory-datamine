import { describe, expect, test } from "bun:test";
import { DEFAULT_BUILD, type Build } from "./build";
import { resolveCharacter } from "./character";
import { fixture, skill } from "./fixture";
import { buildOrder, ranksAfter, runnersUp, skippedSkills } from "./order";
import { goalScores } from "./value";

const W = "MonoBehaviour:CLS_warrior";
const data = fixture({
  ClassDefinition: [{ m_Name: "CLS_mage", id: "mage", displayName: "Mage", parent: "MonoBehaviour:CLS_novice", weapons: [5] }],
  SkillDefinition: [
    skill("bolt", { requiredClass: "MonoBehaviour:CLS_mage", effect: 1, damage: 50, cooldown: 3 }),
    skill("tough", { requiredClass: W, effect: 7, passive: { hpPercent: 4 }, passivePerRank: { hpPercent: 1.5 } }),
    skill("late", { requiredClass: W, effect: 7, requiredLevel: 30, passive: { crit: 5 }, passivePerRank: { crit: 1 } }),
  ],
});
const target = { defense: 0 };

/** Level 10, sword, no gear, everything unlearned except what the test names. */
function build(ranks: Record<string, number> = {}): Build {
  const none = Object.fromEntries(data.skills.map((s) => [s.id, 0]));
  return { ...DEFAULT_BUILD, classKey: "CLS_warrior", level: 10, weapon: 1, gear: "none", ranks: { ...none, ...ranks } };
}

describe("buildOrder", () => {
  const order = buildOrder(data, build({ slash: 4 }), target, "damage", 8, "scratch");

  test("from scratch starts with nothing learned and spends one point per step", () => {
    expect(Object.values(order.startRanks).every((r) => r === 0)).toBe(true);
    expect(Object.keys(order.startRanks).sort()).toEqual(["cleave", "cry", "eye", "late", "slash", "tough"]);
    expect(order.steps.length + order.leftover).toBe(8);
    expect(order.steps[0]?.rank).toBe(1);
  });

  test("totals hold every goal before the first point and after each one", () => {
    expect(order.totals).toHaveLength(order.steps.length + 1);
    expect(order.totals[0]).toEqual(goalScores(data, { ...build(), ranks: order.startRanks }, target));
    const damage = order.totals.map((t) => t.damage);
    expect(damage.every((d, i) => i === 0 || d > (damage[i - 1] ?? 0))).toBe(true);
  });

  test("each step's gain is the change in the goal it was planned for", () => {
    order.steps.forEach((step, i) => {
      expect(step.gain).toBeCloseTo((order.totals[i + 1]?.damage ?? 0) - (order.totals[i]?.damage ?? 0), 6);
    });
  });

  test("from current ranks continues the build", () => {
    const next = buildOrder(data, build({ slash: 4 }), target, "damage", 3, "current");
    expect(next.startRanks.slash).toBe(4);
    expect(next.steps.length).toBeGreaterThan(0);
    for (const id of new Set(next.steps.map((s) => s.skill.id))) {
      expect(next.steps.find((s) => s.skill.id === id)?.rank).toBe((next.startRanks[id] ?? 0) + 1);
    }
  });
});

describe("ranksAfter", () => {
  const order = buildOrder(data, build(), target, "survival", 5, "scratch");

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
  const order = buildOrder(data, build(), target, "damage", 6, "scratch");

  test("lists other skills that also help at that point, best first, never above the pick", () => {
    for (let k = 1; k <= order.steps.length; k++) {
      const picked = order.steps[k - 1];
      const others = runnersUp(data, build(), target, "damage", order, k);
      expect(others.some((r) => r.skill.id === picked?.skill.id)).toBe(false);
      expect(others.every((r) => r.gain > 0 && r.gain <= (picked?.gain ?? 0) + 1e-9)).toBe(true);
      expect(others.map((r) => r.gain)).toEqual([...others.map((r) => r.gain)].sort((a, b) => b - a));
    }
  });
});

describe("skippedSkills", () => {
  test("says why a skill is not in the order", () => {
    const character = resolveCharacter(data, build());
    if (!character) throw new Error("no character");
    const order = buildOrder(data, build(), target, "damage", 40, "scratch");
    const reasons = Object.fromEntries(skippedSkills(data, character, order).map((s) => [s.skill.id, s.reason]));
    expect(reasons.late).toBe("level");
    expect(reasons.cleave).toBe("weapon");
    expect(reasons.tough).toBe("no-gain");
    expect(reasons.slash).toBeUndefined();
    expect(reasons.bolt).toBeUndefined();
  });
});
