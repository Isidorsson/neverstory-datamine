import { describe, expect, test } from "bun:test";
import { toEntity } from "./model";
import { pageTitle, SITE_TITLE } from "./pageTitle";
import type { Route } from "./router";

const snapshot = { types: new Map([["EnemyDefinition", [toEntity("EnemyDefinition", { m_Name: "EN_goblin", displayName: "Goblin" })]]]) };

describe("page titles", () => {
  test.each<[string, Route]>([
    ["Goblin", { view: "type", type: "EnemyDefinition", key: "EN_goblin" }],
    ["Enemies", { view: "type", type: "EnemyDefinition" }],
    ["Enemies", { view: "type", type: "EnemyDefinition", key: "EN_gone" }],
    ["Rosetta Beach", { view: "scenes", scene: "Rosetta_Beach" }],
    ["Scenes", { view: "scenes" }],
    ["Textures", { view: "gallery", folder: "textures" }],
    ["World map", { view: "worldmap" }],
    ["Leveling", { view: "leveling" }],
  ])("%s", (name, route) => expect(pageTitle(route, snapshot)).toBe(`${name} · ${SITE_TITLE}`));

  test("the front page is just the site", () => expect(pageTitle({ view: "overview" }, snapshot)).toBe(SITE_TITLE));
});
