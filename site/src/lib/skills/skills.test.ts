import { describe, expect, test } from "bun:test";
import { DEFAULT_BUILD, parseBuild, serializeBuild, type Build } from "./build";
import { bestGear, lineageOf, rankOf, resolveCharacter } from "./character";
import { attackRow, basicAttack, basicAttackRow, manaLimitedDps, targetCap } from "./damage";
import { readConstants } from "./data";
import { TypeInfo } from "../typeinfo";
import { fixture, PLAYER_CLASSES, plannerTypeInfo, skill } from "./fixture";
import { cooldownAt, expectedHit, mitigation, playerStats, rankPower, roundToInt, EMPTY_STATS, NO_BONUSES } from "./formulas";
import { NO_ATTRIBUTES } from "./attributes";
import { planLevels } from "./planner";
import { nextPointLines, skillKind, skillLines } from "./support";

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
    const stats = playerStats(15, EMPTY_STATS, NO_BONUSES, fixture().constants.player);
    expect(stats.attackPower).toBe(34);
    expect(stats.critChance).toBeCloseTo(0.08);
  });
  test("expected hit folds in power and crit; mitigation uses K = max(60, 4 x level), magic halves defense", () => {
    const stats = { ...playerStats(1, EMPTY_STATS, NO_BONUSES, fixture().constants.player), critChance: 0.5, critDamage: 2 };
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
  test("defaults serialize to nothing", () => expect(serializeBuild({ ...DEFAULT_BUILD, level: 15 }, 15)).toBe(""));
  test("round-trips", () => {
    const build: Build = { ...DEFAULT_BUILD, classKey: "CLS_mage", level: 20, weapon: 5, ranks: { frost_bolt: 4 }, attributes: { str: 1, dex: 0, int: 12, vit: 5 }, gear: "none", target: "EN_goblin", targets: 3, rankPower: false, belt: false, fight: 120 };
    expect(parseBuild(serializeBuild(build, 30), 30)).toEqual(build);
  });
  test("unlearned skills and unspent attributes stay out of the URL", () => {
    expect(serializeBuild({ ...DEFAULT_BUILD, level: 15, ranks: { a: 0, b: 2 } }, 15)).toBe("r=b%3A2");
  });
  test("the default level is the client's cap", () => {
    expect(parseBuild("", 10).level).toBe(10);
    expect(parseBuild("", 15).level).toBe(15);
  });
  test("attributes parse as four counts, junk as none", () => {
    expect(parseBuild("a=3.0.2.9", 15).attributes).toEqual({ str: 3, dex: 0, int: 2, vit: 9 });
    expect(parseBuild("a=x.-1", 15).attributes).toEqual(NO_ATTRIBUTES);
  });
  test("clamps junk", () => {
    const build = parseBuild("l=999&n=-4&r=a:x,b:2", 15);
    expect(build.level).toBe(15);
    expect(build.targets).toBe(1);
    expect(build.ranks).toEqual({ b: 2 });
  });
});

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
    expect(character?.flatStats.attackPower).toBe(5);
  });
  test("missing ranks mean not learned; passives feed crit; active buffs scale with rank", () => {
    const data = fixture();
    const eye = data.skills.find((s) => s.id === "eye");
    expect(eye && rankOf(warrior, eye)).toBe(0);
    expect(eye && rankOf({ ...warrior, ranks: { eye: 99 } }, eye)).toBe(10);
    const character = resolveCharacter(data, { ...warrior, buffs: ["cry"], ranks: { cry: 6, eye: 10 } });
    expect(character?.bonuses.passiveCrit).toBe(14);
    expect(character?.bonuses.attackPercent).toBeCloseTo(10 * 1.4);
  });
  test("with the rank-power toggle off, buffs apply their base values like the client", () => {
    const character = resolveCharacter(fixture(), { ...warrior, buffs: ["cry"], ranks: { cry: 6 }, rankPower: false });
    expect(character?.bonuses.attackPercent).toBe(10);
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
    expect(targetCap(slash, 5)).toBe(3);
  });
  test("a strike with no cap of its own hits at most 5 in side-view rooms, every enemy in reach elsewhere", () => {
    const data = fixture();
    const cleave = data.skills.find((s) => s.id === "cleave");
    if (!cleave) throw new Error("fixture");
    const greatsword = { ...warrior, weapon: 4, targets: 8, ranks: { cleave: 1 } };
    const side = resolveCharacter(data, greatsword);
    const free = resolveCharacter(data, { ...greatsword, belt: false });
    if (!side || !free) throw new Error("fixture");
    expect(attackRow(side, cleave, data.constants, { defense: 0 }).targetsHit).toBe(5);
    expect(attackRow(free, cleave, data.constants, { defense: 0 }).targetsHit).toBe(8);
  });
  test("mana-limited damage casts the best damage per mana first", () => {
    const row = (perCooldown: number, manaCost: number, cooldown: number) => ({ perCooldown, manaCost, cooldown, perCast: perCooldown * cooldown });
    const rows = [row(10, 10, 5), row(6, 20, 5), row(4, 0, 2)];
    // Full casting needs 2 + 4 MP/s. With 3 MP/s: the free row, all of the cheap one, a quarter of the dear one.
    expect(manaLimitedDps(rows, 3)).toBeCloseTo(4 + 10 + 6 * 0.25);
    expect(manaLimitedDps(rows, 100)).toBeCloseTo(20);
    expect(manaLimitedDps(rows, 0)).toBeCloseTo(4);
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
    const character = resolveCharacter(data, { ...warrior, ranks: { cleave: 1 } });
    if (!cleave || !character) throw new Error("fixture");
    expect(attackRow(character, cleave, data.constants, { defense: 0 }).note).toBe("Needs another weapon");
  });
  test("a burst with no cap of its own hits at most 5 enemies", () => {
    const data = fixture({ SkillDefinition: [skill("bomb", { effect: 6, damagePercent: 100, cooldown: 8, explosionRadius: 2.5 })] });
    const bomb = data.skills.find((s) => s.id === "bomb");
    if (!bomb) throw new Error("fixture");
    expect(targetCap(bomb, Number.POSITIVE_INFINITY)).toBe(5);
    expect(targetCap({ ...bomb, maxTargets: 3 }, Number.POSITIVE_INFINITY)).toBe(3);
  });
  test("sword-stance basics hit up to 3 enemies at 100/50/25%, unarmed 2 at full damage", () => {
    const c = readConstants({}, plannerTypeInfo);
    expect(basicAttack("Sword", c).targetShares).toEqual([1, 0.5, 0.25]);
    expect(basicAttack("SwordShield", c).targetShares).toEqual([1, 0.5, 0.25]);
    expect(basicAttack("TwoHanded", c).targetShares).toEqual([1, 0.5, 0.25]);
    expect(basicAttack("Unarmed", c).targetShares).toEqual([1, 1]);
    expect(basicAttack("Bow", c).targetShares).toEqual([1]);
  });
  test("basic sword damage per extra target is the rounded share of each hit", () => {
    const data = fixture();
    const at = (targets: number) => {
      const character = resolveCharacter(data, { ...warrior, targets });
      if (!character) throw new Error("fixture");
      return basicAttackRow(character, data.constants, { defense: 0 });
    };
    // Hits 7, 7, 10: second targets take 4, 4, 5 and third targets 2, 2, 2 (Mathf.RoundToInt).
    expect(at(2).perCast / at(1).perCast).toBeCloseTo(37 / 24);
    expect(at(5).perCast / at(1).perCast).toBeCloseTo(43 / 24);
    expect(at(5).targetsHit).toBe(3);
  });
  test("finisher damage and greatsword pace come from the scene's PlayerCombat", () => {
    const c = readConstants({ PlayerCombat: { beltBasicSword: 20, beltMeleeDamageScale: 1, beltFinisherDamage: 2, beltTwoHandPace: 2 } }, plannerTypeInfo);
    expect(basicAttack("Sword", c).hits).toEqual([20, 20, 40]);
    expect(basicAttack("TwoHanded", c).cycleSeconds).toBeCloseTo(basicAttack("Sword", c).cycleSeconds * 2);
  });
  test("out-of-combat health regen comes from the scene's PlayerStats, not the code default", () => {
    expect(readConstants({}, plannerTypeInfo).player.hpRegenPer5).toBe(0.03);
    expect(readConstants({ PlayerStats: { regenPer5: 0.02 } }, plannerTypeInfo).player.hpRegenPer5).toBe(0.02);
  });
  test("base stats and mana come from the scene's PlayerStats and PlayerMana over the code defaults", () => {
    const c = readConstants({ PlayerStats: { baseHealth: 200, baseSpell: 9 }, PlayerMana: { regenInCombatPer5: 0.05 } }, plannerTypeInfo);
    expect(c.player).toMatchObject({ baseHealth: 200, healthPerLevel: 14, baseAttack: 6, baseSpell: 9, baseMana: 60, mpRegenInCombat: 0.05 });
    const stats = playerStats(2, EMPTY_STATS, NO_BONUSES, c.player);
    expect(stats.attackPower).toBe(8);
    expect(stats.spellPower).toBe(11);
  });
  test("a client without SwordMaxTargets (before 0.1.56) hits MeleeMaxTargets enemies at full damage with every stance", () => {
    const { SwordMaxTargets: _cap, SwordSecondaryShare: _second, SwordThirdShare: _third, ...older } = PLAYER_CLASSES.PlayerCombat?.constants ?? {};
    const combat = PLAYER_CLASSES.PlayerCombat;
    if (!combat) throw new Error("fixture");
    const info = new TypeInfo({ enums: {}, classes: { ...PLAYER_CLASSES, PlayerCombat: { ...combat, constants: older } } });
    const c = readConstants({}, info);
    expect(basicAttack("Sword", c).targetShares).toEqual([1, 1]);
    expect(basicAttack("Unarmed", c).targetShares).toEqual([1, 1]);
  });
  test("a number neither the scene nor the schema carries stops the planner with its name", () => {
    expect(() => readConstants({}, new TypeInfo({ enums: {}, classes: {} }))).toThrow("PlayerCombat.beltAtkSword");
  });
  test("basic sword combo uses the 0.52 scale and finisher", () => {
    const basic = basicAttack("Sword", readConstants({}, plannerTypeInfo));
    expect(basic.hits).toEqual([7, 7, 10]);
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
    expect(nextPointLines(slash, 1, data)[0]).toBe("+16% weapon damage");
    expect(nextPointLines(slash, 10, data)).toEqual([]);
  });
  test("a splashing skill names the enemies beside its target, as SkillText does: 1 when no count is set", () => {
    const data = fixture({ SkillDefinition: [skill("claw", { effect: 6, damagePercent: 60, splashesLikeBolt: 1, splashTargets: 2 })] });
    const claw = data.skills.find((s) => s.id === "claw");
    if (!claw) throw new Error("fixture");
    expect(skillLines(claw, 1, data)).toContain("each hit also strikes 2 enemies beside it");
    expect(skillLines({ ...claw, splashTargets: 0 }, 1, data)).toContain("each hit also strikes 1 enemy beside it");
    expect(skillLines({ ...claw, splashesLikeBolt: false }, 1, data).join()).not.toContain("beside it");
  });
  test("per-5-second passives are a share of max HP and MP", () => {
    const data = fixture({ SkillDefinition: [skill("tough", { effect: 7, passive: { hpPer5: 0.4, mpPer5: 0.3 } })] });
    const tough = data.skills.find((s) => s.id === "tough");
    if (!tough) throw new Error("fixture");
    expect(skillLines(tough, 1, data)).toEqual(["+0.4% max HP every 5 s", "+0.3% max MP every 5 s"]);
  });
  test("a buff's each-point line names the stats that grow, 8% of each", () => {
    const data = fixture();
    const cry = data.skills.find((s) => s.id === "cry");
    if (!cry) throw new Error("fixture");
    expect(nextPointLines(cry, 1, data)).toEqual(["+0.8% attack"]);
  });
  test("a dash's status effect adds no each-point line: dodge does not grow with rank", () => {
    const data = fixture({
      SkillDefinition: [skill("roll", { effect: 0, cooldown: 8, statusEffect: "MonoBehaviour:SE_evade" })],
      StatusEffectDefinition: [{ m_Name: "SE_evade", displayName: "Evade", duration: 4, dodgePercent: 25 }],
    });
    const roll = data.skills.find((s) => s.id === "roll");
    if (!roll) throw new Error("fixture");
    expect(nextPointLines(roll, 1, data)).toEqual([]);
  });
  test("a taunt's each-point line has its reach, time and buff growth", () => {
    const data = fixture({
      SkillDefinition: [skill("shout", { effect: 8, tauntRadius: 6, tauntRadiusPerRank: 0.25, tauntTime: 5, tauntTimePerRank: 0.3, statusEffect: "MonoBehaviour:SE_shout" })],
      StatusEffectDefinition: [{ m_Name: "SE_shout", displayName: "Shout", duration: 10, defensePercent: 25 }],
    });
    const shout = data.skills.find((s) => s.id === "shout");
    if (!shout) throw new Error("fixture");
    expect(nextPointLines(shout, 1, data)).toEqual(["+0.25 m reach", "+0.3 s taunt", "+2% defense"]);
  });
});

