import { describe, expect, it } from "vitest";
import { createFlickInput, mountFlickInput } from "./flick-input.ts";
import type { FlickInputDeps } from "./flick-input.ts";
import type { Grant } from "./input-mode.ts";
import type { MotionLike } from "./shake.ts";

type Sub<F> = { fn: F; cancels: number };
type TimerSub = Sub<() => void> & { ms: number; fired: boolean };

/** A reading with x = y = 0 unless given. */
function vec(z: number, x = 0, y = 0): MotionLike {
  return { accelerationIncludingGravity: { x, y, z } };
}

/** The z values of the recorded flick sample array: one Spike of 8 at k = 10 (t = 167 ms). */
const FLICK_Z = Array.from({ length: 20 }, (_, k) => (k === 10 ? 17.8 : 9.8));

function harness(grant: Grant, extra: Pick<FlickInputDeps, "onMode" | "countTaps" | "onFlick"> = {}) {
  let clock = 0;
  let failNext = false;
  const timers: TimerSub[] = [];
  const taps: Sub<() => void>[] = [];
  const motions: Sub<(e: MotionLike) => void>[] = [];
  const sent: number[][] = [];
  const deps: FlickInputDeps = {
    ...extra,
    grant,
    now: () => clock,
    setTimer: (ms, fn) => {
      const sub: TimerSub = { ms, fn, cancels: 0, fired: false };
      timers.push(sub);
      return () => {
        sub.cancels++;
      };
    },
    motion: (fn) => {
      const sub: Sub<(e: MotionLike) => void> = { fn, cancels: 0 };
      motions.push(sub);
      return () => {
        sub.cancels++;
      };
    },
    pageTap: (fn) => {
      const sub: Sub<() => void> = { fn, cancels: 0 };
      taps.push(sub);
      return () => {
        sub.cancels++;
      };
    },
    setInput: (v) => {
      if (failNext) {
        failNext = false;
        throw new Error("link down");
      }
      sent.push([...v]);
    },
  };
  const input = createFlickInput(deps);
  return {
    input,
    timers,
    taps,
    motions,
    sent,
    /** Moves the clock to t and fires every timer that is due and not cancelled, in time order. */
    advanceTo(t: number) {
      const due = timers
        .filter((s) => !s.fired && s.cancels === 0 && s.ms <= t)
        .sort((a, b) => a.ms - b.ms);
      for (const s of due) {
        clock = s.ms;
        s.fired = true;
        s.fn();
      }
      clock = t;
    },
    /** One Page_Tap, through the latest page tap callback. */
    tap() {
      taps[taps.length - 1]?.fn();
    },
    /** One Motion_Reading, through every motion callback. */
    reading(e: MotionLike) {
      for (const m of motions) m.fn(e);
    },
    /** Makes the next setInput call throw once. */
    failNextSend() {
      failNext = true;
    },
    last() {
      return sent[sent.length - 1];
    },
  };
}

describe("createFlickInput: tap mode from the start", () => {
  for (const grant of ["denied", "not supported"] as const) {
    it(`grant "${grant}" starts in tap mode, sends [0, 1] first, and subscribes to no motion`, () => {
      const h = harness(grant);
      expect(h.input.mode).toBe("tap");
      expect(h.sent[0]).toEqual([0, 1]);
      expect(h.motions).toHaveLength(0);
    });

    it(`grant "${grant}": each tap sends [n, 1] with n counting up`, () => {
      const h = harness(grant);
      h.tap();
      h.tap();
      h.tap();
      expect(h.sent).toEqual([
        [0, 1],
        [1, 1],
        [2, 1],
        [3, 1],
      ]);
    });
  }

  it("two taps at the same time count 2", () => {
    const h = harness("denied");
    h.tap();
    h.tap();
    expect(h.last()).toEqual([2, 1]);
  });
});

