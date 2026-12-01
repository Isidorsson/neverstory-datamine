// Typed views of the records the skill planner needs: skills, classes, buffs, gear and the player's weapon constants.
// Records are untyped JSON, so every field is read through a defaulting accessor here and trusted after.
import type { Entity, Snapshot } from "../model";
import { parseRef } from "../refs";
import { EMPTY_STATS, type DamageType, type StatBlock } from "./formulas";

export type SkillEffect = "Dash" | "Strike" | "Buff" | "Heal" | "Rest" | "Campfire" | "Shot" | "Passive" | "Taunt" | "Unknown";
export type Stance = "Unarmed" | "Sword" | "SwordShield" | "TwoHanded" | "Bow" | "Wand";

export type Skill = {
  entity: Entity;
  id: string;
  name: string;
  description: string;
  classKey: string | null;
  effect: SkillEffect;
  damageType: DamageType;
  damage: number;
  damagePercent: number;
  hits: number;
  cooldown: number;
  cooldownPerRank: number;
  minCooldownFraction: number;
  manaCost: number;
  maxRank: number;
  freeRank: number;
  requiredLevel: number;
  weapons: number[];
  maxTargets: number;
  pierce: number;
  explosionRadius: number;
  reach: number;
  slowPercent: number;
  slowTime: number;
  stunTime: number;
  statusEffectKey: string | null;
  passive: Record<string, number>;
  passivePerRank: Record<string, number>;
  restHp: number;
  restHpPerRank: number;
  restMp: number;
  restMpPerRank: number;
  fireRestBonus: number;
  fireRestBonusPerRank: number;
  healFraction: number;
  tauntRadius: number;
  tauntRadiusPerRank: number;
  tauntTime: number;
  tauntTimePerRank: number;
  dashDistance: number;
  distancePerRank: number;
};

export type GameClass = { entity: Entity; id: string; name: string; parentKey: string | null; requiredLevel: number; weapons: number[] };

export type StatusEffect = {
  key: string;
  name: string;
  duration: number;
  attackPercent: number;
  defensePercent: number;
  critPercent: number;
  dodgePercent: number;
  damageTakenPercent: number;
  manaShield: number;
  moveSpeedPercent: number;
  healthPerSecond: number;
  expPercent: number;
};

export type Gear = { entity: Entity; slot: number; requiredLevel: number; classKey: string | null; weaponType: number; cosmetic: boolean; stats: StatBlock };

/**
 * Side-view (belt) room combat numbers, read from the Player's PlayerCombat component in the scenes.
 * weaponBase: what a skill's "% weapon damage" is a percent of. Most of the rest describe basic attacks.
 * hpRegenPer5 comes from the same Player's PlayerStats: the serialized value, which overrides the code default.
 */
export type CombatConstants = {
  weaponBase: Record<Stance, number>;
  basicSword: number;
  basicBow: number;
  basicWand: number;
  meleeDamageScale: number;
  meleeSpeed: number;
  tapInterval: number;
  finisherInterval: number;
  finisherDamage: number;
  twoHandPace: number;
  bowTap: number;
  wandTap: number;
  secondaryDamage: number;
  wandSplashTargets: number;
  /** Share of max mana regained as health per regen tick out of combat (PlayerStats.regenPer5). */
  hpRegenPer5: number;
};

// The belt* field defaults on PlayerCombat.cs and PlayerStats.regenPer5, used when no scene carries the components.
const DEFAULT_CONSTANTS: CombatConstants = {
  weaponBase: { Unarmed: 6, Sword: 12, SwordShield: 12, TwoHanded: 16, Bow: 15, Wand: 16 },
  basicSword: 14,
  basicBow: 14,
  basicWand: 13,
  meleeDamageScale: 0.52,
  meleeSpeed: 0.95,
  tapInterval: 0.5,
  finisherInterval: 0.8,
  finisherDamage: 1.4,
  twoHandPace: 1.35,
  bowTap: 1.25,
  wandTap: 1.6,
  secondaryDamage: 0.5,
  wandSplashTargets: 2,
  hpRegenPer5: 0.03,
};

