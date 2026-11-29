import { describe, expect, test } from "bun:test";
import { capText, clampInt, fmtDamage, rampCell } from "./display";

describe("cap text", () => {
  test("names single-target, capped and uncapped skills", () => {
    expect(capText(1, 4)).toBe("single target");
    expect(capText(3, 2)).toBe("hits 2, cap 3");
    expect(capText(3, 5)).toBe("hits 3 of 5 (cap 3)");
    expect(capText(Number.POSITIVE_INFINITY, 8)).toBe("hits all 8");
  });
});

describe("damage ramp", () => {
  test("runs dark to light and switches to dark text on light steps", () => {
    expect(rampCell(0, 100)).toEqual({ background: "#184f95", color: "#eaf6ff" });
    expect(rampCell(100, 100)).toEqual({ background: "#86b6ef", color: "#0b1621" });
    expect(rampCell(5, 0).background).toBe("#184f95");
  });
});

describe("number formats", () => {
  test("per second keeps one decimal, per cast rounds with separators", () => {
    expect(fmtDamage(212.84, true)).toBe("212.8");
    expect(fmtDamage(77, true)).toBe("77.0");
    expect(fmtDamage(2043.4, false)).toBe("2,043");
  });
  test("clampInt rounds into range and falls back to the minimum", () => {
    expect(clampInt("12.6", 1, 10)).toBe(10);
    expect(clampInt("abc", 1, 10)).toBe(1);
    expect(clampInt("4", 1, 10)).toBe(4);
  });
});