describe("createFlickInput: granted, waiting for the first reading", () => {
  it("mode is flick at 999 ms and tap at 1000 ms, and taps then count", () => {
    const h = harness("granted");
    expect(h.input.mode).toBe("flick");
    expect(h.timers[0]?.ms).toBe(1000);
    expect(h.sent).toEqual([[0, 0]]);
    h.advanceTo(999);
    expect(h.input.mode).toBe("flick");
    h.advanceTo(1000);
    expect(h.input.mode).toBe("tap");
    expect(h.last()).toEqual([0, 1]);
    h.tap();
    h.tap();
    expect(h.sent).toEqual([
      [0, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ]);
  });

  it("a valid reading before 1000 ms keeps flick mode, and the timer does nothing", () => {
    const h = harness("granted");
    h.advanceTo(500);
    h.reading(vec(9.8));
    h.advanceTo(1000);
    expect(h.input.mode).toBe("flick");
    expect(h.sent).toEqual([[0, 0]]);
    h.tap();
    expect(h.sent).toEqual([[0, 0]]);
  });

  it("after a switch to flick mode, later taps count nothing and the value stays at its last value", () => {
    const h = harness("granted");
    h.advanceTo(1000);
    h.tap();
    h.tap();
    expect(h.last()).toEqual([2, 1]);
    h.advanceTo(1100);
    h.reading(vec(9.8));
    expect(h.input.mode).toBe("flick");
    expect(h.last()).toEqual([2, 0]);
    h.tap();
    h.tap();
    expect(h.last()).toEqual([2, 0]);
    expect(h.sent).toEqual([
      [0, 0],
      [0, 1],
      [1, 1],
      [2, 1],
      [2, 0],
    ]);
  });

  it("a reading with a non-finite value is not a valid reading, so the wait still ends in tap mode", () => {
    const h = harness("granted");
    h.advanceTo(100);
    h.reading({ accelerationIncludingGravity: null });
    h.reading({ accelerationIncludingGravity: { x: NaN, y: 0, z: 9.8 } });
    h.reading({ accelerationIncludingGravity: { x: 0, y: Infinity, z: 9.8 } });
    h.reading({ accelerationIncludingGravity: { x: 0, y: 0, z: null } });
    expect(h.input.mode).toBe("flick");
    h.advanceTo(1000);
    expect(h.input.mode).toBe("tap");
    expect(h.sent).toEqual([
      [0, 0],
      [0, 1],
    ]);
  });

  it("a non-finite reading never reaches the detector, so a flick in the same array still counts", () => {
    const h = harness("granted");
    FLICK_Z.forEach((z, k) => {
      const t = 16.7 * k;
      if (k === 10) {
        // A NaN reading just before the spike. If it reached the detector it would poison the gravity.
        h.advanceTo(t - 1);
        h.reading({ accelerationIncludingGravity: { x: NaN, y: 0, z: 9.8 } });
      }
      h.advanceTo(t);
      h.reading(vec(z));
    });
    expect(h.input.mode).toBe("flick");
    expect(h.last()).toEqual([1, 0]);
  });

  it("a recorded flick sample array fed as motion gives jump 1 with mode code 0", () => {
    const h = harness("granted");
    FLICK_Z.forEach((z, k) => {
      h.advanceTo(16.7 * k);
      h.reading(vec(z));
    });
    expect(h.input.mode).toBe("flick");
    expect(h.sent).toEqual([
      [0, 0],
      [1, 0],
    ]);
  });

  it("after stop() in the granted wait, readings and the timer count nothing and each cancel runs once", () => {
    const h = harness("granted");
    h.advanceTo(100);
    h.input.stop();
    const before = h.sent.length;
    FLICK_Z.forEach((z, k) => {
      h.advanceTo(200 + 16.7 * k);
      h.reading(vec(z));
    });
    h.timers[0]?.fn(); // a late timer callback must do nothing
    expect(h.input.mode).toBe("flick");
    expect(h.sent).toHaveLength(before);
    expect(h.timers[0]?.cancels).toBe(1);
    expect(h.motions[0]?.cancels).toBe(1);
    expect(h.taps[0]?.cancels).toBe(1);
  });

  it("after stop() in tap mode, later taps count nothing and the cancel runs once", () => {
    const h = harness("denied");
    h.tap();
    h.input.stop();
    h.tap();
    h.tap();
    expect(h.sent).toEqual([
      [0, 1],
      [1, 1],
    ]);
    expect(h.taps[0]?.cancels).toBe(1);
    expect(h.motions).toHaveLength(0);
  });
});

describe("createFlickInput: error handling", () => {
  it("a setInput that throws once keeps the count, and the next call sends the full total", () => {
    const h = harness("denied");
    h.tap();
    h.failNextSend();
    h.tap(); // count is 2, the send throws
    h.tap(); // count is 3, the send carries the full total
    expect(h.sent).toEqual([
      [0, 1],
      [1, 1],
      [3, 1],
    ]);
  });

  it("the sent values never decrease, even after send failures", () => {
    const h = harness("denied");
    h.tap();
    h.failNextSend();
    h.tap();
    h.tap();
    h.failNextSend();
    h.tap();
    h.tap();
    const jumps = h.sent.map((v) => v[0] ?? -1);
    expect(jumps).toEqual([0, 1, 3, 5]);
    for (let i = 1; i < jumps.length; i++) {
      expect(jumps[i]).toBeGreaterThanOrEqual(jumps[i - 1] ?? 0);
    }
  });
});

describe("createFlickInput: onMode", () => {
  it("is called with the new mode only when the mode changes", () => {
    const modes: string[] = [];
    const h = harness("granted", { onMode: (m) => modes.push(m) });
    expect(modes).toEqual([]); // the starting mode is not a change
    h.advanceTo(1000);
    expect(modes).toEqual(["tap"]);
    h.reading(vec(9.8));
    expect(modes).toEqual(["tap", "flick"]);
    h.reading(vec(9.8));
    h.reading(vec(9.8));
    expect(modes).toEqual(["tap", "flick"]);
  });

  it("is not called after stop(), even when a late reading or timer arrives", () => {
    const modes: string[] = [];
    const h = harness("granted", { onMode: (m) => modes.push(m) });
    h.advanceTo(1000);
    expect(modes).toEqual(["tap"]);
    h.input.stop();
    h.reading(vec(9.8)); // a late motion callback would switch to flick
    h.timers[0]?.fn(); // a late timer callback
    expect(modes).toEqual(["tap"]);
    expect(h.input.mode).toBe("tap");
  });
});

describe("createFlickInput: countTaps", () => {
  it("ignores a page tap while countTaps returns false, and counts again when it returns true", () => {
    let open = true;
    const h = harness("denied", { countTaps: () => open });
    h.tap();
    open = false;
    h.tap();
    h.tap();
    expect(h.sent).toEqual([
      [0, 1],
      [1, 1],
    ]);
    open = true;
    h.tap();
    expect(h.last()).toEqual([2, 1]);
  });

  it("counts every tap when countTaps is not given", () => {
    const h = harness("denied");
    h.tap();
    h.tap();
    expect(h.last()).toEqual([2, 1]);
  });
});

// A small fake Document / Window for mountFlickInput.
type Listener = (e: unknown) => void;
function listenerBook() {
  const byType = new Map<string, Set<Listener>>();
  return {
    add(type: string, fn: Listener) {
      const set = byType.get(type) ?? new Set<Listener>();
      set.add(fn);
      byType.set(type, set);
    },
    remove(type: string, fn: Listener) {
      byType.get(type)?.delete(fn);
    },
    count(type: string) {
      return byType.get(type)?.size ?? 0;
    },
    fire(type: string, e: unknown) {
      for (const fn of [...(byType.get(type) ?? [])]) fn(e);
    },
  };
}

function fakeDom(withMotion: boolean) {
  const docBook = listenerBook();
  const winBook = listenerBook();
  let permissionCalls = 0;
  const win = {
    addEventListener: winBook.add,
    removeEventListener: winBook.remove,
    ...(withMotion
      ? {
          DeviceMotionEvent: {
            requestPermission: () => {
              permissionCalls++;
              return Promise.resolve("granted");
            },
          },
        }
      : {}),
  } as unknown as Window;
  const doc = {
    addEventListener: docBook.add,
    removeEventListener: docBook.remove,
  } as unknown as Document;
  return { doc, win, docBook, winBook, permissionCalls: () => permissionCalls };
}

describe("mountFlickInput", () => {
  it("without DeviceMotionEvent the mode is tap and no devicemotion listener is added", () => {
    const d = fakeDom(false);
    const sent: number[][] = [];
    const input = mountFlickInput(d.doc, d.win, {
      grant: "granted",
      now: () => 0,
      setTimer: () => () => {},
      setInput: (v) => {
        sent.push([...v]);
      },
    });
    expect(input.mode).toBe("tap");
    expect(d.winBook.count("devicemotion")).toBe(0);
    d.docBook.fire("pointerdown", {});
    expect(sent).toEqual([
      [0, 1],
      [1, 1],
    ]);
  });

  it('with grant "denied" no devicemotion listener is added', () => {
    const d = fakeDom(true);
    const input = mountFlickInput(d.doc, d.win, {
      grant: "denied",
      now: () => 0,
      setTimer: () => () => {},
      setInput: () => {},
    });
    expect(input.mode).toBe("tap");
    expect(d.winBook.count("devicemotion")).toBe(0);
  });

  it('with grant "granted" a devicemotion listener is added to win and no requestPermission is called', () => {
    const d = fakeDom(true);
    const input = mountFlickInput(d.doc, d.win, {
      grant: "granted",
      now: () => 0,
      setTimer: () => () => {},
      setInput: () => {},
    });
    expect(input.mode).toBe("flick");
    expect(d.winBook.count("devicemotion")).toBe(1);
    expect(d.docBook.count("pointerdown")).toBe(1);
    d.winBook.fire("devicemotion", { accelerationIncludingGravity: { x: 0, y: 0, z: 9.8 } });
    expect(d.permissionCalls()).toBe(0);
  });

  it("stop() removes the devicemotion listener and the pointerdown listener", () => {
    const d = fakeDom(true);
    const input = mountFlickInput(d.doc, d.win, {
      grant: "granted",
      now: () => 0,
      setTimer: () => () => {},
      setInput: () => {},
    });
    input.stop();
    expect(d.winBook.count("devicemotion")).toBe(0);
    expect(d.docBook.count("pointerdown")).toBe(0);
  });
});

describe("createFlickInput: onFlick", () => {
  it("runs once per tap", () => {
    let calls = 0;
    const h = harness("denied", { onFlick: () => (calls += 1) });
    expect(calls).toBe(0); // the start send is not a Jump
    h.tap();
    expect(calls).toBe(1);
    h.tap();
    h.tap();
    expect(calls).toBe(3);
  });

  it("runs once per flick motion", () => {
    let calls = 0;
    const h = harness("granted", { onFlick: () => (calls += 1) });
    FLICK_Z.forEach((z, k) => {
      h.advanceTo(16.7 * k);
      h.reading(vec(z));
    });
    expect(h.last()).toEqual([1, 0]);
    expect(calls).toBe(1);
  });

  it("runs after setInput has the new count", () => {
    const seen: number[][] = [];
    const h = harness("denied", {
      onFlick: () => {
        seen.push(h.last() ?? []);
      },
    });
    h.tap();
    h.tap();
    expect(seen).toEqual([
      [1, 1],
      [2, 1],
    ]);
  });

  it("with no onFlick, the sent counts are the same as before", () => {
    const h = harness("denied");
    h.tap();
    h.tap();
    h.tap();
    expect(h.sent).toEqual([
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ]);
  });
});
