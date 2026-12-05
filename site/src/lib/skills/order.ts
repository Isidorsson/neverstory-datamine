// Build order: the planner's level-by-level plan for one goal, with every goal's value tracked along the way.
// From scratch it walks levels 2 to the build's level with nothing learned. From your ranks it spends what you have
// unspent at your level now, then walks every later level up to the client's cap.
import { attributeTotal, NO_ATTRIBUTES } from "./attributes";
import type { Build } from "./build";
import { rankOf, resolveCharacter, skillsFor, weaponAllows, type Character } from "./character";
import type { Target } from "./damage";
import type { GameClass, Skill, SkillData } from "./data";
import { NO_POOLS, planLevels, type LevelGrant, type PlannedLevel, type PlanState, type Pools, type SkillStep, type PlanStep } from "./planner";
import { ATTRIBUTE_POINTS_PER_LEVEL, attributePointsAt, earnedPoints, FIRST_POINT_LEVEL, pointsLeft, SKILL_POINTS_PER_LEVEL, skillTier, spentPoints, tierAt } from "./points";
import { goalScores, upgrades, type Goal } from "./value";

/** "scratch": nothing learned yet. "current": continue from the build's ranks and attributes. */
export type OrderStart = "scratch" | "current";

export type BuildOrder = {
  /** One column per level that gives or still holds points. */
  columns: PlannedLevel[];
  /** The level the order starts from, before its first column. */
  startLevel: number;
  start: PlanState;
  /** Skill points the order's columns hand out, per tier. */
  budget: { tier: GameClass; points: number }[];
  /** Attribute points the order's columns hand out. */
  attributePoints: number;
  /** Points nothing could use by the last level. */
  left: Pools;
  /** Every goal's value at the start (index 0) and after each column, each at that column's level. */
  totals: Record<Goal, number>[];
};

export function buildOrder(data: SkillData, build: Build, target: Target, goal: Goal, start: OrderStart): BuildOrder {
  const character = resolveCharacter(data, build);
  if (!character) return { columns: [], startLevel: build.level, start: { ranks: {}, attributes: NO_ATTRIBUTES }, budget: [], attributePoints: 0, left: NO_POOLS, totals: [] };
  const own = skillsFor(data, character.lineage);
  const fresh = start === "scratch";
  const startState: PlanState = {
    ranks: Object.fromEntries(own.map((s) => [s.id, fresh ? 0 : rankOf(build, s)])),
    attributes: fresh ? NO_ATTRIBUTES : build.attributes,
  };
  const startLevel = fresh ? 1 : build.level;
  const grants = fresh ? levelGrants(character.lineage, FIRST_POINT_LEVEL, build.level) : currentGrants(data, character, own, startState);
  const columns = planLevels(data, build, target, goal, startState, grants);
  const scoresAt = (level: number, state: PlanState) => goalScores(data, { ...build, level, ...state }, target);
  return {
    columns,
    startLevel,
    start: startState,
    budget: character.lineage.map((tier) => ({ tier, points: grants.reduce((sum, g) => sum + (g.grant.skills[tier.entity.key] ?? 0), 0) })),
    attributePoints: grants.reduce((sum, g) => sum + g.grant.attributes, 0),
    left: columns.at(-1)?.left ?? NO_POOLS,
    totals: [scoresAt(startLevel, startState), ...columns.map((c) => scoresAt(c.level, c.after))],
  };
}

/** What each level from `from` to `to` gives: its skill point to the tier you are in then, and its attribute points. */
export function levelGrants(lineage: GameClass[], from: number, to: number): LevelGrant[] {
  const grants: LevelGrant[] = [];
  for (let level = Math.max(from, FIRST_POINT_LEVEL); level <= to; level++) {
    const tier = tierAt(lineage, level);
    grants.push({ level, grant: { skills: tier ? { [tier.entity.key]: SKILL_POINTS_PER_LEVEL } : {}, attributes: ATTRIBUTE_POINTS_PER_LEVEL } });
  }
  return grants;
}

