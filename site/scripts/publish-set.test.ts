import { expect, test } from "bun:test";
import { findImageRefs, neededTextures } from "./publish-set";

test("findImageRefs picks Sprite and Texture2D refs only", () => {
  const text = JSON.stringify({ icon: "Sprite:ICO_a", map: "Texture2D:MAP", loot: "MonoBehaviour:LT_x" });
  expect(findImageRefs(text)).toEqual([
    { kind: "Sprite", name: "ICO_a" },
    { kind: "Texture2D", name: "MAP" },
  ]);
});

test("neededTextures keeps textures that refs resolve to, sprites first for Sprite refs", () => {
  const sprites = [{ file: "ICO_a.png", name: "ICO_a" }];
  const textures = [
    { file: "ICO_a.png", name: "ICO_a" },
    { file: "MAP.png", name: "MAP" },
    { file: "HM_b.png", name: "HM_b" },
    { file: "unused.png", name: "unused" },
  ];
  const refs = findImageRefs('"Sprite:ICO_a" "Texture2D:MAP" "Sprite:HM_b" "Texture2D:MAP" "Sprite:missing"');
  expect(neededTextures(refs, sprites, textures).map((entry) => entry.file)).toEqual(["HM_b.png", "MAP.png"]);
});
