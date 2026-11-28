// Rank helpers for whole builds: set every skill at once, total build damage, and an automatic point planner.
import type { Build } from "./build";
import { rankOf, resolveCharacter, skillsFor, weaponAllows, type Character } from "./character";
import { attackRow, basicAttackRow, isAttack, type DamageRow, type Target } from "./damage";
import type { Skill, SkillData } from "./data";

/** Ranks with every skill at n (each capped at its own max). n at or above every max means "all max": {}. */
export function ranksAt(skills: Skill[], n: number): Record<string, number> {
  if (skills.every((s) => n >= s.maxRank)) return {};
  return Object.fromEntries(skills.map((s) => [s.id, Math.min(s.maxRank, Math.max(0, n))]));
}

/** The rank every skill shares, or null when they differ. Skills capped below n count as n when maxed. */
export function sharedRank(build: Build, skills: Skill[]): number | null {
  if (!skills.length) return null;
  const highest = Math.max(...skills.map((s) => s.maxRank));
  const ranks = skills.map((s) => rankOf(build, s));
  const candidate = Math.max(...ranks);
  const matches = skills.every((s, i) => ranks[i] === Math.min(candidate, s.maxRank));
  return matches ? Math.min(candidate, highest) : null;
}

export function highestRank(skills: Skill[]): number {
  return Math.max(1, ...skills.map((s) => s.maxRank));
}

/** Basic attacks plus every usable attack skill cast on cooldown, in damage per second. */
export function buildDamage(data: SkillData, character: Character, target: Target): number {
  const skills = skillsFor(data, character.lineage).filter(isAttack);
  const rows: DamageRow[] = [basicAttackRow(character, data.constants, target), ...skills.map((s) => attackRow(character, s, data.constants, target))];
  return rows.filter((r) => r.usable).reduce((total, r) => total + (r.perCooldown ?? 0), 0);
}

export type PlanStep = { skill: Skill; rank: number; gain: number };
export type Plan = { ranks: Record<string, number>; steps: PlanStep[]; leftover: number };

/**
 * Spends points one at a time on whichever skill raises build damage the most, starting from nothing learned.
 * Skills that add no damage (mobility, utility, buffs that are switched off) get no points; those points are left over.
 */
export function planPoints(data: SkillData, build: Build, points: number, target: Target): Plan {
  const character = resolveCharacter(data, build);
  if (!character) return { ranks: {}, steps: [], leftover: points };
  const candidates = skillsFor(data, character.lineage).filter(
    (s) => build.level >= s.requiredLevel && weaponAllows(s, character.weapon),
  );
  const allSkills = skillsFor(data, character.lineage);
  let ranks: Record<string, number> = Object.fromEntries(allSkills.map((s) => [s.id, 0]));
  const steps: PlanStep[] = [];
  const damageWith = (r: Record<string, number>) => {
    const c = resolveCharacter(data, { ...build, ranks: r });
    return c ? buildDamage(data, c, target) : 0;
  };
  let current = damageWith(ranks);
  for (let spent = 0; spent < points; spent++) {
    let best: { skill: Skill; damage: number } | null = null;
    for (const skill of candidates) {
      const rank = ranks[skill.id] ?? 0;
      if (rank >= skill.maxRank) continue;
      const damage = damageWith({ ...ranks, [skill.id]: rank + 1 });
      if (damage > current + 1e-9 && (!best || damage > best.damage)) best = { skill, damage };
    }
    if (!best) return { ranks, steps, leftover: points - spent };
    const rank = (ranks[best.skill.id] ?? 0) + 1;
    ranks = { ...ranks, [best.skill.id]: rank };
    steps.push({ skill: best.skill, rank, gain: best.damage - current });
    current = best.damage;
  }
  return { ranks, steps, leftover: 0 };
}
