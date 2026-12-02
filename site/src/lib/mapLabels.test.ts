import { describe, expect, test } from "bun:test";
import { labelOffsets } from "./mapLabels";

const near = [
  { x: 100, y: 100, text: "Dark Mines 1" },
  { x: 160, y: 100, text: "Dark Mines 2" },
];

describe("labelOffsets", () => {
  test("puts names above markers that have room", () => {
    const [a = 0, b = 0] = labelOffsets([{ x: 100, y: 100, text: "A" }, { x: 900, y: 100, text: "B" }], []);
    expect(a).toBeLessThan(0);
    expect(b).toBeLessThan(0);
  });

  test("moves a name below when a neighbour has the spot above", () => {
    const [a = 0, b = 0] = labelOffsets(near, []);
    expect(a).toBeLessThan(0);
    expect(b).toBeGreaterThan(0);
  });

  test("keeps clear of area names", () => {
    const [a = 0] = labelOffsets(near.slice(0, 1), [{ x: 100, y: 85, text: "Dark Mines" }]);
    expect(a).toBeGreaterThan(0);
  });

  test("goes one line further up when above and below are taken", () => {
    const [a = 0, b = 0] = labelOffsets(near, [{ x: 160, y: 140, text: "Dark Mines" }]);
    expect(b).toBeLessThan(a);
  });

  test("stays above when every spot is taken", () => {
    const blocked = [60, 85, 135].map((y) => ({ x: 100, y, text: "Dark Mines" }));
    expect(labelOffsets(near.slice(0, 1), blocked)).toEqual(labelOffsets(near.slice(0, 1), []));
  });
});
