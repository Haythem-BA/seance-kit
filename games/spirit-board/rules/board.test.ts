import { describe, expect, it } from "vitest";
import { BOARD_H, BOARD_W, FIELDS, POINTER_START, fieldAt, letterAt, letterPos } from "./board.ts";
import type { Rect } from "./board.ts";
import { NAME_LIST } from "./names.ts";

const touchOrOverlap = (a: Rect, b: Rect): boolean =>
  a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;

describe("FIELDS", () => {
  it("has 26 letters plus YES and NO, all inside the Board", () => {
    expect(FIELDS).toHaveLength(28);
    for (const f of FIELDS) {
      expect(f.rect.x0).toBeGreaterThanOrEqual(0);
      expect(f.rect.y0).toBeGreaterThanOrEqual(0);
      expect(f.rect.x1).toBeLessThanOrEqual(BOARD_W);
      expect(f.rect.y1).toBeLessThanOrEqual(BOARD_H);
      expect(f.rect.x0).toBeLessThan(f.rect.x1);
      expect(f.rect.y0).toBeLessThan(f.rect.y1);
    }
  });

  it("has no two fields that overlap or touch", () => {
    for (let i = 0; i < FIELDS.length; i += 1) {
      for (let j = i + 1; j < FIELDS.length; j += 1) {
        expect(touchOrOverlap(FIELDS[i]!.rect, FIELDS[j]!.rect), `${FIELDS[i]!.id} / ${FIELDS[j]!.id}`).toBe(false);
      }
    }
  });

  it("has POINTER_START in no field", () => {
    expect(fieldAt(POINTER_START)).toBeNull();
  });

  it("has exactly one field for every letter A-Z", () => {
    for (let code = 65; code <= 90; code += 1) {
      const letter = String.fromCharCode(code);
      expect(FIELDS.filter((f) => f.id === letter)).toHaveLength(1);
    }
  });
});

describe("fieldAt", () => {
  it("includes the edges and corners of every field", () => {
    for (const f of FIELDS) {
      const { x0, y0, x1, y1 } = f.rect;
      for (const p of [
        { x: x0, y: y0 },
        { x: x1, y: y0 },
        { x: x0, y: y1 },
        { x: x1, y: y1 },
        { x: (x0 + x1) / 2, y: (y0 + y1) / 2 },
      ]) {
        expect(fieldAt(p)).toBe(f.id);
      }
    }
  });

  it("gives null just outside a field", () => {
    const a = FIELDS[0]!.rect;
    expect(fieldAt({ x: a.x0 - 0.001, y: a.y0 })).toBeNull();
    expect(fieldAt({ x: a.x1, y: a.y1 + 0.001 })).toBeNull();
  });
});

describe("letterAt", () => {
  it("gives the letter inside a Letter_Field", () => {
    expect(letterAt({ x: 80, y: 110 })).toBe("A");
    expect(letterAt({ x: 80 + 70 * 12, y: 110 })).toBe("M");
    expect(letterAt({ x: 80, y: 210 })).toBe("N");
    expect(letterAt({ x: 80 + 70 * 12, y: 210 })).toBe("Z");
  });

  it("gives null for YES, NO and empty space", () => {
    expect(fieldAt({ x: 110, y: 520 })).toBe("YES");
    expect(fieldAt({ x: 890, y: 520 })).toBe("NO");
    expect(letterAt({ x: 110, y: 520 })).toBeNull();
    expect(letterAt({ x: 890, y: 520 })).toBeNull();
    expect(letterAt(POINTER_START)).toBeNull();
    expect(letterAt({ x: -5, y: -5 })).toBeNull();
  });
});

describe("letterPos", () => {
  it("matches the field of every letter", () => {
    for (const f of FIELDS) {
      if (f.row === null) continue;
      expect(letterPos(f.id)).toEqual({ row: f.row, col: f.col });
    }
    expect(letterPos("A")).toEqual({ row: 0, col: 0 });
    expect(letterPos("M")).toEqual({ row: 0, col: 12 });
    expect(letterPos("N")).toEqual({ row: 1, col: 0 });
    expect(letterPos("Z")).toEqual({ row: 1, col: 12 });
  });

  it("throws for anything that is not a letter A-Z", () => {
    expect(() => letterPos("a")).toThrow();
    expect(() => letterPos("AB")).toThrow();
    expect(() => letterPos("")).toThrow();
  });
});

describe("NAME_LIST", () => {
  it("has 12 names of 4 to 6 letters A-Z", () => {
    expect(NAME_LIST).toHaveLength(12);
    for (const name of NAME_LIST) {
      expect(name).toMatch(/^[A-Z]{4,6}$/);
    }
    expect(new Set(NAME_LIST).size).toBe(NAME_LIST.length);
  });
});
