import { describe, expect, test } from "bun:test";
import { BULK_MIN, capturedAt, diffList, diffWords, filterChanges, groupChanges, percentChange, versionChanges } from "./changelog";
import { versionEntry } from "./testing";

const enemies = (n: number, extra: (i: number) => Record<string, unknown> = () => ({})) =>
  Array.from({ length: n }, (_, i) => ({ m_Name: `EN_${i}`, displayName: `Enemy ${i}`, maxHealth: 100, ...extra(i) }));

describe("versionChanges", () => {
  test("a field new on many entries becomes one bulk line, other changes stay per entry", () => {
    const before = new Map([["EnemyDefinition", enemies(BULK_MIN)]]);
    const after = new Map([["EnemyDefinition", enemies(BULK_MIN, (i) => ({ size: i, ...(i === 0 ? { maxHealth: 150 } : {}) }))]]);
    const changes = versionChanges(before, after);
    const [type] = changes.types;
    expect(type?.bulk).toHaveLength(1);
    expect(type?.bulk[0]?.kind).toBe("new-field");
    expect(type?.bulk[0]?.path).toBe("size");
    expect(type?.changed).toEqual([{ key: "EN_0", fields: [{ path: "maxHealth", before: 100, after: 150 }] }]);
    expect(changes.totals).toEqual({ added: 0, removed: 0, changed: BULK_MIN });
    expect(changes.labels.get("EN_3")).toBe("Enemy 3");
  });

  test("rooms that share a name keep distinct labels", () => {
    const rooms = ["quarry", "grotto"].map((part) => ({ m_Name: `ROOM_${part}`, id: `black_${part}`, displayName: "Blackwater" }));
    const { labels } = versionChanges(new Map([["RoomDefinition", rooms]]), new Map([["RoomDefinition", rooms]]));
    expect([labels.get("ROOM_quarry"), labels.get("ROOM_grotto")]).toEqual(["Blackwater (quarry)", "Blackwater (grotto)"]);
  });

  test("added and removed entries are listed by key", () => {
    const changes = versionChanges(new Map([["ItemDefinition", [{ m_Name: "IT_old" }]]]), new Map([["ItemDefinition", [{ m_Name: "IT_new", displayName: "New" }]]]));
    expect(changes.types[0]).toMatchObject({ added: ["IT_new"], removed: ["IT_old"] });
    expect(changes.totals).toEqual({ added: 1, removed: 1, changed: 0 });
  });
});

describe("groupChanges", () => {
  const entry = (key: string, before: unknown, after: unknown) => ({ key, fields: [{ path: "price", before, after }] });

  test("the same change on many entries is one line; mixed changes are not", () => {
    const same = groupChanges("T", [], [], Array.from({ length: BULK_MIN }, (_, i) => entry(`k${i}`, 10, 20)));
    expect(same.bulk[0]?.kind).toBe("same");
    expect(same.changed).toEqual([]);
    const mixed = groupChanges("T", [], [], Array.from({ length: BULK_MIN }, (_, i) => entry(`k${i}`, 10, 20 + i)));
    expect(mixed.bulk).toEqual([]);
    expect(mixed.changed).toHaveLength(BULK_MIN);
  });

  test("a dropped field on many entries is one line, and too few stay per entry", () => {
    expect(groupChanges("T", [], [], Array.from({ length: BULK_MIN }, (_, i) => entry(`k${i}`, i, undefined))).bulk[0]?.kind).toBe("dropped-field");
    expect(groupChanges("T", [], [], Array.from({ length: BULK_MIN - 1 }, (_, i) => entry(`k${i}`, null, i))).bulk).toEqual([]);
  });
});

describe("percentChange", () => {
  test("only between two different numbers with a non-zero start", () => {
    expect(percentChange(11385, 14800)).toBeCloseTo(29.995, 2);
    expect(percentChange(-10, -5)).toBe(50);
    expect(percentChange(0, 5)).toBeNull();
    expect(percentChange(5, 5)).toBeNull();
    expect(percentChange("a", 5)).toBeNull();
  });
});