describe("planner", () => {
  test("planLevels spends on damage, best gain first, and reports points no skill can use", () => {
    const data = fixture();
    const [plan] = planLevels(data, warrior, { defense: 0 }, "damage", { ranks: {}, attributes: NO_ATTRIBUTES }, [{ level: 10, grant: { skills: { CLS_novice: 10, CLS_warrior: 30 }, attributes: 0 } }]);
    expect(plan?.steps[0]).toMatchObject({ kind: "skill", skill: { id: "slash" } });
    expect(plan?.steps.every((s) => s.gain > 0)).toBe(true);
    expect(plan?.after.ranks.cleave ?? 0).toBe(0);
    expect(plan?.after.ranks.slash).toBe(10);
    expect(plan?.after.ranks.eye).toBe(10);
    // The attack buff counts for its uptime whether or not it is ticked active.
    expect(plan?.after.ranks.cry).toBe(10);
    expect(plan?.left.skills).toEqual({ CLS_novice: 0, CLS_warrior: 10 });
  });
});

describe("skill kind", () => {
  test("attacks, buffs and passives get their role", () => {
    const kinds = Object.fromEntries(fixture().skills.map((s) => [s.id, skillKind(s)]));
    expect(kinds).toEqual({ slash: "Attack", cleave: "Attack", cry: "Buff", eye: "Passive" });
  });
});
