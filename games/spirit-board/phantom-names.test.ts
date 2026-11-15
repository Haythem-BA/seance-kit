import { describe, expect, it } from "vitest";
import { phantomNames } from "./phantom-names.ts";

describe("phantomNames", () => {
  it("gives Phantom 1 and Phantom 2 for an empty list", () => {
    expect(phantomNames([], 2)).toEqual(["Phantom 1", "Phantom 2"]);
  });

  it("treats 'phantom 1' in lower case as taken", () => {
    expect(phantomNames([{ name: "phantom 1" }], 1)).toEqual(["Phantom 2"]);
  });

  it("skips a taken number and uses the lowest free ones", () => {
    expect(phantomNames([{ name: "Phantom 2" }], 2)).toEqual(["Phantom 1", "Phantom 3"]);
  });

  it("returns nothing for a count of 0", () => {
    expect(phantomNames([{ name: "Ada" }], 0)).toEqual([]);
  });
});
