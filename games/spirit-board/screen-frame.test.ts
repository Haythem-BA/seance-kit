import { describe, expect, it } from "vitest";
import { CANDLE_FLICKER_MS, MAX_FRAME_MS, WRONG_FLASH_MS } from "./constants.ts";
import { INTENSITY_EASE_MS } from "./motion.ts";
import type { HostView } from "./round-host.ts";
import { startRound } from "./rules.ts";
import type { RoundState } from "./rules.ts";
import { initialFrameState, scenePartsFor, stepFrame } from "./screen-frame.ts";
import type { FrameInput } from "./screen-frame.ts";
import { POINTER_START } from "./board.ts";

const shell = { status: "", retry: false, room: null, serverFull: false };
const phantoms = { live: new Set<number>(), gone: new Set<number>() };

function round(now: number, seed = 1): RoundState {
  const r = startRound({ humans: [1, 2, 3, 4].map((id) => ({ id, slot: id })), phantoms: [], mode: "share", seed, now });
  if (!r.ok) throw new Error("no round");
  return r.state;
}
const lobby: HostView = { phase: "lobby", waiting: false, joinFailed: false, state: null };
const playing = (s: RoundState): HostView => ({ phase: "playing", waiting: false, joinFailed: false, state: s });
const input = (now: number, view: HostView, w = 1280, h = 720): FrameInput => ({
  now, win: { w, h }, view, reports: [], shell, phantoms, players: [], humans: 1,
});

describe("scenePartsFor (5.1, 13.3, 14.3 to 14.7, 15.1)", () => {
  it("lists the parts of each Phase", () => {
    expect([...scenePartsFor("lobby", false)]).toEqual(["room", "fog", "dust", "lobby-candle"]);
    expect(scenePartsFor("playing", false).has("board")).toBe(true);
    expect(scenePartsFor("playing", false).has("ghost")).toBe(false);
    expect(scenePartsFor("won", false).has("ghost")).toBe(true);
    expect([...scenePartsFor("lost", true)]).toEqual(["scare"]);
    expect(scenePartsFor("lost", false).has("lost-text")).toBe(true);
    expect(scenePartsFor("lost", false).has("scare")).toBe(false);
  });
});

describe("stepFrame", () => {
  it("first frame of a new Round: target Drawn_Intensity, start Pointer, full wax, empty blanks (3.13, 9.5, 15.4, 15.5)", () => {
    const s = round(1000);
    const out = stepFrame(initialFrameState(), input(1000, playing(s)));
    expect(out.scene.drawnI).toBe(0);
    expect(out.state.pointer).toEqual(POINTER_START);
    expect(out.scene.planchette).toBeDefined();
    expect(out.scene.blanks?.spelled).toEqual([]);
    expect(out.scene.blanks?.underlines.length).toBe(s.name.length);
    expect(out.scene.candle?.waxHeight).toBeGreaterThan(0);
    const hot = stepFrame(initialFrameState(), input(1000, playing({ ...s, spelled: s.name.slice(0, s.name.length - 1) })));
    expect(hot.scene.drawnI).toBe(1);
  });

  it("a resize lays out again in the next frame and keeps cycles and the Round (5.6)", () => {
    const s = round(0);
    let st = stepFrame(initialFrameState(), input(0, playing(s))).state;
    const a = stepFrame(st, input(50, playing(s)));
    expect(a.dom.layoutChanged).toBe(false);
    const b = stepFrame(a.state, input(100, playing(s), 1920, 1080));
    expect(b.dom.layoutChanged).toBe(true);
    expect(b.scene.layout.win).toEqual({ w: 1920, h: 1080 });
    expect(b.state.cycles.glow).not.toBe(0);
    expect(b.state.round?.startedAt).toBe(s.startedAt);
    st = b.state;
    expect(stepFrame(st, input(150, playing(s), 1920, 1080)).state.layout).toBe(b.state.layout);
  });

  it("Dark_Letters look dull until Lit_Until (8.9)", () => {
    const s = round(0);
    const dark = s.dark[0] as string;
    const find = (st: RoundState, now: number) =>
      stepFrame(initialFrameState(), input(now, playing(st))).scene.letters?.find((l) => l.id === dark);
    expect(find({ ...s, litUntil: 0 }, 10)?.dull).toBe(true);
    expect(find({ ...s, litUntil: 100 }, 10)?.dull).toBe(false);
  });

  it("the Cost_Text lies in its box (10.9)", () => {
    const s = round(0);
    const rep = { wrongLock: "A", offBeat: 0, missed: 0, offFlash: 0, beat: null, signal: false, cluesChanged: false, ended: null } as const;
    const st = stepFrame(initialFrameState(), input(0, playing(s))).state;
    const out = stepFrame(st, { ...input(20, playing(s)), reports: [rep] });
    expect(out.scene.costText?.box).toEqual(out.scene.layout.costText);
  });

  it("caps a long frame gap at MAX_FRAME_MS ÷ INTENSITY_EASE_MS and uses a 50 ms gap as it is (3.15)", () => {
    const s = round(0);
    const late: RoundState = { ...s, spelled: s.name.slice(0, s.name.length - 1) };
    const st = stepFrame(initialFrameState(), input(0, playing(s))).state;
    const big = stepFrame(st, input(10_000, playing(late)));
    expect(big.scene.drawnI).toBeCloseTo(MAX_FRAME_MS / INTENSITY_EASE_MS, 9);
    const small = stepFrame(st, input(50, playing(late)));
    expect(small.scene.drawnI).toBeCloseTo(50 / INTENSITY_EASE_MS, 9);
  });

  it("drops the Round picks in the Lobby and shows the Lobby parts", () => {
    const s = round(0);
    const st = stepFrame(initialFrameState(), input(0, playing(s))).state;
    const out = stepFrame(st, input(20, lobby));
    expect(out.state.round).toBeNull();
    expect(out.scene.lobbyCandle).toBeDefined();
    expect(out.scene.board).toBeUndefined();
    expect(out.dom.lobby?.rows.length).toBe(4);
  });
});

