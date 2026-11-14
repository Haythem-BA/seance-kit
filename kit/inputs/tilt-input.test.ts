import { describe, expect, it } from "vitest";
import { createTiltInput, mountTiltInput } from "./tilt-input.ts";
import type { OrientationLike, PadTouch } from "./tilt-input.ts";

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
    /** Fires the earliest timer while the clock reads `readsAs` (a coarse clock). */
    fireNextAt(readsAs: number) {
      const due = [...pending.entries()].sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) return;
      pending.delete(due[0]);
      now = readsAs;
      due[1].fn();
    },
    get pending() {
      return pending.size;
    },
  };
}

function setup(grant: "granted" | "denied" | "not supported") {
  const clock = fakeClock();
  const log: string[] = [];
  const inputs: (readonly number[])[] = [];
  let orientationFn: ((e: OrientationLike) => void) | null = null;
  let subscribed = 0;
  let padFn: ((t: PadTouch) => void) | null = null;
  const input = createTiltInput({
    grant,
    now: clock.now,
    setTimer: clock.setTimer,
    orientation: (fn) => {
      orientationFn = fn;
      subscribed++;
      return () => {
        orientationFn = null;
      };
    },
    pad: {
      show: () => void log.push("show"),
      hide: () => void log.push("hide"),
      onTouch: (fn) => {
        padFn = fn;
        return () => {
          if (padFn === fn) padFn = null;
        };
      },
    },
    setInput: (v) => void inputs.push(v),
  });
  return {
    clock,
    log,
    inputs,
    input,
    get subscribed() {
      return subscribed;
    },
    get listening() {
      return orientationFn !== null;
    },
    reading: (e: OrientationLike) => orientationFn?.(e),
    touch: (t: PadTouch) => padFn?.(t),
    get padListening() {
      return padFn !== null;
    },
  };
}

const down = (x: number, y: number): PadTouch => ({ phase: "down", x, y, width: 100, height: 100 });

describe("createTiltInput", () => {
  it('"denied" shows the pad at start with no orientation listener', () => {
    const s = setup("denied");
    expect(s.log).toEqual(["show"]);
    expect(s.input.mode).toBe("fallback-only");
    expect(s.subscribed).toBe(0);
    expect(s.clock.pending).toBe(0);
    s.touch(down(50, 50));
    expect(s.inputs).toEqual([[0, 0]]);
  });

  it('"not supported" behaves like "denied"', () => {
    const s = setup("not supported");
    expect(s.log).toEqual(["show"]);
    expect(s.subscribed).toBe(0);
  });

  it('"granted" with a reading before 1000 ms never shows the pad', () => {
    const s = setup("granted");
    expect(s.input.mode).toBe("sensor");
    s.clock.advanceTo(500);
    s.reading({ beta: 10, gamma: 20 });
    s.clock.advanceTo(2000);
    expect(s.log).toEqual([]);
    expect(s.input.mode).toBe("sensor");
    expect(s.inputs).toEqual([[20, 10]]);
  });

  it("early timer: no reading and the clock reads 999 ms when the timer fires still shows the pad", () => {
    const s = setup("granted");
    s.clock.fireNextAt(999);
    expect(s.log).toEqual(["show"]);
    expect(s.input.mode).toBe("fallback-listening");
    expect(s.padListening).toBe(true);
    expect(s.listening).toBe(true);
  });

  it("a late first reading hides the pad and moves to sensor", () => {
    const s = setup("granted");
    s.clock.advanceTo(1000);
    expect(s.input.mode).toBe("fallback-listening");
    s.clock.advanceTo(5000);
    s.reading({ beta: -5, gamma: 7 });
    expect(s.log).toEqual(["show", "hide"]);
    expect(s.input.mode).toBe("sensor");
    expect(s.padListening).toBe(false);
    expect(s.inputs).toEqual([[7, -5]]);
  });

  it("early timer at 999 ms then a first reading at 999.5 ms hides the pad and moves to sensor", () => {
    const s = setup("granted");
    s.clock.fireNextAt(999);
    expect(s.log).toEqual(["show"]);
    expect(s.input.mode).toBe("fallback-listening");
    s.clock.set(999.5);
    s.reading({ beta: 1, gamma: 2 });
    expect(s.log).toEqual(["show", "hide"]);
    expect(s.padListening).toBe(false);
    expect(s.input.mode).toBe("sensor");
    expect(s.inputs).toEqual([[2, 1]]);
  });

  it("a first reading at exactly 1000 ms hides the pad", () => {
    const s = setup("granted");
    s.clock.advanceTo(1000);
    s.reading({ beta: 1, gamma: 2 });
    expect(s.log).toEqual(["show", "hide"]);
    expect(s.input.mode).toBe("sensor");
  });

  it("the pad sends dragged values while it is the source", () => {
    const s = setup("granted");
    s.clock.advanceTo(1000);
    s.touch(down(0, 100));
    s.touch({ phase: "move", x: 100, y: 0, width: 100, height: 100 });
    s.touch({ phase: "up", x: 100, y: 0, width: 100, height: 100 });
    expect(s.inputs).toEqual([
      [-90, 90],
      [90, -90],
    ]);
  });

  it("ignores readings that are not Real_Readings", () => {
    const s = setup("granted");
    s.clock.advanceTo(1000);
    s.reading({ beta: null, gamma: 3 });
    s.reading({ beta: 3, gamma: null });
    s.reading({ beta: Number.NaN, gamma: 3 });
    s.reading({ beta: 3, gamma: Number.POSITIVE_INFINITY });
    expect(s.inputs).toEqual([]);
    expect(s.log).toEqual(["show"]);
    expect(s.input.mode).toBe("fallback-listening");
  });

  it("does nothing after stop(), including a late timer", () => {
    const s = setup("granted");
    s.input.stop();
    expect(s.listening).toBe(false);
    expect(s.clock.pending).toBe(0);
    s.reading({ beta: 1, gamma: 1 });
    s.clock.advanceTo(5000);
    expect(s.log).toEqual([]);
    expect(s.inputs).toEqual([]);
  });

  it("ignores a pad touch after stop()", () => {
    const s = setup("denied");
    s.input.stop();
    expect(s.padListening).toBe(false);
    s.touch(down(10, 10));
    expect(s.inputs).toEqual([]);
  });
});

