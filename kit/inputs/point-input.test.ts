import { describe, expect, it } from "vitest";
import { createPointInput } from "./point-input.ts";
import type { AimLike } from "./point-input.ts";
import type { Grant, InputMode } from "./input-mode.ts";
import type { PointValue } from "./point.ts";

function fakeClock() {
  let now = 0;
  const pending = new Map<number, { at: number; fn: () => void }>();
  let next = 0;
  return {
    now: () => now,
    setTimer(ms: number, fn: () => void) {
      const id = next++;
      pending.set(id, { at: now + ms, fn });
      return () => {
        pending.delete(id);
      };
    },
    /** Moves the clock to t without firing timers. */
    set(t: number) {
      now = t;
    },
    /** Fires every due timer in time order, then sets the clock to t. */
    advanceTo(t: number) {
      for (;;) {
        const due = [...pending.entries()]
          .filter(([, p]) => p.at <= t)
          .sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        pending.delete(due[0]);
        now = due[1].at;
        due[1].fn();
      }
      now = t;
    },
    get pending() {
      return pending.size;
    },
  };
}

function setup(grant: Grant) {
  const clock = fakeClock();
  const points: PointValue[] = [];
  const modes: InputMode[] = [];
  let fire: ((e: AimLike) => void) | null = null;
  let subscribed = 0;
  let cancelled = 0;
  const input = createPointInput({
    grant,
    now: clock.now,
    setTimer: clock.setTimer,
    orientation: (fn) => {
      fire = fn;
      subscribed++;
      return () => {
        fire = null;
        cancelled++;
      };
    },
    onPoint: (p) => void points.push(p),
    onMode: (m) => void modes.push(m),
  });
  /** One deviceorientation event, delivered to the subscriber if there is one. */
  const reading = (alpha: number | null, beta: number | null, gamma: number | null) =>
    fire?.({ alpha, beta, gamma });
  return {
    clock,
    input,
    points,
    modes,
    reading,
    subscribed: () => subscribed,
    cancelled: () => cancelled,
    listener: () => fire,
  };
}

describe("Point_Input readings (1.5)", () => {
  it("ignores a null alpha, a NaN beta and an infinite gamma, and sets no Reference", () => {
    const s = setup("granted");
    s.reading(null, 90, 0);
    s.reading(0, Number.NaN, 0);
    s.reading(0, 90, Number.POSITIVE_INFINITY);
    expect(s.points).toEqual([]);
    expect(s.input.value).toEqual([0.5, 0.5]);

    // The first good reading is the Reference, so it does not move the dot.
    s.reading(0, 90, 0);
    expect(s.points).toEqual([]);
  });
});

