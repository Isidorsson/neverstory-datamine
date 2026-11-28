// The automatic point planner: spend points one at a time where they help a goal most.
import type { Build } from "./build";
import { rankOf, resolveCharacter, skillsFor, weaponAllows } from "./character";
import type { Target } from "./damage";
import type { Skill, SkillData } from "./data";
import { goalScore, improvement, type Goal } from "./value";

export type PlanStep = { skill: Skill; rank: number; gain: number };
export type Plan = { ranks: Record<string, number>; steps: PlanStep[]; leftover: number };

/**
 * Spends points one at a time on whichever skill helps the goal most, starting from nothing learned.
 * Skills that do nothing for the goal get no points; those points are left over.
 */
export function planPoints(data: SkillData, build: Build, points: number, target: Target, goal: Goal = "damage"): Plan {
  const character = resolveCharacter(data, build);
  if (!character) return { ranks: {}, steps: [], leftover: points };
  const unlearned = Object.fromEntries(skillsFor(data, character.lineage).map((s) => [s.id, 0]));
  return spend(data, build, unlearned, points, target, goal);
}

/** The same greedy spend, but from the build's current ranks: "where do my next points go?" */
export function nextPoints(data: SkillData, build: Build, points: number, target: Target, goal: Goal): Plan {
  const character = resolveCharacter(data, build);
  if (!character) return { ranks: build.ranks, steps: [], leftover: points };
  const current = Object.fromEntries(skillsFor(data, character.lineage).map((s) => [s.id, rankOf(build, s)]));
  return spend(data, build, current, points, target, goal);
}

function spend(data: SkillData, build: Build, start: Record<string, number>, points: number, target: Target, goal: Goal): Plan {
  const character = resolveCharacter(data, build);
  if (!character) return { ranks: start, steps: [], leftover: points };
  const candidates = skillsFor(data, character.lineage).filter((s) => build.level >= s.requiredLevel && weaponAllows(s, character.weapon));
  const scoreWith = (r: Record<string, number>) => goalScore(data, { ...build, ranks: r }, target, goal) ?? 0;
  let ranks = start;
  let current = scoreWith(ranks);
  const steps: PlanStep[] = [];
  for (let spent = 0; spent < points; spent++) {
    let best: { skill: Skill; score: number; gain: number } | null = null;
    for (const skill of candidates) {
      const rank = ranks[skill.id] ?? 0;
      if (rank >= skill.maxRank) continue;
      const score = scoreWith({ ...ranks, [skill.id]: rank + 1 });
      const gain = improvement(goal, current, score);
      if (gain > 0 && (!best || gain > best.gain)) best = { skill, score, gain };
    }
    if (!best) return { ranks, steps, leftover: points - spent };
    const rank = (ranks[best.skill.id] ?? 0) + 1;
    ranks = { ...ranks, [best.skill.id]: rank };
    steps.push({ skill: best.skill, rank, gain: best.gain });
    current = best.score;
  }
  return { ranks, steps, leftover: 0 };
}
