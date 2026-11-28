// Non-damage skills (buffs, passives, rest, mobility) and per-rank tooltip lines, following DesertRPG.UI/SkillText.cs.
import { formatNumber } from "../format";
import { rankOf, resolveCharacter, scaledEffect, type Character } from "./character";
import { basicAttackRow, type Target } from "./damage";
import type { Skill, SkillData, StatusEffect } from "./data";
import { cooldownAt, perRank, rankPower } from "./formulas";

const PASSIVE_LABELS: Record<string, [label: string, unit: string]> = {
  hpPercent: ["max HP", "%"],
  mpPercent: ["max MP", "%"],
  crit: ["crit chance", "%"],
  critDamage: ["crit damage", "%"],
  rangePercent: ["range", "%"],
  hpRegenPercent: ["HP regen", "%"],
  mpRegenPercent: ["MP regen", "%"],
  hpPer5: ["HP per 5 s", ""],
  mpPer5: ["MP per 5 s", ""],
};

const EFFECT_LABELS: [keyof StatusEffect, string, string][] = [
  ["attackPercent", "attack", "%"],
  ["defensePercent", "defense", "%"],
  ["critPercent", "crit chance", "%"],
  ["dodgePercent", "dodge", "%"],
  ["damageTakenPercent", "damage taken", "%"],
  ["manaShield", "of damage taken from mana", "%"],
  ["moveSpeedPercent", "move speed", "%"],
  ["healthPerSecond", "HP per second", ""],
  ["expPercent", "EXP", "%"],
];

/** What the skill does at a rank, as tooltip lines. */
export function skillLines(skill: Skill, rank: number, data: SkillData): string[] {
  const r = Math.max(1, rank);
  const p = rankPower(r);
  const lines: string[] = [];
  if (skill.effect === "Strike" || skill.effect === "Shot") {
    const amount = skill.damagePercent > 0 ? `${Math.round(skill.damagePercent * p)}% weapon damage` : `${Math.round(skill.damage * p)} damage`;
    lines.push(skill.hits > 1 ? `${skill.hits} × ${amount}` : amount);
    if (skill.effect === "Strike" && skill.reach > 0) lines.push(`${formatNumber(round2(skill.reach))} m reach`);
    if (skill.slowPercent > 0) lines.push(`slows ${formatNumber(round2(skill.slowPercent))}% for ${formatNumber(round2(skill.slowTime))} s`);
    if (skill.explosionRadius > 0) lines.push(`${formatNumber(round2(skill.explosionRadius))} m burst`);
    if (skill.stunTime > 0) lines.push(`stuns for ${formatNumber(round2(skill.stunTime))} s`);
  }
  if (skill.effect === "Buff" || skill.statusEffectKey) {
    const effect = skill.statusEffectKey ? data.effects.get(skill.statusEffectKey) : undefined;
    if (effect) lines.push(...effectLines(scaledEffect(effect, r)));
  }
  if (skill.effect === "Passive") lines.push(...passiveLines(skill, r));
  if (skill.effect === "Rest") lines.push(`recovers ${pct(perRank(skill.restHp, skill.restHpPerRank, r))} of max HP and ${pct(perRank(skill.restMp, skill.restMpPerRank, r))} of max MP every 5 s`);
  if (skill.effect === "Campfire") lines.push(`+${pct(perRank(skill.fireRestBonus, skill.fireRestBonusPerRank, r))} rest recovery by the fire`);
  if (skill.effect === "Dash") lines.push(`${formatNumber(round2(perRank(skill.dashDistance, skill.distancePerRank, r)))} m dash`);
  if (skill.effect === "Taunt") {
    lines.push(`taunts within ${formatNumber(round2(perRank(skill.tauntRadius, skill.tauntRadiusPerRank, r)))} m for ${formatNumber(round2(perRank(skill.tauntTime, skill.tauntTimePerRank, r)))} s`);
  }
  if (skill.cooldown > 0) lines.push(`cooldown ${formatNumber(round2(cooldownAt(skill, r)))} s`);
  if (skill.manaCost > 0) lines.push(`${skill.manaCost} mana`);
  return lines;
}

