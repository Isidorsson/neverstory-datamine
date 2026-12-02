// Typed views of the records the skill planner needs: skills, classes, buffs, gear and the player's combat numbers.
// Records are untyped JSON, so every field is read through a defaulting accessor here and trusted after.
import type { Entity, Snapshot } from "../model";
import { xpCurve } from "../progression";
import { parseRef } from "../refs";
import type { TypeInfo } from "../typeinfo";
import { EMPTY_STATS, type DamageType, type PlayerBase, type StatBlock } from "./formulas";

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
  /** Side-view rooms: each hit also lands on the nearest enemies around its victim, as the wand bolt does. */
  splashesLikeBolt: boolean;
  /** How many enemies each hit splashes to; 0 means the wand bolt's count. */
  splashTargets: number;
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
 * The client's combat numbers for the player, as the client gives them: the Player's components in the scenes
 * (the serialized values the game runs with), else the code defaults recorded in the schema.
 * weaponBase: what a skill's "% weapon damage" is a percent of. Most of the rest describe side-view (belt) basic attacks.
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
  /** Share of each sword-stance swing's damage per enemy hit, nearest first; its length is the target cap. */
  swordTargetShares: number[];
  /** The same for unarmed swings. */
  unarmedTargetShares: number[];
  player: PlayerBase;
};

/** The Player's components that carry combat numbers, as a scene stores them. */
export type PlayerComponents = Partial<Record<"PlayerCombat" | "PlayerStats" | "PlayerMana", Record<string, unknown>>>;

export type SkillData = {
  skills: Skill[];
  classes: GameClass[];
  effects: Map<string, StatusEffect>;
  gear: Gear[];
  constants: CombatConstants;
  /** The highest level a player can reach (Experience.maxLevel). */
  maxLevel: number;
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
    maxLevel: clientNumber(xpCurve(snapshot)?.maxLevel, "Experience.maxLevel"),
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
    splashesLikeBolt: num(r.splashesLikeBolt) > 0,
    splashTargets: num(r.splashTargets),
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

export function readConstants(scene: PlayerComponents, typeInfo: TypeInfo): CombatConstants {
  const value = (component: keyof PlayerComponents, field: string) =>
    clientNumber(scene[component]?.[field] ?? typeInfo.fieldDefault(component, field), `${component}.${field}`);
  const combat = (field: string) => value("PlayerCombat", field);
  const sword = combat("beltAtkSword");
  return {
    weaponBase: {
      Unarmed: combat("beltAtkUnarmed"),
      Sword: sword,
      SwordShield: sword,
      TwoHanded: combat("beltAtkTwoHand"),
      Bow: combat("beltAtkBow"),
      Wand: combat("beltAtkWand"),
    },
    basicSword: combat("beltBasicSword"),
    basicBow: combat("beltBasicBow"),
    basicWand: combat("beltBasicWand"),
    meleeDamageScale: combat("beltMeleeDamageScale"),
    meleeSpeed: combat("beltMeleeSpeed"),
    tapInterval: combat("beltTapInterval"),
    finisherInterval: combat("beltFinisherInterval"),
    finisherDamage: combat("beltFinisherDamage"),
    twoHandPace: combat("beltTwoHandPace"),
    bowTap: combat("beltBowTap"),
    wandTap: combat("beltWandTap"),
    secondaryDamage: combat("beltSecondaryDamage"),
    wandSplashTargets: combat("beltWandSplashTargets"),
    ...meleeTargetShares(typeInfo),
    player: readPlayerBase(value),
  };
}

function readPlayerBase(value: (component: keyof PlayerComponents, field: string) => number): PlayerBase {
  const stats = (field: string) => value("PlayerStats", field);
  const mana = (field: string) => value("PlayerMana", field);
  return {
    baseHealth: stats("baseHealth"),
    healthPerLevel: stats("healthPerLevel"),
    baseAttack: stats("baseAttack"),
    attackPerLevel: stats("attackPerLevel"),
    baseSpell: stats("baseSpell"),
    spellPerLevel: stats("spellPerLevel"),
    baseDefense: stats("baseDefense"),
    defensePerLevel: stats("defensePerLevel"),
    baseCrit: stats("baseCrit"),
    critDamage: stats("critDamage"),
    hpRegenPer5: stats("regenPer5"),
    baseMana: mana("baseMax"),
    manaPerLevel: mana("perLevel"),
    mpRegenInCombat: mana("regenInCombatPer5"),
    mpRegenOutOfCombat: mana("regenOutOfCombatPer5"),
  };
}

/**
 * PlayerCombat consts, which no scene carries: every melee basic hits MeleeMaxTargets enemies at full damage.
 * Clients with SwordMaxTargets (0.1.56 on) let sword stances hit that many, the second and third taking a share.
 */
function meleeTargetShares(typeInfo: TypeInfo): Pick<CombatConstants, "swordTargetShares" | "unarmedTargetShares"> {
  const constant = (name: string) => typeInfo.constant("PlayerCombat", name);
  const required = (name: string) => clientNumber(constant(name), `PlayerCombat.${name}`);
  const unarmed = Array.from({ length: required("MeleeMaxTargets") }, () => 1);
  if (constant("SwordMaxTargets") === undefined) return { swordTargetShares: unarmed, unarmedTargetShares: unarmed };
  const shares = [1, required("SwordSecondaryShare"), required("SwordThirdShare")];
  const swordTargetShares = Array.from({ length: required("SwordMaxTargets") }, (_, i) => shares[Math.min(i, shares.length - 1)] ?? 1);
  return { swordTargetShares, unarmedTargetShares: unarmed };
}

function findConstants(snapshot: Snapshot): CombatConstants {
  return readConstants(playerComponents(snapshot), snapshot.typeInfo);
}

function playerComponents(snapshot: Snapshot): PlayerComponents {
  for (const scene of snapshot.scenes) {
    for (const placed of scene.placed) {
      if (typeof placed.components.PlayerCombat?.beltAtkSword === "number") return placed.components;
    }
  }
  return {};
}

/** A combat number the planner cannot do without: missing means the miner or the client changed, so stop loudly. */
function clientNumber(value: unknown, name: string): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  throw new Error(`Skill planner: no ${name} in the scene or the client defaults (schema.json)`);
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
