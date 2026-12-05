import { describe, expect, test } from "bun:test";
import { DEFAULT_BUILD } from "./build";
import { attributeStats, NO_ATTRIBUTES } from "./attributes";
import { resolveCharacter } from "./character";
import { fixture } from "./fixture";
import { vitals } from "./value";

const data = fixture();
const warrior = { ...DEFAULT_BUILD, classKey: "CLS_warrior", level: 10, gear: "none" as const };

describe("attributeStats", () => {
  test("each point adds what the client's attribute preview says", () => {
    const stats = attributeStats({ str: 4, dex: 3, int: 2, vit: 5 });
    expect(stats.meleePower).toBe(4);
    expect(stats.rangedPower).toBe(3);
    expect(stats.spellPower).toBe(2);
    expect(stats.health).toBe(50);
    expect(stats.defense).toBe(2);
    expect(stats.attackPower).toBe(0);
  });
  test("no points add nothing", () => {
    expect(Object.values(attributeStats(NO_ATTRIBUTES)).every((v) => v === 0)).toBe(true);
  });
});

describe("attributes on a character", () => {
  test("strength raises melee power, intelligence spell power", () => {
    const character = resolveCharacter(data, { ...warrior, attributes: { ...NO_ATTRIBUTES, str: 6, int: 2 } });
    const plain = resolveCharacter(data, warrior);
    expect((character?.stats.meleePower ?? 0) - (plain?.stats.meleePower ?? 0)).toBe(6);
    expect((character?.stats.spellPower ?? 0) - (plain?.stats.spellPower ?? 0)).toBe(2);
  });
  test("vitality raises max HP and defense", () => {
    const plain = resolveCharacter(data, warrior);
    const tough = resolveCharacter(data, { ...warrior, attributes: { ...NO_ATTRIBUTES, vit: 7 } });
    if (!plain || !tough) throw new Error("no character");
    expect(vitals(data, tough).maxHp - vitals(data, plain).maxHp).toBe(70);
    expect(vitals(data, tough).defense - vitals(data, plain).defense).toBe(3);
  });
});
