import { describe, expect, test } from "bun:test";
import { records } from "./records";

describe("records", () => {
  test("keeps the object rows of a list and drops everything else", () => {
    expect(records([{ a: 1 }, null, 3, "x", { b: 2 }])).toEqual([{ a: 1 }, { b: 2 }]);
    expect(records("not a list")).toEqual([]);
    expect(records(undefined)).toEqual([]);
  });
});
