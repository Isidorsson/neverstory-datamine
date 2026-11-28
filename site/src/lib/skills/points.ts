// Skill points: one per level from level 2, kept for the class tier you were in when you earned it.
// The server hands these out (OnlineSession.SkillPointsFor(tier)) and the client has no rule for it,
// so this follows the game's one point per level, with each tier spending only its own points.
import { rankOf, type Character } from "./character";
import type { Skill } from "./data";

/** Level 1 gives no point; every level after it gives one. */
export const FIRST_POINT_LEVEL = 2;

/** Points per class tier, keyed by the class's key. */
export type Budget = Record<string, number>;

/** The tier whose points a skill costs: the class that teaches it, or the root class. */
export function skillTier(character: Character, skill: Skill): string {
  return skill.classKey ?? character.lineage[0]?.entity.key ?? "";
}

/** Points earned in each tier by the build's level: a level's point goes to the tier you are in at that level. */
export function earnedPoints(character: Character): Budget {
  const { lineage, build } = character;
  return Object.fromEntries(
    lineage.map((tier, i) => {
      const next = lineage[i + 1];
      const from = Math.max(FIRST_POINT_LEVEL, tier.requiredLevel);
      const to = next ? Math.min(build.level, next.requiredLevel - 1) : build.level;
      return [tier.entity.key, Math.max(0, to - from + 1)];
    }),
  );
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