describe("filterChanges", () => {
  const changes = versionChanges(
    new Map([["EnemyDefinition", [{ m_Name: "EN_boar", displayName: "Bristle Boar", hp: 1 }, { m_Name: "EN_bat", displayName: "Cave Bat", hp: 1 }]]]),
    new Map([["EnemyDefinition", [{ m_Name: "EN_boar", displayName: "Bristle Boar", hp: 2 }, { m_Name: "EN_bat", displayName: "Cave Bat", hp: 3 }]]]),
  );

  test("matches display names, keys and field names, and recounts", () => {
    const boar = filterChanges(changes, "bristle");
    expect(boar.types[0]?.changed.map((c) => c.key)).toEqual(["EN_boar"]);
    expect(boar.totals.changed).toBe(1);
    expect(filterChanges(changes, "hp").types[0]?.changed).toHaveLength(2);
    expect(filterChanges(changes, "nothing").types).toEqual([]);
    expect(filterChanges(changes, "  ")).toBe(changes);
  });
});

describe("filterChanges on a bulk line", () => {
  const changes = versionChanges(new Map([["EnemyDefinition", enemies(BULK_MIN)]]), new Map([["EnemyDefinition", enemies(BULK_MIN, (i) => ({ size: i }))]]));

  test("a name search keeps only the matching entries of the line", () => {
    const one = filterChanges(changes, "enemy 2");
    expect(one.types[0]?.bulk[0]?.items.map((i) => i.key)).toEqual(["EN_2"]);
    expect(one.totals.changed).toBe(1);
  });

  test("a field search keeps the whole line", () => {
    expect(filterChanges(changes, "size").types[0]?.bulk[0]?.items).toHaveLength(BULK_MIN);
  });
});

describe("capturedAt", () => {
  test("reads the data step's finish time when the manifest has one", () => {
    expect(capturedAt({ ...versionEntry("1"), manifest: { steps: { data: { finished_at: "2026-11-28T16:57:31+00:00" } } } })).toBe("2026-11-28T16:57:31+00:00");
    expect(capturedAt({ ...versionEntry("1"), manifest: {} })).toBeNull();
  });
});

describe("diffWords", () => {
  const text = (parts: ReturnType<typeof diffWords>, kind: "same" | "added" | "removed") => (parts ?? []).filter((p) => p.kind === kind).map((p) => p.text.trim());

  test("marks only the words that changed", () => {
    const parts = diffWords("Deals 10 damage to one enemy.", "Deals 14 damage to every enemy.");
    expect(text(parts, "removed")).toEqual(["10", "one"]);
    expect(text(parts, "added")).toEqual(["14", "every"]);
    expect((parts ?? []).filter((p) => p.kind !== "added").map((p) => p.text).join("")).toBe("Deals 10 damage to one enemy.");
    expect((parts ?? []).filter((p) => p.kind !== "removed").map((p) => p.text).join("")).toBe("Deals 14 damage to every enemy.");
  });

  test("an appended sentence is one added part", () => {
    expect(text(diffWords("Your main attack.", "Your main attack. Hits twice."), "added")).toEqual(["Hits twice."]);
  });

  test("gives up on texts too long to diff", () => {
    expect(diffWords("a ".repeat(400), "b ".repeat(400))).toBeNull();
  });
});

describe("diffList", () => {
  const entry = (item: string, chance: number, questOnly: string | null = null) => ({ item: `MonoBehaviour:${item}`, chance, questOnly });

  test("an inserted item is one addition, and items that changed the same way fold into one group", () => {
    const before = [entry("EQ_a", 0.15), entry("EQ_b", 0.15), entry("IT_x", 0.5)];
    const after = [entry("EQ_a", 0.14), entry("EQ_new", 0.14), entry("EQ_b", 0.14), entry("IT_x", 0.5)];
    const diff = diffList(before, after);
    expect(diff.added).toEqual([entry("EQ_new", 0.14)]);
    expect(diff.removed).toEqual([]);
    expect(diff.changed).toEqual([{ fields: [{ path: "chance", before: 0.15, after: 0.14 }], items: [entry("EQ_a", 0.14), entry("EQ_b", 0.14)] }]);
  });

  test("plain references and repeated items are matched one to one", () => {
    expect(diffList(["MonoBehaviour:SE_a"], ["MonoBehaviour:SE_a", "MonoBehaviour:SE_b"])).toEqual({ added: ["MonoBehaviour:SE_b"], removed: [], changed: [] });
    const twice = [entry("IT_wing", 0.14), entry("IT_wing", 0.45, "MonoBehaviour:QST_soup")];
    expect(diffList(twice, twice.slice(0, 1)).removed).toEqual([twice[1]]);
  });
});
