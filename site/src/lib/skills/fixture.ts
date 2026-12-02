// Test data for the skill planner: a two-tier warrior line with an attack, a two-hander attack, a buff and a passive.
import { buildSnapshot, makeAssetCatalog } from "../model";
import type { TypeSchema } from "../schemas";
import { SCHEMA, versionEntry } from "../testing";
import { TypeInfo } from "../typeinfo";
import { loadSkillData, type SkillData } from "./data";

type Rec = Record<string, unknown>;

const defaults = (values: Record<string, number>) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { type: "float", default: value }]));
const constants = (values: Record<string, number>) =>
  Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { type: "float", value }]));

/** A client whose player classes carry code defaults, as schema.json records them. Scenes override these. */
export const PLAYER_CLASSES: TypeSchema["classes"] = {
  PlayerCombat: {
    base: "MonoBehaviour",
    fields: defaults({
      beltAtkUnarmed: 6, beltAtkSword: 12, beltAtkTwoHand: 16, beltAtkBow: 15, beltAtkWand: 16,
      beltBasicSword: 14, beltBasicBow: 14, beltBasicWand: 13, beltMeleeDamageScale: 0.52, beltMeleeSpeed: 0.95,
      beltTapInterval: 0.5, beltFinisherInterval: 0.8, beltFinisherDamage: 1.4, beltTwoHandPace: 1.35,
      beltBowTap: 1.25, beltWandTap: 1.6, beltSecondaryDamage: 0.5, beltWandSplashTargets: 2,
    }),
    constants: constants({ MeleeMaxTargets: 2, SwordMaxTargets: 3, SwordSecondaryShare: 0.5, SwordThirdShare: 0.25 }),
  },
  PlayerStats: {
    base: "MonoBehaviour",
    fields: defaults({
      baseHealth: 110, healthPerLevel: 14, baseAttack: 6, attackPerLevel: 2, baseSpell: 6, spellPerLevel: 2,
      baseDefense: 2, defensePerLevel: 1, baseCrit: 0.08, critDamage: 1.5, regenPer5: 0.03,
    }),
  },
  Experience: { base: "MonoBehaviour", fields: defaults({ baseXp: 100, maxLevel: 30 }) },
  PlayerMana: { base: "MonoBehaviour", fields: defaults({ baseMax: 60, perLevel: 5, regenInCombatPer5: 0.015, regenOutOfCombatPer5: 0.03 }) },
};

export const plannerTypeInfo = new TypeInfo({ ...SCHEMA, classes: { ...SCHEMA.classes, ...PLAYER_CLASSES } });

export const skill = (id: string, fields: Record<string, unknown>) => ({ m_Name: `SK_${id}`, id, displayName: id, maxRank: 10, minCooldownFraction: 1, hits: 1, requiredLevel: 1, ...fields });

/** extra adds records to the base set, by type name. */
export function fixture(extra: Record<string, Rec[]> = {}): SkillData {
  const base: [string, Rec[]][] = [
      ["ClassDefinition", [
        { m_Name: "CLS_novice", id: "novice", displayName: "Adventurer", parent: null, weapons: [] },
        { m_Name: "CLS_warrior", id: "warrior", displayName: "Warrior", parent: "MonoBehaviour:CLS_novice", requiredLevel: 10, weapons: [1, 4] },
      ]],
      ["SkillDefinition", [
        skill("slash", { requiredClass: "MonoBehaviour:CLS_warrior", effect: 1, damage: 68, damagePercent: 200, cooldown: 5, manaCost: 10, requiredWeapons: [1], maxTargets: 3 }),
        skill("cleave", { requiredClass: "MonoBehaviour:CLS_warrior", effect: 1, damagePercent: 100, hits: 3, cooldown: 10, requiredWeapons: [4] }),
        skill("cry", { requiredClass: "MonoBehaviour:CLS_warrior", effect: 2, cooldown: 60, statusEffect: "MonoBehaviour:SE_cry" }),
        skill("eye", { requiredClass: "MonoBehaviour:CLS_novice", effect: 7, passive: { crit: 5 }, passivePerRank: { crit: 1 } }),
      ]],
      ["StatusEffectDefinition", [{ m_Name: "SE_cry", displayName: "Cry", duration: 30, attackPercent: 10 }]],
      ["EquipmentDefinition", [
        { m_Name: "EQ_sword", displayName: "Sword", slot: 6, weaponType: 1, requiredLevel: 1, classId: "warrior", stats: { attackPower: 5 } },
        { m_Name: "EQ_big", displayName: "Big sword", slot: 6, weaponType: 1, requiredLevel: 20, classId: "warrior", stats: { attackPower: 50 } },
        { m_Name: "EQ_great", displayName: "Greatsword", slot: 6, weaponType: 4, requiredLevel: 1, stats: { attackPower: 9 } },
        { m_Name: "EQ_hat", displayName: "Hat", slot: 2, requiredLevel: 1, stats: { meleePower: 2 } },
        { m_Name: "EQ_wig", displayName: "Wig", slot: 0, requiredLevel: 1, cosmetic: true, stats: { attackPower: 99 } },
      ]],
  ];
  const records = new Map(base);
  for (const [type, extras] of Object.entries(extra)) records.set(type, [...(records.get(type) ?? []), ...extras]);
  const snapshot = buildSnapshot({
    entry: versionEntry("1"),
    data: records,
    scenes: [],
    typeInfo: plannerTypeInfo,
    assets: makeAssetCatalog(null, new Map()),
  });
  const data = loadSkillData(snapshot);
  return { ...data, slotName: (slot) => (slot === 6 ? "MainHand" : slot === 5 ? "OffHand" : `Slot${slot}`) };
}

