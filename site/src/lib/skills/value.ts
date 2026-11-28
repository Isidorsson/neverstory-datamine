// What a build is worth for each goal (damage, survival, mana, recovery), and what one more rank of each skill adds.
import type { Build } from "./build";
import { availableWeapons, rankOf, resolveCharacter, skillsFor, weaponAllows, type Character } from "./character";
import { attackRow, basicAttackRow, isAttack, type DamageRow, type Target } from "./damage";
import type { GameClass, Skill, SkillData, StatusEffect } from "./data";
import {
  BASE_DEFENSE, BASE_HEALTH, BASE_MANA, clamp, cooldownAt, DEFENSE_PER_LEVEL, HEALTH_PER_LEVEL, HP_REGEN_OUT_OF_COMBAT, MANA_PER_LEVEL,
  MAX_MANA_SHIELD, MIN_DAMAGE_TAKEN, mitigation, MP_REGEN_IN_COMBAT, MP_REGEN_OUT_OF_COMBAT, perRank, REGEN_INTERVAL,
} from "./formulas";

export type Goal = "damage" | "survival" | "mana" | "recovery";

export const GOALS: { id: Goal; label: string; unit: string; digits: number; lowerIsBetter: boolean; hint: string }[] = [
  { id: "damage", label: "Damage", unit: "dmg/s", digits: 1, lowerIsBetter: false, hint: "Damage per second: basic attacks plus every attack skill cast on cooldown" },
  { id: "survival", label: "Survival", unit: "effective HP", digits: 0, lowerIsBetter: false, hint: "Effective HP: raw damage you can take from full health, after defense, damage reduction and Mana Shield" },
  { id: "mana", label: "Mana", unit: "MP/min", digits: 1, lowerIsBetter: false, hint: "Mana regained per minute in combat" },
  { id: "recovery", label: "Recovery", unit: "s", digits: 1, lowerIsBetter: true, hint: "Seconds of resting to refill HP and MP from empty after a fight" },
];

export const isGoal = (v: unknown): v is Goal => GOALS.some((g) => g.id === v);

export function goalInfo(goal: Goal) {
  const info = GOALS.find((g) => g.id === goal);
  if (!info) throw new Error(`Unknown goal ${goal}`);
  return info;
}

/** Health, mana and their recovery rates for a character, with its active effects applied. */
export type Vitals = {
  maxHp: number;
  maxMp: number;
  defense: number;
  /** Multiplier on damage taken after defense. */
  damageTaken: number;
  /** Share of each hit paid from mana instead of health. */
  manaShield: number;
  hpPerSecondInCombat: number;
  mpPerSecondInCombat: number;
  hpPerSecondResting: number;
  mpPerSecondResting: number;
};

export function vitals(data: SkillData, character: Character): Vitals {
  const { build, passives, gearStats } = character;
  const levels = build.level - 1;
  const effects = character.activeEffects.map((a) => a.effect);
  const sum = (field: keyof StatusEffect) => effects.reduce((total, e) => total + (typeof e[field] === "number" ? e[field] : 0), 0);
  const passive = (field: string) => passives[field] ?? 0;

  const maxHp = (BASE_HEALTH + HEALTH_PER_LEVEL * levels + gearStats.health) * (1 + passive("hpPercent") / 100);
  const maxMp = (BASE_MANA + MANA_PER_LEVEL * levels + gearStats.maxMana) * (1 + passive("mpPercent") / 100);
  const hpPassive = (maxHp * passive("hpPer5")) / 100;
  const mpPassive = (maxMp * passive("mpPer5")) / 100;
  const mpRegen = 1 + passive("mpRegenPercent") / 100;
  // PlayerStats.Update scales out-of-combat health regen by max *mana*; mirrored as the client has it.
  const hpOutOfCombat = maxMp * HP_REGEN_OUT_OF_COMBAT * (1 + passive("hpRegenPercent") / 100);
  const { hp: restHp, mp: restMp } = restPerTick(data, character, maxHp, maxMp);
  const buffHealing = sum("healthPerSecond");

  return {
    maxHp,
    maxMp,
    defense: (BASE_DEFENSE + DEFENSE_PER_LEVEL * levels + gearStats.defense) * (1 + sum("defensePercent") / 100),
    damageTaken: Math.max(MIN_DAMAGE_TAKEN, 1 + sum("damageTakenPercent") / 100),
    manaShield: clamp(sum("manaShield") / 100, 0, MAX_MANA_SHIELD),
    hpPerSecondInCombat: hpPassive / REGEN_INTERVAL + buffHealing,
    mpPerSecondInCombat: (maxMp * MP_REGEN_IN_COMBAT * mpRegen + mpPassive) / REGEN_INTERVAL,
    hpPerSecondResting: (hpPassive + hpOutOfCombat + restHp) / REGEN_INTERVAL + buffHealing,
    mpPerSecondResting: (maxMp * MP_REGEN_OUT_OF_COMBAT * mpRegen + mpPassive + restMp) / REGEN_INTERVAL,
  };
}

