// The Lobby_Art draw in drawRoom: Cover size, then the Art_Shade, only in the Lobby and only with a picture (Requirements 2.1 to 2.5).
import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./draw-candle.ts";
import { coverBox, drawRoom } from "./draw-room.ts";
import type { ArtImage, RoomCtx } from "./draw-room.ts";
import type { SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";
import { STAR_COUNT } from "../../look/motion.ts";
import { hash01 } from "../../look/motion-paths.ts";

type Call =
  | { op: "fillRect"; x: number; y: number; w: number; h: number; fill: unknown }
  | { op: "drawImage"; x: number; y: number; w: number; h: number }
  | { op: "arcFill"; x: number; y: number; r: number; fill: unknown };

/** A fake 2D context that records every fill, arc fill and image draw, in order. */
function recorder(): { ctx: RoomCtx; calls: Call[] } {
  const calls: Call[] = [];
  const state: { fillStyle: unknown; arc: { x: number; y: number; r: number } | null } = { fillStyle: undefined, arc: null };
  const ctx = {
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    beginPath: () => {},
    createRadialGradient: () => ({ addColorStop: () => {} }),
    get fillStyle() {
      return state.fillStyle;
    },
    set fillStyle(v: unknown) {
      state.fillStyle = v;
    },
    arc: (x: number, y: number, r: number) => {
      state.arc = { x, y, r };
    },
    fill: () => {
      if (state.arc !== null) calls.push({ op: "arcFill", ...state.arc, fill: state.fillStyle });
      state.arc = null;
    },
    fillRect: (x: number, y: number, w: number, h: number) => calls.push({ op: "fillRect", x, y, w, h, fill: state.fillStyle }),
    drawImage: (_img: unknown, x: number, y: number, w: number, h: number) => calls.push({ op: "drawImage", x, y, w, h }),
  } as unknown as RoomCtx & Ctx2D;
  return { ctx, calls };
}


const art = { naturalWidth: 1376, naturalHeight: 768 } as unknown as ArtImage;

function lobbyScene(w: number, h: number, withArt: boolean): SceneFrame {
  const parts = new Set(["room", "fog", "dust", "lobby-art"]);
  return {
    parts,
    layout: { win: { w, h }, scale: 1 },
    drawnI: 0,
    room: { colour: "#111111" },
    ...(withArt ? { lobbyArt: true } : {}),
  } as unknown as SceneFrame;
}

describe("coverBox (2.1, 2.2)", () => {
  it("fills a wider window by width and cuts the top and bottom evenly", () => {
    // 800x600 window, 1376x768 picture: scale is max(800/1376, 600/768) = 0.78125.
    expect(coverBox(800, 600, 1376, 768)).toEqual({ x: (800 - 1376 * 0.78125) / 2, y: 0, w: 1376 * 0.78125, h: 600 });
  });

  it("fills a narrower window by height and cuts the sides evenly", () => {
    const b = coverBox(400, 800, 1376, 768);
    expect(b.h).toBe(800);
    expect(b.w).toBeCloseTo(1376 * (800 / 768), 9);
    expect(b.x).toBeCloseTo((400 - b.w) / 2, 9);
    expect(b.y).toBe(0);
  });

  it("covers the whole window for any aspect ratio", () => {
    for (const [w, h] of [[1280, 720], [720, 1280], [1920, 1080], [320, 640]] as const) {
      const b = coverBox(w, h, 1376, 768);
      expect(b.w).toBeGreaterThanOrEqual(w - 1e-9);
      expect(b.h).toBeGreaterThanOrEqual(h - 1e-9);
      expect(b.x).toBeLessThanOrEqual(0);
      expect(b.y).toBeLessThanOrEqual(0);
    }
  });

  it("gives a zero box for a picture or window with no size", () => {
    expect(coverBox(800, 600, 0, 0)).toEqual({ x: 0, y: 0, w: 0, h: 0 });
    expect(coverBox(0, 600, 1376, 768)).toEqual({ x: 0, y: 0, w: 0, h: 0 });
  });
});

describe("drawRoom with the Lobby_Art (2.1 to 2.5)", () => {
  it("draws the picture once with Cover, then the Art_Shade over the whole window, after the room fill", () => {
    const { ctx, calls } = recorder();
    drawRoom(ctx, lobbyScene(800, 600, true), art, null);
    const cover = coverBox(800, 600, 1376, 768);
    expect(calls).toEqual([
      { op: "fillRect", x: 0, y: 0, w: 800, h: 600, fill: "#111111" },
      { op: "drawImage", x: cover.x, y: cover.y, w: cover.w, h: cover.h },
      { op: "fillRect", x: 0, y: 0, w: 800, h: 600, fill: THEME.colours.lobbyArtShade },
    ]);
  });

  it("draws no picture without an art argument", () => {
    const { ctx, calls } = recorder();
    drawRoom(ctx, lobbyScene(800, 600, true), undefined, null);
    expect(calls.some((c) => c.op === "drawImage")).toBe(false);
  });

  it("draws no picture when the frame has no lobbyArt part (Playing, Won and Lost)", () => {
    const { ctx, calls } = recorder();
    drawRoom(ctx, lobbyScene(800, 600, false), art, null);
    expect(calls.some((c) => c.op === "drawImage")).toBe(false);
    expect(calls.some((c) => c.op === "fillRect" && c.fill === THEME.colours.lobbyArtShade)).toBe(false);
  });
});

describe("Room_Stars and Night_Shade in drawRoom (4.4, 4.5, 4.6)", () => {
  const roomScene = (extra: Partial<SceneFrame>): SceneFrame =>
    ({
      parts: new Set(["room"]),
      layout: { win: { w: 800, h: 600 }, scale: 1 },
      drawnI: 0,
      room: { colour: "#111111" },
      ...extra,
    }) as unknown as SceneFrame;
  type ArcFill = Extract<Call, { op: "arcFill" }>;
  const starFills = (calls: readonly Call[]): ArcFill[] =>
    calls.filter((c): c is ArcFill => c.op === "arcFill" && typeof c.fill === "string" && c.fill.startsWith(THEME.colours.dust));

  it("draws STAR_COUNT stars in the dust colour, at the same places and sizes on two calls (4.4)", () => {
    const scene = roomScene({ stars: { opacity: 1 } });
    const a = recorder();
    drawRoom(a.ctx, scene, undefined, null);
    const b = recorder();
    drawRoom(b.ctx, scene, undefined, null);
    const sa = starFills(a.calls);
    const sb = starFills(b.calls);
    expect(sa.length).toBe(STAR_COUNT);
    expect(sa.map(({ x, y, r }) => ({ x, y, r }))).toEqual(sb.map(({ x, y, r }) => ({ x, y, r })));
    expect(sa[0]!.x).toBeCloseTo(hash01(0, 1) * 800, 9);
    expect(sa[0]!.y).toBeCloseTo(hash01(0, 2) * 600, 9);
    for (const s of sa) {
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThan(800);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThan(600);
    }
  });

  it("draws the Room_Stars, then the Night_Shade over the whole window, then the Fog (4.4, 4.6)", () => {
    const { ctx, calls } = recorder();
    drawRoom(ctx, roomScene({ stars: { opacity: 1 }, nightShade: 0.5, fog: { offset: 0, opacity: 0.06 } }), undefined, null);
    const room = calls.findIndex((c) => c.op === "fillRect" && c.fill === "#111111");
    const stars = starFills(calls);
    const firstStar = calls.indexOf(stars[0]!);
    const lastStar = calls.indexOf(stars[stars.length - 1]!);
    const shades = calls.filter((c) => c.op === "fillRect" && typeof c.fill === "string" && c.fill.startsWith(THEME.colours.nightShade));
    expect(shades).toEqual([{ op: "fillRect", x: 0, y: 0, w: 800, h: 600, fill: expect.stringMatching(/^#0a0618/) }]);
    const shade = calls.indexOf(shades[0]!);
    const fog = calls.findIndex((c) => c.op === "arcFill" && typeof c.fill !== "string");
    expect(room).toBeGreaterThanOrEqual(0);
    expect(firstStar).toBeGreaterThan(room);
    expect(lastStar).toBeLessThan(shade);
    expect(fog).toBeGreaterThan(shade);
  });

  it("draws neither the stars nor the Night_Shade when the frame has neither field (4.5)", () => {
    const { ctx, calls } = recorder();
    drawRoom(ctx, roomScene({}), undefined, null);
    expect(starFills(calls)).toEqual([]);
    expect(calls.some((c) => c.op === "fillRect" && typeof c.fill === "string" && c.fill.startsWith(THEME.colours.nightShade))).toBe(false);
  });
});
