// Damage numbers for a character: each attack skill, the basic attack for comparison, and what the next point buys.
import { rankOf, weaponAllows, type Character } from "./character";
import type { CombatConstants, Skill, Stance } from "./data";
import {
  BELT_SKILL_TARGETS,
  MAX_BURST_TARGETS,
  cooldownAt,
  expectedHit,
  mitigation,
  powerFor,
  rankPower,
  roundToInt,
  type DamageType,
} from "./formulas";

/** The enemy you fight: its defense mitigates your hits; its level and attack (when known) set how hard it hits you. */
export type Target = { defense: number; level?: number; attackDamage?: number };

/** The Target an EnemyDefinition record describes; no record means no armor. */
export function targetFromRecord(record: Record<string, unknown> | undefined): Target {
  return {
    defense: typeof record?.defense === "number" ? record.defense : 0,
    level: typeof record?.level === "number" ? record.level : undefined,
    attackDamage: typeof record?.attackDamage === "number" ? record.attackDamage : undefined,
  };
}

export type DamageRow = {
  key: string;
  skill: Skill | null;
  name: string;
  rank: number;
  maxRank: number;
  damageType: DamageType;
  /** Tooltip damage of one hit before stats. */
  basePerHit: number;
  /** Expected damage of one hit after power, crit and the target's defense. */
  perHit: number;
  hits: number;
  targetsHit: number;
  perCast: number;
  cooldown: number;
  /** perCast / cooldown: damage per second if cast every time it is ready. */
  perCooldown: number | null;
  manaCost: number;
  perMana: number | null;
  /** Extra perCast and perCooldown from one more rank, null at max rank. */
  nextPoint: { perCast: number; perCooldown: number | null } | null;
  usable: boolean;
  /** Level and weapon allow it, learned or not: a candidate for the next point. */
  learnable: boolean;
  note: string | null;
};

export const ATTACK_EFFECTS = new Set(["Strike", "Shot"]);

export function isAttack(skill: Skill): boolean {
  return ATTACK_EFFECTS.has(skill.effect) && (skill.damage > 0 || skill.damagePercent > 0);
}

export function attackRow(character: Character, skill: Skill, constants: CombatConstants, target: Target, rankOverride?: number): DamageRow {
  const rank = rankOverride ?? rankOf(character.build, skill);
  const shown = Math.max(1, rank);
  const at = (r: number) => skillDamage(character, skill, constants, target, r);
  const now = at(shown);
  const next = shown < skill.maxRank ? at(shown + 1) : null;
  const learnable = character.build.level >= skill.requiredLevel && weaponAllows(skill, character.weapon);
  const usable = rank > 0 && learnable;
  // The first point buys the whole rank-1 skill.
  const nextPoint =
    rank === 0
      ? { perCast: now.perCast, perCooldown: now.perCooldown }
      : next
        ? { perCast: next.perCast - now.perCast, perCooldown: diff(next.perCooldown, now.perCooldown) }
        : null;
  return {
    key: skill.entity.key,
    skill,
    name: skill.name,
    rank,
    maxRank: skill.maxRank,
    damageType: skill.damageType,
    ...now,
    hits: skill.hits,
    manaCost: skill.manaCost,
    nextPoint,
    usable,
    learnable,
    note: usabilityNote(character, skill, rank),
  };
}