describe("Point_Input start, speed and Reference (2.1 to 2.4, 3.1 to 3.4)", () => {
  it("starts at the centre with speed normal", () => {
    const s = setup("granted");
    expect(s.input.value).toEqual([0.5, 0.5]);
    expect(s.input.speed).toBe("normal");
  });

  it("the first reading sets the Reference and gives no move", () => {
    const s = setup("granted");
    s.reading(0, 90, 0);
    expect(s.points).toEqual([]);
    expect(s.input.value).toEqual([0.5, 0.5]);
  });

  it("turning 8 degrees right moves x above 0.5 with a quarter of the 0.1 target", () => {
    const s = setup("granted");
    s.reading(0, 90, 0);
    s.reading(-8, 90, 0); // yaw 8 degrees: target x 0.6, one smoothing step to 0.525
    expect(s.input.value[0]).toBeCloseTo(0.525, 6);
    expect(s.input.value[1]).toBeCloseTo(0.5, 6);
    expect(s.points).toEqual([s.input.value]);
  });

  it("fast moves the dot further on the same turn and keeps the value on change", () => {
    const s = setup("granted");
    s.reading(0, 90, 0);
    s.reading(-8, 90, 0); // normal: 0.525
    s.input.setSpeed("fast");
    expect(s.input.speed).toBe("fast");
    expect(s.input.value[0]).toBeCloseTo(0.525, 6);
    expect(s.points.length).toBe(1);

    const f = setup("granted");
    f.reading(0, 90, 0);
    f.input.setSpeed("fast");
    f.reading(-8, 90, 0); // fast span 56 degrees: 0.5 + 0.25 * (8 / 56) = 0.5357143
    expect(f.input.value[0]).toBeCloseTo(0.5357143, 6);
    expect(f.input.value[0]).toBeGreaterThan(0.525);
  });

  it("ignores a value that is not a speed setting", () => {
    const s = setup("granted");
    s.input.setSpeed("turbo" as never);
    expect(s.input.speed).toBe("normal");
    s.reading(0, 90, 0);
    s.reading(-8, 90, 0);
    expect(s.input.value[0]).toBeCloseTo(0.525, 6);
  });

  it("center() puts the dot on [0.5, 0.5] and calls onPoint", () => {
    const s = setup("granted");
    s.reading(0, 90, 0);
    s.reading(-8, 90, 0);
    s.input.center();
    expect(s.points[s.points.length - 1]).toEqual([0.5, 0.5]);
    expect(s.input.value).toEqual([0.5, 0.5]);
  });

  it("after center(), a reading in the same direction gives no move", () => {
    const s = setup("granted");
    s.reading(0, 90, 0);
    s.reading(-8, 90, 0);
    s.input.center();
    const count = s.points.length;
    s.reading(-8, 90, 0);
    expect(s.points.length).toBe(count);
    expect(s.input.value).toEqual([0.5, 0.5]);
  });
});

describe("Point_Input mode and fallback (4.1 to 4.3)", () => {
  it("switches to fallback-listening after 1000 ms with no reading, then back to sensor", () => {
    const s = setup("granted");
    s.clock.advanceTo(999);
    expect(s.modes).toEqual([]);
    s.clock.advanceTo(1000);
    expect(s.modes).toEqual(["fallback-listening"]);
    expect(s.input.mode).toBe("fallback-listening");
    s.clock.set(1200);
    s.reading(0, 90, 0);
    expect(s.modes).toEqual(["fallback-listening", "sensor"]);
    expect(s.input.mode).toBe("sensor");
  });

  it("denied grant gives fallback-only, one onMode call and no subscription", () => {
    const s = setup("denied");
    expect(s.input.mode).toBe("fallback-only");
    expect(s.modes).toEqual(["fallback-only"]);
    expect(s.subscribed()).toBe(0);
    expect(s.clock.pending).toBe(0);
  });
});

describe("Point_Input drag (4.4, 4.5)", () => {
  it("moves x by 0.1 for a 10 px drag on a 100 px pad", () => {
    const s = setup("denied");
    s.input.drag(10, 0, 100, 100);
    expect(s.input.value[0]).toBeCloseTo(0.6, 10);
    expect(s.points).toEqual([s.input.value]);
  });

  it("moves nothing on a zero-size pad", () => {
    const s = setup("denied");
    s.input.drag(10, 10, 0, 0);
    expect(s.input.value).toEqual([0.5, 0.5]);
    expect(s.points).toEqual([]);
  });
});

describe("Point_Input stop (4.6)", () => {
  it("cancels the source and timer, and later calls and events change nothing", () => {
    const s = setup("granted");
    s.reading(0, 90, 0);
    s.reading(-8, 90, 0);
    const listener = s.listener();
    expect(s.points.length).toBe(1);

    s.input.stop();
    expect(s.cancelled()).toBe(1);
    expect(s.clock.pending).toBe(0);

    listener?.({ alpha: -30, beta: 90, gamma: 0 }); // an event that arrives after stop
    s.input.drag(50, 50, 100, 100);
    s.input.center();
    s.input.setSpeed("fast");
    expect(s.points.length).toBe(1);
    expect(s.input.value[0]).toBeCloseTo(0.525, 6);
    expect(s.input.speed).toBe("normal");
  });
});
