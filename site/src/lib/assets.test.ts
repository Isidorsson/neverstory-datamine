import { expect, test } from "bun:test";
import { makeAssetCatalog, type AssetFolder } from "./model";
import type { AssetEntry } from "./schemas";

const folders = new Map<AssetFolder, AssetEntry[]>([
  ["sprites", [
    { file: "own.png", name: "own", asset: "a" },
    { file: "shared.png", name: "shared", asset: "b", home: "0.1.50/assets/textures/old #1.png" },
  ]],
]);

test("an image resolves to the file that holds its bytes", () => {
  const assets = makeAssetCatalog("0.1.63", folders);
  expect(assets.url("Sprite", "own")).toBe("/snapshots/0.1.63/assets/sprites/own.png");
  expect(assets.url("Sprite", "shared")).toBe("/snapshots/0.1.50/assets/textures/old%20%231.png");
  expect(assets.fileUrl("sprites", "shared.png")).toBe("/snapshots/0.1.50/assets/textures/old%20%231.png");
});
