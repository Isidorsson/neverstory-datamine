// Build order: the planner's point-by-point plan for one goal, with every goal's value tracked along the way.
import type { Build } from "./build";
import { rankOf, resolveCharacter, skillsFor, weaponAllows, type Character } from "./character";
import type { Target } from "./damage";
import type { Skill, SkillData } from "./data";
import { nextPoints, planPoints, type PlanStep } from "./planner";
import { goalScores, upgrades, type Goal } from "./value";

/** "scratch": nothing learned yet. "current": continue from the build's ranks. */
export type OrderStart = "scratch" | "current";
export type Ranks = Record<string, number>;

export type BuildOrder = {
  steps: PlanStep[];
  /** Points that help nothing for the goal, so the order stops early. */
  leftover: number;
  startRanks: Ranks;
  /** Every goal's value before the first point (index 0) and after each point. */
  totals: Record<Goal, number>[];
};

export function buildOrder(data: SkillData, build: Build, target: Target, goal: Goal, points: number, start: OrderStart): BuildOrder {
  const plan = start === "scratch" ? planPoints(data, build, points, target, goal) : nextPoints(data, build, points, target, goal);
  const character = resolveCharacter(data, build);
  const own = character ? skillsFor(data, character.lineage) : [];
  const startRanks = Object.fromEntries(own.map((s) => [s.id, start === "scratch" ? 0 : rankOf(build, s)]));
  const order = { steps: plan.steps, leftover: plan.leftover, startRanks, totals: [] };
  const totals = Array.from({ length: plan.steps.length + 1 }, (_, k) => goalScores(data, { ...build, ranks: ranksAfter(order, k) }, target));
  return { ...order, totals };
}

/** The ranks after the first k points of the order. */
export function ranksAfter(order: Pick<BuildOrder, "steps" | "startRanks">, k: number): Ranks {
  const ranks = { ...order.startRanks };
  for (const step of order.steps.slice(0, k)) ranks[step.skill.id] = step.rank;
  return ranks;
}

export type RunnerUp = { skill: Skill; gain: number };

/** What else would have helped at point k (1-based), best first: the close calls behind the pick. */
export function runnersUp(data: SkillData, build: Build, target: Target, goal: Goal, order: BuildOrder, k: number, limit = 3): RunnerUp[] {
  const picked = order.steps[k - 1]?.skill.id;
  return upgrades(data, { ...build, ranks: ranksAfter(order, k - 1) }, target, goal)
    .filter((u) => u.learnable && u.skill.id !== picked && (u.next ?? 0) > 0)
    .map((u) => ({ skill: u.skill, gain: u.next ?? 0 }))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, limit);
}

export type SkipReason = "level" | "weapon" | "no-gain";

/** Skills the order never puts a point in, and why. */
export function skippedSkills(data: SkillData, character: Character, order: BuildOrder): { skill: Skill; reason: SkipReason }[] {
  const used = new Set(order.steps.map((s) => s.skill.id));
  return skillsFor(data, character.lineage)
    .filter((s) => !used.has(s.id))
    .map((skill) => ({
      skill,
      reason: character.build.level < skill.requiredLevel ? "level" : !weaponAllows(skill, character.weapon) ? "weapon" : "no-gain",
    }));
}