describe("stepFrame feedback and Intensity effects", () => {
  const wrongReport = { wrongLock: "A", offBeat: 0, missed: 0, offFlash: 0, beat: null, signal: false, cluesChanged: false, ended: null } as const;
  const hotState = (): RoundState => {
    const s = round(0);
    return { ...s, spelled: s.name.slice(0, s.name.length - 1) };
  };
  /** Frames every 20 ms from 0 to `to`, calling `each` with every output. */
  function run(s: RoundState, to: number, each: (out: ReturnType<typeof stepFrame>, now: number) => void): void {
    let st = initialFrameState();
    for (let now = 0; now <= to; now += 20) {
      const out = stepFrame(st, input(now, playing(s)));
      each(out, now);
      st = out.state;
    }
  }

  it("the wrong flash starts in the frame after its report, lasts WRONG_FLASH_MS, then the field is as before (8.12)", () => {
    const s = round(0);
    const st = stepFrame(initialFrameState(), input(0, playing(s))).state;
    const before = stepFrame(st, input(20, playing(s)));
    expect(before.scene.wrongFlash).toBeUndefined();
    const a = stepFrame(before.state, { ...input(40, playing(s)), reports: [wrongReport] });
    expect(a.scene.wrongFlash?.letter).toBe("A");
    expect(a.sounds).toContain("wrong");
    const mid = stepFrame(a.state, input(40 + WRONG_FLASH_MS - 20, playing(s)));
    expect(mid.scene.wrongFlash?.letter).toBe("A");
    const after = stepFrame(mid.state, input(40 + WRONG_FLASH_MS, playing(s)));
    expect(after.scene.wrongFlash).toBeUndefined();
    expect(after.scene.letters).toEqual(before.scene.letters);
  });

  it("the Candle_Flicker dims the flame in the report frame and is over after its length", () => {
    const s = round(0);
    const st = stepFrame(initialFrameState(), input(0, playing(s))).state;
    const a = stepFrame(st, { ...input(20, playing(s)), reports: [wrongReport] });
    expect(a.state.flicker).not.toBeNull();
    let dim = a;
    let lowest = 1;
    for (let now = 40; now < 20 + CANDLE_FLICKER_MS; now += 20) {
      dim = stepFrame(dim.state, input(now, playing(s)));
      lowest = Math.min(lowest, dim.scene.candle?.flameLevel ?? 1);
    }
    expect(lowest).toBeLessThanOrEqual(0.3 + 1e-9);
    const done = stepFrame(dim.state, input(20 + 5000, playing(s)));
    expect(done.scene.candle?.flameLevel).toBe(1);
  });

  it("a Heart_Pulse starts in the same frame as the heart sound (11.2)", () => {
    const s = hotState();
    let st = stepFrame(initialFrameState(), input(0, playing(s))).state;
    st = stepFrame(st, input(980, playing(s))).state;
    const beat = stepFrame(st, input(1000, playing(s)));
    expect(beat.sounds).toContain("heart");
    expect(beat.state.heart?.beatAt).toBe(1000);
    const mid = stepFrame(beat.state, input(1150, playing(s)));
    expect(mid.scene.heart?.scale).toBeGreaterThan(1);
    expect(mid.sounds).not.toContain("heart");
  });

  it("no Crack, Wood_Face, Red_Edge_Pulse or Blackout at Drawn_Intensity 0 (12.2)", () => {
    run(round(0), 9000, (out) => {
      expect(out.scene.drawnI).toBe(0);
      expect(out.scene.cracks).toBeUndefined();
      expect(out.scene.woodFace).toBeUndefined();
      expect(out.scene.redEdge).toBeUndefined();
      expect(out.scene.blackout).toBeUndefined();
    });
  });

  it("at Drawn_Intensity 1 the Cracks, Wood_Face, Red_Edge_Pulse and a Blackout all show up (12.3 to 12.7)", () => {
    const seen = { cracks: false, wood: false, edge: false, blackout: false, shake: false };
    run(hotState(), 6000, (out) => {
      seen.cracks ||= out.scene.cracks !== undefined;
      seen.wood ||= out.scene.woodFace !== undefined;
      seen.edge ||= out.scene.redEdge !== undefined;
      seen.blackout ||= out.scene.blackout !== undefined;
      const b = out.scene.boardShake;
      seen.shake ||= b !== undefined && (b.dx !== 0 || b.dy !== 0 || b.rot !== 0);
    });
    expect(seen).toEqual({ cracks: true, wood: true, edge: true, blackout: true, shake: true });
  });

  it("only the 17 picked letters jitter (12.12)", () => {
    const out = stepFrame(initialFrameState(), input(130, playing(hotState())));
    expect(out.scene.letters?.filter((l) => l.jitter !== undefined).length).toBe(17);
    expect(out.scene.letters?.some((l) => l.jitter !== undefined && (l.id === "YES" || l.id === "NO"))).toBe(false);
  });

  it("a running Heart_Pulse stops at scale 1 in the first Won or Lost frame (11.5, 11.6)", () => {
    const s = hotState();
    let st = stepFrame(initialFrameState(), input(0, playing(s))).state;
    st = stepFrame(st, input(1000, playing(s))).state;
    const mid = stepFrame(st, input(1150, playing(s)));
    expect(mid.scene.heart?.scale).toBeGreaterThan(1);
    for (const phase of ["won", "lost"] as const) {
      const view: HostView = { phase, waiting: false, joinFailed: false, state: { ...s, phase } };
      const out = stepFrame(mid.state, input(1170, view));
      expect(out.scene.heart?.scale).toBe(1);
      expect(out.state.heart).toBeNull();
    }
  });

  it("the Board_Shake moves the Board parts and not the Heart, Candle or Red_Edge_Pulse (12.4)", () => {
    const s = hotState();
    const calm = stepFrame(initialFrameState(), input(130, playing(round(0))));
    const hot = stepFrame(initialFrameState(), input(130, playing(s)));
    expect(hot.scene.boardShake).toBeDefined();
    expect(hot.scene.heart?.box).toEqual(calm.scene.heart?.box);
    expect(hot.scene.candle?.box).toEqual(calm.scene.candle?.box);
    expect(hot.scene.redEdge === undefined || !("dx" in hot.scene.redEdge)).toBe(true);
    expect(hot.scene.letters?.[0]?.x).toBe(calm.scene.letters?.[0]?.x);
  });
});
