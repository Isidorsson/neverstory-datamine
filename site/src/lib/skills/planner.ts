// The automatic point planner: spend points one at a time where they help a goal most, each tier from its own pool.
// Points the goal has no use for go to whatever helps another goal most, so none are left over while a skill can use them.
import type { Build } from "./build";
import { rankOf, resolveCharacter, skillsFor, weaponAllows } from "./character";
import type { Target } from "./damage";
import type { Skill, SkillData } from "./data";
import { skillTier, totalPoints, type Budget } from "./points";
import { GOALS, goalScore, improvement, type Goal } from "./value";

/**
 * tier is the class key of the pool the point came from. gain is in the units of goal: the planned goal, or another
 * one once no skill of that tier helps the planned goal.
 */
export type PlanStep = { skill: Skill; rank: number; tier: string; goal: Goal; gain: number };
export type Plan = {
  ranks: Record<string, number>;
  steps: PlanStep[];
  /** Points no skill could use, per tier. */
  left: Budget;
  leftover: number;
};

/**
 * Spends the budget one point at a time on whichever skill helps the goal most, starting from nothing learned.
 * A point only goes to a skill of its own tier. Once no skill helps the goal, the rest go to other goals.
 */
export function planPoints(data: SkillData, build: Build, budget: Budget, target: Target, goal: Goal = "damage"): Plan {
  const character = resolveCharacter(data, build);
  if (!character) return { ranks: {}, steps: [], left: budget, leftover: totalPoints(budget) };
  const unlearned: Ranks = Object.fromEntries(skillsFor(data, character.lineage).map((s) => [s.id, 0]));
  return spend(data, build, unlearned, budget, target, goal);
}

/** The same greedy spend, but from the build's current ranks: "where do my next points go?" */
export function nextPoints(data: SkillData, build: Build, budget: Budget, target: Target, goal: Goal): Plan {
  const character = resolveCharacter(data, build);
  if (!character) return { ranks: build.ranks, steps: [], left: budget, leftover: totalPoints(budget) };
  const current: Ranks = Object.fromEntries(skillsFor(data, character.lineage).map((s) => [s.id, rankOf(build, s)]));
  return spend(data, build, current, budget, target, goal);
}

function spend(data: SkillData, build: Build, start: Ranks, budget: Budget, target: Target, goal: Goal): Plan {
  const character = resolveCharacter(data, build);
  if (!character) return { ranks: start, steps: [], left: budget, leftover: totalPoints(budget) };
  const candidates = skillsFor(data, character.lineage)
    .filter((s) => build.level >= s.requiredLevel && weaponAllows(s, character.weapon))
    .map((skill) => ({ skill, tier: skillTier(character, skill) }));
  const scoreOf: ScoreOf = (ranks, g) => goalScore(data, { ...build, ranks }, target, g) ?? 0;
  const left = { ...budget };
  let ranks = start;
  const steps: PlanStep[] = [];
  for (;;) {
    const options = candidates
      .filter(({ skill, tier }) => (ranks[skill.id] ?? 0) < skill.maxRank && (left[tier] ?? 0) > 0)
      .map(({ skill, tier }) => ({ skill, tier, ranks: { ...ranks, [skill.id]: (ranks[skill.id] ?? 0) + 1 } }));
    const pick = bestPoint(options, ranks, goal, scoreOf);
    if (!pick) return { ranks, steps, left, leftover: totalPoints(left) };
    ranks = pick.ranks;
    left[pick.tier] = (left[pick.tier] ?? 0) - 1;
    steps.push({ skill: pick.skill, rank: ranks[pick.skill.id] ?? 0, tier: pick.tier, goal: pick.goal, gain: pick.gain });
  }
}

type Ranks = Record<string, number>;
type ScoreOf = (ranks: Ranks, goal: Goal) => number;
type Option = { skill: Skill; tier: string; ranks: Ranks };
type Pick = Option & { goal: Goal; gain: number; weight: number };

/** Keeps a share from dividing by a goal score of zero. */
const MIN_SCALE = 1e-6;

/**
 * The point that helps the goal most. Once none does, the point that raises another goal by the largest share
 * of its current value (goals have different units), among those that cost the planned goal nothing.
 */
function bestPoint(options: Option[], ranks: Ranks, goal: Goal, scoreOf: ScoreOf): Pick | null {
  const now = scoreOf(ranks, goal);
  const gains = options.map((o) => improvement(goal, now, scoreOf(o.ranks, goal)));
  const top = best(options.map((o, i) => ({ ...o, goal, gain: gains[i] ?? 0, weight: gains[i] ?? 0 })));
  if (top) return top;
  const harmless = options.filter((_, i) => gains[i] === 0);
  const others = GOALS.map((g) => g.id).filter((g) => g !== goal);
  return best(
    others.flatMap((g) => {
      const base = scoreOf(ranks, g);
      return harmless.map((o) => {
        const gain = improvement(g, base, scoreOf(o.ranks, g));
        return { ...o, goal: g, gain, weight: gain / Math.max(Math.abs(base), MIN_SCALE) };
      });
    }),
  );
}

/** The heaviest pick that gains anything; the first one wins a tie. */
function best(picks: Pick[]): Pick | null {
  let top: Pick | null = null;
  for (const p of picks) if (p.gain > 0 && (!top || p.weight > top.weight)) top = p;
  return top;
}
