import { describe, expect, it } from "vitest";
import { parseGameMessage } from "./messages.ts";

describe("parseGameMessage", () => {
  it("parses left and paint", () => {
    expect(parseGameMessage({ k: "left", s: 10 })).toEqual({ k: "left", s: 10 });
    expect(parseGameMessage({ k: "paint", pic: 6 })).toEqual({ k: "paint", pic: 6 });
  });

  it("gives null for extra keys, s above 10, pic 7 and pic 1.5", () => {
    expect(parseGameMessage({ k: "left", s: 3, extra: 1 })).toBeNull();
    expect(parseGameMessage({ k: "left", s: 11 })).toBeNull();
    expect(parseGameMessage({ k: "paint", pic: 7 })).toBeNull();
    expect(parseGameMessage({ k: "paint", pic: 1.5 })).toBeNull();
  });
});