export type SkillData = {
  skills: Skill[];
  classes: GameClass[];
  effects: Map<string, StatusEffect>;
  gear: Gear[];
  constants: CombatConstants;
  weaponName: (type: number) => string;
  slotName: (slot: number) => string;
};

const SKILL_EFFECTS: SkillEffect[] = ["Dash", "Strike", "Buff", "Heal", "Rest", "Campfire", "Shot", "Passive", "Taunt"];
const DAMAGE_TYPES: DamageType[] = ["Physical", "Magic", "True"];
/** WeaponType enum (Equipment): which stance a weapon puts the player in. */
const STANCE_BY_WEAPON: Record<number, Stance> = { 0: "Unarmed", 1: "Sword", 2: "Wand", 3: "Bow", 4: "TwoHanded", 5: "Wand", 6: "SwordShield" };

export function stanceOf(weaponType: number): Stance {
  return STANCE_BY_WEAPON[weaponType] ?? "Unarmed";
}

export function loadSkillData(snapshot: Snapshot): SkillData {
  const of = (type: string) => snapshot.types.get(type) ?? [];
  return {
    skills: of("SkillDefinition").map(toSkill),
    classes: of("ClassDefinition").map(toClass),
    effects: new Map(of("StatusEffectDefinition").map((e) => [e.key, toEffect(e)])),
    gear: of("EquipmentDefinition").map(toGear),
    constants: findConstants(snapshot),
    weaponName: (type) => snapshot.typeInfo.enumLabel("WeaponType", type),
    slotName: (slot) => snapshot.typeInfo.enumLabel("EquipmentSlot", slot),
  };
}

function toSkill(entity: Entity): Skill {
  const r = entity.record;
  return {
    entity,
    id: str(r.id) || entity.key,
    name: entity.label,
    description: str(r.description),
    classKey: refKey(r.requiredClass),
    effect: SKILL_EFFECTS[num(r.effect)] ?? "Unknown",
    damageType: DAMAGE_TYPES[num(r.damageType)] ?? "Physical",
    damage: num(r.damage),
    damagePercent: num(r.damagePercent),
    hits: Math.max(1, num(r.hits)),
    cooldown: num(r.cooldown),
    cooldownPerRank: num(r.cooldownPerRank),
    minCooldownFraction: num(r.minCooldownFraction, 1),
    manaCost: num(r.manaCost),
    maxRank: Math.max(1, num(r.maxRank, 1)),
    freeRank: num(r.freeRank),
    requiredLevel: num(r.requiredLevel, 1),
    weapons: numbers(r.requiredWeapons),
    maxTargets: num(r.maxTargets),
    pierce: num(r.pierce),
    explosionRadius: num(r.explosionRadius),
    reach: num(r.reach),
    slowPercent: num(r.slowPercent),
    slowTime: num(r.slowTime),
    stunTime: num(r.stunTime),
    statusEffectKey: refKey(r.statusEffect),
    passive: numberRecord(r.passive),
    passivePerRank: numberRecord(r.passivePerRank),
    restHp: num(r.restHp),
    restHpPerRank: num(r.restHpPerRank),
    restMp: num(r.restMp),
    restMpPerRank: num(r.restMpPerRank),
    fireRestBonus: num(r.fireRestBonus),
    fireRestBonusPerRank: num(r.fireRestBonusPerRank),
    healFraction: num(r.healFraction),
    tauntRadius: num(r.tauntRadius),
    tauntRadiusPerRank: num(r.tauntRadiusPerRank),
    tauntTime: num(r.tauntTime),
    tauntTimePerRank: num(r.tauntTimePerRank),
    dashDistance: num(r.dashDistance),
    distancePerRank: num(r.distancePerRank),
  };
}

function toClass(entity: Entity): GameClass {
  const r = entity.record;
  return { entity, id: str(r.id) || entity.key, name: entity.label, parentKey: refKey(r.parent), requiredLevel: num(r.requiredLevel, 1), weapons: numbers(r.weapons) };
}

