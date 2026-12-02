import { expect, test } from "bun:test";
import { diffWithoutServerFields, findImageRefs, neededTextures, SharedImages, withoutServerFields } from "./publish-set";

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

test("identical bytes share the first place they turned up, whatever the file is called", () => {
  const images = new SharedImages();
  const first = "0.1.50/assets/sprites/0_324.png";
  expect(images.homeOf(first, "h1")).toBe(first);
  expect(images.homeOf("0.1.61/assets/sprites/0_327.png", "h1")).toBe(first);
  expect(images.homeOf("0.1.61/assets/textures/copy.png", "h1")).toBe(first);
});

test("a changed image gets its own home", () => {
  const images = new SharedImages();
  images.homeOf("0.1.50/assets/sprites/a.png", "h1");
  expect(images.homeOf("0.1.56/assets/sprites/a.png", "h2")).toBe("0.1.56/assets/sprites/a.png");
});

test("server fields are dropped from OnlineCatalog only", () => {
  const record = { m_Name: "x", endpoint: "host", certificateSha256: "abc", items: [] };
  expect(withoutServerFields("OnlineCatalog", [record])).toEqual([{ m_Name: "x", items: [] }]);
  expect(withoutServerFields("ItemDefinition", [record])).toEqual([record]);
});

test("server fields are dropped from diffs, and a record left with no change goes too", () => {
  const other = { added: ["a"], removed: [], changed: { EN_x: { level: [1, 2] } } };
  const diff = {
    data: {
      OnlineCatalog: { added: [], removed: [], changed: { A: { endpoint: ["h1", "h2"] }, B: { certificateSha256: ["1", "2"], items: [1, 2] } } },
      EnemyDefinition: other,
    },
    code: [],
  };
  expect(diffWithoutServerFields(diff)).toEqual({
    data: { OnlineCatalog: { added: [], removed: [], changed: { B: { items: [1, 2] } } }, EnemyDefinition: other },
    code: [],
  });
});
