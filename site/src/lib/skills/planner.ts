// The automatic point planner: spend points one at a time where they help a goal most, each tier from its own pool.
import type { Build } from "./build";
import { rankOf, resolveCharacter, skillsFor, weaponAllows } from "./character";
import type { Target } from "./damage";
import type { Skill, SkillData } from "./data";
import { skillTier, totalPoints, type Budget } from "./points";
import { goalScore, improvement, type Goal } from "./value";

export type PlanStep = { skill: Skill; rank: number; gain: number };
export type Plan = {
  ranks: Record<string, number>;
  steps: PlanStep[];
  /** Points no skill could use, per tier. */
  left: Budget;
  leftover: number;
};

/**
 * Spends the budget one point at a time on whichever skill helps the goal most, starting from nothing learned.
 * A point only goes to a skill of its own tier. Skills that do nothing for the goal get no points.
 */
export function planPoints(data: SkillData, build: Build, budget: Budget, target: Target, goal: Goal = "damage"): Plan {
  const character = resolveCharacter(data, build);
  if (!character) return { ranks: {}, steps: [], left: budget, leftover: totalPoints(budget) };
  const unlearned = Object.fromEntries(skillsFor(data, character.lineage).map((s) => [s.id, 0]));
  return spend(data, build, unlearned, budget, target, goal);
}

/** The same greedy spend, but from the build's current ranks: "where do my next points go?" */
export function nextPoints(data: SkillData, build: Build, budget: Budget, target: Target, goal: Goal): Plan {
  const character = resolveCharacter(data, build);
  if (!character) return { ranks: build.ranks, steps: [], left: budget, leftover: totalPoints(budget) };
  const current = Object.fromEntries(skillsFor(data, character.lineage).map((s) => [s.id, rankOf(build, s)]));
  return spend(data, build, current, budget, target, goal);
}

function spend(data: SkillData, build: Build, start: Record<string, number>, budget: Budget, target: Target, goal: Goal): Plan {
  const character = resolveCharacter(data, build);
  if (!character) return { ranks: start, steps: [], left: budget, leftover: totalPoints(budget) };
  const candidates = skillsFor(data, character.lineage)
    .filter((s) => build.level >= s.requiredLevel && weaponAllows(s, character.weapon))
    .map((skill) => ({ skill, tier: skillTier(character, skill) }));
  const scoreWith = (r: Record<string, number>) => goalScore(data, { ...build, ranks: r }, target, goal) ?? 0;
  const left = { ...budget };
  let ranks = start;
  let current = scoreWith(ranks);
  const steps: PlanStep[] = [];
  for (;;) {
    let best: { skill: Skill; tier: string; score: number; gain: number } | null = null;
    for (const { skill, tier } of candidates) {
      const rank = ranks[skill.id] ?? 0;
      if (rank >= skill.maxRank || (left[tier] ?? 0) <= 0) continue;
      const score = scoreWith({ ...ranks, [skill.id]: rank + 1 });
      const gain = improvement(goal, current, score);
      if (gain > 0 && (!best || gain > best.gain)) best = { skill, tier, score, gain };
    }
    if (!best) return { ranks, steps, left, leftover: totalPoints(left) };
    const rank = (ranks[best.skill.id] ?? 0) + 1;
    ranks = { ...ranks, [best.skill.id]: rank };
    left[best.tier] = (left[best.tier] ?? 0) - 1;
    steps.push({ skill: best.skill, rank, gain: best.gain });
    current = best.score;
  }
}