/** PlayerSkills rest tick: a share of max HP and MP per tick, raised by your campfire when you have one. */
function restPerTick(data: SkillData, character: Character, maxHp: number, maxMp: number): { hp: number; mp: number } {
  const learned = (effect: Skill["effect"]) => skillsFor(data, character.lineage).find((s) => s.effect === effect && isLearned(character, s));
  const rest = learned("Rest");
  if (!rest) return { hp: 0, mp: 0 };
  const fire = learned("Campfire");
  const warmth = 1 + (fire ? perRank(fire.fireRestBonus, fire.fireRestBonusPerRank, rankOf(character.build, fire)) : 0);
  const rank = rankOf(character.build, rest);
  return {
    hp: maxHp * perRank(rest.restHp, rest.restHpPerRank, rank) * warmth,
    mp: maxMp * perRank(rest.restMp, rest.restMpPerRank, rank) * warmth,
  };
}

/** Raw damage you can take from full health. Mana Shield stretches health until mana runs out. */
export function effectiveHp(v: Vitals, enemyLevel: number): number {
  const s = v.manaShield;
  const pool = s > 0 ? Math.min(v.maxHp / (1 - s), v.maxHp + v.maxMp) : v.maxHp;
  return pool / (mitigation(v.defense, enemyLevel, "Physical") * v.damageTaken);
}

/** Seconds of resting until both HP and MP are full again from empty. */
export function recoveryTime(v: Vitals): number {
  const hp = v.hpPerSecondResting > 0 ? v.maxHp / v.hpPerSecondResting : Infinity;
  const mp = v.mpPerSecondResting > 0 ? v.maxMp / v.mpPerSecondResting : Infinity;
  return Math.max(hp, mp);
}

/** Basic attacks plus every usable attack skill cast on cooldown, in damage per second. */
export function buildDamage(data: SkillData, character: Character, target: Target): number {
  const skills = skillsFor(data, character.lineage).filter(isAttack);
  const rows: DamageRow[] = [basicAttackRow(character, data.constants, target), ...skills.map((s) => attackRow(character, s, data.constants, target))];
  return rows.filter((r) => r.usable).reduce((total, r) => total + (r.perCooldown ?? 0), 0);
}

/** Mana per minute spent casting every usable attack skill on cooldown. */
export function rotationManaPerMinute(data: SkillData, character: Character, target: Target): number {
  const skills = skillsFor(data, character.lineage).filter(isAttack);
  return skills
    .map((s) => attackRow(character, s, data.constants, target))
    .filter((r) => r.usable && r.cooldown > 0)
    .reduce((total, r) => total + (r.manaCost * 60) / r.cooldown, 0);
}

export function enemyLevel(build: Build, target: Target): number {
  return target.level ?? build.level;
}

function rawScore(data: SkillData, character: Character, target: Target, goal: Goal): number {
  if (goal === "damage") return buildDamage(data, character, target);
  const v = vitals(data, character);
  if (goal === "survival") return effectiveHp(v, enemyLevel(character.build, target));
  if (goal === "mana") return v.mpPerSecondInCombat * 60;
  return recoveryTime(v);
}

