// Combat math mirrored from the client (DesertRPG.Runtime, 0.1.56). File references point into snapshots/<v>/code.
// Online the server decides final damage; these are the client's offline and tooltip formulas.

/** Each rank above 1 adds 8% power (SkillDefinition.Power, used by SkillText for tooltips). */
export const RANK_POWER_STEP = 0.08;
/** CombatMath.Offensive: damage * (1 + power / POWER_DIVISOR). */
export const POWER_DIVISOR = 25;
/** PlayerStats: base attack and spell power at level 1, and their gain per level. */
export const BASE_POWER = 6;
export const POWER_PER_LEVEL = 2;
export const BASE_CRIT_CHANCE = 0.08;
export const BASE_CRIT_DAMAGE = 1.5;
/** CombatMath mitigation: K = max(MITIGATION_FLOOR, MITIGATION_PER_LEVEL * attacker level). */
export const MITIGATION_FLOOR = 60;
export const MITIGATION_PER_LEVEL = 4;
/** PlayerStats / PlayerMana: level-1 base values and growth per level. */
export const BASE_HEALTH = 110;
export const HEALTH_PER_LEVEL = 14;
export const BASE_MANA = 60;
export const MANA_PER_LEVEL = 5;
export const BASE_DEFENSE = 2;
export const DEFENSE_PER_LEVEL = 1;
/** RegenClock.Interval: every regen and rest tick lands once per this many seconds. */
export const REGEN_INTERVAL = 5;
/** Shares of max regenerated per tick: PlayerStats.regenPer5 (out of combat) and PlayerMana regen in / out of combat. */
export const HP_REGEN_OUT_OF_COMBAT = 0.03;
export const MP_REGEN_IN_COMBAT = 0.015;
export const MP_REGEN_OUT_OF_COMBAT = 0.03;
/** PlayerEffects.Filter: damage taken never drops below 10%, and Mana Shield takes at most 90% of a hit. */
export const MIN_DAMAGE_TAKEN = 0.1;
export const MAX_MANA_SHIELD = 0.9;
/** content.belt.skillTargets (server content, named in the SkillDefinition.maxTargets tooltip): side-view rooms' cap for a Strike with maxTargets 0. */
export const BELT_SKILL_TARGETS = 5;
/** Projectile.MaxBurstTargets: a bomb arrow or frost burst hits at most this many enemies, nearest first. */
export const MAX_BURST_TARGETS = 5;
/** Gear cooldown reduction is clamped to this (PlayerStats.cs). */
export const MAX_GEAR_COOLDOWN = 0.25;

export type DamageType = "Physical" | "Magic" | "True";
export type StatBlock = {
  attackPower: number;
  meleePower: number;
  rangedPower: number;
  spellPower: number;
  critChance: number;
  critDamage: number;
  cooldown: number;
  health: number;
  maxMana: number;
  defense: number;
};

export const EMPTY_STATS: StatBlock = {
  attackPower: 0, meleePower: 0, rangedPower: 0, spellPower: 0, critChance: 0, critDamage: 0, cooldown: 0, health: 0, maxMana: 0, defense: 0,
};

export type PlayerStats = {
  attackPower: number;
  meleePower: number;
  rangedPower: number;
  spellPower: number;
  critChance: number;
  critDamage: number;
  cooldownReduction: number;
};

/** Buff and passive bonuses that feed PlayerStats, in the game's units (percent values as percent). */
export type Bonuses = { attackPercent: number; critPercent: number; passiveCrit: number; passiveCritDamage: number };
export const NO_BONUSES: Bonuses = { attackPercent: 0, critPercent: 0, passiveCrit: 0, passiveCritDamage: 0 };

export function rankPower(rank: number): number {
  return 1 + RANK_POWER_STEP * Math.max(0, rank - 1);
}

/** SkillDefinition.Cooldown, then gear cooldown reduction (PlayerSkills.cs:328). */
export function cooldownAt(
  skill: { cooldown: number; cooldownPerRank: number; minCooldownFraction: number },
  rank: number,
  gearCooldown = 0,
): number {
  const fraction = Math.max(skill.minCooldownFraction, 1 - skill.cooldownPerRank * Math.max(0, rank - 1));
  return skill.cooldown * fraction * (1 - clamp(gearCooldown, 0, MAX_GEAR_COOLDOWN));
}

/** SkillDefinition.PassiveAt and RestHp/RestMp: base value plus a per-rank step above rank 1. */
export function perRank(base: number, step: number, rank: number): number {
  return base + step * Math.max(0, rank - 1);
}

export function playerStats(level: number, gear: StatBlock, bonuses: Bonuses): PlayerStats {
  const levelPower = BASE_POWER + POWER_PER_LEVEL * (level - 1);
  const buff = 1 + bonuses.attackPercent / 100;
  return {
    attackPower: (levelPower + gear.attackPower) * buff,
    meleePower: gear.meleePower * buff,
    rangedPower: gear.rangedPower * buff,
    spellPower: (levelPower + gear.spellPower) * buff,
    critChance: BASE_CRIT_CHANCE + gear.critChance + bonuses.passiveCrit / 100 + bonuses.critPercent / 100,
    critDamage: BASE_CRIT_DAMAGE + gear.critDamage + bonuses.passiveCritDamage / 100,
    cooldownReduction: gear.cooldown,
  };
}

/** The power stat a hit scales with (CombatNumbers.cs): spell power for magic, else attack plus melee or ranged. */
export function powerFor(stats: PlayerStats, type: DamageType, ranged: boolean): number {
  if (type === "Magic") return stats.spellPower;
  return stats.attackPower + (ranged ? stats.rangedPower : stats.meleePower);
}

/** Average of CombatMath.Offensive: power scaling, crit folded in as its expected value, variance averages to 1. */
export function expectedHit(base: number, power: number, stats: PlayerStats): number {
  const crit = clamp(stats.critChance, 0, 1);
  return base * (1 + power / POWER_DIVISOR) * (1 + crit * (stats.critDamage - 1));
}

/** Fraction of a hit that gets through the target's defense. */
export function mitigation(defense: number, attackerLevel: number, type: DamageType): number {
  if (type === "True") return 1;
  const k = Math.max(MITIGATION_FLOOR, MITIGATION_PER_LEVEL * attackerLevel);
  const effective = Math.max(0, type === "Magic" ? defense * 0.5 : defense);
  return k / (k + effective);
}

/** Unity's Mathf.RoundToInt rounds halves to even. */
export function roundToInt(value: number): number {
  const floor = Math.floor(value);
  const diff = value - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
