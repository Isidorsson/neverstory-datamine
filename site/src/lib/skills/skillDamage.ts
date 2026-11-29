// One attack skill's damage against 1 to MAX_TARGETS enemies, for the skill's own page: no build needed, just a level and rank.
import { DEFAULT_BUILD, MAX_TARGETS, type Build, type GearMode } from "./build";
import { availableWeapons, lineageOf, playableClasses, resolveCharacter, weaponAllows } from "./character";
import { attackRow, targetCap, type DamageRow, type Target } from "./damage";
import type { GameClass, Skill, SkillData } from "./data";
import { BELT_SKILL_TARGETS } from "./formulas";

export type SkillDamageOptions = { level: number; rank: number; gear: GearMode; belt: boolean; target: string | null };

export type EnemyCountRow = { enemies: number; perCast: number; perSecond: number | null };

export type SkillDamageTable = {
  /** The skill against one enemy: per hit, hits, cooldown and mana. */
  single: DamageRow;
  /** Most enemies one cast hits; Infinity when it hits everyone in reach. */
  cap: number;
  rows: EnemyCountRow[];
};

/** A build that can use the skill: its own class (or one descending from it) holding a weapon the skill allows. */
export function skillBuild(data: SkillData, skill: Skill, options: SkillDamageOptions): Build | null {
  const gameClass = classFor(data, skill);
  if (!gameClass) return null;
  const weapon = availableWeapons(data, gameClass).find((w) => weaponAllows(skill, w)) ?? DEFAULT_BUILD.weapon;
  return {
    ...DEFAULT_BUILD,
    classKey: gameClass.entity.key,
    weapon,
    level: options.level,
    ranks: { [skill.id]: options.rank },
    gear: options.gear,
    belt: options.belt,
    target: options.target,
  };
}

export function damageByEnemies(data: SkillData, build: Build, skill: Skill, target: Target): SkillDamageTable {
  const rowAt = (enemies: number) => {
    const character = resolveCharacter(data, { ...build, targets: enemies });
    if (!character) throw new Error(`No character for class ${build.classKey}`);
    return attackRow(character, skill, data.constants, target);
  };
  const single = rowAt(1);
  const rows = Array.from({ length: MAX_TARGETS }, (_, i) => {
    const row = rowAt(i + 1);
    return { enemies: i + 1, perCast: row.perCast, perSecond: row.perCooldown };
  });
  return { single, cap: targetCap(skill, build.belt ? BELT_SKILL_TARGETS : Number.POSITIVE_INFINITY), rows };
}

function classFor(data: SkillData, skill: Skill): GameClass | undefined {
  const candidates = playableClasses(data).filter(
    (c) => skill.classKey === null || lineageOf(data, c).some((l) => l.entity.key === skill.classKey),
  );
  return candidates.find((c) => availableWeapons(data, c).some((w) => weaponAllows(skill, w))) ?? candidates[0];
}
