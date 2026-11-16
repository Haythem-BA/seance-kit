import { describe, expect, it } from "vitest";
import { dialPlace } from "./guide-dial.ts";

const dial = { inner: 20, rim: 100 };

describe("dialPlace", () => {
  it("gives the centre for null and [0, 0]", () => {
    expect(dialPlace(null, dial)).toEqual({ x: 0, y: 0 });
    expect(dialPlace([0, 0], dial)).toEqual({ x: 0, y: 0 });
  });

  it("lies on the inner circle at the dead zone (4°)", () => {
    const p = dialPlace([4, 0], dial);
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(dial.inner, 9);
    const q = dialPlace([0, -4], dial);
    expect(Math.hypot(q.x, q.y)).toBeCloseTo(dial.inner, 9);
  });

  it("lies on the rim at 30° and above", () => {
    for (const t of [[30, 0], [0, 45], [90, 90], [-60, 20]] as const) {
      const p = dialPlace(t, dial);
      expect(Math.hypot(p.x, p.y)).toBeCloseTo(dial.rim, 9);
    }
  });

  it("goes right for x > 0 and down for y > 0", () => {
    const p = dialPlace([10, 10], dial);
    expect(p.x).toBeGreaterThan(0);
    expect(p.y).toBeGreaterThan(0);
    const q = dialPlace([-10, -10], dial);
    expect(q.x).toBeLessThan(0);
    expect(q.y).toBeLessThan(0);
  });
});