// A small fake Document / Window for mountTiltInput.
type Handler = (e: unknown) => void;
function fakeDom() {
  const handlers = new Map<string, Handler[]>();
  const captured: number[] = [];
  const el = {
    className: "",
    textContent: "",
    style: { cssText: "", display: "" },
    addEventListener(type: string, fn: Handler) {
      handlers.set(type, [...(handlers.get(type) ?? []), fn]);
    },
    setPointerCapture(id: number) {
      captured.push(id);
    },
    getBoundingClientRect: () => ({ left: 10, top: 20, width: 100, height: 100 }),
  };
  const doc = { createElement: () => el } as unknown as Document;
  const winHandlers = new Map<string, Set<Handler>>();
  const win = {
    addEventListener(type: string, fn: Handler) {
      const set = winHandlers.get(type) ?? new Set();
      set.add(fn);
      winHandlers.set(type, set);
    },
    removeEventListener(type: string, fn: Handler) {
      winHandlers.get(type)?.delete(fn);
    },
  } as unknown as Window;
  const fire = (type: string, e: unknown) => {
    for (const fn of handlers.get(type) ?? []) fn(e);
  };
  return { el, doc, win, fire, captured, winHandlers };
}

const ptr = (id: number, x: number, y: number) => ({ pointerId: id, clientX: x, clientY: y });

describe("mountTiltInput", () => {
  it("builds a hidden pad and shows it for a denied grant", () => {
    const d = fakeDom();
    const clock = fakeClock();
    const { element } = mountTiltInput(d.doc, d.win, {
      grant: "denied",
      now: clock.now,
      setTimer: clock.setTimer,
      setInput: () => {},
    });
    expect(element).toBe(d.el);
    expect(d.el.style.cssText).toContain("touch-action:none");
    expect(d.el.style.display).toBe("flex");
    expect(d.winHandlers.get("deviceorientation")?.size ?? 0).toBe(0);
  });

  it("reports move only between down and up, and pointercancel ends the drag", () => {
    const d = fakeDom();
    const clock = fakeClock();
    const inputs: (readonly number[])[] = [];
    mountTiltInput(d.doc, d.win, {
      grant: "denied",
      now: clock.now,
      setTimer: clock.setTimer,
      setInput: (v) => void inputs.push(v),
    });
    d.fire("pointermove", ptr(1, 60, 70)); // before down: ignored
    expect(inputs).toEqual([]);
    d.fire("pointerdown", ptr(1, 10, 20)); // top-left of the pad
    d.fire("pointerdown", ptr(2, 110, 120)); // second pointer: ignored
    d.fire("pointermove", ptr(2, 110, 120)); // other pointer: ignored
    d.fire("pointermove", ptr(1, 110, 120)); // bottom-right
    expect(d.captured).toEqual([1]);
    expect(inputs).toEqual([
      [-90, -90],
      [90, 90],
    ]);
    d.fire("pointercancel", ptr(1, 110, 120));
    d.fire("pointermove", ptr(1, 60, 70)); // after the drag ended: ignored
    expect(inputs).toHaveLength(2);
    d.fire("pointerdown", ptr(3, 60, 70)); // a new drag can start
    expect(inputs).toHaveLength(3);
    d.fire("pointerup", ptr(3, 60, 70));
    d.fire("pointermove", ptr(3, 10, 20));
    expect(inputs).toHaveLength(3);
  });

  it("subscribes to deviceorientation when granted and removes it on stop()", () => {
    const d = fakeDom();
    const clock = fakeClock();
    const inputs: (readonly number[])[] = [];
    const { input } = mountTiltInput(d.doc, d.win, {
      grant: "granted",
      now: clock.now,
      setTimer: clock.setTimer,
      setInput: (v) => void inputs.push(v),
    });
    expect(d.winHandlers.get("deviceorientation")?.size).toBe(1);
    for (const fn of d.winHandlers.get("deviceorientation") ?? []) fn({ beta: 4, gamma: 5 });
    expect(inputs).toEqual([[5, 4]]);
    input.stop();
    expect(d.winHandlers.get("deviceorientation")?.size).toBe(0);
  });
});
