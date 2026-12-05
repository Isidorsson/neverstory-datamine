// Resolves a Build against the data: class lineage, weapon, equipped gear, skill ranks and the resulting stats.
import { attributeStats } from "./attributes";
import type { Build } from "./build";
import { EMPTY_STATS, perRank, playerStats, rankPower, type Bonuses, type PlayerStats, type StatBlock } from "./formulas";
import { stanceOf, type GameClass, type Gear, type Skill, type SkillData, type Stance, type StatusEffect } from "./data";

export type Character = {
  build: Build;
  gameClass: GameClass;
  /** The class and every class it advanced from: their skills are all available. */
  lineage: GameClass[];
  weapon: number;
  stance: Stance;
  gear: Gear[];
  /** Flat stats from gear and attribute points. */
  flatStats: StatBlock;
  activeEffects: { skill: Skill; effect: StatusEffect }[];
  /** Summed passive bonuses of learned skills, by PassiveBonus field (hpPercent, mpPer5, ...). */
  passives: Record<string, number>;
  bonuses: Bonuses;
  stats: PlayerStats;
};

const MAIN_HAND = "MainHand";
const OFF_HAND = "OffHand";
const SHIELD = 6;

/** Weapons that can go in the main hand: shields are off-hand only. */
export function weaponChoices(gameClass: GameClass): number[] {
  const main = gameClass.weapons.filter((w) => w !== SHIELD);
  return main.length ? main : [0];
}

/** Whether this version has any wearable item of the weapon type. Unarmed always counts. */
export function weaponHasItems(data: SkillData, weapon: number): boolean {
  return weapon === 0 || data.gear.some((g) => !g.cosmetic && g.weaponType === weapon);
}

/** The class's main-hand weapons that have items in this version; all of them when none do. */
export function availableWeapons(data: SkillData, gameClass: GameClass): number[] {
  const choices = weaponChoices(gameClass);
  const real = choices.filter((w) => weaponHasItems(data, w));
  return real.length ? real : choices;
}

export function rankOf(build: Build, skill: Skill): number {
  const chosen = build.ranks[skill.id];
  return Math.min(skill.maxRank, Math.max(0, chosen ?? 0));
}

/** Classes a player can be: everything but the root class, or the root if it is all there is. */
export function playableClasses(data: SkillData): GameClass[] {
  const withParent = data.classes.filter((c) => c.parentKey);
  return (withParent.length ? withParent : data.classes).sort((a, b) => a.name.localeCompare(b.name));
}

export function lineageOf(data: SkillData, gameClass: GameClass): GameClass[] {
  const byKey = new Map(data.classes.map((c) => [c.entity.key, c]));
  const chain: GameClass[] = [];
  for (let current: GameClass | undefined = gameClass; current && chain.length < 10; current = current.parentKey ? byKey.get(current.parentKey) : undefined) {
    chain.push(current);
  }
  return chain.reverse();
}

export function skillsFor(data: SkillData, lineage: GameClass[]): Skill[] {
  const keys = new Set(lineage.map((c) => c.entity.key));
  return data.skills
    .filter((s) => s.classKey === null || keys.has(s.classKey))
    .sort((a, b) => a.requiredLevel - b.requiredLevel || a.name.localeCompare(b.name));
}

export function weaponAllows(skill: Skill, weapon: number): boolean {
  return skill.weapons.length === 0 || skill.weapons.includes(weapon);
}

/** Learned, high enough level, and usable with the current weapon. */
export function isUsable(character: Character, skill: Skill): boolean {
  return rankOf(character.build, skill) > 0 && character.build.level >= skill.requiredLevel && weaponAllows(skill, character.weapon);
}