/** Your unspent points at your level as the first column, when there are any, then every later level up to the cap. */
function currentGrants(data: SkillData, character: Character, own: Skill[], state: PlanState): LevelGrant[] {
  const { level } = character.build;
  const skills = pointsLeft(earnedPoints(character), spentPoints(character, own, state.ranks));
  const attributes = Math.max(0, attributePointsAt(level) - attributeTotal(state.attributes));
  const now: LevelGrant = { level, grant: { skills, attributes } };
  const hasPoints = attributes > 0 || Object.values(skills).some((p) => p > 0);
  return [...(hasPoints ? [now] : []), ...levelGrants(character.lineage, level + 1, data.maxLevel)];
}

export const orderSteps = (order: Pick<BuildOrder, "columns">): PlanStep[] => order.columns.flatMap((c) => c.steps);

/** Ranks and attributes after the first c columns of the order. */
export function stateAt(order: Pick<BuildOrder, "columns" | "start">, c: number): PlanState {
  return c <= 0 ? order.start : (order.columns[Math.min(c, order.columns.length) - 1]?.after ?? order.start);
}

/** The display name of a skill point pool, e.g. "Adventurer". */
export function tierName(order: Pick<BuildOrder, "budget">, tierKey: string): string {
  return order.budget.find((b) => b.tier.entity.key === tierKey)?.tier.name ?? "skill";
}

export type RunnerUp = { skill: Skill; gain: number };

/**
 * What else would have helped the first skill point of column c (0-based), best first: the close calls behind the pick,
 * in the goal that point went to. For a point that went to another goal, only skills that cost the planned goal nothing.
 */
export function runnersUp(data: SkillData, build: Build, target: Target, goal: Goal, order: BuildOrder, c: number, limit = 3): RunnerUp[] {
  const character = resolveCharacter(data, build);
  const column = order.columns[c];
  const index = column?.steps.findIndex((s) => s.kind === "skill") ?? -1;
  const step = column?.steps[index];
  if (!character || !column || step?.kind !== "skill") return [];
  const at = { ...build, level: column.level, ...replay(stateAt(order, c), column.steps.slice(0, index)) };
  const pools = { ...(order.columns[c - 1]?.left.skills ?? {}) };
  for (const [tier, points] of Object.entries(column.grant.skills)) pools[tier] = (pools[tier] ?? 0) + points;
  const harmless = step.goal === goal ? null : new Set(upgrades(data, at, target, goal).filter((u) => (u.next ?? 0) >= 0).map((u) => u.skill.id));
  return upgrades(data, at, target, step.goal)
    .filter((u) => u.learnable && u.skill.id !== step.skill.id && (u.next ?? 0) > 0 && (pools[skillTier(character, u.skill)] ?? 0) > 0)
    .filter((u) => !harmless || harmless.has(u.skill.id))
    .map((u) => ({ skill: u.skill, gain: u.next ?? 0 }))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, limit);
}

function replay(state: PlanState, steps: PlanStep[]): PlanState {
  const ranks = { ...state.ranks };
  const attributes = { ...state.attributes };
  for (const s of steps) {
    if (s.kind === "skill") ranks[s.skill.id] = s.rank;
    else attributes[s.attribute] = s.total;
  }
  return { ranks, attributes };
}

export const skillStepsOf = (steps: PlanStep[]): SkillStep[] => steps.filter((s): s is SkillStep => s.kind === "skill");

export type SkipReason = "level" | "weapon" | "points" | "no-gain";

/** Skills the order never puts a point in, and why. */
export function skippedSkills(data: SkillData, character: Character, order: BuildOrder): { skill: Skill; reason: SkipReason }[] {
  const used = new Set(skillStepsOf(orderSteps(order)).map((s) => s.skill.id));
  const lastLevel = order.columns.at(-1)?.level ?? order.startLevel;
  return skillsFor(data, character.lineage)
    .filter((s) => !used.has(s.id))
    .map((skill) => ({ skill, reason: skipReason(character, skill, order, lastLevel) }));
}

function skipReason(character: Character, skill: Skill, order: BuildOrder, lastLevel: number): SkipReason {
  if (lastLevel < skill.requiredLevel) return "level";
  if (!weaponAllows(skill, character.weapon)) return "weapon";
  return (order.left.skills[skillTier(character, skill)] ?? 0) <= 0 ? "points" : "no-gain";
}
