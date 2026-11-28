import { describe, expect, test } from "bun:test";
import { buildSnapshot, makeAssetCatalog } from "../model";
import { typeInfo, versionEntry } from "../testing";
import { DEFAULT_BUILD, parseBuild, serializeBuild, type Build } from "./build";
import { bestGear, lineageOf, rankOf, resolveCharacter } from "./character";
import { attackRow, basicAttack, basicAttackRow, targetCap } from "./damage";
import { loadSkillData, readConstants, type SkillData } from "./data";
import { cooldownAt, expectedHit, mitigation, playerStats, rankPower, roundToInt, EMPTY_STATS, NO_BONUSES } from "./formulas";
import { highestRank, planPoints, ranksAt, sharedRank } from "./planner";
import { nextPointLines, skillLines, supportRows } from "./support";

describe("formulas", () => {
  test("rank power adds 8% per rank above 1", () => {
    expect(rankPower(1)).toBe(1);
    expect(rankPower(10)).toBeCloseTo(1.72);
  });
  test("cooldown shrinks per rank down to the floor, then gear reduction (capped at 25%)", () => {
    const skill = { cooldown: 10, cooldownPerRank: 0.1, minCooldownFraction: 0.6 };
    expect(cooldownAt(skill, 1)).toBe(10);
    expect(cooldownAt(skill, 3)).toBeCloseTo(8);
    expect(cooldownAt(skill, 9)).toBeCloseTo(6);
    expect(cooldownAt(skill, 1, 0.5)).toBeCloseTo(7.5);
  });
  test("player stats at level 15 with no gear", () => {
    const stats = playerStats(15, EMPTY_STATS, NO_BONUSES);
    expect(stats.attackPower).toBe(34);
    expect(stats.critChance).toBeCloseTo(0.08);
  });
  test("expected hit folds in power and crit; mitigation uses K = max(60, 4 x level), magic halves defense", () => {
    const stats = { ...playerStats(1, EMPTY_STATS, NO_BONUSES), critChance: 0.5, critDamage: 2 };
    expect(expectedHit(10, 25, stats)).toBeCloseTo(30);
    expect(mitigation(60, 1, "Physical")).toBeCloseTo(0.5);
    expect(mitigation(60, 1, "Magic")).toBeCloseTo(60 / 90);
    expect(mitigation(60, 1, "True")).toBe(1);
    expect(mitigation(20, 20, "Physical")).toBeCloseTo(0.8);
  });
  test("roundToInt rounds halves to even like Unity", () => {
    expect([roundToInt(2.5), roundToInt(3.5), roundToInt(6.24), roundToInt(6.76)]).toEqual([2, 4, 6, 7]);
  });
});

describe("build URL", () => {
  test("defaults serialize to nothing", () => expect(serializeBuild(DEFAULT_BUILD)).toBe(""));
  test("round-trips", () => {
    const build: Build = { ...DEFAULT_BUILD, classKey: "CLS_mage", level: 20, weapon: 5, ranks: { frost_bolt: 4, blink: 0 }, gear: "none", target: "EN_goblin", targets: 3, buffs: ["mana_shield"], rankPower: false, belt: false, compareRank: 3 };
    expect(parseBuild(serializeBuild(build))).toEqual(build);
  });
  test("clamps junk", () => {
    const build = parseBuild("l=999&n=-4&r=a:x,b:2");
    expect(build.level).toBe(60);
    expect(build.targets).toBe(1);
    expect(build.ranks).toEqual({ b: 2 });
  });
});

const skill = (id: string, fields: Record<string, unknown>) => ({ m_Name: `SK_${id}`, id, displayName: id, maxRank: 10, minCooldownFraction: 1, hits: 1, requiredLevel: 1, ...fields });

