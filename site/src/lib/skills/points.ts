// Skill and attribute points: what each level gives, and to which class tier.
// The realm hands these out (OnlineSession.SkillPointsFor(tier), NetMessage.statPoints) and the client has no rule for
// skill points. The planner assumes one skill point per level from level 2, kept for the tier you are in at that level,
// and the 3 attribute points per level the client's attribute window names ("you gain 3 each level").
import { rankOf, type Character } from "./character";
import type { GameClass, Skill } from "./data";

/** Level 1 gives no points; every level after it does. */
export const FIRST_POINT_LEVEL = 2;
export const SKILL_POINTS_PER_LEVEL = 1;
export const ATTRIBUTE_POINTS_PER_LEVEL = 3;

/** Points per class tier, keyed by the class's key. */
export type Budget = Record<string, number>;

/** The tier whose points a skill costs: the class that teaches it, or the root class. */
export function skillTier(character: Character, skill: Skill): string {
  return skill.classKey ?? character.lineage[0]?.entity.key ?? "";
}

/** The tier you are in at a level: the deepest class of the line whose required level you have reached. */
export function tierAt(lineage: GameClass[], level: number): GameClass | undefined {
  return lineage.findLast((tier) => tier.requiredLevel <= level) ?? lineage[0];
}

export type TierRange = { tier: GameClass; from: number; to: number; points: number };

/** The levels whose skill points go to each tier, up to the given level. */
export function tierRanges(lineage: GameClass[], level: number): TierRange[] {
  return lineage.map((tier, i) => {
    const next = lineage[i + 1];
    const from = Math.max(FIRST_POINT_LEVEL, tier.requiredLevel);
    const to = next ? Math.min(level, next.requiredLevel - 1) : level;
    return { tier, from, to, points: Math.max(0, to - from + 1) * SKILL_POINTS_PER_LEVEL };
  });
}

/** Skill points earned in each tier by the build's level. */
export function earnedPoints(character: Character): Budget {
  return Object.fromEntries(tierRanges(character.lineage, character.build.level).map((r) => [r.tier.entity.key, r.points]));
}

export function attributePointsAt(level: number): number {
  return Math.max(0, level - FIRST_POINT_LEVEL + 1) * ATTRIBUTE_POINTS_PER_LEVEL;
}

/** Points the ranks put into each tier. */
export function spentPoints(character: Character, skills: Skill[], ranks: Record<string, number>): Budget {
  const spent: Budget = Object.fromEntries(character.lineage.map((t) => [t.entity.key, 0]));
  for (const skill of skills) {
    const tier = skillTier(character, skill);
    spent[tier] = (spent[tier] ?? 0) + rankOf({ ...character.build, ranks }, skill);
  }
  return spent;
}

/** What is left of each tier's points, never below zero. */
export function pointsLeft(earned: Budget, spent: Budget): Budget {
  return Object.fromEntries(Object.entries(earned).map(([tier, points]) => [tier, Math.max(0, points - (spent[tier] ?? 0))]));
}

export const totalPoints = (budget: Budget): number => Object.values(budget).reduce((sum, p) => sum + p, 0);
