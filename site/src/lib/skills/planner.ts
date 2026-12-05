// The automatic planner: walks the levels in order and spends each level's points where they help a goal most.
// A level adds skill points to some tiers' pools and attribute points to their own pool. A skill point only goes to a
// skill of its own tier that the level unlocks, and every point is scored with the character as it is at that level.
// Points the goal has no use for go to whatever helps another goal most; points nothing can use carry to later levels.
import { ATTRIBUTES, type Attribute, type Attributes } from "./attributes";
import type { Build } from "./build";
import { resolveCharacter, skillsFor, weaponAllows } from "./character";
import type { Target } from "./damage";
import type { Skill, SkillData } from "./data";
import { skillTier, type Budget } from "./points";
import { GOALS, goalScore, improvement, type Goal } from "./value";

export type Ranks = Record<string, number>;
export type PlanState = { ranks: Ranks; attributes: Attributes };
export type Pools = { skills: Budget; attributes: number };

/** gain is in the units of goal: the planned goal, or another one once nothing helps the planned goal. */
type StepBase = { level: number; goal: Goal; gain: number };
/** tier is the class key of the pool the point came from. */
export type SkillStep = StepBase & { kind: "skill"; skill: Skill; rank: number; tier: string };
export type AttributeStep = StepBase & { kind: "attribute"; attribute: Attribute; total: number };
export type PlanStep = SkillStep | AttributeStep;

export type LevelGrant = { level: number; grant: Pools };
export type PlannedLevel = LevelGrant & {
  steps: PlanStep[];
  /** Ranks and attributes after this level's points. */
  after: PlanState;
  /** Points nothing could use, carried to the next level. */
  left: Pools;
};

export const NO_POOLS: Pools = { skills: {}, attributes: 0 };

/** Spends each level's points in order, starting from the given ranks and attributes. */
export function planLevels(data: SkillData, build: Build, target: Target, goal: Goal, start: PlanState, levels: LevelGrant[]): PlannedLevel[] {
  const character = resolveCharacter(data, build);
  if (!character) return [];
  const skills = skillsFor(data, character.lineage).filter((s) => weaponAllows(s, character.weapon));
  let state = start;
  let pools = NO_POOLS;
  return levels.map(({ level, grant }) => {
    const candidates = skills.filter((s) => level >= s.requiredLevel).map((skill) => ({ skill, tier: skillTier(character, skill) }));
    const spent = spendLevel({ data, build: { ...build, level }, target, goal, candidates }, state, addPools(pools, grant));
    state = spent.state;
    pools = spent.pools;
    return { level, grant, steps: spent.steps, after: state, left: pools };
  });
}

export function addPools(a: Pools, b: Pools): Pools {
  const skills = { ...a.skills };
  for (const [tier, points] of Object.entries(b.skills)) skills[tier] = (skills[tier] ?? 0) + points;
  return { skills, attributes: a.attributes + b.attributes };
}

type Candidate = { skill: Skill; tier: string };
type LevelContext = { data: SkillData; build: Build; target: Target; goal: Goal; candidates: Candidate[] };
type Choice = { kind: "skill"; skill: Skill; tier: string } | { kind: "attribute"; attribute: Attribute };
type Option = { choice: Choice; state: PlanState };
type Pick = Option & { goal: Goal; gain: number; weight: number };
type ScoreOf = (state: PlanState, goal: Goal) => number;

function spendLevel(ctx: LevelContext, start: PlanState, startPools: Pools): { state: PlanState; pools: Pools; steps: PlanStep[] } {
  const scoreOf: ScoreOf = (state, g) => goalScore(ctx.data, { ...ctx.build, ...state }, ctx.target, g) ?? 0;
  let state = start;
  let pools = startPools;
  const steps: PlanStep[] = [];
  for (;;) {
    const pick = bestPoint(options(ctx.candidates, state, pools), state, ctx.goal, scoreOf);
    if (!pick) return { state, pools, steps };
    state = pick.state;
    pools = spendFrom(pools, pick.choice);
    steps.push(stepOf(pick, ctx.build.level));
  }
}

/** Every point the pools can pay for: one more rank of a candidate skill, or one more point in an attribute. */
function options(candidates: Candidate[], state: PlanState, pools: Pools): Option[] {
  const skills = candidates
    .filter(({ skill, tier }) => (state.ranks[skill.id] ?? 0) < skill.maxRank && (pools.skills[tier] ?? 0) > 0)
    .map(({ skill, tier }): Option => ({
      choice: { kind: "skill", skill, tier },
      state: { ...state, ranks: { ...state.ranks, [skill.id]: (state.ranks[skill.id] ?? 0) + 1 } },
    }));
  if (pools.attributes <= 0) return skills;
  const attributes = ATTRIBUTES.map(({ id }): Option => ({
    choice: { kind: "attribute", attribute: id },
    state: { ...state, attributes: { ...state.attributes, [id]: state.attributes[id] + 1 } },
  }));
  return [...skills, ...attributes];
}

function spendFrom(pools: Pools, choice: Choice): Pools {
  if (choice.kind === "attribute") return { ...pools, attributes: pools.attributes - 1 };
  return { ...pools, skills: { ...pools.skills, [choice.tier]: (pools.skills[choice.tier] ?? 0) - 1 } };
}

function stepOf(pick: Pick, level: number): PlanStep {
  const base = { level, goal: pick.goal, gain: pick.gain };
  const { choice, state } = pick;
  if (choice.kind === "attribute") return { ...base, kind: "attribute", attribute: choice.attribute, total: state.attributes[choice.attribute] };
  return { ...base, kind: "skill", skill: choice.skill, tier: choice.tier, rank: state.ranks[choice.skill.id] ?? 0 };
}

/** Keeps a share from dividing by a goal score of zero. */
const MIN_SCALE = 1e-6;

/**
 * The point that helps the goal most. Once none does, the point that raises another goal by the largest share
 * of its current value (goals have different units), among those that cost the planned goal nothing.
 */
function bestPoint(opts: Option[], state: PlanState, goal: Goal, scoreOf: ScoreOf): Pick | null {
  if (!opts.length) return null;
  const now = scoreOf(state, goal);
  const gains = opts.map((o) => improvement(goal, now, scoreOf(o.state, goal)));
  const top = best(opts.map((o, i) => ({ ...o, goal, gain: gains[i] ?? 0, weight: gains[i] ?? 0 })));
  if (top) return top;
  const harmless = opts.filter((_, i) => gains[i] === 0);
  const others = GOALS.map((g) => g.id).filter((g) => g !== goal);
  return best(
    others.flatMap((g) => {
      const base = scoreOf(state, g);
      return harmless.map((o) => {
        const gain = improvement(g, base, scoreOf(o.state, g));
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