function toEffect(entity: Entity): StatusEffect {
  const r = entity.record;
  return {
    key: entity.key,
    name: entity.label,
    duration: num(r.duration),
    attackPercent: num(r.attackPercent),
    defensePercent: num(r.defensePercent),
    critPercent: num(r.critPercent),
    dodgePercent: num(r.dodgePercent),
    damageTakenPercent: num(r.damageTakenPercent),
    manaShield: num(r.manaShield),
    moveSpeedPercent: num(r.moveSpeedPercent),
    healthPerSecond: num(r.healthPerSecond),
    expPercent: num(r.expPercent),
  };
}

function toGear(entity: Entity): Gear {
  const r = entity.record;
  const stats = numberRecord(r.stats);
  return {
    entity,
    slot: num(r.slot),
    requiredLevel: num(r.requiredLevel, 1),
    classKey: classKeyFromId(str(r.classId)),
    weaponType: num(r.weaponType),
    cosmetic: r.cosmetic === true,
    stats: { ...EMPTY_STATS, ...pick(stats, Object.keys(EMPTY_STATS)) },
  };
}

export function readConstants(combat: Record<string, unknown>, stats: Record<string, unknown> = {}): CombatConstants {
  const d = DEFAULT_CONSTANTS;
  const base = d.weaponBase;
  const sword = num(combat.beltAtkSword, base.Sword);
  return {
    weaponBase: {
      Unarmed: num(combat.beltAtkUnarmed, base.Unarmed),
      Sword: sword,
      SwordShield: sword,
      TwoHanded: num(combat.beltAtkTwoHand, base.TwoHanded),
      Bow: num(combat.beltAtkBow, base.Bow),
      Wand: num(combat.beltAtkWand, base.Wand),
    },
    basicSword: num(combat.beltBasicSword, d.basicSword),
    basicBow: num(combat.beltBasicBow, d.basicBow),
    basicWand: num(combat.beltBasicWand, d.basicWand),
    meleeDamageScale: num(combat.beltMeleeDamageScale, d.meleeDamageScale),
    meleeSpeed: num(combat.beltMeleeSpeed, d.meleeSpeed),
    tapInterval: num(combat.beltTapInterval, d.tapInterval),
    finisherInterval: num(combat.beltFinisherInterval, d.finisherInterval),
    finisherDamage: num(combat.beltFinisherDamage, d.finisherDamage),
    twoHandPace: num(combat.beltTwoHandPace, d.twoHandPace),
    bowTap: num(combat.beltBowTap, d.bowTap),
    wandTap: num(combat.beltWandTap, d.wandTap),
    secondaryDamage: num(combat.beltSecondaryDamage, d.secondaryDamage),
    wandSplashTargets: num(combat.beltWandSplashTargets, d.wandSplashTargets),
    hpRegenPer5: num(stats.regenPer5, d.hpRegenPer5),
  };
}

function findConstants(snapshot: Snapshot): CombatConstants {
  for (const scene of snapshot.scenes) {
    for (const placed of scene.placed) {
      const combat = placed.components.PlayerCombat;
      if (combat && typeof combat.beltAtkSword === "number") return readConstants(combat, placed.components.PlayerStats ?? {});
    }
  }
  return readConstants({});
}

/** Gear stores the class as its id ("warrior"); classes are keyed by asset name ("CLS_warrior"). */
function classKeyFromId(id: string): string | null {
  return id ? `CLS_${id}` : null;
}

function refKey(value: unknown): string | null {
  return parseRef(value)?.name ?? null;
}

function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function numbers(value: unknown): number[] {
  return Array.isArray(value) ? value.filter((v): v is number => typeof v === "number") : [];
}

function numberRecord(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, number] => typeof entry[1] === "number"));
}

function pick(record: Record<string, number>, keys: string[]): Record<string, number> {
  return Object.fromEntries(keys.filter((k) => k in record).map((k) => [k, record[k] ?? 0]));
}
