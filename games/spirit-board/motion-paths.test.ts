import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Cycles } from "./motion-paths.ts";
import { advanceCycle } from "./blend.ts";
import { DUST_RADIUS_MAX, dustMotes, fogOffset, fogOpacity, loopLengths } from "./motion-paths.ts";
import {
  DUST_COUNT,
  DUST_LIFE_MS,
  DUST_RISE,
  FOG_DRIFT,
  FOG_LEG_CALM_MS,
  FOG_LEG_FRENZY_MAX_MS,
  FOG_LEG_FRENZY_MIN_MS,
  FOG_OPACITY_CALM,
  FOG_OPACITY_FRENZY,
} from "./motion.ts";

const at = (fog: number): Cycles => ({
  flameOuter: 0,
  flameMiddle: 0,
  flameCore: 0,
  sway: 0,
  lean: 0,
  glow: 0,
  fog,
  fogLoop: 0,
});

describe("Fog (Requirement 7.2)", () => {
  it("drifts 200 units over a 28 s leg and back at Drawn_Intensity 0 (7.2)", () => {
    const loop = loopLengths(0, 0).fog;
    expect(loop).toBe(2 * FOG_LEG_CALM_MS);
    expect(fogOffset(at(0))).toBeCloseTo(-FOG_DRIFT / 2, 9);
    expect(fogOffset(at(0.5))).toBeCloseTo(FOG_DRIFT / 2, 9);
    expect(fogOffset(at(0.5)) - fogOffset(at(0))).toBeCloseTo(200, 9);
    expect(fogOffset(at(0.999999))).toBeCloseTo(fogOffset(at(0)), 3);
  });

  it("slows at its turning points instead of stopping in one frame (7.2)", () => {
    const step = 0.001;
    expect(Math.abs(fogOffset(at(step)) - fogOffset(at(0)))).toBeLessThan(
      Math.abs(fogOffset(at(0.25 + step)) - fogOffset(at(0.25))),
    );
  });

  it("gives a Frenzy leg of 7 to 9 s that depends on the loop count (7.2)", () => {
    const legs = new Set<number>();
    for (let n = 0; n < 50; n++) {
      const leg = loopLengths(1, n).fog / 2;
      expect(leg).toBeGreaterThanOrEqual(FOG_LEG_FRENZY_MIN_MS);
      expect(leg).toBeLessThanOrEqual(FOG_LEG_FRENZY_MAX_MS);
      expect(loopLengths(1, n).fog / 2).toBe(leg);
      legs.add(leg);
    }
    expect(legs.size).toBeGreaterThan(1);
  });

  it("makes the Fog opacity the Blend of its two values (7.2)", () => {
    expect(fogOpacity(0)).toBe(FOG_OPACITY_CALM);
    expect(fogOpacity(1)).toBe(FOG_OPACITY_FRENZY);
    expect(fogOpacity(0.5)).toBeCloseTo((FOG_OPACITY_CALM + FOG_OPACITY_FRENZY) / 2, 12);
  });
});

describe("Dust_Motes (Requirement 7.3)", () => {
  it("gives 5 motes, each at most 3 units in radius (7.3)", () => {
    expect(dustMotes(12345)).toHaveLength(DUST_COUNT);
    expect(DUST_COUNT).toBe(5);
    expect(DUST_RADIUS_MAX).toBeLessThanOrEqual(3);
  });

  it("lets each mote rise 90 units over 9 s, with no Drawn_Intensity input (7.3)", () => {
    expect(dustMotes.length).toBe(1);
    for (const t0 of [0, 4000, 123_456]) {
      const a = dustMotes(t0);
      const b = dustMotes(t0 + DUST_LIFE_MS / 2);
      const c = dustMotes(t0 + 500);
      for (let k = 0; k < DUST_COUNT; k++) {
        // Over half a life a mote rises 45 units, or it wraps: then it falls back by 45.
        const rise = b[k]!.y - a[k]!.y;
        expect(Math.abs(Math.abs(rise) - DUST_RISE / 2)).toBeLessThan(1e-6);
        const rise500 = c[k]!.y - a[k]!.y;
        if (rise500 > 0) expect(rise500).toBeCloseTo((DUST_RISE * 500) / DUST_LIFE_MS, 6);
      }
    }
  });

  it("keeps every mote in its range and fades to 0 at the ends of its life (7.3)", () => {
    for (let t = 0; t < 2 * DUST_LIFE_MS; t += 337) {
      for (const m of dustMotes(t)) {
        expect(m.x).toBeGreaterThanOrEqual(0);
        expect(m.x).toBeLessThan(1);
        expect(m.y).toBeGreaterThanOrEqual(0);
        expect(m.y).toBeLessThanOrEqual(DUST_RISE);
        expect(m.alpha).toBeGreaterThanOrEqual(0);
        expect(m.alpha).toBeLessThanOrEqual(1);
      }
    }
    expect(dustMotes(0)[0]!.alpha).toBe(0);
  });
});

// Feature: spirit-board-look, Property 17: The room is never still
describe("Property 17: the room is never still (Requirement 7.4)", () => {
  it("moves the Fog or at least one Dust_Mote by 1 Scene_Unit or more in any 500 ms (7.4)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 1_000_000, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        fc.double({ min: 0, max: 0.999999, noNaN: true }),
        fc.nat(1000),
        (t, drawnI, fogPos, fogLoop) => {
          const loop = loopLengths(drawnI, fogLoop).fog;
          const fogBefore = fogOffset({ ...at(fogPos), fogLoop });
          const fogAfter = fogOffset({ ...at(advanceCycle(fogPos, 500, loop)), fogLoop });
          const a = dustMotes(t);
          const b = dustMotes(t + 500);
          const moteMoved = a.some((m, k) => Math.hypot(b[k]!.x - m.x, b[k]!.y - m.y) >= 1);
          expect(Math.abs(fogAfter - fogBefore) >= 1 || moteMoved).toBe(true);
        },
      ),
      { numRuns: 200 },
    );
  });
});
