import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Cycles } from "./motion-paths.ts";
import { advanceCycle, blend } from "./blend.ts";
import {
  blackoutPlan,
  boardShake,
  crackGlowLevel,
  emberLevel,
  ghostRise,
  heartGlowLevel,
  heartPulse,
  redEdgeColour,
  redEdgeLevel,
  wrongFlashLevel,
  crackPaths,
  letterJitter,
  pickJitter,
  pointerTremble,
  woodFaceLevel,
  DUST_RADIUS_MAX,
  dustMotes,
  flameShape,
  flickerLevel,
  fogOffset,
  fogOpacity,
  glowLevel,
  loopLengths,
  smokeWisps,
  triggerFlicker,
} from "./motion-paths.ts";
import { CANDLE_FLICKER_MS } from "../constants.ts";
import {
  BLACKOUT_EVERY_MS,
  BLACKOUT_JITTER_MS,
  CRACK_COUNT,
  LETTER_JITTER_COUNT,
  WOOD_FACE_LOOP_MS,
  DUST_COUNT,
  DUST_LIFE_MS,
  DUST_RISE,
  FOG_DRIFT,
  FOG_LEG_CALM_MS,
  FOG_LEG_FRENZY_MAX_MS,
  FOG_LEG_FRENZY_MIN_MS,
  FOG_OPACITY_CALM,
  FOG_BANDS,
  FOG_PATCH_OPACITY_SHARE,
  FOG_OPACITY_FRENZY,
  FLICKER_LOW_LEVEL,
  GLOW_CALM_LEVELS,
  BOARD_SHAKE_FRENZY,
  BOARD_SHAKE_FRENZY_DEG,
  LETTER_JITTER_FRENZY,
  LETTER_JITTER_FRENZY_DEG,
  LETTER_JITTER_LOOP_MAX_MS,
  LETTER_JITTER_LOOP_MIN_MS,
  POINTER_TREMBLE_FRENZY,
  CRACK_GLOW_FRENZY,
  EMBER_LOOP_MS,
  GHOST_FLOAT,
  GHOST_OPACITY,
  GHOST_RISE,
  GHOST_RISE_MS,
  HEART_PEAK_SCALE_FRENZY,
  HEART_RESTING_GLOW,
  RED_EDGE_PEAK_FRENZY,
} from "./motion.ts";
import { WRONG_FLASH_MS } from "../constants.ts";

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
    // Two patches at the patch share: where they overlap, the combined opacity stays within the Fog opacity (13.12).
    for (const i of [0, 0.5, 1]) {
      const p = fogOpacity(i) * FOG_PATCH_OPACITY_SHARE;
      expect(1 - (1 - p) ** FOG_BANDS).toBeLessThanOrEqual(fogOpacity(i));
    }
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

const unit = (p: number): Cycles => ({ ...at(0), flameOuter: p, flameMiddle: p, flameCore: p, sway: p, lean: p, glow: p });

describe("flameShape (Requirement 10.3)", () => {
  const sweep = (i: number, side: 1 | -1 = 1) =>
    Array.from({ length: 101 }, (_, n) => flameShape(unit(n / 100), i, side));

  it("keeps every layer in 93-105 % wide and 95-114 % high at Drawn_Intensity 0, size 100 %, lean 0", () => {
    for (const f of sweep(0)) {
      for (const l of f.layers) {
        expect(l.sx).toBeGreaterThanOrEqual(0.93 - 1e-9);
        expect(l.sx).toBeLessThanOrEqual(1.05 + 1e-9);
        expect(l.sy).toBeGreaterThanOrEqual(0.95 - 1e-9);
        expect(l.sy).toBeLessThanOrEqual(1.14 + 1e-9);
      }
      expect(f.size).toBe(1);
      expect(f.lean).toBe(0);
      expect(Math.abs(f.sway)).toBeLessThanOrEqual(4 + 1e-9);
    }
  });

  it("keeps every layer in 78-122 % at Drawn_Intensity 1, size 80 %, lean 6-26 degrees", () => {
    for (const side of [1, -1] as const) {
      for (const f of sweep(1, side)) {
        for (const l of f.layers) {
          for (const v of [l.sx, l.sy]) {
            expect(v).toBeGreaterThanOrEqual(0.78 - 1e-9);
            expect(v).toBeLessThanOrEqual(1.22 + 1e-9);
          }
        }
        expect(f.size).toBeCloseTo(0.8, 12);
        expect(Math.abs(f.lean)).toBeGreaterThanOrEqual(6 - 1e-9);
        expect(Math.abs(f.lean)).toBeLessThanOrEqual(26 + 1e-9);
        expect(Math.sign(f.lean)).toBe(side);
      }
    }
  });

  it("reaches both ends of the Frenzy squash range", () => {
    const widths = sweep(1).map((f) => f.layers[0]!.sx);
    expect(Math.min(...widths)).toBeCloseTo(0.78, 9);
    expect(Math.max(...widths)).toBeCloseTo(1.22, 9);
  });
});