function skillDamage(character: Character, skill: Skill, constants: CombatConstants, target: Target, rank: number) {
  const { build, stats, stance } = character;
  const raw =
    build.belt && skill.damagePercent > 0
      ? Math.max(1, roundToInt((constants.weaponBase[stance] * skill.damagePercent) / 100))
      : skill.damage;
  const rankScale = build.rankPower ? rankPower(rank) : 1;
  const basePerHit = raw * rankScale;
  const power = powerFor(stats, skill.damageType, skill.effect === "Shot");
  const perHit = expectedHit(basePerHit, power, stats) * mitigation(target.defense, build.level, skill.damageType);
  const targetsHit = Math.min(build.targets, targetCap(skill, areaCapOf(build.belt)));
  // PlayerCombat.SplashNear rounds the share of the unranked hit.
  const splashBase = Math.max(1, roundToInt(raw * constants.secondaryDamage)) * rankScale;
  const splashHit = expectedHit(splashBase, power, stats) * mitigation(target.defense, build.level, skill.damageType);
  const splashed = Math.min(Math.max(0, build.targets - targetsHit), splashCount(skill, build.belt, constants));
  const perCast = (perHit * targetsHit + splashHit * splashed) * skill.hits;
  const cooldown = cooldownAt(skill, rank, stats.cooldownReduction);
  return {
    basePerHit,
    perHit,
    targetsHit,
    perCast,
    cooldown,
    perCooldown: cooldown > 0 ? perCast / cooldown : null,
    perMana: skill.manaCost > 0 ? perCast / skill.manaCost : null,
  };
}

/**
 * How many enemies one cast can hit (PlayerCombat target caps). areaCap applies to a Strike without its own cap;
 * bursts hit the nearest MAX_BURST_TARGETS in their radius (Projectile.BurstVictims).
 */
export function targetCap(skill: Skill, areaCap: number): number {
  if (skill.effect === "Strike") return skill.maxTargets > 0 ? skill.maxTargets : areaCap;
  if (skill.explosionRadius > 0) return skill.maxTargets > 0 ? skill.maxTargets : MAX_BURST_TARGETS;
  if (skill.pierce > 0) return Math.max(1, skill.maxTargets);
  return 1;
}

/** How many more enemies each hit splashes to. Only side-view rooms splash (PlayerCombat.ClawStrike). */
function splashCount(skill: Skill, belt: boolean, constants: CombatConstants): number {
  if (!belt || !skill.splashesLikeBolt) return 0;
  return skill.splashTargets > 0 ? skill.splashTargets : constants.wandSplashTargets;
}

function areaCapOf(belt: boolean): number {
  return belt ? BELT_SKILL_TARGETS : Number.POSITIVE_INFINITY;
}

/** Enemies one cast can damage: those it hits plus those it splashes to. */
export function reachCap(skill: Skill, belt: boolean, constants: CombatConstants): number {
  return targetCap(skill, areaCapOf(belt)) + splashCount(skill, belt, constants);
}

type CastRate = Pick<DamageRow, "perCooldown" | "perCast" | "manaCost" | "cooldown">;

/**
 * Damage per second when mana per second limits casting. Free attacks run fully, then the best damage per mana
 * first, each up to casting on every cooldown, until the mana runs out.
 */
export function manaLimitedDps(rows: CastRate[], manaPerSecond: number): number {
  const manaRate = (r: CastRate) => (r.cooldown > 0 ? r.manaCost / r.cooldown : 0);
  const byValue = [...rows].sort((a, b) => damagePerMana(b) - damagePerMana(a));
  let budget = Math.max(0, manaPerSecond);
  let total = 0;
  for (const row of byValue) {
    const dps = row.perCooldown ?? 0;
    const needs = manaRate(row);
    const share = needs > 0 ? Math.min(1, budget / needs) : 1;
    total += dps * share;
    budget -= needs * share;
  }
  return total;
}

function damagePerMana(row: CastRate): number {
  return row.manaCost > 0 ? row.perCast / row.manaCost : Number.POSITIVE_INFINITY;
}

function usabilityNote(character: Character, skill: Skill, rank: number): string | null {
  if (rank === 0) return "Not learned";
  if (character.build.level < skill.requiredLevel) return `Needs level ${skill.requiredLevel}`;
  if (!weaponAllows(skill, character.weapon)) return "Needs another weapon";
  return null;
}

