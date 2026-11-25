import { describe, expect, it } from "vitest";
import { TEXT, formatRoundEnd, positionText } from "./text.ts";

describe("positionText (Requirement 3.3)", () => {
  it("reads 1st to 4th in the row for ghost indexes 0 to 3", () => {
    expect(positionText(0)).toBe("1st in the row");
    expect(positionText(1)).toBe("2nd in the row");
    expect(positionText(2)).toBe("3rd in the row");
    expect(positionText(3)).toBe("4th in the row");
  });
});

describe("phone texts are sentence case (Requirement 7.3)", () => {
  it("has the seven sentence-case strings", () => {
    expect(TEXT.ready).toBe("You are a ghost");
    expect(TEXT.readyBadge).toBe("I'm ready");
    expect(TEXT.flickJump).toBe("Flick up to jump");
    expect(TEXT.tapJump).toBe("Tap to jump");
    expect(TEXT.snagged).toBe("Snagged!");
    expect(TEXT.escaped).toBe("Escaped!");
    expect(TEXT.caught).toBe("Caught!");
  });
});

describe("formatRoundEnd (Requirement 6.4 and 6.5)", () => {
  it("shows whole metres with Math.floor and the snag count as a whole number", () => {
    expect(formatRoundEnd({ outcome: "ESCAPED", distance: 123.9, snags: 2 })).toEqual({
      title: "Escaped!",
      distance: "123",
      snags: "2",
    });
  });

  it("keeps a whole finite distance and zero as they are", () => {
    expect(formatRoundEnd({ outcome: "LOST", distance: 40, snags: 0 })).toEqual({
      title: "Caught!",
      distance: "40",
      snags: "0",
    });
  });

  it("shows 0 for NaN and Infinity", () => {
    expect(formatRoundEnd({ outcome: "LOST", distance: NaN, snags: Infinity })).toEqual({
      title: "Caught!",
      distance: "0",
      snags: "0",
    });
  });

  it("shows 0 for a string value, even one that looks like a number", () => {
    expect(formatRoundEnd({ outcome: "ESCAPED", distance: "250", snags: "<b>1</b>" })).toEqual({
      title: "Escaped!",
      distance: "0",
      snags: "0",
    });
  });

  it("shows 0 for missing fields", () => {
    expect(formatRoundEnd({})).toEqual({ title: null, distance: "0", snags: "0" });
  });

  it("gives no title for an outcome other than ESCAPED or LOST", () => {
    expect(formatRoundEnd({ outcome: "DRAW", distance: 5, snags: 1 }).title).toBeNull();
  });
});

describe("TEXT labels (Requirement 6.4)", () => {
  it("has the metre and snag labels", () => {
    expect(TEXT.metresLabel).toBe("m run");
    expect(TEXT.snagsLabel).toBe("snags");
  });
});
