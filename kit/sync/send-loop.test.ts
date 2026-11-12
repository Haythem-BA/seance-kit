import fc from "fast-check";
import { describe, expect, it } from "vitest";

import type { MsgOf } from "./messages.ts";
import { SEND_INTERVAL_MS, createSendLoop } from "./send-loop.ts";

type Harness = {
  sent: MsgOf<"input">[];
  onSent: [number, number][];
  loop: ReturnType<typeof createSendLoop>;
  tickAt(time: number): void;
  setCanSend(b: boolean): void;
  setSamples(s: number[]): void;
  period(): number | null;
};

function harness(): Harness {
  let time = 0;
  let canSend = true;
  let samples: number[] = [];
  let fn: (() => void) | null = null;
  let period: number | null = null;
  const sent: MsgOf<"input">[] = [];
  const onSent: [number, number][] = [];
  const loop = createSendLoop({
    scheduler: {
      every(ms, f) {
        fn = f;
        period = ms;
        return () => {
          fn = null;
        };
      },
    },
    now: () => time,
    canSend: () => canSend,
    write: (m) => sent.push(m),
    takeSamples: () => {
      const s = samples;
      samples = [];
      return s;
    },
    onSent: (seq, t) => onSent.push([seq, t]),
  });
  loop.start();
  return {
    sent,
    onSent,
    loop,
    tickAt(t) {
      time = t;
      fn?.();
    },
    setCanSend: (b) => {
      canSend = b;
    },
    setSamples: (s) => {
      samples = s;
    },
    period: () => period,
  };
}

describe("send-loop", () => {
  it("uses a 1000/30 ms schedule", () => {
    expect(harness().period()).toBe(1000 / 30);
    expect(SEND_INTERVAL_MS).toBe(1000 / 30);
  });

  it("skips ticks without a new value and omits empty d", () => {
    const h = harness();
    h.tickAt(34);
    expect(h.sent).toEqual([]);
    h.loop.set([1, 2]);
    h.tickAt(68);
    h.tickAt(102);
    expect(h.sent).toEqual([{ type: "input", seq: 1, t: 68, v: [1, 2] }]);
    expect(h.onSent).toEqual([[1, 68]]);
  });

  it("includes d when samples are available", () => {
    const h = harness();
    h.setSamples([5, 6]);
    h.loop.set([0]);
    h.tickAt(34);
    expect(h.sent[0]!.d).toEqual([5, 6]);
  });

  it("keeps sending in the Screen_Away_State (canSend stays true)", () => {
    // Screen_Away_State does not change canSend: the phone is still linked.
    // Example test for Requirement 7.9.
    const h = harness();
    // The loop has no notion of screen-away; it only consults canSend().
    h.loop.set([1]);
    h.tickAt(34);
    h.loop.set([2]);
    h.tickAt(68);
    h.loop.set([3]);
    h.tickAt(102);
    expect(h.sent.map((m) => m.seq)).toEqual([1, 2, 3]);
  });

  it("reset sets seq back to 0 and clears the value", () => {
    const h = harness();
    h.loop.set([1]);
    h.tickAt(34);
    h.loop.reset();
    h.tickAt(68);
    expect(h.sent).toHaveLength(1);
    h.loop.set([2]);
    h.tickAt(102);
    expect(h.sent[1]!.seq).toBe(1);
  });

  it("stop cancels the schedule", () => {
    const h = harness();
    h.loop.stop();
    h.loop.set([1]);
    h.tickAt(34);
    expect(h.sent).toEqual([]);
  });

  // Feature: lobby-sync, Property 19: Send_Loop rate cap
  // **Validates: Requirements 7.1, 7.2**
  it("Property 19: Send_Loop rate cap", () => {
    // Gaps of 0 model bunched timers after a stalled tab.
    const gaps = fc.array(fc.integer({ min: 0, max: 100 }), { minLength: 1, maxLength: 300 });
    fc.assert(
      fc.property(gaps, (gs) => {
        const h = harness();
        let time = 0;
        for (const g of gs) {
          time += g;
          h.loop.set([time]);
          h.tickAt(time);
        }
        const ts = h.sent.map((m) => m.t);
        // No window [s, s + 1000) holds more than 31 sends.
        for (let i = 0; i + 31 < ts.length; i++) {
          expect(ts[i + 31]! - ts[i]!).toBeGreaterThanOrEqual(1000);
        }
      }),
      { numRuns: 100 },
    );
  });

  // Feature: lobby-sync, Property 20: Send_Loop sends the latest value with contiguous seq
  // **Validates: Requirements 7.3, 7.4, 7.5, 7.7, 7.8**
  it("Property 20: Send_Loop sends the latest value with contiguous seq", () => {
    const op = fc.oneof(
      fc.record({ k: fc.constant("set" as const), v: fc.array(fc.integer({ min: -90, max: 90 }), { maxLength: 3 }) }),
      fc.record({ k: fc.constant("tick" as const), gap: fc.integer({ min: 34, max: 200 }) }),
      fc.record({ k: fc.constant("can" as const), b: fc.boolean() }),
      fc.record({ k: fc.constant("samples" as const), s: fc.array(fc.integer({ min: 0, max: 100 }), { maxLength: 4 }) }),
      fc.record({ k: fc.constant("reset" as const) }),
    );
    fc.assert(
      fc.property(fc.array(op, { maxLength: 200 }), (ops) => {
        const h = harness();
        let time = 0;
        let can = true;
        let latest: number[] | null = null;
        let fresh = false;
        let seq = 0;
        let pendingSamples: number[] = [];
        let expectedCount = 0;
        for (const o of ops) {
          if (o.k === "set") {
            h.loop.set(o.v);
            latest = o.v;
            fresh = true;
          } else if (o.k === "can") {
            can = o.b;
            h.setCanSend(o.b);
          } else if (o.k === "samples") {
            pendingSamples = o.s;
            h.setSamples([...o.s]);
          } else if (o.k === "reset") {
            h.loop.reset();
            seq = 0;
            latest = null;
            fresh = false;
          } else {
            time += o.gap;
            const before = h.sent.length;
            h.tickAt(time);
            if (fresh && can && latest !== null) {
              expectedCount++;
              seq += 1;
              expect(h.sent.length).toBe(before + 1);
              const m = h.sent[before]!;
              expect(m.seq).toBe(seq);
              expect(m.v).toEqual(latest);
              expect(m.t).toBe(time);
              if (pendingSamples.length > 0) expect(m.d).toEqual(pendingSamples);
              else expect("d" in m).toBe(false);
              pendingSamples = [];
              fresh = false;
            } else {
              expect(h.sent.length).toBe(before);
            }
          }
        }
        expect(h.sent.length).toBe(expectedCount);
        expect(h.onSent.length).toBe(expectedCount);
      }),
      { numRuns: 100 },
    );
  });
});
