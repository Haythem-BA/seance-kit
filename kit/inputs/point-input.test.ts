import { describe, expect, it } from "vitest";
import { createPointInput } from "./point-input.ts";
import type { RotationLike } from "./point-input.ts";
import type { Grant, InputMode } from "./input-mode.ts";
import type { PointValue, SpeedSetting } from "./point.ts";
import { CENTER_VALUE, pointStep } from "./point.ts";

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
    /** Fires every due timer in order, then sets the clock to t. */
    advanceTo(t: number) {
      for (;;) {
        const due = [...pending.entries()].filter(([, p]) => p.at <= t).sort((a, b) => a[1].at - b[1].at)[0];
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
  let fire: ((e: RotationLike) => void) | null = null;
  let subscribed = 0;
  let cancelled = 0;
  const input = createPointInput({
    grant,
    now: clock.now,
    setTimer: clock.setTimer,
    motion: (fn) => {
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
  /** One devicemotion event at the current clock time. */
  const reading = (beta: number | null, gamma: number | null) => fire?.({ rotationRate: { beta, gamma } });
  return {
    clock,
    input,
    points,
    modes,
    reading,
    subscribed: () => subscribed,
    cancelled: () => cancelled,
    fire: () => fire,
  };
}

describe("Point_Input readings", () => {
  it("ignores events with no rotationRate, a null beta or a NaN gamma", () => {
    const s = setup("granted");
    s.clock.set(10);
    s.fire()?.({} as RotationLike);
    s.fire()?.({ rotationRate: null });
    s.reading(null, 40);
    s.reading(40, Number.NaN);
    expect(s.points).toEqual([]);
    expect(s.input.value).toEqual([0.5, 0.5]);
  });

  it("moves by the 0.02 s step for two readings 20 ms apart", () => {
    const s = setup("granted");
    s.clock.set(0);
    s.reading(0, 0); // first reading: no move, sets the time
    s.clock.set(20);
    s.reading(0, 40); // Rate_Filter: gamma 40 -> 11.555; soft Dead_Zone 9.555; Gain 0.5: x = 0.5 - 9.555 * 0.02 * 0.5 / 40
    expect(s.input.value[0]).toBeCloseTo(0.49761, 4);
    expect(s.input.value[1]).toBeCloseTo(0.5, 10);
    expect(s.points).toEqual([[s.input.value[0], s.input.value[1]]]);
  });

  it("moves less on one 30 deg/s reading after ten zero readings than the raw 30 would", () => {
    const s = setup("granted");
    for (let i = 0; i < 10; i++) {
      s.clock.set(i * 20);
      s.reading(0, 0);
    }
    s.clock.set(200);
    s.reading(0, 30);
    const rawMove = pointStep(CENTER_VALUE, 30, 0, 0.02, 1)[0]; // 0.49048
    expect(rawMove).toBeCloseTo(0.49048, 4);
    expect(s.input.value[0]).toBeGreaterThan(rawMove);
    expect(s.input.value[0]).toBeLessThan(0.5);
    expect(s.input.value[0]).toBeCloseTo(0.49861, 4);
  });

  it("gives the same move when a skipped event sits between two readings", () => {
    const plain = setup("granted");
    plain.clock.set(0);
    plain.reading(0, 0);
    plain.clock.set(20);
    plain.reading(0, 40);

    const withSkip = setup("granted");
    withSkip.clock.set(0);
    withSkip.reading(0, 0);
    withSkip.clock.set(10);
    withSkip.reading(0, Number.NaN); // skipped: no move, no filter update, no time update
    withSkip.clock.set(20);
    withSkip.reading(0, 40);

    expect(withSkip.input.value).toEqual(plain.input.value);
    expect(withSkip.points).toEqual(plain.points);
  });

});

describe("Point_Input start, speed and centre", () => {
  it("starts at the centre with speed normal", () => {
    const s = setup("granted");
    expect(s.input.value).toEqual([0.5, 0.5]);
    expect(s.input.speed).toBe("normal");
  });

  it("center() calls onPoint with [0.5, 0.5]", () => {
    const s = setup("granted");
    s.clock.set(0);
    s.reading(0, 0);
    s.clock.set(20);
    s.reading(0, 40);
    s.input.center();
    expect(s.points[s.points.length - 1]).toEqual([0.5, 0.5]);
    expect(s.input.value).toEqual([0.5, 0.5]);
  });

  it("fast doubles the next move and keeps the value", () => {
    const s = setup("granted");
    s.clock.set(0);
    s.reading(0, 0);
    s.clock.set(20);
    s.reading(0, 40); // normal: 0.49761
    s.input.setSpeed("fast");
    expect(s.input.value[0]).toBeCloseTo(0.49761, 4); // value kept on change
    s.clock.set(40);
    s.reading(0, 40); // fast: the second move is doubled; x = 0.48566
    expect(s.input.value[0]).toBeCloseTo(0.48566, 4);
  });

  it("ignores a value that is not a speed setting", () => {
    const s = setup("granted");
    s.input.setSpeed("turbo" as SpeedSetting);
    expect(s.input.speed).toBe("normal");
    s.clock.set(0);
    s.reading(0, 0);
    s.clock.set(20);
    s.reading(0, 40); // still normal: 0.49761
    expect(s.input.value[0]).toBeCloseTo(0.49761, 4);
  });

  it("drag uses the speed factor", () => {
    const s = setup("granted");
    s.input.setSpeed("fast");
    s.input.drag(10, 0, 100, 100); // 0.5 + 0.1 * 2 = 0.7
    expect(s.input.value[0]).toBeCloseTo(0.7, 10);
    expect(s.points[s.points.length - 1]?.[0]).toBeCloseTo(0.7, 10);
  });
});

describe("Point_Input mode and fallback", () => {
  it("switches to fallback-listening after 1000 ms with no reading, then back to sensor", () => {
    const s = setup("granted");
    s.clock.advanceTo(999);
    expect(s.modes).toEqual([]);
    s.clock.advanceTo(1000);
    expect(s.modes).toEqual(["fallback-listening"]);
    expect(s.input.mode).toBe("fallback-listening");
    s.clock.set(1200);
    s.reading(0, 0);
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

  it("stop() cancels the source and timer, and later calls change nothing", () => {
    const s = setup("granted");
    s.clock.set(0);
    s.reading(0, 0);
    s.input.stop();
    expect(s.cancelled()).toBe(1);
    expect(s.clock.pending).toBe(0);
    s.clock.set(20);
    s.fire()?.({ rotationRate: { beta: 0, gamma: 40 } }); // no subscriber after stop
    s.input.drag(50, 50, 100, 100);
    s.input.center();
    s.input.setSpeed("fast");
    expect(s.points).toEqual([]);
    expect(s.input.value).toEqual([0.5, 0.5]);
    expect(s.input.speed).toBe("normal");
  });
});