/** The weapon's basic attack in side-view rooms, as a sustained damage-per-second reference. */
export function basicAttackRow(character: Character, constants: CombatConstants, target: Target): DamageRow {
  const basic = basicAttack(character.stance, constants);
  const { stats, build } = character;
  const power = powerFor(stats, basic.type, basic.ranged);
  const scale = (base: number) => expectedHit(base, power, stats) * mitigation(target.defense, build.level, basic.type);
  const shares = basic.targetShares.slice(0, build.targets);
  const mainTargets = shares.length;
  const splashTargets = Math.min(Math.max(0, build.targets - 1), basic.splashTargets);
  const perSwing = (hit: number) => shares.reduce((total, share) => total + scale(Math.max(1, roundToInt(hit * share))), 0);
  const perCycle = basic.hits.reduce((total, hit) => total + perSwing(hit), 0) + scale(basic.splash) * splashTargets * basic.hits.length;
  const perHit = scale(basic.hits[0] ?? 0);
  return {
    key: "@basic",
    skill: null,
    name: `Basic attack (${basic.label})`,
    rank: 1,
    maxRank: 1,
    damageType: basic.type,
    basePerHit: basic.hits[0] ?? 0,
    perHit,
    hits: basic.hits.length,
    targetsHit: mainTargets,
    perCast: perCycle,
    cooldown: basic.cycleSeconds,
    perCooldown: perCycle / basic.cycleSeconds,
    manaCost: 0,
    perMana: null,
    nextPoint: null,
    usable: true,
    learnable: true,
    note: basic.note,
  };
}

type BasicAttack = {
  label: string;
  type: DamageType;
  ranged: boolean;
  hits: number[];
  splash: number;
  splashTargets: number;
  /** Share of each swing's damage per enemy hit, nearest first; its length is the target cap. */
  targetShares: number[];
  cycleSeconds: number;
  note: string;
};

// PlayerCombat.cs as of 0.1.65: Sweep (melee combo, finisher, sword-stance falloff), BeltSwingInterval (swing timing, two-handed pace),
// FireArrow and BeltRangedReady (bow), CastBolt, WandSecondTarget and SplashNear (wand). Line numbers drift every patch, so look these up by name.

export function basicAttack(stance: Stance, c: CombatConstants): BasicAttack {
  if (stance === "Bow") {
    return { label: "bow", type: "Physical", ranged: true, hits: [c.basicBow], splash: 0, splashTargets: 0, targetShares: [1], cycleSeconds: c.bowTap, note: "One arrow per tap" };
  }
  if (stance === "Wand") {
    return {
      label: "wand", type: "Magic", ranged: false, hits: [c.basicWand], splash: roundToInt(c.basicWand * c.secondaryDamage),
      splashTargets: c.wandSplashTargets, targetShares: [1], cycleSeconds: c.wandTap, note: "Bolt per tap, chains to nearby enemies",
    };
  }
  const base = stance === "Sword" || stance === "SwordShield" ? c.basicSword : c.weaponBase[stance];
  const finisherBase = stance === "Unarmed" ? base : roundToInt(base * c.finisherDamage);
  const hit = (b: number) => Math.max(1, roundToInt(b * c.meleeDamageScale));
  const slow = stance === "TwoHanded" ? c.twoHandPace : 1;
  const cycleSeconds = ((c.tapInterval * 2 + c.finisherInterval) * slow) / c.meleeSpeed;
  return {
    label: stance === "TwoHanded" ? "greatsword" : stance === "Unarmed" ? "unarmed" : "sword",
    type: "Physical", ranged: false, hits: [hit(base), hit(base), hit(finisherBase)], splash: 0, splashTargets: 0,
    targetShares: stance === "Unarmed" ? c.unarmedTargetShares : c.swordTargetShares, cycleSeconds,
    note: stance === "Unarmed" ? "3-hit combo, hits up to 2 enemies" : "3-hit combo, hits up to 3 enemies (2nd 50%, 3rd 25%)",
  };
}

function diff(a: number | null, b: number | null): number | null {
  return a === null || b === null ? null : a - b;
}