/** SkillText's "each point" line: the gain from rank r to r+1. */
export function nextPointLines(skill: Skill, rank: number): string[] {
  if (rank >= skill.maxRank) return [];
  const lines: string[] = [];
  if (skill.effect === "Strike" || skill.effect === "Shot") {
    const per = skill.hits > 1 ? " per hit" : "";
    lines.push(skill.damagePercent > 0 ? `+${formatNumber(round1(skill.damagePercent * 0.08))}% weapon damage${per}` : `+${formatNumber(round1(skill.damage * 0.08))} damage${per}`);
  }
  if (skill.effect === "Passive") lines.push(...passiveLines({ passive: skill.passivePerRank, passivePerRank: {} }, 1));
  if (skill.effect === "Rest") lines.push(`+${pct(skill.restHpPerRank)} of max HP and MP`);
  if (skill.effect === "Campfire") lines.push(`+${pct(skill.fireRestBonusPerRank)} rest recovery`);
  if (skill.effect === "Dash" && skill.distancePerRank > 0) lines.push(`+${formatNumber(round2(skill.distancePerRank))} m`);
  if (skill.effect === "Buff" || skill.statusEffectKey) lines.push("+8% buff strength");
  const drop = cooldownAt(skill, Math.max(1, rank)) - cooldownAt(skill, Math.max(1, rank) + 1);
  if (drop > 0.005) lines.push(`−${formatNumber(round2(drop))} s cooldown`);
  return lines;
}

export function effectLines(effect: StatusEffect): string[] {
  const lines = EFFECT_LABELS.flatMap(([field, label, unit]) => {
    const value = effect[field];
    return typeof value === "number" && value !== 0 ? [`${value > 0 ? "+" : ""}${formatNumber(round1(value))}${unit} ${label}`] : [];
  });
  if (effect.duration > 0) lines.push(`lasts ${formatDuration(effect.duration)}`);
  return lines;
}

function passiveLines(skill: Pick<Skill, "passive" | "passivePerRank">, rank: number): string[] {
  return Object.entries(PASSIVE_LABELS).flatMap(([field, [label, unit]]) => {
    const value = perRank(skill.passive[field] ?? 0, skill.passivePerRank[field] ?? 0, rank);
    return value ? [`+${formatNumber(round2(value))}${unit} ${label}`] : [];
  });
}

export type SupportRow = {
  skill: Skill;
  rank: number;
  kind: "Buff" | "Passive" | "Sustain" | "Mobility" | "Control";
  lines: string[];
  /** How much this skill raises expected basic-attack damage, as a fraction (0.12 = +12%). */
  damageGain: number | null;
  /** Share of time a buff can be up when recast on cooldown. */
  uptime: number | null;
};

export function supportRows(data: SkillData, character: Character, skills: Skill[], target: Target): SupportRow[] {
  return skills.flatMap((skill): SupportRow[] => {
    const kind = supportKind(skill);
    if (!kind) return [];
    const rank = rankOf(character.build, skill);
    const effect = skill.statusEffectKey ? data.effects.get(skill.statusEffectKey) : undefined;
    const cooldown = cooldownAt(skill, Math.max(1, rank), character.stats.cooldownReduction);
    return [{
      skill,
      rank,
      kind,
      lines: skillLines(skill, rank, data),
      damageGain: kind === "Buff" || kind === "Passive" ? damageGain(data, character, skill, target) : null,
      uptime: effect && effect.duration > 0 && cooldown > 0 ? Math.min(1, effect.duration / cooldown) : null,
    }];
  });
}

export type SkillKind = SupportRow["kind"] | "Attack";

export function skillKind(skill: Skill): SkillKind {
  return skill.effect === "Strike" || skill.effect === "Shot" ? "Attack" : (supportKind(skill) ?? "Control");
}

function supportKind(skill: Skill): SupportRow["kind"] | null {
  switch (skill.effect) {
    case "Buff":
      return "Buff";
    case "Passive":
      return "Passive";
    case "Rest":
    case "Campfire":
    case "Heal":
      return "Sustain";
    case "Dash":
      return "Mobility";
    case "Taunt":
      return "Control";
    default:
      return null;
  }
}

/** Compares the basic attack with and without this skill, holding everything else in the build fixed. */
function damageGain(data: SkillData, character: Character, skill: Skill, target: Target): number | null {
  const { build } = character;
  const withBuffs = { ...build, buffs: [...new Set([...build.buffs, skill.id])], ranks: { ...build.ranks, [skill.id]: Math.max(1, rankOf(build, skill)) } };
  const without = { ...build, buffs: build.buffs.filter((id) => id !== skill.id), ranks: { ...build.ranks, [skill.id]: 0 } };
  const on = resolveCharacter(data, withBuffs);
  const off = resolveCharacter(data, without);
  if (!on || !off) return null;
  const a = basicAttackRow(on, data.constants, target).perHit;
  const b = basicAttackRow(off, data.constants, target).perHit;
  const gain = b > 0 ? a / b - 1 : 0;
  return Math.abs(gain) < 1e-9 ? null : gain;
}

function pct(fraction: number): string {
  return `${formatNumber(round1(fraction * 100))}%`;
}

function formatDuration(seconds: number): string {
  return seconds >= 60 ? `${formatNumber(round1(seconds / 60))} min` : `${formatNumber(round1(seconds))} s`;
}

const round1 = (v: number) => Math.round(v * 10) / 10;
const round2 = (v: number) => Math.round(v * 100) / 100;
