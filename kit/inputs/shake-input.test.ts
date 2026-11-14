import { describe, expect, it } from "vitest";
import { createShakeInput, mountShakeInput } from "./shake-input.ts";
import type { ShakeEvent } from "./events.ts";
import type { MotionLike } from "./shake.ts";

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

const SHAKE: MotionLike = { accelerationIncludingGravity: { x: 30, y: 0, z: 0 } };
const CALM: MotionLike = { accelerationIncludingGravity: { x: 0, y: 0, z: 9.8 } };

function setup(grant: "granted" | "denied" | "not supported", results: ("sent" | "not sent")[] = []) {
  const clock = fakeClock();
  const log: string[] = [];
  const sent: ShakeEvent[] = [];
  const taps: boolean[] = [];
  let motionFn: ((e: MotionLike) => void) | null = null;
  let subscribed = 0;
  let tapFn: (() => void) | null = null;
  const input = createShakeInput({
    grant,
    now: clock.now,
    setTimer: clock.setTimer,
    motion: (fn) => {
      motionFn = fn;
      subscribed++;
      return () => {
        motionFn = null;
      };
    },
    button: {
      show: () => void log.push("show"),
      hide: () => void log.push("hide"),
      onTap: (fn) => {
        tapFn = fn;
        return () => {
          if (tapFn === fn) tapFn = null;
        };
      },
    },
    sendEvent: (p) => {
      sent.push(p);
      return results.shift() ?? "sent";
    },
    feedback: { controllerTap: (withSound) => void taps.push(withSound) },
  });
  return {
    clock,
    log,
    sent,
    taps,
    input,
    get subscribed() {
      return subscribed;
    },
    get listening() {
      return motionFn !== null;
    },
    reading: (e: MotionLike) => motionFn?.(e),
    tap: () => tapFn?.(),
    get buttonListening() {
      return tapFn !== null;
    },
  };
}

describe("createShakeInput", () => {
  it('"denied" shows the button at start with no devicemotion listener', () => {
    const s = setup("denied");
    expect(s.log).toEqual(["show"]);
    expect(s.input.mode).toBe("fallback-only");
    expect(s.subscribed).toBe(0);
    expect(s.clock.pending).toBe(0);
    expect(s.buttonListening).toBe(true);
  });

  it('"not supported" behaves like "denied"', () => {
    const s = setup("not supported");
    expect(s.log).toEqual(["show"]);
    expect(s.subscribed).toBe(0);
  });

  it('"granted" with a reading before 1000 ms never shows the button', () => {
    const s = setup("granted");
    expect(s.input.mode).toBe("sensor");
    s.clock.advanceTo(500);
    s.reading(CALM);
    s.clock.advanceTo(2000);
    expect(s.log).toEqual([]);
    expect(s.input.mode).toBe("sensor");
    expect(s.buttonListening).toBe(false);
  });

  it("early timer: no Motion_Reading and the clock reads 999 ms when the timer fires still shows the button", () => {
    const s = setup("granted");
    s.clock.fireNextAt(999);
    expect(s.log).toEqual(["show"]);
    expect(s.input.mode).toBe("fallback-listening");
    expect(s.buttonListening).toBe(true);
    expect(s.listening).toBe(true);
  });

  it("a late first Motion_Reading hides the button", () => {
    const s = setup("granted");
    s.clock.advanceTo(1000);
    expect(s.input.mode).toBe("fallback-listening");
    s.clock.advanceTo(5000);
    s.reading(CALM);
    expect(s.log).toEqual(["show", "hide"]);
    expect(s.input.mode).toBe("sensor");
    expect(s.buttonListening).toBe(false);
  });

  it("early timer at 999 ms then a first Motion_Reading at 999.5 ms hides the button and moves to sensor", () => {
    const s = setup("granted");
    s.clock.fireNextAt(999);
    expect(s.log).toEqual(["show"]);
    expect(s.input.mode).toBe("fallback-listening");
    s.clock.set(999.5);
    s.reading(CALM);
    expect(s.log).toEqual(["show", "hide"]);
    expect(s.buttonListening).toBe(false);
    expect(s.input.mode).toBe("sensor");
  });

  it("ignores events that are not Motion_Readings", () => {
    const s = setup("granted");
    s.clock.advanceTo(1000);
    s.reading({ accelerationIncludingGravity: null });
    s.reading({ accelerationIncludingGravity: { x: null, y: 1, z: 1 } });
    expect(s.log).toEqual(["show"]);
    expect(s.input.mode).toBe("fallback-listening");
    expect(s.sent).toEqual([]);
  });

  it("a detected shake sends one Shake_Event and runs no haptic", () => {
    const s = setup("granted");
    s.clock.advanceTo(100);
    s.reading(SHAKE);
    expect(s.sent).toEqual([{ k: "shake" }]);
    expect(s.taps).toEqual([]);
    s.clock.advanceTo(200);
    s.reading(SHAKE); // inside the cooldown
    expect(s.sent).toHaveLength(1);
    s.clock.advanceTo(1100);
    s.reading(SHAKE); // cooldown over
    expect(s.sent).toHaveLength(2);
    expect(s.taps).toEqual([]);
  });

  it('a "not sent" result does not change the detector', () => {
    const s = setup("granted", ["not sent"]);
    s.clock.advanceTo(100);
    s.reading(SHAKE);
    s.clock.advanceTo(200);
    s.reading(SHAKE); // still inside the cooldown that started at 100 ms
    expect(s.sent).toHaveLength(1);
    s.clock.advanceTo(1100);
    s.reading(SHAKE);
    expect(s.sent).toHaveLength(2);
  });

  it("Shake_Button taps send one Shake_Event each with no cooldown and call controllerTap(false)", () => {
    const s = setup("denied");
    s.tap();
    s.tap();
    s.tap();
    expect(s.sent).toEqual([{ k: "shake" }, { k: "shake" }, { k: "shake" }]);
    expect(s.taps).toEqual([false, false, false]);
  });

  it("a Shake_Button tap gives feedback even when sendEvent throws", () => {
    const clock = fakeClock();
    const taps: boolean[] = [];
    let tapFn: (() => void) | null = null;
    createShakeInput({
      grant: "denied",
      now: clock.now,
      setTimer: clock.setTimer,
      motion: () => () => {},
      button: {
        show: () => {},
        hide: () => {},
        onTap: (fn) => {
          tapFn = fn;
          return () => {};
        },
      },
      sendEvent: () => {
        throw new Error("link");
      },
      feedback: { controllerTap: (w) => void taps.push(w) },
    });
    (tapFn as (() => void) | null)?.();
    expect(taps).toEqual([false]);
  });

  it("does nothing after stop(), including a late timer and a button tap", () => {
    const s = setup("granted");
    s.input.stop();
    expect(s.listening).toBe(false);
    expect(s.clock.pending).toBe(0);
    s.reading(SHAKE);
    s.clock.advanceTo(5000);
    s.tap();
    expect(s.log).toEqual([]);
    expect(s.sent).toEqual([]);
    expect(s.taps).toEqual([]);
  });

  it("ignores a button tap after stop() in fallback-only mode", () => {
    const s = setup("denied");
    s.input.stop();
    expect(s.buttonListening).toBe(false);
    s.tap();
    expect(s.sent).toEqual([]);
  });
});

