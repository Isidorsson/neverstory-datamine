import { describe, expect, test } from "bun:test";
import { columnValue, discoverColumns, defaultColumnIds, readPath } from "./columns";
import { formatNumber, formatOdds, formatPercent, humanize, isFractionField } from "./format";
import { buildSnapshot, makeAssetCatalog, toEntity } from "./model";
import { collectRefs, parseRef } from "./refs";
import { parseHash, toHash } from "./router";
import { gear, typeInfo, versionEntry } from "./testing";
import { compareVersions } from "./versions";

describe("format", () => {
  test("cleans float32 noise", () => {
    expect(formatNumber(5.599999904632568)).toBe("5.6");
    expect(formatNumber(1235)).toBe("1,235");
    expect(formatPercent(0.014999999664723873)).toBe("1.5%");
  });
  test("labels and odds", () => {
    expect(humanize("stats.critChance")).toBe("Crit chance");
    expect(humanize("m_Name")).toBe("Asset name");
    expect(humanize("hpRegen")).toBe("Hp regen");
    expect(formatOdds(0.00016)).toBe("1 in 6,250");
    expect(formatOdds(0.9)).toBeNull();
    expect(isFractionField("goldChance")).toBe(true);
    expect(isFractionField("chance")).toBe(true);
    expect(isFractionField("enchantment")).toBe(false);
  });
});

describe("refs", () => {
  test("parses only known Unity types", () => {
    expect(parseRef("MonoBehaviour:EN_goblin")).toEqual({ kind: "MonoBehaviour", name: "EN_goblin" });
    expect(parseRef("Note: hello")).toBeNull();
    expect(parseRef(42)).toBeNull();
  });
  test("collects nested refs with paths", () => {
    const found = collectRefs({ loot: "MonoBehaviour:LT_a", entries: [{ item: "MonoBehaviour:IT_b" }] });
    expect(found.map((f) => f.path)).toEqual(["loot", "entries[0].item"]);
  });
});

describe("typeinfo", () => {
  test("follows base classes and nested paths", () => {
    expect(typeInfo.field("EquipmentDefinition", "price")?.type).toBe("int");
    expect(typeInfo.describe("EquipmentDefinition", "slot")).toMatchObject({ kind: "enum", enumType: "EquipmentSlot" });
    expect(typeInfo.describe("EquipmentDefinition", "stats.critChance").kind).toBe("number");
    expect(typeInfo.describe("ShopDefinition", "items[0].item").kind).toBe("ref");
    expect(typeInfo.describe("EquipmentDefinition", "unique").kind).toBe("bool");
  });
  test("enum and flag labels", () => {
    expect(typeInfo.enumLabel("EquipmentSlot", 6)).toBe("MainHand");
    expect(typeInfo.enumLabel("EquipmentSlot", 99)).toBe("99");
    expect(typeInfo.enumLabel("NpcServices", 6)).toBe("Shop | Enchant");
    expect(typeInfo.enumLabel("NpcServices", 0)).toBe("None");
  });
});

describe("columns", () => {
  const entities = [gear("EQ_sword", 6, 2, 0.05), gear("EQ_wig", 0, 0, 0)];
  const columns = discoverColumns("EquipmentDefinition", entities, typeInfo);
  test("discovers nested, count and typed columns", () => {
    const byId = new Map(columns.map((c) => [c.id, c]));
    expect(byId.get("slot")).toMatchObject({ kind: "enum", tooltip: "Where it goes" });
    expect(byId.get("stats.critChance")?.kind).toBe("percent");
    expect(byId.get("entries#")?.kind).toBe("count");
    expect(byId.get("unique")?.kind).toBe("bool");
    expect(byId.get("icon")?.kind).toBe("ref");
    expect(columns[0]?.id).toBe("@icon");
  });
  test("defaults keep only available preset columns", () => {
    const ids = defaultColumnIds("EquipmentDefinition", columns);
    expect(ids).toContain("stats.defense");
    expect(ids).not.toContain("weaponType");
  });
  test("readPath", () => expect(readPath({ a: { b: 3 } }, "a.b")).toBe(3));
  test("skills leave attack fields blank unless they attack; reach is for melee strikes only", () => {
    const fields = { damage: 30, damagePercent: 0, hits: 1, reach: 2.2 };
    const blink = toEntity("SkillDefinition", { m_Name: "SK_blink", effect: 0, ...fields });
    const strike = toEntity("SkillDefinition", { m_Name: "SK_slash", effect: 1, ...fields, damage: 68, damagePercent: 208 });
    const shot = toEntity("SkillDefinition", { m_Name: "SK_shot", effect: 6, ...fields, damagePercent: 87, hits: 3 });
    expect(["damage", "damagePercent", "hits", "reach"].map((id) => columnValue(blink, id))).toEqual([null, null, null, null]);
    expect(["damage", "damagePercent", "hits", "reach"].map((id) => columnValue(strike, id))).toEqual([68, 208, 1, 2.2]);
    expect(columnValue(shot, "hits")).toBe(3);
    expect(columnValue(shot, "reach")).toBeNull();
  });
});