describe("glowLevel (Requirement 10.4)", () => {
  it("takes only the 8 step levels at Drawn_Intensity 0", () => {
    const values = new Set<number>();
    for (let n = 0; n < 800; n++) values.add(glowLevel(unit(n / 800), 0));
    expect(values.size).toBe(GLOW_CALM_LEVELS.length);
    for (const v of values) {
      expect(v).toBeGreaterThanOrEqual(0.72);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it("is the smooth 30-100 % curve at Drawn_Intensity 1", () => {
    expect(glowLevel(unit(0), 1)).toBeCloseTo(0.3, 12);
    expect(glowLevel(unit(0.5), 1)).toBeCloseTo(1, 12);
    expect(glowLevel(unit(0.25), 1)).toBeCloseTo(0.65, 12);
  });
});

describe("smokeWisps (Requirements 10.5, 10.8)", () => {
  it("makes one Calm wisp every 5 s that rises 80 units and fades", () => {
    expect(smokeWisps(0, false)).toHaveLength(1);
    for (const t of [1, 2500, 4999, 5000, 12_345]) expect(smokeWisps(t, false)).toHaveLength(1);
    const early = smokeWisps(1000, false)[0]!;
    const late = smokeWisps(4000, false)[0]!;
    expect(late.rise).toBeGreaterThan(early.rise);
    expect(late.alpha).toBeLessThan(early.alpha);
    expect(smokeWisps(4999.999, false)[0]!.rise).toBeCloseTo(80, 3);
    expect(smokeWisps(5000, false)[0]!.rise).toBe(0);
  });

  it("makes Lost wisps every 3 s that rise 150 units over 6 s, at most two at once", () => {
    for (let t = 0; t < 30_000; t += 250) expect(smokeWisps(t, true).length).toBeLessThanOrEqual(2);
    expect(smokeWisps(3500, true)).toHaveLength(2);
    expect(smokeWisps(3000, true).map((w) => w.rise)).toEqual([75, 0]);
    expect(smokeWisps(5999.999, true)[0]!.rise).toBeCloseTo(75 * 2 * (5999.999 / 6000), 3);
    expect(smokeWisps(5999.999, true)[0]!.rise).toBeLessThanOrEqual(150);
  });
});

describe("flickerLevel (Requirement 10.6)", () => {
  it("dips to 0.3 or less and is back to 1 at until", () => {
    const f = triggerFlicker(null, 1000);
    expect(f.until).toBe(1000 + CANDLE_FLICKER_MS);
    expect(flickerLevel(f, 999)).toBe(1);
    expect(flickerLevel(f, 1000)).toBe(1);
    let min = 1;
    for (let t = 1000; t <= f.until; t += 5) min = Math.min(min, flickerLevel(f, t));
    expect(min).toBeLessThanOrEqual(FLICKER_LOW_LEVEL);
    expect(flickerLevel(f, f.until)).toBe(1);
  });

  it("holds the level on a restart during the rise, so no new dip starts", () => {
    const f = triggerFlicker(null, 0);
    const now = f.until - 60;
    const before = flickerLevel(f, now);
    const g = triggerFlicker(f, now);
    expect(flickerLevel(g, now)).toBeCloseTo(before, 12);
    expect(flickerLevel(g, now + 50)).toBeCloseTo(before, 12);
    let prev = before;
    for (let t = now; t <= g.until; t += 5) {
      const v = flickerLevel(g, t);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = v;
    }
    expect(flickerLevel(g, g.until)).toBe(1);
  });

  it("only moves until on a restart during the low part", () => {
    const f = triggerFlicker(null, 0);
    const g = triggerFlicker(f, 100);
    expect(g.start).toBe(0);
    expect(g.until).toBe(100 + CANDLE_FLICKER_MS);
    expect(g.holdFrom).toBeNull();
  });
});
// Feature: spirit-board-look, Property 10: A Candle_Flicker dips once and comes back
describe("Property 10: a Candle_Flicker dips once and comes back (Requirements 10.6, 4.6)", () => {
  it("dips to the low level within CANDLE_FLICKER_MS of the first trigger, never falls again once rising, and is 1 at the last trigger + CANDLE_FLICKER_MS", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000 }),
        // gaps below CANDLE_FLICKER_MS keep every trigger inside the running flicker
        fc.array(fc.integer({ min: 0, max: CANDLE_FLICKER_MS - 1 }), { minLength: 0, maxLength: 8 }),
        fc.array(fc.integer({ min: 0, max: 3000 }), { maxLength: 40 }),
        (first, gaps, frameOffsets) => {
          const triggers = [first];
          for (const g of gaps) triggers.push(triggers[triggers.length - 1]! + g);
          const last = triggers[triggers.length - 1]!;
          const end = last + CANDLE_FLICKER_MS;

          // frame times inside [first, end], plus the dip probe and the end itself
          const frames = frameOffsets.map((o) => first + (o % (end - first + 1)));
          frames.push(first + 60, end);

          // merge in time order; a trigger at the same time as a frame comes first
          const events = [
            ...triggers.map((t) => ({ t, trigger: true })),
            ...frames.map((t) => ({ t, trigger: false })),
          ].sort((a, b) => a.t - b.t || Number(b.trigger) - Number(a.trigger));

          let state: ReturnType<typeof triggerFlicker> | null = null;
          let min = 1;
          let prev: number | null = null;
          let rising = false;
          let endLevel = NaN;
          for (const e of events) {
            if (e.trigger) {
              state = triggerFlicker(state, e.t);
              continue;
            }
            const v = flickerLevel(state!, e.t);
            if (e.t < first + CANDLE_FLICKER_MS) min = Math.min(min, v);
            if (prev !== null) {
              if (v > prev + 1e-12) rising = true;
              if (rising) expect(v).toBeGreaterThanOrEqual(prev - 1e-9);
            }
            prev = v;
            if (e.t === end) endLevel = v;
          }
          expect(min).toBeLessThanOrEqual(FLICKER_LOW_LEVEL);
          expect(endLevel).toBe(1);
        },
      ),
      { numRuns: 200 },
    );
  });
});

