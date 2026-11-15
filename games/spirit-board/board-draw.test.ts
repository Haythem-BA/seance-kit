import { describe, expect, it } from "vitest";
import {
  BLANK_COLOUR,
  BOARD_COLOUR,
  CANDLE_H,
  COST_TEXT_COLOUR,
  DARK_LETTER_COLOUR,
  FLAME_BRIGHT_COLOUR,
  FLAME_COLOUR,
  FLAME_DIM_COLOUR,
  END_TEXT_COLOUR,
  GHOST_COLOUR,
  GHOST_EYE_COLOUR,
  WRONG_FIELD_COLOUR,
  HOLD_FILL,
  HOLD_STROKE,
  LETTER_COLOUR,
  NAME_COLOUR,
  SPELLED_COLOUR,
  WAX_COLOUR,
  candleFraction,
  drawBoard,
} from "./board-draw.ts";
import type { Ctx2D } from "./board-draw.ts";
import { POINTER_START } from "./board.ts";
import { CANDLE_START_MS, LOCK_HOLD_MS } from "./constants.ts";
import { BACKGROUND } from "./look.ts";
import { startRound } from "./rules.ts";
import type { RoundState } from "./rules.ts";
import { initialFx } from "./screen-fx.ts";
import type { Fx } from "./screen-fx.ts";

type Op = { op: string; args: unknown[]; fill: string; stroke: string };

/** A 2D context that records every call with the colours in force at that moment. */
class FakeCtx implements Ctx2D {
  fillStyle: Ctx2D["fillStyle"] = "#000";
  strokeStyle: Ctx2D["strokeStyle"] = "#000";
  lineWidth = 1;
  font = "";
  textAlign: CanvasTextAlign = "start";
  textBaseline: CanvasTextBaseline = "alphabetic";
  ops: Op[] = [];

  private rec(op: string, args: unknown[]): void {
    this.ops.push({ op, args, fill: String(this.fillStyle), stroke: String(this.strokeStyle) });
  }
  save(): void {
    this.rec("save", []);
  }
  restore(): void {
    this.rec("restore", []);
  }
  setTransform(...a: unknown[]): void {
    this.rec("setTransform", a);
  }
  fillRect(...a: unknown[]): void {
    this.rec("fillRect", a);
  }
  strokeRect(...a: unknown[]): void {
    this.rec("strokeRect", a);
  }
  fillText(...a: unknown[]): void {
    this.rec("fillText", a);
  }
  beginPath(): void {
    this.rec("beginPath", []);
  }
  moveTo(...a: unknown[]): void {
    this.rec("moveTo", a);
  }
  bezierCurveTo(...a: unknown[]): void {
    this.rec("bezierCurveTo", a);
  }
  arc(...a: unknown[]): void {
    this.rec("arc", a);
  }
  closePath(): void {
    this.rec("closePath", []);
  }
  fill(): void {
    this.rec("fill", []);
  }
  stroke(): void {
    this.rec("stroke", []);
  }
  of(op: string): Op[] {
    return this.ops.filter((o) => o.op === op);
  }
}

function round(): RoundState {
  const r = startRound({ humans: [{ id: 1, slot: 1 }], phantoms: [2, 3], mode: "share", seed: 7, now: 0 });
  if (!r.ok) throw new Error("startRound failed");
  return { ...r.state, dark: ["Z", "Y", "X", "W", "V", "U"], litUntil: 0 };
}

function draw(
  s: RoundState | null,
  o: { now?: number; pointer?: { x: number; y: number }; pulse?: boolean; fx?: Partial<Fx> } = {},
): FakeCtx {
  const ctx = new FakeCtx();
  drawBoard(ctx, 1000, 600, {
    state: s,
    now: o.now ?? 1000,
    pointer: o.pointer ?? POINTER_START,
    fx: { ...initialFx(), ...o.fx },
    heartPulse: o.pulse ?? false,
  });
  return ctx;
}

// Letter G: column 6, centre x 500, field x 470-530, y 70-150.
const ON_G = { x: 500, y: 100 };
const G_RECT = [470, 70, 60, 80];

