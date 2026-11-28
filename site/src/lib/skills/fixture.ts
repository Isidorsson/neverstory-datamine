// Test data for the skill planner: a two-tier warrior line with an attack, a two-hander attack, a buff and a passive.
import { buildSnapshot, makeAssetCatalog } from "../model";
import { typeInfo, versionEntry } from "../testing";
import { loadSkillData, type SkillData } from "./data";

type Rec = Record<string, unknown>;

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
    typeInfo,
    assets: makeAssetCatalog(null, new Map()),
  });
  const data = loadSkillData(snapshot);
  return { ...data, slotName: (slot) => (slot === 6 ? "MainHand" : slot === 5 ? "OffHand" : `Slot${slot}`) };
}