// Feature: spirit-board-look, Property 22: The Glow stays in its range
describe("Property 22: the Glow stays in its range (Requirement 10.4)", () => {
  const calmLevels = GLOW_CALM_LEVELS.map((share) => (72 + 28 * share) / 100);
  it("lies between blend(72, 30, i) and 100 % for any cycle position and Drawn_Intensity (10.4)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 0.999999, noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (p, i) => {
          const v = glowLevel(unit(p), i);
          expect(v).toBeGreaterThanOrEqual(blend(72, 30, i) / 100 - 1e-9);
          expect(v).toBeLessThanOrEqual(1 + 1e-9);
        },
      ),
      { numRuns: 200 },
    );
  });
  it("takes only the step levels at Drawn_Intensity 0 (10.4)", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.999999, noNaN: true }), (p) => {
        const v = glowLevel(unit(p), 0);
        expect(calmLevels.some((level) => Math.abs(level - v) < 1e-12)).toBe(true);
      }),
      { numRuns: 200 },
    );
  });
  it("is the smooth curve at Drawn_Intensity 1 (10.4)", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 0.999999, noNaN: true }), (p) => {
        expect(glowLevel(unit(p), 1)).toBeCloseTo(0.65 - 0.35 * Math.cos(2 * Math.PI * p), 9);
      }),
      { numRuns: 200 },
    );
  });
});