export function resolveCharacter(data: SkillData, build: Build): Character | null {
  const classes = playableClasses(data);
  const gameClass = classes.find((c) => c.entity.key === build.classKey) ?? classes[0];
  if (!gameClass) return null;
  const lineage = lineageOf(data, gameClass);
  const choices = availableWeapons(data, gameClass);
  const weapon = choices.includes(build.weapon) ? build.weapon : (choices[0] ?? 0);
  const gear = build.gear === "best" ? bestGear(data, lineage, build.level, weapon) : [];
  const flatStats = sumStats([...gear.map((g) => g.stats), attributeStats(build.attributes)]);
  const stance = gear.some((g) => g.weaponType === SHIELD) && stanceOf(weapon) === "Sword" ? "SwordShield" : stanceOf(weapon);
  const base = { build, gameClass, lineage, weapon, stance, gear, flatStats };
  const skills = skillsFor(data, lineage).filter((s) => build.level >= s.requiredLevel && rankOf(build, s) > 0);
  const activeEffects = skills.flatMap((skill) => {
    const effect = skill.statusEffectKey ? data.effects.get(skill.statusEffectKey) : undefined;
    // The client applies buffs at their base values; the tooltip's per-rank growth follows the same toggle as damage.
    const rank = build.rankPower ? rankOf(build, skill) : 1;
    return effect && build.buffs.includes(skill.id) ? [{ skill, effect: scaledEffect(effect, rank) }] : [];
  });
  const passives = passiveTotals(build, skills);
  const bonuses = bonusesFrom(passives, activeEffects.map((a) => a.effect));
  return { ...base, activeEffects, passives, bonuses, stats: playerStats(build.level, flatStats, bonuses, data.constants.player) };
}

/** Tooltip scaling of a buff at a rank: combat stats grow with rank power, utility values and duration do not. */
export function scaledEffect(effect: StatusEffect, rank: number): StatusEffect {
  const p = rankPower(rank);
  return {
    ...effect,
    attackPercent: effect.attackPercent * p,
    defensePercent: effect.defensePercent * p,
    critPercent: effect.critPercent * p,
    damageTakenPercent: effect.damageTakenPercent * p,
    manaShield: effect.manaShield * p,
    healthPerSecond: effect.healthPerSecond * p,
  };
}

function passiveTotals(build: Build, skills: Skill[]): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const s of skills.filter((skill) => skill.effect === "Passive")) {
    for (const field of new Set([...Object.keys(s.passive), ...Object.keys(s.passivePerRank)])) {
      totals[field] = (totals[field] ?? 0) + perRank(s.passive[field] ?? 0, s.passivePerRank[field] ?? 0, rankOf(build, s));
    }
  }
  return totals;
}

function bonusesFrom(passives: Record<string, number>, effects: StatusEffect[]): Bonuses {
  return {
    attackPercent: effects.reduce((total, e) => total + e.attackPercent, 0),
    critPercent: effects.reduce((total, e) => total + e.critPercent, 0),
    passiveCrit: passives.crit ?? 0,
    passiveCritDamage: passives.critDamage ?? 0,
  };
}

/** Per slot, the wearable non-cosmetic item with the most damage for this weapon. */
export function bestGear(data: SkillData, lineage: GameClass[], level: number, weapon: number): Gear[] {
  const classKeys = new Set(lineage.map((c) => c.entity.key));
  const stance = stanceOf(weapon);
  const wearable = data.gear.filter((g) => {
    if (g.cosmetic || g.requiredLevel > level || !hasStats(g.stats)) return false;
    if (g.classKey && !classKeys.has(g.classKey)) return false;
    const slot = data.slotName(g.slot);
    if (slot === MAIN_HAND) return g.weaponType === weapon;
    if (slot === OFF_HAND) return stance === "Sword" && g.weaponType === SHIELD;
    return true;
  });
  const bySlot = new Map<number, Gear>();
  for (const item of wearable) {
    const current = bySlot.get(item.slot);
    if (!current || gearScore(item.stats, stance) > gearScore(current.stats, stance)) bySlot.set(item.slot, item);
  }
  return [...bySlot.values()];
}

/** Damage-first ranking: the power stat the weapon uses, then crit, then toughness as a tie-breaker. */
export function gearScore(stats: StatBlock, stance: Stance): number {
  const power =
    stance === "Wand" ? stats.spellPower : stats.attackPower + (stance === "Bow" ? stats.rangedPower : stats.meleePower);
  return power * 10 + stats.critChance * 1000 + stats.critDamage * 100 + stats.defense + stats.health * 0.1;
}

function hasStats(stats: StatBlock): boolean {
  return Object.values(stats).some((v) => v !== 0);
}

export function sumStats(blocks: StatBlock[]): StatBlock {
  const total = { ...EMPTY_STATS };
  for (const block of blocks) for (const key of Object.keys(total) as (keyof StatBlock)[]) total[key] += block[key];
  return total;
}
