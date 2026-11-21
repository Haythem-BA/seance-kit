import { describe, expect, it } from "vitest";
import { POINTER_START } from "../rules/board.ts";
import { COST_TEXT_MS, JUMP_SCARE_MS, WRONG_FLASH_MS } from "../constants.ts";
import {
  LOST_TEXT,
  WON_TEXT_PREFIX,
  costTextOf,
  endText,
  fxFrame,
  fxReport,
  initialFx,
  playAgainShown,
  showGuidesChoice,
  showSeatChoice,
  smoothToward,
} from "./screen-fx.ts";
import type { Fx } from "./screen-fx.ts";
import { startRound } from "../rules/rules.ts";
import type { Report, RoundState } from "../rules/rules.ts";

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

describe("fxFrame Beats (11.2)", () => {
  const s = round(10_000);

  it("pulses once per newly reached Beat", () => {
    let fx: Fx = initialFx();
    fx = fxFrame(fx, 10_000, s).fx; // first frame: Beat 0, no pulse
    const at1 = fxFrame(fx, 11_000, s);
    expect(at1.beat).toBe(1);
    expect(at1.sounds).toEqual(["heart"]);
    const again = fxFrame(at1.fx, 11_016, s);
    expect(again.beat).toBeNull();
    expect(again.sounds).toEqual([]);
    const at2 = fxFrame(again.fx, 12_005, s);
    expect(at2.beat).toBe(2);
    expect(at2.sounds).toEqual(["heart"]);
  });

  it("pulses once, for the latest, when a frame passes several Beats", () => {
    const first = fxFrame(initialFx(), 10_000, s);
    const jump = fxFrame(first.fx, 14_300, s);
    expect(jump.beat).toBe(4);
    expect(jump.sounds).toEqual(["heart"]);
    expect(jump.fx.pulsedBeat).toBe(4);
    expect(fxFrame(jump.fx, 14_316, s).beat).toBeNull();
  });

  it("does not pulse before the first Beat", () => {
    const f = fxFrame(initialFx(), 10_999, s);
    expect(f.beat).toBeNull();
    expect(f.sounds).toEqual([]);
  });

  it("does not pulse in Won or Lost", () => {
    for (const phase of ["won", "lost"] as const) {
      const ended: RoundState = { ...s, phase };
      const f = fxFrame(initialFx(), 15_000, ended);
      expect(f.beat).toBeNull();
      expect(f.sounds).toEqual([]);
    }
  });

  it("starts counting Beats again in the next Round", () => {
    const f1 = fxFrame(initialFx(), 18_000, s);
    expect(f1.fx.pulsedBeat).toBe(8);
    const s2 = round(30_000, 2);
    const f2 = fxFrame(f1.fx, 31_000, s2);
    expect(f2.beat).toBe(1);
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
    expect(loud.beat).toBeNull();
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

describe("showGuidesChoice", () => {
  it("is on with 2 or more Human_Players", () => {
    for (let n = 0; n <= 8; n++) expect(showGuidesChoice(n)).toBe(n >= 2);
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

describe("fxFrame wrong Lock, Candle_Flicker and jump scare", () => {
  const s = round(10_000);
  // A frame in the middle of Beat 2 (no new Beat pulse), so only report feedback shows.
  const T = 12_500;
  const primed = (): Fx => fxFrame(initialFx(), T - 16, s).fx;
  const frameWith = (fx: Fx, r: Partial<Report>, now = T) => fxFrame(fxReport(fx, { ...REPORT, ...r }), now, s);

  it("a wrong Lock gives one red flash, one flicker and the wrong sound, once", () => {
    const f = frameWith(primed(), { wrongLock: "Q" });
    expect(f.sounds).toEqual(["wrong"]);
    expect(f.fx.wrong).toEqual({ letter: "Q", until: T + WRONG_FLASH_MS });
    expect(f.flicker).toBe(true);
    const again = fxFrame(f.fx, T + 16, s);
    expect(again.sounds).toEqual([]);
    expect(again.fx.wrong).toEqual(f.fx.wrong);
    expect(again.flicker).toBe(false);
  });

  it("several misses give one flicker and no sound", () => {
    const f = frameWith(primed(), { missed: 3, offBeat: 1 });
    expect(f.sounds).toEqual([]);
    expect(f.flicker).toBe(true);
    expect(f.fx.wrong).toBeNull();
  });

  it("a second flicker report in a later frame gives flicker again", () => {
    const first = frameWith(primed(), { missed: 1 });
    const second = frameWith(first.fx, { offBeat: 1 }, T + 100);
    expect(second.flicker).toBe(true);
    expect(second.sounds).toEqual([]);
  });

  it("an Off_Flash_Shake, a signal or a cue change nothing", () => {
    const f = frameWith(primed(), { offFlash: 2, signal: true, beat: 2, cluesChanged: true });
    expect(f.sounds).toEqual([]);
    expect(f.flicker).toBe(false);
    expect(f.fx.wrong).toBeNull();
    expect(f.fx.costText).toBeNull();
  });

  it("the scare starts in the frame of the Lost report and lasts 2000 ms, then Play again shows", () => {
    const lost: RoundState = { ...s, phase: "lost" };
    const fx = fxFrame(initialFx(), T - 16, lost).fx;
    const f = fxFrame(fxReport(fx, { ...REPORT, ended: "lost" }), T, lost);
    expect(f.sounds).toEqual(["scare"]);
    expect(f.fx.scareUntil).toBe(T + JUMP_SCARE_MS);
    expect(playAgainShown("lost", f.fx, T)).toBe(false);
    expect(playAgainShown("lost", f.fx, T + JUMP_SCARE_MS - 1)).toBe(false);
    expect(playAgainShown("lost", f.fx, T + JUMP_SCARE_MS)).toBe(true);
    const later = fxFrame(f.fx, T + 16, lost);
    expect(later.sounds).toEqual([]);
    expect(later.fx.scareUntil).toBe(T + JUMP_SCARE_MS);
  });

  it("a Lost report with a wrong Lock and misses shows only the scare", () => {
    const lost: RoundState = { ...s, phase: "lost" };
    const f = fxFrame(
      fxReport(fxFrame(initialFx(), T - 16, lost).fx, { ...REPORT, wrongLock: "Q", missed: 2, offBeat: 1, ended: "lost" }),
      T,
      lost,
    );
    expect(f.sounds).toEqual(["scare"]);
    expect(f.fx.wrong).toBeNull();
    expect(f.flicker).toBe(false);
    expect(f.fx.costText).toBeNull();
  });
});

describe("Cost_Text", () => {
  const s = round(10_000);
  const T = 12_500;
  const primed = (): Fx => fxFrame(initialFx(), T - 16, s).fx;
  const frameWith = (fx: Fx, r: Partial<Report>, now = T) => fxFrame(fxReport(fx, { ...REPORT, ...r }), now, s);

  it("costTextOf writes the total with the real minus sign", () => {
    expect(costTextOf({ ...REPORT, missed: 1 })).toBe("\u22121 s");
    expect(costTextOf({ ...REPORT, missed: 2 })).toBe("\u22122 s");
    expect(costTextOf({ ...REPORT, offBeat: 1 })).toBe("\u22121 s");
    expect(costTextOf({ ...REPORT, wrongLock: "Q" })).toBe("\u221210 s");
    expect(costTextOf({ ...REPORT, wrongLock: "Q", missed: 1 })).toBe("\u221211 s");
    expect(costTextOf(REPORT)).toBeNull();
  });

  it("shows one Cost_Text per report, for COST_TEXT_MS", () => {
    expect(frameWith(primed(), { missed: 1 }).fx.costText).toEqual({ text: "\u22121 s", until: T + COST_TEXT_MS });
    expect(frameWith(primed(), { missed: 2 }).fx.costText?.text).toBe("\u22122 s");
    expect(frameWith(primed(), { wrongLock: "Q" }).fx.costText?.text).toBe("\u221210 s");
    expect(frameWith(primed(), { wrongLock: "Q", missed: 1 }).fx.costText?.text).toBe("\u221211 s");
  });

  it("a second Cost_Text replaces the first and restarts the time", () => {
    const first = frameWith(primed(), { missed: 1 });
    const second = frameWith(first.fx, { wrongLock: "Q" }, T + 500);
    expect(second.fx.costText).toEqual({ text: "\u221210 s", until: T + 500 + COST_TEXT_MS });
  });

  it("the last report of one frame wins", () => {
    let fx = fxReport(primed(), { ...REPORT, missed: 1 });
    fx = fxReport(fx, { ...REPORT, missed: 2 });
    expect(fxFrame(fx, T, s).fx.costText?.text).toBe("\u22122 s");
  });

  it("expires at until", () => {
    const f = frameWith(primed(), { missed: 1 });
    const until = T + COST_TEXT_MS;
    expect(fxFrame(f.fx, until - 1, s).fx.costText).not.toBeNull();
    expect(fxFrame(f.fx, until, s).fx.costText).toBeNull();
  });

  it("a report without cost keeps a shown Cost_Text", () => {
    const f = frameWith(primed(), { missed: 1 });
    expect(frameWith(f.fx, { beat: 3, signal: true }, T + 100).fx.costText).toEqual(f.fx.costText);
  });

  it("a Lost report gives none and clears a shown one", () => {
    expect(costTextOf({ ...REPORT, wrongLock: "Q", missed: 1, ended: "lost" })).toBeNull();
    const shown = frameWith(primed(), { missed: 1 });
    expect(shown.fx.costText).not.toBeNull();
    const lost: RoundState = { ...s, phase: "lost" };
    const f = fxFrame(fxReport(shown.fx, { ...REPORT, wrongLock: "Q", ended: "lost" }), T + 100, lost);
    expect(f.fx.costText).toBeNull();
  });

  it("an Off_Flash_Shake gives none", () => {
    expect(costTextOf({ ...REPORT, offFlash: 3 })).toBeNull();
    expect(frameWith(primed(), { offFlash: 3 }).fx.costText).toBeNull();
  });

  it("a new Round clears a shown Cost_Text", () => {
    const shown = frameWith(primed(), { missed: 1 });
    expect(fxFrame(shown.fx, T + 50, round(12_000, 9)).fx.costText).toBeNull();
  });
});

describe("endText (9.4, 9.5)", () => {
  const fx: Fx = { ...initialFx(), scareUntil: 3000 };

  it("is the Won text while Won, at any time", () => {
    expect(WON_TEXT_PREFIX).toBe("You found the spirit: ");
    expect(endText("won", "EDITH", fx, 0)).toBe("You found the spirit: EDITH");
    expect(endText("won", "EDITH", fx, 5000)).toBe("You found the spirit: EDITH");
  });

  it("is null in Lost during the jump scare and the Lost text from scareUntil on", () => {
    expect(LOST_TEXT).toBe("The candle died");
    expect(endText("lost", "EDITH", fx, 2999)).toBeNull();
    expect(endText("lost", "EDITH", fx, 3000)).toBe("The candle died");
    expect(endText("lost", "EDITH", fx, 9000)).toBe("The candle died");
  });

  it("is null in Lobby and Playing", () => {
    for (const now of [0, 3000, 9000]) {
      expect(endText("lobby", "EDITH", fx, now)).toBeNull();
      expect(endText("playing", "EDITH", fx, now)).toBeNull();
    }
  });
});

describe("fxFrame flicker and beat reports (4.6, 10.6, 11.2, 11.5, 11.6)", () => {
  const s = round(10_000);
  const T = 12_500;
  const primed = (): Fx => fxFrame(initialFx(), T - 16, s).fx;
  const frameWith = (r: Partial<Report>) => fxFrame(fxReport(primed(), { ...REPORT, ...r }), T, s);

  it("a wrong Lock gives flicker in the frame that drains it, and not in the next", () => {
    const f = frameWith({ wrongLock: "Q" });
    expect(f.flicker).toBe(true);
    expect(fxFrame(f.fx, T + 16, s).flicker).toBe(false);
  });

  it("an Off_Beat_Tap report gives flicker", () => {
    expect(frameWith({ offBeat: 1 }).flicker).toBe(true);
  });

  it("a Lost report gives no flicker", () => {
    const lost: RoundState = { ...s, phase: "lost" };
    const fx = fxFrame(initialFx(), T - 16, lost).fx;
    const f = fxFrame(fxReport(fx, { ...REPORT, wrongLock: "Q", offBeat: 1, ended: "lost" }), T, lost);
    expect(f.flicker).toBe(false);
  });

  it("a frame that passes several Beats gives one beat, the latest", () => {
    const first = fxFrame(initialFx(), 10_000, s);
    expect(first.beat).toBeNull();
    expect(fxFrame(first.fx, 14_300, s).beat).toBe(4);
  });

  it("gives no beat outside Playing", () => {
    for (const phase of ["won", "lost"] as const) {
      expect(fxFrame(initialFx(), 15_000, { ...s, phase }).beat).toBeNull();
    }
  });
});
