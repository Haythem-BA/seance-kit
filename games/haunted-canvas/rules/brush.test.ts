import { describe, expect, it } from "vitest";
import { brushInput, defaultColour, parseBrushInput } from "./brush.ts";

describe("parseBrushInput", () => {
  it("parses a valid Brush_Input", () => {
    expect(parseBrushInput([0.25, 0.75, 1, 3, 2])).toEqual({
      x: 0.25,
      y: 0.75,
      down: true,
      colour: 3,
      size: 2,
    });
  });

  it("gives null for each kind of bad Brush_Input (Requirement 8.2)", () => {
    expect(parseBrushInput([0.5, 0.5, 1, 0])).toBeNull(); // 4 numbers
    expect(parseBrushInput([0.5, 0.5, 1, 0, 1, 1])).toBeNull(); // 6 numbers
    expect(parseBrushInput("0.5,0.5,1,0,1")).toBeNull(); // not an array
    expect(parseBrushInput([0.5, 0.5, 1, 0, Number.NaN])).toBeNull(); // not finite
    expect(parseBrushInput([0.5, 0.5, 1, 0, "1"])).toBeNull(); // not a number
    expect(parseBrushInput([-0.1, 0.5, 1, 0, 1])).toBeNull(); // x below 0
    expect(parseBrushInput([0.5, 1.1, 1, 0, 1])).toBeNull(); // y above 1
    expect(parseBrushInput([0.5, 0.5, 2, 0, 1])).toBeNull(); // down not 0 or 1
    expect(parseBrushInput([0.5, 0.5, 0.5, 0, 1])).toBeNull(); // down not whole
    expect(parseBrushInput([0.5, 0.5, 1, 6, 1])).toBeNull(); // colour above 5
    expect(parseBrushInput([0.5, 0.5, 1, 1.5, 1])).toBeNull(); // colour not whole
    expect(parseBrushInput([0.5, 0.5, 1, 0, 3])).toBeNull(); // size above 2
    expect(parseBrushInput([0.5, 0.5, 1, 0, -1])).toBeNull(); // size below 0
  });
});

describe("brushInput", () => {
  it("rounds x and y to 4 decimals and parses back", () => {
    const b = { x: 0.123456, y: 0.98765, down: false, colour: 5, size: 0 };
    const sent = brushInput(b);
    expect(sent).toEqual([0.1235, 0.9877, 0, 5, 0]);
    expect(parseBrushInput(sent)).toEqual({ x: 0.1235, y: 0.9877, down: false, colour: 5, size: 0 });
  });
});

describe("defaultColour", () => {
  it("is slot mod 6", () => {
    expect(defaultColour(7)).toBe(1);
    expect(defaultColour(0)).toBe(0);
  });

  it("gives 0 for a slot that is not a whole number of 0 or more", () => {
    expect(defaultColour(-1)).toBe(0);
    expect(defaultColour(1.5)).toBe(0);
  });
});