/** Learned skills with a timed or lasting effect, and the share of time each can be kept up by recasting. */
export function effectUptimes(data: SkillData, character: Character): { skill: Skill; uptime: number }[] {
  return skillsFor(data, character.lineage).flatMap((skill) => {
    const effect = skill.statusEffectKey ? data.effects.get(skill.statusEffectKey) : undefined;
    if (!effect || !isLearned(character, skill)) return [];
    const cooldown = cooldownAt(skill, rankOf(character.build, skill), character.stats.cooldownReduction);
    const uptime = effect.duration > 0 && cooldown > 0 ? Math.min(1, effect.duration / cooldown) : 1;
    return [{ skill, uptime }];
  });
}

/**
 * The build's value for a goal, as an average over a fight: each buff counts for the share of time it is up,
 * whatever the build panel's "active" ticks say. Null when the build does not resolve.
 */
export function goalScore(data: SkillData, build: Build, target: Target, goal: Goal): number | null {
  const base = resolveCharacter(data, { ...build, buffs: [] });
  if (!base) return null;
  const without = rawScore(data, base, target, goal);
  let total = without;
  for (const { skill, uptime } of effectUptimes(data, base)) {
    const on = resolveCharacter(data, { ...build, buffs: [skill.id] });
    if (on) total += uptime * (rawScore(data, on, target, goal) - without);
  }
  return total;
}

/** Goal-aware improvement from one score to another: positive is better, for recovery that means faster. */
export function improvement(goal: Goal, from: number, to: number): number {
  const gain = goalInfo(goal).lowerIsBetter ? from - to : to - from;
  return Math.abs(gain) < 1e-9 || !Number.isFinite(gain) ? 0 : gain;
}

export type Upgrade = {
  skill: Skill;
  rank: number;
  learnable: boolean;
  /** What the skill gives at its current rank, compared with not learning it. */
  now: number;
  /** What one more rank adds, or null at max rank. */
  next: number | null;
  /** Average gain per point from the current rank to max, or null at max rank. */
  perPointToMax: number | null;
};

export function upgrades(data: SkillData, build: Build, target: Target, goal: Goal): Upgrade[] {
  const character = resolveCharacter(data, build);
  if (!character) return [];
  const at = (skill: Skill, rank: number) => goalScore(data, { ...build, ranks: { ...build.ranks, [skill.id]: rank } }, target, goal) ?? 0;
  return skillsFor(data, character.lineage).map((skill) => {
    const rank = rankOf(build, skill);
    const learnable = build.level >= skill.requiredLevel && weaponAllows(skill, character.weapon);
    const current = at(skill, rank);
    const room = skill.maxRank - rank;
    return {
      skill,
      rank,
      learnable,
      now: rank > 0 ? improvement(goal, at(skill, 0), current) : 0,
      next: room > 0 ? improvement(goal, current, at(skill, rank + 1)) : null,
      perPointToMax: room > 0 ? improvement(goal, current, at(skill, skill.maxRank)) / room : null,
    };
  });
}

/** What the skill gives at every rank from 0 to max, with the rest of the build held as it is. */
export function rankCurve(data: SkillData, build: Build, target: Target, goal: Goal, skill: Skill): number[] {
  const at = (rank: number) => goalScore(data, { ...build, ranks: { ...build.ranks, [skill.id]: rank } }, target, goal) ?? 0;
  const base = at(0);
  return Array.from({ length: skill.maxRank + 1 }, (_, rank) => (rank === 0 ? 0 : improvement(goal, base, at(rank))));
}

function isLearned(character: Character, skill: Skill): boolean {
  const { build } = character;
  return rankOf(build, skill) > 0 && build.level >= skill.requiredLevel && weaponAllows(skill, character.weapon);
}

/** The class's weapon with the most damage per second for this build (same level, gear mode, ranks and target). */
export function bestWeapon(data: SkillData, build: Build, gameClass: GameClass, target: Target): number {
  const scored = availableWeapons(data, gameClass).map((weapon) => {
    const character = resolveCharacter(data, { ...build, classKey: gameClass.entity.key, weapon, buffs: [] });
    return { weapon, damage: character ? buildDamage(data, character, target) : 0 };
  });
  return scored.reduce((best, s) => (s.damage > best.damage ? s : best), scored[0] ?? { weapon: 0, damage: 0 }).weapon;
}
