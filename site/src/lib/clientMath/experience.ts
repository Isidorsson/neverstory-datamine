// XP math copied from the client (Experience.cs, identical from 0.1.49 to 0.1.63). The HUD draws the XP bar from
// the level curve online too; kill XP is what the client awards offline, and the server may award differently.
import { roundToInt } from "../skills/formulas";

/** The curve's inputs, as the client gives them (progression.ts reads them from the scene or the code defaults). */
export type XpCurve = { baseXp: number; maxLevel: number };

/** How far above the player an enemy's level counts for its reward. */
const MAX_LEVELS_ABOVE = 5;
/** Levels the player may be above an enemy before its reward shrinks. */
export const FREE_LEVELS_ABOVE = 2;
export const LOSS_PER_LEVEL = 0.2;
export const MIN_REWARD_SHARE = 0.1;
const KILL_SHARE = 0.9;

// The client computes in 32-bit floats, so each step is rounded to one.
const f = Math.fround;
const pow = (base: number, exponent: number) => f(Math.pow(f(base), f(exponent)));

/** Experience.BaseKillXp */
export function baseKillXp(curve: XpCurve, level: number): number {
  const l = Math.max(level, 1);
  const top = f(f(f(curve.baseXp) * pow(l, 1.55)) + f(25 * pow(l - 1, 2)));
  const bottom = f(f(12 + f(2 * l)) + f(f(f(0.015) * l) * l));
  return f(top / bottom);
}

/** Experience.ExpectedKills: an early curve that blends into a longer one between levels 3 and 8. */
export function expectedKills(level: number): number {
  const early = f(3 + f(6 * pow(1.32, level - 1)));
  const late = f(3 + f(14 * pow(1.25, level - 1)));
  const blend = Math.min(1, Math.max(0, f((level - 3) / 5)));
  const kills = f(early + f(f(late - early) * blend));
  return f(kills * f(1 + f(f(0.54999995) * blend)));
}

/** Experience.XpToNext: 0 at the level cap. */
export function xpToNext(curve: XpCurve, level: number): number {
  if (level >= curve.maxLevel) return 0;
  return Math.max(1, roundToInt(f(baseKillXp(curve, level) * expectedKills(Math.max(level, 1)))));
}

/** XP from level 1 to the start of a level. */
export function totalXp(curve: XpCurve, level: number): number {
  return Array.from({ length: Math.max(0, level - 1) }, (_, i) => xpToNext(curve, i + 1)).reduce((sum, xp) => sum + xp, 0);
}

/** Experience.RewardFor: XP for one kill. 0 at the level cap. */
export function killXp(curve: XpCurve, playerLevel: number, enemyLevel: number, multiplier: number): number {
  if (playerLevel >= curve.maxLevel || multiplier <= 0) return 0;
  const level = Math.min(Math.max(Math.min(enemyLevel, playerLevel + MAX_LEVELS_ABOVE), 1), curve.maxLevel - 1);
  const over = Math.max(0, playerLevel - level - FREE_LEVELS_ABOVE);
  const share = Math.max(f(MIN_REWARD_SHARE), f(1 - f(f(LOSS_PER_LEVEL) * over)));
  return Math.max(1, Math.floor(f(f(f(baseKillXp(curve, level) * f(KILL_SHARE)) * f(multiplier)) * share)));
}
