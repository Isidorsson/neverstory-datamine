import { describe, expect, test } from "bun:test";
import { indexIn, questUse } from "./backlinks";

describe("backlink paths", () => {
  test("indexIn reads the row a link points at, only inside the named list", () => {
    expect(indexIn("entries[3].item", "entries")).toBe(3);
    expect(indexIn("entries[12].item", "entries")).toBe(12);
    expect(indexIn("items[0].item", "entries")).toBeNull();
    expect(indexIn("lootTable", "entries")).toBeNull();
  });
  test("questUse tells a reward or starting item from an item the quest asks for", () => {
    expect(questUse("rewards[0].item")).toBe("reward");
    expect(questUse("startItems[1].item")).toBe("given");
    expect(questUse("objectives[2].item")).toBe("objective");
    expect(questUse("giver")).toBeNull();
  });
});
