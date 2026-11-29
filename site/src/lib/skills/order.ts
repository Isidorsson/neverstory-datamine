// Build order: the planner's point-by-point plan for one goal, spending the points the level gives, with every goal's value tracked along the way.
import type { Build } from "./build";
import { rankOf, resolveCharacter, skillsFor, weaponAllows, type Character } from "./character";
import type { Target } from "./damage";
import type { GameClass, Skill, SkillData } from "./data";
import { nextPoints, planPoints, type PlanStep } from "./planner";
import { earnedPoints, pointsLeft, skillTier, spentPoints, type Budget } from "./points";
import { goalScores, upgrades, type Goal } from "./value";

/** "scratch": nothing learned yet. "current": continue from the build's ranks. */
export type OrderStart = "scratch" | "current";
export type Ranks = Record<string, number>;

export type BuildOrder = {
  steps: PlanStep[];
  /** The points this order spends, per tier: all the level gives from scratch, what is left from current ranks. */
  budget: { tier: GameClass; points: number }[];
  /** Points no skill of their tier could use for any goal, so the order stops early. */
  left: Budget;
  leftover: number;
  startRanks: Ranks;
  /** Every goal's value before the first point (index 0) and after each point. */
  totals: Record<Goal, number>[];
};

export function buildOrder(data: SkillData, build: Build, target: Target, goal: Goal, start: OrderStart): BuildOrder {
  const character = resolveCharacter(data, build);
  const own = character ? skillsFor(data, character.lineage) : [];
  const startRanks = Object.fromEntries(own.map((s) => [s.id, start === "scratch" ? 0 : rankOf(build, s)]));
  const earned = character ? earnedPoints(character) : {};
  const budget = character && start === "current" ? pointsLeft(earned, spentPoints(character, own, startRanks)) : earned;
  const plan = start === "scratch" ? planPoints(data, build, budget, target, goal) : nextPoints(data, build, budget, target, goal);
  const tiers = (character?.lineage ?? []).map((tier) => ({ tier, points: budget[tier.entity.key] ?? 0 }));
  const order = { steps: plan.steps, budget: tiers, left: plan.left, leftover: plan.leftover, startRanks, totals: [] };
  const totals = Array.from({ length: plan.steps.length + 1 }, (_, k) => goalScores(data, { ...build, ranks: ranksAfter(order, k) }, target));
  return { ...order, totals };
}

/** The ranks after the first k points of the order. */
export function ranksAfter(order: Pick<BuildOrder, "steps" | "startRanks">, k: number): Ranks {
  const ranks = { ...order.startRanks };
  for (const step of order.steps.slice(0, k)) ranks[step.skill.id] = step.rank;
  return ranks;
}

/** The display name of the pool a step's point came from, e.g. "Adventurer". */
export function tierName(order: Pick<BuildOrder, "budget">, step: PlanStep): string {
  return order.budget.find((b) => b.tier.entity.key === step.tier)?.tier.name ?? "skill";
}

/** Each tier's points still unspent after the first k points of the order. */
function pointsAt(character: Character, order: BuildOrder, k: number): Budget {
  const left: Budget = Object.fromEntries(order.budget.map((b) => [b.tier.entity.key, b.points]));
  for (const step of order.steps.slice(0, k)) {
    const tier = skillTier(character, step.skill);
    left[tier] = (left[tier] ?? 0) - 1;
  }
  return left;
}

export type RunnerUp = { skill: Skill; gain: number };

/**
 * What else would have helped at point k (1-based), best first: the close calls behind the pick, in the goal that
 * point went to. For a point that went to another goal, only skills that cost the planned goal nothing.
 */
export function runnersUp(data: SkillData, build: Build, target: Target, goal: Goal, order: BuildOrder, k: number, limit = 3): RunnerUp[] {
  const character = resolveCharacter(data, build);
  const step = order.steps[k - 1];
  if (!character || !step) return [];
  const left = pointsAt(character, order, k - 1);
  const at = { ...build, ranks: ranksAfter(order, k - 1) };
  const harmless = step.goal === goal ? null : new Set(upgrades(data, at, target, goal).filter((u) => (u.next ?? 0) >= 0).map((u) => u.skill.id));
  return upgrades(data, at, target, step.goal)
    .filter((u) => u.learnable && u.skill.id !== step.skill.id && (u.next ?? 0) > 0 && (left[skillTier(character, u.skill)] ?? 0) > 0)
    .filter((u) => !harmless || harmless.has(u.skill.id))
    .map((u) => ({ skill: u.skill, gain: u.next ?? 0 }))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, limit);
}

export type SkipReason = "level" | "weapon" | "points" | "no-gain";

/** Skills the order never puts a point in, and why. */
export function skippedSkills(data: SkillData, character: Character, order: BuildOrder): { skill: Skill; reason: SkipReason }[] {
  const used = new Set(order.steps.map((s) => s.skill.id));
  return skillsFor(data, character.lineage)
    .filter((s) => !used.has(s.id))
    .map((skill) => ({
      skill,
      reason: skipReason(character, skill, order),
    }));
}

function skipReason(character: Character, skill: Skill, order: BuildOrder): SkipReason {
  if (character.build.level < skill.requiredLevel) return "level";
  if (!weaponAllows(skill, character.weapon)) return "weapon";
  return (order.left[skillTier(character, skill)] ?? 0) <= 0 ? "points" : "no-gain";
}