describe("model", () => {
  test("entities, backlinks and placements", () => {
    const snapshot = buildSnapshot({
      entry: versionEntry("1.0.0"),
      data: new Map([
        ["EnemyDefinition", [{ m_Name: "EN_goblin", displayName: "Goblin", lootTable: "MonoBehaviour:LT_goblin" }]],
        ["LootTable", [{ m_Name: "LT_goblin", entries: [] }]],
      ]),
      scenes: [{
        scene: "Forest", file: "level1", unity_path: "x", object_count: 3, props: {},
        placed: [{ path: "Enemies/Goblin", active: true, position: [1, 0, 2], rotation: [0, 0, 0, 1], components: { EnemyController: { definition: "MonoBehaviour:EN_goblin" } } }],
      }],
      typeInfo,
      assets: makeAssetCatalog(null, new Map()),
    });
    expect(snapshot.byKey.get("EN_goblin")?.label).toBe("Goblin");
    expect(snapshot.backlinks.get("LT_goblin")?.[0]?.from.key).toBe("EN_goblin");
    expect(snapshot.placements.get("EN_goblin")?.[0]).toMatchObject({ scene: "Forest", component: "EnemyController" });
  });
  test("entity label and icon fallbacks", () => {
    expect(toEntity("X", { m_Name: "A", portrait: "Sprite:bust" })).toMatchObject({ label: "A", icon: "Sprite:bust" });
  });
  test("asset urls fall back from sprites to textures", () => {
    const catalog = makeAssetCatalog("0.1.50", new Map([["textures", [{ file: "map.png", name: "map", asset: "a#1" }]]]));
    expect(catalog.url("Sprite", "map")).toBe("/snapshots/0.1.50/assets/textures/map.png");
    expect(catalog.url("Sprite", "missing")).toBeNull();
    expect(makeAssetCatalog(null, new Map()).url("Sprite", "map")).toBeNull();
  });
});

describe("router", () => {
  test("round-trips routes with version", () => {
    for (const route of [
      { view: "type", type: "EquipmentDefinition", key: "EQ_a b" },
      { view: "scenes", scene: "Rosetta_Beach" },
      { view: "gallery", folder: "sprites", file: "x.png" },
      { view: "changelog", from: "0.1.49", to: "0.1.50" },
      { view: "changelog" },
      { view: "damage" },
      { view: "overview" },
    ] as const) {
      expect(parseHash(toHash(route, "0.1.50"))).toEqual({ route, version: "0.1.50" });
    }
  });
  test("unknown paths fall back to overview", () => {
    expect(parseHash("#/nope").route).toEqual({ view: "overview" });
  });
});

test("compareVersions is numeric", () => {
  expect(compareVersions("0.1.10", "0.1.9")).toBeGreaterThan(0);
  expect(compareVersions("0.1.49", "0.1.49")).toBe(0);
});

describe("skills route", () => {
  test("keeps the build query and the version apart", () => {
    const location = parseHash("#/skills?c=CLS_mage&l=20&v=0.1.49");
    expect(location).toEqual({ route: { view: "skills", build: "c=CLS_mage&l=20" }, version: "0.1.49" });
    expect(toHash(location.route, "0.1.49")).toBe("#/skills?v=0.1.49&c=CLS_mage&l=20");
  });
});
