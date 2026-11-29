// Every attack skill side by side, each at its own rank, against 1 to MAX_TARGETS enemies: who hits hardest, and how rank changes it.
import { MAX_TARGETS, type GearMode } from "./build";
import { resolveCharacter } from "./character";
import { basicAttackRow, isAttack, type DamageRow, type Target } from "./damage";
import type { Skill, SkillData } from "./data";
import { damageByEnemies, skillBuild, type EnemyCountRow } from "./skillDamage";

/** What every skill shares in a comparison. rankPower: apply the tooltip's +8% per rank. */
export type CompareSettings = { level: number; gear: GearMode; belt: boolean; target: string | null; rankPower: boolean };

export type Metric = "perCast" | "perSecond";

export type AttackLine = {
  skill: Skill;
  className: string;
  rank: number;
  /** Against one enemy: per hit, hits, cooldown, mana. */
  single: DamageRow;
  /** Most enemies one cast hits; Infinity when it hits everyone in reach. */
  cap: number;
  /** Index i is i + 1 enemies. */
  rows: EnemyCountRow[];
  /** The class weapon's basic attack per second, by enemies, for reference. */
  basicPerSecond: number[];
  basicName: string;
  /** The level is below the skill's required level. */
  locked: boolean;
};

export type RankRow = { rank: number; rows: EnemyCountRow[] };

/** ranks: skill id -> rank; a skill not in it is at its max rank. */
export function compareAttacks(data: SkillData, settings: CompareSettings, ranks: Record<string, number>, target: Target): AttackLine[] {
  return data.skills.filter(isAttack).flatMap((skill) => {
    const line = attackLine(data, skill, settings, ranks[skill.id] ?? skill.maxRank, target);
    return line ? [line] : [];
  });
}

export function attackLine(data: SkillData, skill: Skill, settings: CompareSettings, rank: number, target: Target): AttackLine | null {
  const build = buildFor(data, skill, settings, rank);
  if (!build) return null;
  const table = damageByEnemies(data, build, skill, target);
  let basicName = "";
  const basicPerSecond = Array.from({ length: MAX_TARGETS }, (_, i) => {
    const character = resolveCharacter(data, { ...build, targets: i + 1 });
    if (!character) throw new Error(`No character for class ${build.classKey}`);
    const basic = basicAttackRow(character, data.constants, target);
    basicName = basic.name;
    return basic.perCooldown ?? 0;
  });
  return {
    skill,
    className: className(data, skill),
    rank: build.ranks[skill.id] ?? rank,
    single: table.single,
    cap: table.cap,
    rows: table.rows,
    basicPerSecond,
    basicName,
    locked: settings.level < skill.requiredLevel,
  };
}

/** The skill against 1 to MAX_TARGETS enemies at every rank from 1 to its max, each worked out at that rank. */
export function damageByRank(data: SkillData, skill: Skill, settings: CompareSettings, target: Target): RankRow[] {
  return Array.from({ length: skill.maxRank }, (_, i) => {
    const build = buildFor(data, skill, settings, i + 1);
    return { rank: i + 1, rows: build ? damageByEnemies(data, build, skill, target).rows : [] };
  });
}

export function valueAt(line: AttackLine, enemies: number, metric: Metric): number {
  return line.rows[enemies - 1]?.[metric] ?? 0;
}

/** Best first; ties keep the data's order. */
export function standings(lines: AttackLine[], enemies: number, metric: Metric): AttackLine[] {
  return [...lines].sort((a, b) => valueAt(b, enemies, metric) - valueAt(a, enemies, metric));
}

export function placeOf(lines: AttackLine[], skillId: string, enemies: number, metric: Metric): { place: number; of: number } {
  return { place: standings(lines, enemies, metric).findIndex((l) => l.skill.id === skillId) + 1, of: lines.length };
}

function buildFor(data: SkillData, skill: Skill, settings: CompareSettings, rank: number) {
  const clamped = Math.min(skill.maxRank, Math.max(1, rank));
  const build = skillBuild(data, skill, { level: settings.level, rank: clamped, gear: settings.gear, belt: settings.belt, target: settings.target });
  return build && { ...build, rankPower: settings.rankPower };
}

function className(data: SkillData, skill: Skill): string {
  if (skill.classKey === null) return "Any class";
  return data.classes.find((c) => c.entity.key === skill.classKey)?.name ?? skill.classKey;
}
