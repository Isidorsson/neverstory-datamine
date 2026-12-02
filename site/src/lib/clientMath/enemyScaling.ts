// Enemy stats in side-view rooms, copied from the client (EnemyScaling.cs, identical from 0.1.49 to 0.1.63).
// Online the server sends max health, so these are what the client uses offline and falls back to.
import { roundToInt } from "../skills/formulas";

export type EnemyStats = { level: number; rank: number; health: number; damage: number; prop: boolean };

const RANK_BOSS = 2;
const BELT_HEALTH = 0.3;
const BOSS_BELT_HEALTH = 0.36;
const BELT_DAMAGE = 1.19064;
/** From this level players are expected to have enchanted gear, then class skills, so health steps up. */
const ENCHANT_LEVEL = 8;
const ENCHANT_HEALTH = 1.2;
const CLASS_SKILL_LEVEL = 10;
const CLASS_SKILL_HEALTH = 1.45;
/** [level, share of health kept], eased between. */
const HEALTH_SHARES = [[1, 1.8], [3, 1.25], [5, 1.15], [8, 0.95], [10, 0.92], [15, 0.78]] as const;
const LATE_DAMAGE = { from: 10, to: 15, low: 1.1, high: 1.15 };

const f = Math.fround;

/** EnemyScaling.BeltHealthFor */
export function beltHealthScale(level: number, rank: number): number {
  if (rank === RANK_BOSS) return f(BOSS_BELT_HEALTH);
  const steps = f((level >= ENCHANT_LEVEL ? f(ENCHANT_HEALTH) : 1) * (level >= CLASS_SKILL_LEVEL ? f(CLASS_SKILL_HEALTH) : 1));
  return f(f(f(BELT_HEALTH) * steps) * healthShare(level));
}

/** EnemyScaling.BeltDamageFor */
export function beltDamageScale(level: number, rank: number): number {
  if (rank === RANK_BOSS || level < LATE_DAMAGE.from) return f(BELT_DAMAGE);
  return f(f(BELT_DAMAGE) * lerp(LATE_DAMAGE.low, LATE_DAMAGE.high, inverseLerp(LATE_DAMAGE.from, LATE_DAMAGE.to, level)));
}

/** An enemy's max health and attack damage in a side-view room. Props keep their health. */
export function inSideView({ level, rank, health, damage, prop }: EnemyStats): { health: number; damage: number } {
  return {
    health: prop ? health : scaled(health, beltHealthScale(level, rank)),
    damage: damage > 0 ? scaled(damage, beltDamageScale(level, rank)) : 0,
  };
}

const scaled = (value: number, scale: number) => Math.max(1, roundToInt(f(f(value) * scale)));

function healthShare(level: number): number {
  for (let i = 1; i < HEALTH_SHARES.length; i++) {
    const [fromLevel, from] = HEALTH_SHARES[i - 1] ?? HEALTH_SHARES[0];
    const [toLevel, to] = HEALTH_SHARES[i] ?? HEALTH_SHARES[0];
    if (level <= toLevel) return lerp(from, to, inverseLerp(fromLevel, toLevel, level));
  }
  return f(HEALTH_SHARES.at(-1)?.[1] ?? 1);
}

const inverseLerp = (a: number, b: number, value: number) => Math.min(1, Math.max(0, f((value - a) / (b - a))));
const lerp = (a: number, b: number, t: number) => f(f(a) + f(f(f(b) - f(a)) * t));
