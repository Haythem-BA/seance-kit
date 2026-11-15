import { describe, expect, it } from "vitest";
import { POINTER_START } from "./board.ts";
import { fxFrame, fxReport, initialFx, playAgainShown, showSeatChoice, smoothToward } from "./screen-fx.ts";
import type { Fx } from "./screen-fx.ts";
import { startRound } from "./rules.ts";
import type { Report, RoundState } from "./rules.ts";

function round(now: number, seed = 1): RoundState {
  const r = startRound({ humans: [{ id: 1, slot: 1 }], phantoms: [2, 3], mode: "share", seed, now });
  if (!r.ok) throw new Error("startRound failed");
  return r.state;
}

const REPORT: Report = {
  wrongLock: null,
  offBeat: 0,
  missed: 0,
  offFlash: 0,
  beat: null,
  signal: false,
  cluesChanged: false,
  ended: null,
};

describe("fxFrame heart pulse", () => {
  const s = round(10_000);

  it("pulses once per newly reached Beat", () => {
    let fx: Fx = initialFx();
    fx = fxFrame(fx, 10_000, s).fx; // first frame: Beat 0, no pulse
    const at1 = fxFrame(fx, 11_000, s);
    expect(at1.heartPulse).toBe(true);
    expect(at1.sounds).toEqual(["heart"]);
    const again = fxFrame(at1.fx, 11_016, s);
    expect(again.heartPulse).toBe(false);
    expect(again.sounds).toEqual([]);
    const at2 = fxFrame(again.fx, 12_005, s);
    expect(at2.heartPulse).toBe(true);
    expect(at2.sounds).toEqual(["heart"]);
  });

  it("pulses once, for the latest, when a frame passes several Beats", () => {
    const first = fxFrame(initialFx(), 10_000, s);
    const jump = fxFrame(first.fx, 14_300, s);
    expect(jump.heartPulse).toBe(true);
    expect(jump.sounds).toEqual(["heart"]);
    expect(jump.fx.pulsedBeat).toBe(4);
    expect(fxFrame(jump.fx, 14_316, s).heartPulse).toBe(false);
  });

  it("does not pulse before the first Beat", () => {
    const f = fxFrame(initialFx(), 10_999, s);
    expect(f.heartPulse).toBe(false);
    expect(f.sounds).toEqual([]);
  });

  it("does not pulse in Won or Lost", () => {
    for (const phase of ["won", "lost"] as const) {
      const ended: RoundState = { ...s, phase };
      const f = fxFrame(initialFx(), 15_000, ended);
      expect(f.heartPulse).toBe(false);
      expect(f.sounds).toEqual([]);
    }
  });

  it("starts counting Beats again in the next Round", () => {
    const f1 = fxFrame(initialFx(), 18_000, s);
    expect(f1.fx.pulsedBeat).toBe(8);
    const s2 = round(30_000, 2);
    const f2 = fxFrame(f1.fx, 31_000, s2);
    expect(f2.heartPulse).toBe(true);
    expect(f2.fx.pulsedBeat).toBe(1);
  });

  it("drains the queue and ignores signal and offFlash", () => {
    let fx = initialFx();
    fx = fxReport(fx, { ...REPORT, signal: true, offFlash: 3 });
    fx = fxReport(fx, REPORT);
    expect(fx.pending).toHaveLength(2);
    const loud = fxFrame(fx, 10_500, s);
    expect(loud.fx.pending).toEqual([]);
    expect(loud.sounds).toEqual([]);
    expect(loud.heartPulse).toBe(false);
  });
});

describe("fxFrame resetPointer", () => {
  it("is true once per Round, on its first frame", () => {
    const s = round(5000);
    const a = fxFrame(initialFx(), 5000, s);
    expect(a.resetPointer).toBe(true);
    const b = fxFrame(a.fx, 5016, s);
    expect(b.resetPointer).toBe(false);
    const c = fxFrame(b.fx, 6016, { ...s, pointer: { x: 100, y: 100 } });
    expect(c.resetPointer).toBe(false);
    const next = fxFrame(c.fx, 9000, round(9000, 7));
    expect(next.resetPointer).toBe(true);
    expect(fxFrame(next.fx, 9016, round(9000, 7)).resetPointer).toBe(false);
  });

  it("is false without a Round state", () => {
    expect(fxFrame(initialFx(), 1000, null).resetPointer).toBe(false);
  });
});

describe("smoothToward", () => {
  it("moves 30 % of the way", () => {
    const p = smoothToward({ x: 0, y: 100 }, { x: 100, y: 0 });
    expect(p.x).toBeCloseTo(30, 10);
    expect(p.y).toBeCloseTo(70, 10);
  });

  it("stays put when already at the target", () => {
    expect(smoothToward(POINTER_START, POINTER_START)).toEqual(POINTER_START);
  });
});

describe("showSeatChoice", () => {
  it("is true only for 2 and 3 humans", () => {
    for (let n = 0; n <= 8; n++) expect(showSeatChoice(n)).toBe(n === 2 || n === 3);
  });
});

describe("playAgainShown", () => {
  const fx = initialFx();
  it("is false in Lobby and Playing", () => {
    expect(playAgainShown("lobby", fx, 1_000_000)).toBe(false);
    expect(playAgainShown("playing", fx, 1_000_000)).toBe(false);
  });

  it("is true in Won", () => {
    expect(playAgainShown("won", { ...fx, scareUntil: 9_999_999 }, 0)).toBe(true);
  });

  it("is true in Lost only once now reaches scareUntil", () => {
    const scared: Fx = { ...fx, scareUntil: 5000 };
    expect(playAgainShown("lost", scared, 4999)).toBe(false);
    expect(playAgainShown("lost", scared, 5000)).toBe(true);
  });
});