describe("hold mark (5.7)", () => {
  it("fills in proportion to hold.ms / LOCK_HOLD_MS on the Pointer's letter only", () => {
    const s = { ...round(), pointer: ON_G, hold: { letter: "G", ms: LOCK_HOLD_MS / 2 } };
    const ctx = draw(s);
    const frames = ctx.of("strokeRect").filter((o) => o.stroke === HOLD_STROKE);
    expect(frames.map((o) => o.args)).toEqual([G_RECT]);
    const fills = ctx.of("fillRect").filter((o) => o.fill === HOLD_FILL);
    expect(fills.map((o) => o.args)).toEqual([[470, 110, 60, 40]]); // half the height, from the bottom
  });

  it("is full at the Lock_Hold and empty at hold 0 or after a reset", () => {
    const base = { ...round(), pointer: ON_G };
    const full = draw({ ...base, hold: { letter: "G", ms: LOCK_HOLD_MS } });
    expect(full.of("fillRect").filter((o) => o.fill === HOLD_FILL).map((o) => o.args)).toEqual([[470, 70, 60, 80]]);

    for (const hold of [{ letter: "G", ms: 0 }, { letter: null, ms: 0 }, { letter: "H", ms: 900 }]) {
      const ctx = draw({ ...base, hold });
      expect(ctx.of("fillRect").filter((o) => o.fill === HOLD_FILL)).toEqual([]); // empty
      expect(ctx.of("strokeRect").filter((o) => o.stroke === HOLD_STROKE)).toHaveLength(1); // frame still there
    }
  });

  it("is drawn only on a Lockable_Letter that is not blocked", () => {
    const hold = { letter: "G", ms: 500 };
    const marks = (s: RoundState, now = 1000) =>
      draw(s, { now }).of("strokeRect").filter((o) => o.stroke === HOLD_STROKE).length;
    const base = { ...round(), pointer: ON_G, hold };

    expect(marks(base)).toBe(1);
    expect(marks({ ...base, blocked: "G" })).toBe(0);
    expect(marks({ ...base, dark: [...base.dark, "G"] })).toBe(0); // dark and unlit
    expect(marks({ ...base, dark: [...base.dark, "G"], litUntil: 5000 }, 1000)).toBe(1); // lit
    expect(marks({ ...base, dark: [...base.dark, "G"], litUntil: 5000 }, 5000)).toBe(0); // lit time over
    expect(marks({ ...base, pointer: POINTER_START })).toBe(0); // no field
    expect(marks({ ...base, pointer: { x: 100, y: 520 } })).toBe(0); // YES field
    expect(marks({ ...base, phase: "won" })).toBe(0);
    expect(draw(null).of("strokeRect")).toEqual([]);
  });
});

describe("blanks (5.8)", () => {
  it("shows as many blanks as the name has letters, with the Spelled_Letters left to right", () => {
    for (const [name, spelled] of [["OTTO", "OT"], ["HELENA", ""], ["MARA", "MARA"], ["URSULA", "URSU"]] as const) {
      const ctx = draw({ ...round(), name, spelled });
      const blanks = ctx.of("fillRect").filter((o) => o.fill === BLANK_COLOUR);
      expect(blanks).toHaveLength(name.length);
      const letters = ctx
        .of("fillText")
        .filter((o) => o.fill === SPELLED_COLOUR)
        .sort((a, b) => (a.args[1] as number) - (b.args[1] as number));
      expect(letters.map((o) => o.args[0]).join("")).toBe(spelled);
      // each letter sits over blank 1..n
      const blankCentres = blanks.map((o) => (o.args[0] as number) + (o.args[2] as number) / 2);
      letters.forEach((o, i) => expect(o.args[1]).toBe(blankCentres[i]));
    }
  });
});

