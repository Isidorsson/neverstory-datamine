// Every published snapshot gives the planner all its combat numbers, from the scene or the client defaults.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { placedSchema, typeSchemaSchema } from "../schemas";
import { TypeInfo } from "../typeinfo";
import { basicAttack } from "./damage";
import { readConstants, type PlayerComponents } from "./data";

const SNAPSHOTS = new URL("../../../public/snapshots/", import.meta.url);
/** The scene the Player prefab lives in. */
const PLAYER_SCENE = "Coastal_Core";

const readJson = (path: string): unknown => JSON.parse(readFileSync(new URL(path, SNAPSHOTS), "utf8"));
const versions = (readJson("index.json") as { version: string; hasScenes: boolean }[]).map((v) => [v.version, v.hasScenes] as const);

function playerOf(version: string): PlayerComponents {
  const scene = readJson(`${version}/scenes/${PLAYER_SCENE}.json`) as { placed: unknown[] };
  const player = scene.placed.map((p) => placedSchema.parse(p)).find((p) => p.components.PlayerCombat);
  if (!player) throw new Error(`${version}: no PlayerCombat in ${PLAYER_SCENE}`);
  return player.components;
}

describe("published snapshots", () => {
  test.each(versions)("%s: the planner reads every combat number", (version, hasScenes) => {
    const typeInfo = new TypeInfo(typeSchemaSchema.parse(readJson(`${version}/schema.json`)));
    const scene = hasScenes ? playerOf(version) : {};
    const c = readConstants(scene, typeInfo);
    if (hasScenes) expect(c.player.hpRegenPer5).toBe(Number(scene.PlayerStats?.regenPer5));
    expect(c.unarmedTargetShares).toEqual([1, 1]);
    expect(basicAttack("Sword", c).hits.length).toBe(3);
  });
  test("sword stances spread damage over 3 targets only in clients that have SwordMaxTargets", () => {
    const shares = (version: string) => {
      const typeInfo = new TypeInfo(typeSchemaSchema.parse(readJson(`${version}/schema.json`)));
      return readConstants({}, typeInfo).swordTargetShares;
    };
    expect(shares("0.1.49")).toEqual([1, 1]);
    expect(shares("0.1.62")).toEqual([1, 0.5, 0.25]);
  });
});