function fixture(): SkillData {
  const snapshot = buildSnapshot({
    entry: versionEntry("1"),
    data: new Map([
      ["ClassDefinition", [
        { m_Name: "CLS_novice", id: "novice", displayName: "Adventurer", parent: null, weapons: [] },
        { m_Name: "CLS_warrior", id: "warrior", displayName: "Warrior", parent: "MonoBehaviour:CLS_novice", weapons: [1, 4] },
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
    ]),
    scenes: [],
    typeInfo,
    assets: makeAssetCatalog(null, new Map()),
  });
  const data = loadSkillData(snapshot);
  return { ...data, slotName: (slot) => (slot === 6 ? "MainHand" : slot === 5 ? "OffHand" : `Slot${slot}`) };
}

const warrior: Build = { ...DEFAULT_BUILD, classKey: "CLS_warrior", level: 10 };

describe("character", () => {
  test("lineage includes the parent class, so its skills count", () => {
    const data = fixture();
    const cls = data.classes.find((c) => c.id === "warrior");
    expect(cls && lineageOf(data, cls).map((c) => c.id)).toEqual(["novice", "warrior"]);
  });
  test("best gear per slot respects level, class, weapon and skips cosmetics", () => {
    const data = fixture();
    const character = resolveCharacter(data, warrior);
    expect(character?.weapon).toBe(1);
    expect(character && bestGear(data, character.lineage, 10, 1).map((g) => g.entity.key).sort()).toEqual(["EQ_hat", "EQ_sword"]);
    expect(character?.gearStats.attackPower).toBe(5);
  });
  test("missing ranks mean max rank; passives feed crit; active buffs scale with rank", () => {
    const data = fixture();
    const eye = data.skills.find((s) => s.id === "eye");
    expect(eye && rankOf(warrior, eye)).toBe(10);
    const character = resolveCharacter(data, { ...warrior, buffs: ["cry"], ranks: { cry: 6 } });
    expect(character?.bonuses.passiveCrit).toBe(14);
    expect(character?.bonuses.attackPercent).toBeCloseTo(10 * 1.4);
  });
});

describe("damage", () => {
  test("belt rooms use % of weapon base, otherwise flat damage; rank power optional", () => {
    const data = fixture();
    const slash = data.skills.find((s) => s.id === "slash");
    const character = resolveCharacter(data, { ...warrior, gear: "none" });
    if (!slash || !character) throw new Error("fixture");
    const target = { defense: 0 };
    expect(attackRow(character, slash, data.constants, target, 1).basePerHit).toBe(24);
    const flat = resolveCharacter(data, { ...warrior, gear: "none", belt: false, rankPower: false });
    if (!flat) throw new Error("fixture");
    expect(attackRow(flat, slash, data.constants, target, 5).basePerHit).toBe(68);
  });
  test("per cast counts hits and targets up to the cap; next point is positive", () => {
    const data = fixture();
    const slash = data.skills.find((s) => s.id === "slash");
    const character = resolveCharacter(data, { ...warrior, targets: 5 });
    if (!slash || !character) throw new Error("fixture");
    const row = attackRow(character, slash, data.constants, { defense: 0 }, 3);
    expect(row.targetsHit).toBe(3);
    expect(row.perCast).toBeCloseTo(row.perHit * 3);
    expect(row.perCooldown).toBeCloseTo(row.perCast / 5);
    expect(row.nextPoint?.perCast).toBeGreaterThan(0);
    expect(row.usable).toBe(true);
    expect(targetCap(slash)).toBe(3);
  });
  test("an unlearned skill's next point is its whole rank-1 value", () => {
    const data = fixture();
    const slash = data.skills.find((s) => s.id === "slash");
    const character = resolveCharacter(data, { ...warrior, ranks: { slash: 0 } });
    if (!slash || !character) throw new Error("fixture");
    const row = attackRow(character, slash, data.constants, { defense: 0 });
    expect(row.usable).toBe(false);
    expect(row.learnable).toBe(true);
    expect(row.nextPoint?.perCooldown).toBeCloseTo(row.perCooldown ?? 0);
  });
  test("skills needing another weapon are flagged", () => {
    const data = fixture();
    const cleave = data.skills.find((s) => s.id === "cleave");
    const character = resolveCharacter(data, warrior);
    if (!cleave || !character) throw new Error("fixture");
    expect(attackRow(character, cleave, data.constants, { defense: 0 }).note).toBe("Needs another weapon");
  });
  test("basic sword combo uses the 0.52 scale and finisher", () => {
    const basic = basicAttack("Sword", readConstants({}));
    expect(basic.hits).toEqual([7, 7, 9]);
    expect(basic.cycleSeconds).toBeCloseTo(1.8 / 0.95);
    const data = fixture();
    const character = resolveCharacter(data, warrior);
    expect(character && basicAttackRow(character, data.constants, { defense: 0 }).perCooldown).toBeGreaterThan(0);
  });
});

describe("support and tooltips", () => {
  test("tooltip lines follow SkillText", () => {
    const data = fixture();
    const slash = data.skills.find((s) => s.id === "slash");
    if (!slash) throw new Error("fixture");
    expect(skillLines(slash, 10, data)[0]).toBe("344% weapon damage");
    expect(nextPointLines(slash, 1)[0]).toBe("+16% weapon damage");
    expect(nextPointLines(slash, 10)).toEqual([]);
  });
  test("buffs report damage gain and uptime", () => {
    const data = fixture();
    const character = resolveCharacter(data, warrior);
    if (!character) throw new Error("fixture");
    const rows = supportRows(data, character, data.skills, { defense: 0 });
    const cry = rows.find((r) => r.skill.id === "cry");
    expect(cry?.uptime).toBeCloseTo(0.5);
    expect(cry?.damageGain).toBeGreaterThan(0);
    expect(rows.find((r) => r.skill.id === "eye")?.kind).toBe("Passive");
  });
});

describe("planner", () => {
  test("ranksAt caps each skill at its own max, and 'all max' is the empty map", () => {
    const data = fixture();
    const few = data.skills.map((s) => (s.id === "eye" ? { ...s, maxRank: 5 } : s));
    expect(ranksAt(few, 7)).toMatchObject({ slash: 7, eye: 5 });
    expect(ranksAt(few, highestRank(few))).toEqual({});
  });
  test("sharedRank reads a uniform build and reports mixed ones as null", () => {
    const data = fixture();
    expect(sharedRank({ ...warrior, ranks: ranksAt(data.skills, 4) }, data.skills)).toBe(4);
    expect(sharedRank(warrior, data.skills)).toBe(10);
    expect(sharedRank({ ...warrior, ranks: { slash: 2 } }, data.skills)).toBeNull();
  });
  test("planPoints spends on damage only, best gain first, and reports leftovers", () => {
    const data = fixture();
    const plan = planPoints(data, warrior, 40, { defense: 0 });
    expect(plan.steps[0]?.skill.id).toBe("slash");
    expect(plan.steps.every((s) => s.gain > 0)).toBe(true);
    expect(plan.ranks.cry).toBe(0);
    expect(plan.ranks.cleave).toBe(0);
    expect(plan.ranks.slash).toBe(10);
    expect(plan.ranks.eye).toBe(10);
    expect(plan.leftover).toBe(20);
  });
});