// A small fake Document / Window for mountShakeInput.
type Handler = (e: unknown) => void;
function fakeDom() {
  const handlers = new Map<string, Set<Handler>>();
  const el = {
    type: "",
    className: "",
    textContent: "",
    style: { cssText: "", display: "" },
    addEventListener(type: string, fn: Handler) {
      const set = handlers.get(type) ?? new Set();
      set.add(fn);
      handlers.set(type, set);
    },
    removeEventListener(type: string, fn: Handler) {
      handlers.get(type)?.delete(fn);
    },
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
  return { el, doc, win, handlers, winHandlers };
}

describe("mountShakeInput", () => {
  it("builds a hidden button, shows it for a denied grant and sends on click", () => {
    const d = fakeDom();
    const clock = fakeClock();
    const sent: ShakeEvent[] = [];
    const taps: boolean[] = [];
    const { element, input } = mountShakeInput(d.doc, d.win, {
      grant: "denied",
      now: clock.now,
      setTimer: clock.setTimer,
      sendEvent: (p) => {
        sent.push(p);
        return "sent";
      },
      feedback: { controllerTap: (w) => void taps.push(w) },
    });
    expect(element).toBe(d.el);
    expect(d.el.type).toBe("button");
    expect(d.el.style.cssText).toContain("touch-action:manipulation");
    expect(d.el.style.display).toBe("block");
    expect(d.winHandlers.get("devicemotion")?.size ?? 0).toBe(0);
    for (const fn of d.handlers.get("click") ?? []) fn({});
    expect(sent).toEqual([{ k: "shake" }]);
    expect(taps).toEqual([false]);
    input.stop();
    expect(d.handlers.get("click")?.size).toBe(0);
  });

  it("attaches the click handler only while the core has the tap listener", () => {
    const d = fakeDom();
    const clock = fakeClock();
    const { input } = mountShakeInput(d.doc, d.win, {
      grant: "granted",
      now: clock.now,
      setTimer: clock.setTimer,
      sendEvent: () => "sent",
      feedback: { controllerTap: () => {} },
    });
    expect(d.winHandlers.get("devicemotion")?.size).toBe(1);
    expect(d.handlers.get("click")?.size ?? 0).toBe(0); // sensor mode: no click handler
    clock.advanceTo(1000);
    expect(d.el.style.display).toBe("block");
    expect(d.handlers.get("click")?.size).toBe(1);
    clock.advanceTo(2000);
    for (const fn of d.winHandlers.get("devicemotion") ?? []) {
      fn({ accelerationIncludingGravity: { x: 0, y: 0, z: 9.8 } });
    }
    expect(d.el.style.display).toBe("none");
    expect(d.handlers.get("click")?.size).toBe(0);
    input.stop();
    expect(d.winHandlers.get("devicemotion")?.size).toBe(0);
  });
});
