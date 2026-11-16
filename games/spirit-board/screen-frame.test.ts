import { describe, expect, it } from "vitest";
import { MAX_FRAME_MS } from "./constants.ts";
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
