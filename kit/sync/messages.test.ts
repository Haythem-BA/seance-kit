import { describe, expect, it } from "vitest";
import { MESSAGES } from "./messages.ts";

describe("MESSAGES", () => {
  it("keeps its 21 protocol message types", () => {
    expect(Object.keys(MESSAGES)).toHaveLength(21);
  });

  it("has no clean key: clean is a game value of the k field, not a protocol type", () => {
    expect(Object.keys(MESSAGES)).not.toContain("clean");
    expect("clean" in MESSAGES).toBe(false);
  });
});
