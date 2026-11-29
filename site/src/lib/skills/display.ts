// How the skill damage views label and color numbers: class colors, the damage ramp, target-cap text and number formats.
import type { AttackLine } from "./compare";

// Dark-surface categorical steps (aqua, blue, orange first: those three pass every colorblind pair check on the panel color).
const CLASS_PALETTE = ["#199e70", "#3987e5", "#d95926", "#c98500", "#d55181", "#9085e9"];
const FALLBACK_COLOR = "#9eb2c0";

/** One color per class, assigned in name order so every view agrees. */
export function classColors(lines: AttackLine[]): Map<string, string> {
  const names = [...new Set(lines.map((l) => l.className))].sort();
  return new Map(names.map((name, i) => [name, CLASS_PALETTE[i] ?? FALLBACK_COLOR]));
}

export function colorOf(colors: Map<string, string>, className: string): string {
  return colors.get(className) ?? FALLBACK_COLOR;
}

/** Single-hue blue, dark (low) to light (high). From DARK_TEXT_FROM on, text goes dark to keep 4.5:1. */
const RAMP = ["#184f95", "#1c5cab", "#256abf", "#2a78d6", "#3987e5", "#5598e7", "#6da7ec", "#86b6ef"] as const;
const DARK_TEXT_FROM = 4;

export function rampCell(value: number, max: number): { background: string; color: string } {
  const step = max > 0 ? Math.max(0, Math.min(RAMP.length - 1, Math.floor((value / max) * RAMP.length))) : 0;
  return { background: RAMP[step] ?? RAMP[0], color: step >= DARK_TEXT_FROM ? "#0b1621" : "#eaf6ff" };
}

/** Diagonal stripes over a fill: marks counts past a skill's target cap, where more enemies add nothing. */
export function hatched(fill: string): string {
  return `repeating-linear-gradient(135deg, rgb(11 22 33 / 0.45) 0 3px, transparent 3px 7px), ${fill}`;
}

export function capText(cap: number, enemies: number): string {
  if (cap === 1) return "single target";
  if (!Number.isFinite(cap)) return `hits all ${enemies}`;
  return enemies > cap ? `hits ${cap} of ${enemies} (cap ${cap})` : `hits ${enemies}, cap ${cap}`;
}

export function fmtDamage(value: number, perSecond: boolean): string {
  return perSecond ? value.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : Math.round(value).toLocaleString("en-US");
}

export function clampInt(raw: string, min: number, max: number): number {
  const value = Math.round(Number(raw));
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : min;
}