describe("Candle (8.8)", () => {
  const wax = (c: FakeCtx) => c.of("fillRect").filter((o) => o.fill === WAX_COLOUR);
  const flames = (c: FakeCtx) => c.of("fill").filter((o) => o.fill === FLAME_COLOUR);

  it("draws a Candle_Time of 0 or less as fully burned", () => {
    for (const candle of [0, -1, -180_000, Number.NaN]) {
      const ctx = draw({ ...round(), candle });
      expect(wax(ctx)).toEqual([]);
      expect(flames(ctx)).toEqual([]);
    }
    expect(candleFraction(0)).toBe(0);
    expect(candleFraction(-5)).toBe(0);
  });

  it("draws a length in proportion to Candle_Time / CANDLE_START_MS", () => {
    expect(wax(draw({ ...round(), candle: CANDLE_START_MS })).map((o) => o.args[3])).toEqual([CANDLE_H]);
    expect(wax(draw({ ...round(), candle: CANDLE_START_MS / 2 })).map((o) => o.args[3])).toEqual([CANDLE_H / 2]);
    expect(flames(draw({ ...round(), candle: 1 }))).toHaveLength(1);
  });
});

describe("what the screen shows", () => {
  it("draws the Ghost_Name in plain text in Won and Lost, and no blanks", () => {
    for (const phase of ["won", "lost"] as const) {
      const s: RoundState = { ...round(), phase, name: "EDITH", spelled: phase === "won" ? "EDITH" : "ED" };
      const ctx = draw(s);
      expect(ctx.of("fillText").filter((o) => o.fill === NAME_COLOUR).map((o) => o.args[0])).toEqual(["EDITH"]);
      expect(ctx.of("fillRect").filter((o) => o.fill === BLANK_COLOUR)).toEqual([]);
    }
    const playing = draw({ ...round(), name: "EDITH" });
    expect(playing.of("fillText").filter((o) => o.fill === NAME_COLOUR)).toEqual([]);
  });

  it("draws only letters, YES, NO and the Spelled_Letters as text, never a Clue", () => {
    const s = { ...round(), name: "AGNES", spelled: "AG" };
    const texts = draw(s).of("fillText").map((o) => o.args[0] as string);
    expect(s.clues.real.text.length).toBeGreaterThan(1);
    expect(texts).not.toContain(s.clues.real.text);
    const letters = new Set("ABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""));
    for (const t of texts) expect(letters.has(t) || t === "YES" || t === "NO").toBe(true);
  });

  it("draws Dark_Letters dimmer than the others unless lit", () => {
    const colourOf = (ctx: FakeCtx, letter: string) =>
      ctx.of("fillText").find((o) => o.args[0] === letter)?.fill;
    const s = round();
    const unlit = draw(s, { now: 1000 });
    expect(colourOf(unlit, "Z")).toBe(DARK_LETTER_COLOUR);
    expect(colourOf(unlit, "A")).toBe(LETTER_COLOUR);
    const lit = draw({ ...s, litUntil: 6000 }, { now: 1000 });
    expect(colourOf(lit, "Z")).toBe(LETTER_COLOUR);
  });

  it("7.6: Dark_Letters stay readable (contrast 3:1 or more) on the board and on the page, and dimmer than lit ones", () => {
    const lum = (hex: string) => {
      const c = [1, 3, 5].map((i) => {
        const v = parseInt(hex.slice(i, i + 2), 16) / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * (c[0] ?? 0) + 0.7152 * (c[1] ?? 0) + 0.0722 * (c[2] ?? 0);
    };
    const contrast = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    expect(contrast(DARK_LETTER_COLOUR, BOARD_COLOUR)).toBeGreaterThanOrEqual(3);
    expect(contrast(DARK_LETTER_COLOUR, BACKGROUND)).toBeGreaterThanOrEqual(3);
    expect(lum(DARK_LETTER_COLOUR)).toBeLessThan(lum(LETTER_COLOUR));
    expect(lum(BOARD_COLOUR)).toBeLessThanOrEqual(0.05);
  });

  it("scales the Board to fit and fills the page with the background", () => {
    const ctx = new FakeCtx();
    drawBoard(ctx, 500, 600, { state: round(), now: 0, pointer: POINTER_START, fx: initialFx(), heartPulse: false });
    expect(ctx.ops[2]).toMatchObject({ op: "fillRect", fill: BACKGROUND, args: [0, 0, 500, 600] });
    const t = ctx.of("setTransform")[1]?.args as number[];
    expect(t[0]).toBe(0.5); // min(500 / 1000, 600 / 600)
    expect(t[3]).toBe(0.5);
    expect(t[5]).toBe(150); // centred vertically: (600 - 300) / 2
  });

  it("enlarges the heart while it pulses", () => {
    const width = (ctx: FakeCtx) => {
      const xs = ctx.of("bezierCurveTo").flatMap((o) => [o.args[0], o.args[4]] as number[]);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(width(draw(round(), { pulse: true }))).toBeCloseTo(width(draw(round())) * 1.25, 5);
  });
});

describe("wrong flash (5.13)", () => {
  const redFills = (c: FakeCtx) => c.of("fillRect").filter((o) => o.fill === WRONG_FIELD_COLOUR);
  const wrongFx = (until: number): Partial<Fx> => ({ wrong: { letter: "G", until } });

  it("draws the locked Letter_Field red while the flash runs, and only that field", () => {
    const ctx = draw(round(), { now: 1000, fx: wrongFx(1500) });
    expect(redFills(ctx).map((o) => o.args)).toEqual([G_RECT]);
    expect(ctx.of("strokeRect").filter((o) => o.stroke === WRONG_FIELD_COLOUR).map((o) => o.args)).toEqual([G_RECT]);
    // the letter itself is still drawn
    expect(ctx.of("fillText").some((o) => o.args[0] === "G")).toBe(true);
  });

  it("draws nothing red once the flash is over, or when there is none", () => {
    expect(redFills(draw(round(), { now: 1500, fx: wrongFx(1500) }))).toEqual([]);
    expect(redFills(draw(round(), { now: 2000, fx: wrongFx(1500) }))).toEqual([]);
    expect(redFills(draw(round()))).toEqual([]);
  });
});

describe("Candle_Flicker (8.15)", () => {
  const flame = (c: FakeCtx) => c.of("fill").filter((o) => [FLAME_COLOUR, FLAME_DIM_COLOUR, FLAME_BRIGHT_COLOUR].includes(o.fill));
  const wax = (c: FakeCtx) => c.of("fillRect").filter((o) => o.fill === WAX_COLOUR);

  it("changes the flame brightness while it runs and keeps the Candle length", () => {
    const s = { ...round(), candle: CANDLE_START_MS / 2 };
    const normal = draw(s, { now: 1000 });
    const dim = draw(s, { now: 1290, fx: { flickerUntil: 1300 } }); // 10 ms left: first step
    const bright = draw(s, { now: 1240, fx: { flickerUntil: 1300 } }); // 60 ms left: second step
    expect(flame(normal).map((o) => o.fill)).toEqual([FLAME_COLOUR]);
    expect(flame(dim).map((o) => o.fill)).toEqual([FLAME_DIM_COLOUR]);
    expect(flame(bright).map((o) => o.fill)).toEqual([FLAME_BRIGHT_COLOUR]);
    expect(wax(dim).map((o) => o.args)).toEqual(wax(normal).map((o) => o.args));
    expect(wax(bright).map((o) => o.args)).toEqual(wax(normal).map((o) => o.args));
  });

  it("goes back to the normal flame at flickerUntil", () => {
    expect(flame(draw(round(), { now: 1300, fx: { flickerUntil: 1300 } })).map((o) => o.fill)).toEqual([FLAME_COLOUR]);
  });
});

describe("Cost_Text (8.17, 8.18)", () => {
  const costTexts = (c: FakeCtx) => c.of("fillText").filter((o) => o.fill === COST_TEXT_COLOUR).map((o) => o.args[0]);
  const shown: Partial<Fx> = { costText: { text: "\u221210 s", until: 2200 } };

  it("is drawn while it is shown", () => {
    expect(costTexts(draw(round(), { now: 1000, fx: shown }))).toEqual(["\u221210 s"]);
    expect(costTexts(draw(round(), { now: 2199, fx: shown }))).toEqual(["\u221210 s"]);
  });

  it("is not drawn when there is none, and is gone from `until` on", () => {
    expect(costTexts(draw(round(), { now: 1000 }))).toEqual([]);
    expect(costTexts(draw(round(), { now: 2200, fx: shown }))).toEqual([]);
    expect(costTexts(draw(round(), { now: 5000, fx: shown }))).toEqual([]);
  });

  it("is not drawn during the jump scare", () => {
    const scare: Partial<Fx> = { ...shown, scareUntil: 3000 };
    expect(costTexts(draw({ ...round(), phase: "lost" }, { now: 1000, fx: scare }))).toEqual([]);
    // and the same text is drawn again when no scare runs
    expect(costTexts(draw(round(), { now: 1000, fx: { ...shown, scareUntil: 1000 } }))).toEqual(["\u221210 s"]);
  });

  it("is drawn beside the Candle, right-aligned, clear of every field", () => {
    const ctx = draw(round(), { now: 1000, fx: shown });
    const op = ctx.of("fillText").find((o) => o.fill === COST_TEXT_COLOUR);
    expect(op).toBeDefined();
    const [, x, y] = op?.args as [string, number, number];
    expect(x).toBeLessThan(890); // left of the Candle
    expect(y).toBeGreaterThan(250); // below the letter rows
  });
});

describe("ghost reveal on Won (9.4)", () => {
  const won = (name: string): RoundState => ({ ...round(), phase: "won", name, spelled: name });
  const ghost = (c: FakeCtx) => c.of("fill").filter((o) => o.fill === GHOST_COLOUR);
  const eyes = (c: FakeCtx) => c.of("fill").filter((o) => o.fill === GHOST_EYE_COLOUR);
  const nameTexts = (c: FakeCtx) => c.of("fillText").filter((o) => o.fill === NAME_COLOUR).map((o) => o.args[0]);
  const endTexts = (c: FakeCtx) => c.of("fillText").filter((o) => o.fill === END_TEXT_COLOUR).map((o) => o.args[0]);

  it("draws the ghost, the whole name and the Won text on every frame", () => {
    for (const name of ["EDITH", "OTTO", "HELENA"]) {
      for (const now of [0, 1000, 5000, 123_456]) {
        const ctx = draw(won(name), { now, pointer: { x: now % 1000, y: now % 600 } });
        expect(ghost(ctx)).toHaveLength(1);
        expect(eyes(ctx)).toHaveLength(2);
        expect(nameTexts(ctx)).toEqual([name]);
        expect(endTexts(ctx)).toEqual([`You found the spirit: ${name}`]);
      }
    }
  });

  it("draws the Won text as one centred line under the name", () => {
    const ctx = draw(won("EDITH"));
    const name = ctx.of("fillText").find((o) => o.fill === NAME_COLOUR);
    const line = ctx.of("fillText").find((o) => o.fill === END_TEXT_COLOUR);
    expect(line?.args[1]).toBe(500);
    expect(line?.args[2] as number).toBeGreaterThan(name?.args[2] as number);
  });

  it("draws no ghost and no Won text in Playing or Lost", () => {
    expect(ghost(draw(round()))).toEqual([]);
    expect(endTexts(draw(round()))).toEqual([]);
    const lost = draw({ ...round(), phase: "lost", name: "EDITH" });
    expect(ghost(lost)).toEqual([]);
    expect(endTexts(lost)).toEqual(["The candle died"]);
  });

  it("draws the Lost text only from scareUntil on", () => {
    const s: RoundState = { ...round(), phase: "lost", name: "EDITH" };
    expect(endTexts(draw(s, { now: 1000, fx: { scareUntil: 3000 } }))).toEqual([]);
    expect(endTexts(draw(s, { now: 3000, fx: { scareUntil: 3000 } }))).toEqual(["The candle died"]);
  });
});
