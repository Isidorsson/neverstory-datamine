import { describe, expect, test } from "bun:test";
import { clientChanges, codeArea, filterClientChanges, hasClientChanges } from "./clientChanges";
import type { VersionDiff } from "./schemas";

const file = (path: string, added: number, removed: number, status: "added" | "removed" | "changed" = "changed") => ({ path, status, added, removed });

const DIFF: VersionDiff = {
  settings: [{ scene: "Coastal_Core", object: "Player", fields: { "PlayerCombat.beltBasicSword": [12, 13], "PlayerMotor.sprintSpeed": [4.3, 4.2] } }],
  code: [
    file("DesertRPG.Runtime/DesertRPG.Online/SnapshotBuffer.cs", 18, 1),
    file("DesertRPG.Runtime/DesertRPG.Combat/PlayerCombat.cs", 1, 1),
    file("DesertRPG.Runtime/DesertRPG.Combat/EnemyController.cs", 40, 2),
    file("DesertRPG.Runtime/WaterworksCameraSettings.cs", 0, 5, "removed"),
  ],
};

describe("codeArea", () => {
  test("is the folder the file sits in, without the namespace prefix", () => {
    expect(codeArea("DesertRPG.Runtime/DesertRPG.Online/SnapshotBuffer.cs")).toBe("Online");
  });

  test("a file at the assembly root is General", () => {
    expect(codeArea("DesertRPG.Runtime/WaterworksCameraSettings.cs")).toBe("General");
  });
});

describe("clientChanges", () => {
  const changes = clientChanges(DIFF);

  test("settings become field changes per object", () => {
    expect(changes.settings).toEqual([
      {
        scene: "Coastal_Core",
        object: "Player",
        fields: [
          { path: "PlayerCombat.beltBasicSword", before: 12, after: 13 },
          { path: "PlayerMotor.sprintSpeed", before: 4.3, after: 4.2 },
        ],
      },
    ]);
  });

  test("code files are grouped by area, busiest area and file first", () => {
    expect(changes.code.map((a) => [a.area, a.added, a.removed])).toEqual([
      ["Combat", 41, 3],
      ["Online", 18, 1],
      ["General", 0, 5],
    ]);
    expect(changes.code[0]?.files.map((f) => f.name)).toEqual(["EnemyController", "PlayerCombat"]);
  });

  test("an empty diff has no client changes", () => {
    expect(hasClientChanges(clientChanges({ settings: [], code: [] }))).toBe(false);
    expect(hasClientChanges(changes)).toBe(true);
  });
});

describe("filterClientChanges", () => {
  const changes = clientChanges(DIFF);

  test("keeps only the matching setting fields and code files", () => {
    const shown = filterClientChanges(changes, "sword");
    expect(shown.settings[0]?.fields.map((f) => f.path)).toEqual(["PlayerCombat.beltBasicSword"]);
    expect(shown.code).toEqual([]);
  });

  test("an area name keeps every file in it", () => {
    const shown = filterClientChanges(changes, "combat");
    expect(shown.code.map((a) => a.area)).toEqual(["Combat"]);
    expect(shown.code[0]?.files).toHaveLength(2);
    expect(shown.settings[0]?.fields.map((f) => f.path)).toEqual(["PlayerCombat.beltBasicSword"]);
  });

  test("an object name keeps all its fields", () => {
    expect(filterClientChanges(changes, "player").settings[0]?.fields).toHaveLength(2);
  });

  test("an empty search keeps everything", () => {
    expect(filterClientChanges(changes, " ")).toBe(changes);
  });
});
