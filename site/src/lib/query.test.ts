import { describe, expect, test } from "bun:test";
import { discoverColumns } from "./columns";
import { diffData, diffValues } from "./diff";
import { compareKeys, runQuery, toCsv, type CellContext, type Query } from "./query";
import { gear, typeInfo } from "./testing";

const entities = [
  gear("EQ_iron_sword", 6, 2, 0.05),
  gear("EQ_red_wig", 0, 0, 0),
  gear("EQ_steel_sword", 6, 5, 0.1, { classId: "warrior" }),
];
const columns = discoverColumns("EquipmentDefinition", entities, typeInfo);
const ctx: CellContext = { typeInfo, labelOf: () => null };
const run = (query: Partial<Query>) =>
  runQuery(entities, columns, { search: "", filters: {}, sort: null, ...query }, ctx).map((e) => e.key);

describe("search", () => {
  test("words match anywhere, all must match", () => {
    expect(run({ search: "sword" })).toEqual(["EQ_iron_sword", "EQ_steel_sword"]);
    expect(run({ search: "sword steel" })).toEqual(["EQ_steel_sword"]);
    expect(run({ search: '"red wig"' })).toEqual(["EQ_red_wig"]);
  });
  test("enum names are searchable", () => {
    expect(run({ search: "mainhand" })).toEqual(["EQ_iron_sword", "EQ_steel_sword"]);
  });
  test("field conditions", () => {
    expect(run({ search: "defense>=2" })).toEqual(["EQ_iron_sword", "EQ_steel_sword"]);
    expect(run({ search: "slot:main" })).toEqual(["EQ_iron_sword", "EQ_steel_sword"]);
    expect(run({ search: "critchance>6%" })).toEqual(["EQ_steel_sword"]);
    expect(run({ search: "defense!=0 price<30" })).toEqual(["EQ_iron_sword"]);
  });
  test("unknown field names are plain words", () => {
    expect(run({ search: "nothing:here" })).toEqual([]);
  });
});

describe("filters and sort", () => {
  test("set and range filters", () => {
    expect(run({ filters: { slot: { kind: "set", values: ["Hair"] } } })).toEqual(["EQ_red_wig"]);
    expect(run({ filters: { "stats.defense": { kind: "range", min: 1, max: 3 } } })).toEqual(["EQ_iron_sword"]);
    expect(run({ filters: { "stats.critChance": { kind: "range", min: 6, max: null } } })).toEqual(["EQ_steel_sword"]);
  });
  test("sorts numbers and keeps nulls last", () => {
    expect(run({ sort: { column: "stats.defense", dir: "desc" } })).toEqual(["EQ_steel_sword", "EQ_iron_sword", "EQ_red_wig"]);
    expect(run({ sort: { column: "classId", dir: "asc" } })[0]).toBe("EQ_steel_sword");
    expect(compareKeys(null, 1, -1)).toBe(1);
    expect(compareKeys("item 10", "item 9", 1)).toBeGreaterThan(0);
  });
  test("csv escaping", () => {
    expect(toCsv([["a", 'say "hi"', "x,y"]])).toBe('a,"say ""hi""","x,y"');
  });
});

describe("diff", () => {
  test("added, removed, changed with nested paths", () => {
    const before = new Map([["Enemy", [{ m_Name: "EN_a", hp: 10, _asset: "x#1" }, { m_Name: "EN_b" }]]]);
    const after = new Map([["Enemy", [{ m_Name: "EN_a", hp: 12, _asset: "x#2" }, { m_Name: "EN_c" }]]]);
    expect(diffData(before, after)).toEqual([
      { type: "Enemy", added: ["EN_c"], removed: ["EN_b"], changed: [{ key: "EN_a", fields: [{ path: "hp", before: 10, after: 12 }] }] },
    ]);
  });
  test("lists of the same length diff per item, other lists whole", () => {
    expect(diffValues({ e: [{ c: 1 }] }, { e: [{ c: 2 }] }, "")).toEqual([{ path: "e[0].c", before: 1, after: 2 }]);
    expect(diffValues({ e: [1] }, { e: [1, 2] }, "")).toEqual([{ path: "e", before: [1], after: [1, 2] }]);
  });
});