describe("shake, jitter and tremble (Requirements 12.1, 12.2, 12.3)", () => {
  it("are all 0 at Drawn_Intensity 0 (12.2)", () => {
    const jit = pickJitter(7)[0]!;
    for (const t of [0, 37, 1234.5, 99999]) {
      expect(boardShake(t, 0)).toEqual({ dx: 0, dy: 0, rot: 0 });
      expect(letterJitter(t, 0, jit)).toEqual({ dx: 0, dy: 0, rot: 0 });
      expect(pointerTremble(t, 0)).toEqual({ dx: 0, dy: 0 });
    }
  });

  it("move at Drawn_Intensity 1 (12.1)", () => {
    const moved = Array.from({ length: 50 }, (_, n) => boardShake(n * 13, 1)).some((s) => s.dx !== 0 || s.dy !== 0);
    expect(moved).toBe(true);
  });

  it("pick 17 distinct letters and 3 Cracks that start on a Board edge (12.3)", () => {
    const letters = pickJitter(42).map((j) => j.letter);
    expect(letters).toHaveLength(LETTER_JITTER_COUNT);
    expect(new Set(letters).size).toBe(LETTER_JITTER_COUNT);
    const cracks = crackPaths(42);
    expect(cracks).toHaveLength(CRACK_COUNT);
    for (const c of cracks) {
      const s = c[0]!;
      expect(s.x === 0 || s.x === 1000 || s.y === 0 || s.y === 600).toBe(true);
    }
    expect(crackPaths(42)).toEqual(cracks);
    expect(pickJitter(42)).toEqual(pickJitter(42));
  });
});

describe("woodFaceLevel (Requirement 12.6)", () => {
  it("follows the keys 0, 85, 25, 95, 0 % over 3.4 s (12.6)", () => {
    const at = (ms: number) => woodFaceLevel(ms / WOOD_FACE_LOOP_MS);
    expect(at(0)).toBeCloseTo(0);
    expect(at(WOOD_FACE_LOOP_MS / 4)).toBeCloseTo(0.85);
    expect(at(WOOD_FACE_LOOP_MS / 2)).toBeCloseTo(0.25);
    expect(at((3 * WOOD_FACE_LOOP_MS) / 4)).toBeCloseTo(0.95);
    expect(at(WOOD_FACE_LOOP_MS)).toBeCloseTo(0);
    expect(at(WOOD_FACE_LOOP_MS / 8)).toBeCloseTo(0.425);
  });
});

describe("blackoutPlan (Requirement 12.7)", () => {
  it("puts the first Blackout at least 3800 ms after the Round start (12.7)", () => {
    for (let seed = 0; seed < 200; seed++) {
      const first = blackoutPlan(seed, 10_000, 0);
      expect(first.at - 10_000).toBeGreaterThanOrEqual(BLACKOUT_EVERY_MS - BLACKOUT_JITTER_MS);
      const second = blackoutPlan(seed, 10_000, 1);
      const gap = second.at - first.at;
      expect(gap).toBeGreaterThanOrEqual(BLACKOUT_EVERY_MS - BLACKOUT_JITTER_MS);
      expect(gap).toBeLessThanOrEqual(BLACKOUT_EVERY_MS + BLACKOUT_JITTER_MS);
      expect(first.len).toBeGreaterThanOrEqual(80);
      expect(first.len).toBeLessThanOrEqual(100);
      expect(first.depth).toBeGreaterThanOrEqual(0.55);
      expect(first.depth).toBeLessThanOrEqual(0.78);
    }
  });
});

