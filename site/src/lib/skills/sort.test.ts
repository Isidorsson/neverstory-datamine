import { describe, expect, test } from "bun:test";
import type { DamageRow } from "./damage";
import type { Skill } from "./data";
import { sortRows, sortValue } from "./sort";

const SKILL = {} as Skill;

function row(key: string, overrides: Partial<DamageRow> = {}): DamageRow {
  return {
    key, skill: SKILL, name: key, rank: 1, maxRank: 10, damageType: "Physical", basePerHit: 10, perHit: 10, hits: 1, targetsHit: 1,
    perCast: 10, cooldown: 5, perCooldown: 2, manaCost: 0, perMana: null, nextPoint: null, usable: true, learnable: true, note: null,
    ...overrides,
  };
}

describe("ranking sort", () => {
  test("sorts descending and ascending by the column", () => {
    const rows = [row("a", { perCast: 5 }), row("b", { perCast: 20 }), row("c", { perCast: 10 })];
    expect(sortRows(rows, { column: "perCast", dir: "desc" }).map((r) => r.key)).toEqual(["b", "c", "a"]);
    expect(sortRows(rows, { column: "perCast", dir: "asc" }).map((r) => r.key)).toEqual(["a", "c", "b"]);
  });

  test("rows without a value go last both ways", () => {
    const rows = [row("none", { perMana: null }), row("low", { perMana: 1 }), row("high", { perMana: 3 })];
    expect(sortRows(rows, { column: "perMana", dir: "desc" }).map((r) => r.key)).toEqual(["high", "low", "none"]);
    expect(sortRows(rows, { column: "perMana", dir: "asc" }).map((r) => r.key)).toEqual(["low", "high", "none"]);
  });

  test("derived columns", () => {
    expect(sortValue(row("x", { hits: 3, targetsHit: 2 }), "hits")).toBe(6);
    expect(sortValue(row("x", { skill: null }), "rank")).toBeNull();
    expect(sortValue(row("x", { cooldown: 0 }), "cooldown")).toBeNull();
    expect(sortValue(row("x", { manaCost: 0 }), "mana")).toBeNull();
    expect(sortValue(row("x", { nextPoint: { perCast: 4, perCooldown: 1.5 } }), "nextPoint")).toBe(1.5);
  });
});
