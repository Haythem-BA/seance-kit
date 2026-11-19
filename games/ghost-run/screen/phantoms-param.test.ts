import { describe, expect, it } from "vitest";
import { phantomsOption } from "./phantoms-param.ts";

describe("phantomsOption", () => {
  it.each([
    ["?phantoms=1", 1],
    ["?phantoms=2", 2],
    ["?phantoms=3", 3],
  ])("returns the integer for %s", (search, expected) => {
    expect(phantomsOption(search)).toBe(expected);
  });

  it.each([
    ["?phantoms=0"],
    ["?phantoms=4"],
    ["?phantoms=x"],
    ["?phantoms="],
    ["?phantoms=2.0"],
    ["?room=ABCD"],
  ])("returns undefined for %s", (search) => {
    expect(phantomsOption(search)).toBeUndefined();
  });
});