// Feature: spirit-board-look, Property 19: Per-Round picks depend only on the seed
describe("Property 19: per-Round picks depend only on the seed (Requirements 12.3, 12.5)", () => {
  const arbSeed = fc.integer({ min: -2_147_483_648, max: 4_294_967_295 });

  it("picks 17 distinct letters A-Z and 3 Cracks that start on a Board edge (12.3)", () => {
    fc.assert(
      fc.property(arbSeed, (seed) => {
        const letters = pickJitter(seed).map((j) => j.letter);
        expect(letters).toHaveLength(LETTER_JITTER_COUNT);
        expect(new Set(letters).size).toBe(LETTER_JITTER_COUNT);
        for (const l of letters) expect(l).toMatch(/^[A-Z]$/);
        const cracks = crackPaths(seed);
        expect(cracks).toHaveLength(CRACK_COUNT);
        for (const c of cracks) {
          const s = c[0]!;
          expect(s.x === 0 || s.x === 1000 || s.y === 0 || s.y === 600).toBe(true);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("gives deep-equal results when called again with the same seed (12.5)", () => {
    fc.assert(
      fc.property(arbSeed, (seed) => {
        expect(pickJitter(seed)).toEqual(pickJitter(seed));
        expect(crackPaths(seed)).toEqual(crackPaths(seed));
      }),
      { numRuns: 200 },
    );
  });
});

// Feature: spirit-board-look, Property 18: Shake, jitter and tremble stay within their Blends
describe("Property 18: shake, jitter and tremble stay within their Blends (Requirements 9.6, 12.2, 12.11)", () => {
  const EPS = 1e-9;
  const arbT = fc.double({ min: 0, max: 1e7, noNaN: true });
  const arbI = fc.double({ min: 0, max: 1, noNaN: true });
  const arbJit = fc.record({
    letter: fc.constantFrom("A", "M", "Z"),
    loopMs: fc.double({ min: LETTER_JITTER_LOOP_MIN_MS, max: LETTER_JITTER_LOOP_MAX_MS, noNaN: true }),
    phase: fc.double({ min: 0, max: 1, noNaN: true }),
  });

  it("keeps every offset inside the Blend of 0 and its Frenzy size (9.6, 12.2)", () => {
    fc.assert(
      fc.property(arbT, arbI, arbJit, (t, i, jit) => {
        const shift = (o: { dx: number; dy: number }) => Math.hypot(o.dx, o.dy);
        const s = boardShake(t, i);
        expect(shift(s)).toBeLessThanOrEqual(blend(0, BOARD_SHAKE_FRENZY, i) + EPS);
        expect(Math.abs(s.rot)).toBeLessThanOrEqual(blend(0, BOARD_SHAKE_FRENZY_DEG, i) + EPS);
        const j = letterJitter(t, i, jit);
        expect(shift(j)).toBeLessThanOrEqual(blend(0, LETTER_JITTER_FRENZY, i) + EPS);
        expect(Math.abs(j.rot)).toBeLessThanOrEqual(blend(0, LETTER_JITTER_FRENZY_DEG, i) + EPS);
        expect(shift(pointerTremble(t, i))).toBeLessThanOrEqual(blend(0, POINTER_TREMBLE_FRENZY, i) + EPS);
      }),
      { numRuns: 200 },
    );
  });

  it("keeps the loop lengths at their Frenzy values: only the size scales with Drawn_Intensity (12.11)", () => {
    fc.assert(
      fc.property(arbT, arbI, arbJit, (t, i, jit) => {
        const near = (a: number, b: number) => expect(a).toBeCloseTo(b, 9);
        const s1 = boardShake(t, 1);
        const s = boardShake(t, i);
        near(s.dx, s1.dx * i);
        near(s.dy, s1.dy * i);
        near(s.rot, s1.rot * i);
        const j1 = letterJitter(t, 1, jit);
        const j = letterJitter(t, i, jit);
        near(j.dx, j1.dx * i);
        near(j.dy, j1.dy * i);
        near(j.rot, j1.rot * i);
        const p1 = pointerTremble(t, 1);
        const p = pointerTremble(t, i);
        near(p.dx, p1.dx * i);
        near(p.dy, p1.dy * i);
      }),
      { numRuns: 200 },
    );
  });
});

// Feature: spirit-board-look, Property 20: Blackouts follow their plan
describe("Property 20: Blackouts follow their plan (Requirement 12.7)", () => {
  // **Validates: Requirements 12.7**
  const EPS = 1e-9;
  const arbSeed = fc.integer({ min: -2_147_483_648, max: 4_294_967_295 });
  const arbStart = fc.integer({ min: 0, max: 10_000_000 });

  it("spaces Blackouts 3800 to 4800 ms apart, starts the first 3800 ms or more after the Round start, and keeps each dip's length and depth in range", () => {
    fc.assert(
      fc.property(arbSeed, arbStart, (seed, startedAt) => {
        let prev = startedAt;
        for (let k = 0; k < 12; k++) {
          const b = blackoutPlan(seed, startedAt, k);
          const gap = b.at - prev;
          expect(gap).toBeGreaterThanOrEqual(BLACKOUT_EVERY_MS - BLACKOUT_JITTER_MS - EPS);
          expect(gap).toBeLessThanOrEqual(BLACKOUT_EVERY_MS + BLACKOUT_JITTER_MS + EPS);
          expect(b.len).toBeGreaterThanOrEqual(80);
          expect(b.len).toBeLessThanOrEqual(100);
          expect(b.depth).toBeGreaterThanOrEqual(0.55 - EPS);
          expect(b.depth).toBeLessThanOrEqual(0.78 + EPS);
          prev = b.at;
        }
        expect(blackoutPlan(seed, startedAt, 0).at - startedAt).toBeGreaterThanOrEqual(3800 - EPS);
      }),
      { numRuns: 200 },
    );
  });

  it("gives equal plans for equal arguments", () => {
    fc.assert(
      fc.property(arbSeed, arbStart, fc.integer({ min: 0, max: 30 }), (seed, startedAt, k) => {
        expect(blackoutPlan(seed, startedAt, k)).toEqual(blackoutPlan(seed, startedAt, k));
      }),
      { numRuns: 200 },
    );
  });
});

describe("pulse, glow, ghost and ember paths", () => {
  it("a Heart_Pulse peaks mid-pulse and is back to rest within 300 ms of the Beat (11.3)", () => {
    const peak = heartPulse(150, HEART_PEAK_SCALE_FRENZY, 100);
    expect(peak.scale).toBeCloseTo(HEART_PEAK_SCALE_FRENZY, 9);
    expect(peak.glow).toBeCloseTo(HEART_RESTING_GLOW * 2, 9);
    expect(heartPulse(0, 1.35, 100)).toEqual({ scale: 1, glow: HEART_RESTING_GLOW });
    expect(heartPulse(300, 1.35, 100)).toEqual({ scale: 1, glow: HEART_RESTING_GLOW });
    expect(heartPulse(900, 1.35, 100)).toEqual({ scale: 1, glow: HEART_RESTING_GLOW });
    expect(heartGlowLevel(150, 0)).toBeCloseTo(HEART_RESTING_GLOW * 1.5, 9);
    expect(heartGlowLevel(150, 1)).toBeCloseTo(HEART_RESTING_GLOW * 2, 9);
  });

  it("the Red_Edge_Pulse and the Crack glow follow each Beat for 300 ms (12.5)", () => {
    const beats = [1000, 2000];
    expect(redEdgeLevel(1150, beats, 1)).toBeCloseTo(RED_EDGE_PEAK_FRENZY, 9);
    expect(redEdgeLevel(2150, beats, 1)).toBeCloseTo(RED_EDGE_PEAK_FRENZY, 9);
    expect(redEdgeLevel(1300, beats, 1)).toBe(0);
    expect(redEdgeLevel(1700, beats, 1)).toBe(0);
    expect(redEdgeLevel(500, beats, 1)).toBe(0);
    expect(redEdgeLevel(1150, beats, 0)).toBe(0);
    expect(redEdgeColour(1150, beats, 1).a).toBeCloseTo(RED_EDGE_PEAK_FRENZY, 9);
    expect(crackGlowLevel(1150, beats, 1)).toBeCloseTo(CRACK_GLOW_FRENZY, 9);
    expect(crackGlowLevel(1300, beats, 1)).toBe(0);
    expect(crackGlowLevel(1150, beats, 0)).toBe(0);
  });

  it("the wrong Lock flash lasts Wrong_Flash_Length", () => {
    expect(wrongFlashLevel(0)).toBe(1);
    expect(wrongFlashLevel(WRONG_FLASH_MS - 1)).toBe(1);
    expect(wrongFlashLevel(WRONG_FLASH_MS)).toBe(0);
    expect(wrongFlashLevel(-1)).toBe(0);
  });

  it("the Ghost_Figure rises over 2400 ms, then floats within 60 ± 7 (13.1, 13.7)", () => {
    expect(ghostRise(0)).toEqual({ offset: 0, opacity: 0 });
    const mid = ghostRise(1200);
    expect(mid.offset).toBeCloseTo(GHOST_RISE / 2, 9);
    expect(mid.opacity).toBeCloseTo(GHOST_OPACITY / 2, 9);
    expect(ghostRise(GHOST_RISE_MS)).toEqual({ offset: GHOST_RISE, opacity: GHOST_OPACITY });
    for (let t = GHOST_RISE_MS; t < GHOST_RISE_MS + 12_000; t += 100) {
      const g = ghostRise(t);
      expect(Math.abs(g.offset - GHOST_RISE)).toBeLessThanOrEqual(GHOST_FLOAT + 1e-9);
      expect(g.opacity).toBe(GHOST_OPACITY);
    }
  });

  it("the Wick_Ember pulses once every 1.8 s (10.8)", () => {
    expect(emberLevel(0)).toBeCloseTo(0, 9);
    expect(emberLevel(EMBER_LOOP_MS / 2)).toBeCloseTo(1, 9);
    expect(emberLevel(EMBER_LOOP_MS)).toBeCloseTo(0, 9);
    expect(emberLevel(EMBER_LOOP_MS * 3 + 450)).toBeCloseTo(emberLevel(450), 9);
  });
});

// Feature: spirit-board-look, Property 24: The Ghost_Figure rises, then floats
describe("Property 24: the Ghost_Figure rises, then floats (Requirements 13.1, 13.7, 13.8)", () => {
  // **Validates: Requirements 13.1, 13.7, 13.8**
  const EPS = 1e-9;

  it("offset and opacity grow from 0 to 60 and GHOST_OPACITY and never fall during the first 2400 ms (13.1)", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: GHOST_RISE_MS, noNaN: true }),
        fc.double({ min: 0, max: GHOST_RISE_MS, noNaN: true }),
        (a, b) => {
          const [t1, t2] = a <= b ? [a, b] : [b, a];
          const g1 = ghostRise(t1);
          const g2 = ghostRise(t2);
          expect(g2.offset).toBeGreaterThanOrEqual(g1.offset - EPS);
          expect(g2.opacity).toBeGreaterThanOrEqual(g1.opacity - EPS);
          expect(g1.offset).toBeGreaterThanOrEqual(0);
          expect(g1.offset).toBeLessThanOrEqual(GHOST_RISE + EPS);
          expect(g1.opacity).toBeGreaterThanOrEqual(0);
          expect(g1.opacity).toBeLessThanOrEqual(GHOST_OPACITY + EPS);
        },
      ),
      { numRuns: 200 },
    );
    expect(ghostRise(0)).toEqual({ offset: 0, opacity: 0 });
    expect(ghostRise(GHOST_RISE_MS)).toEqual({ offset: GHOST_RISE, opacity: GHOST_OPACITY });
  });

  it("from 2400 ms on, the opacity is GHOST_OPACITY and the offset stays within 60 ± 7 (13.7)", () => {
    fc.assert(
      fc.property(fc.double({ min: GHOST_RISE_MS, max: 1e7, noNaN: true }), (t) => {
        const g = ghostRise(t);
        expect(g.opacity).toBe(GHOST_OPACITY);
        expect(Math.abs(g.offset - GHOST_RISE)).toBeLessThanOrEqual(GHOST_FLOAT + EPS);
      }),
      { numRuns: 200 },
    );
  });

  it("has no jump at 2400 ms (13.8)", () => {
    for (const d of [1e-6, 1e-3, 0.1, 1]) {
      const before = ghostRise(GHOST_RISE_MS - d);
      const after = ghostRise(GHOST_RISE_MS + d);
      expect(Math.abs(after.offset - before.offset)).toBeLessThan(0.1);
      expect(Math.abs(after.opacity - before.opacity)).toBeLessThan(0.01);
    }
    expect(ghostRise(GHOST_RISE_MS).offset).toBe(GHOST_RISE);
  });
});
