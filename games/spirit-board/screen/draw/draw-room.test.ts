// The Lobby_Art draw in drawRoom: Cover size, then the Art_Shade, only in the Lobby and only with a picture (Requirements 2.1 to 2.5).
import { describe, expect, it } from "vitest";
import type { Ctx2D } from "./draw-candle.ts";
import { coverBox, drawRoom } from "./draw-room.ts";
import type { ArtImage, RoomCtx } from "./draw-room.ts";
import type { SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";

type Call =
  | { op: "fillRect"; x: number; y: number; w: number; h: number; fill: unknown }
  | { op: "drawImage"; x: number; y: number; w: number; h: number };

/** A fake 2D context that records every fill and every image draw, in order. */
function recorder(): { ctx: RoomCtx; calls: Call[] } {
  const calls: Call[] = [];
  const state: { fillStyle: unknown } = { fillStyle: undefined };
  const ctx = {
    save: () => {},
    restore: () => {},
    get fillStyle() {
      return state.fillStyle;
    },
    set fillStyle(v: unknown) {
      state.fillStyle = v;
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
    drawRoom(ctx, lobbyScene(800, 600, true), art);
    const cover = coverBox(800, 600, 1376, 768);
    expect(calls).toEqual([
      { op: "fillRect", x: 0, y: 0, w: 800, h: 600, fill: "#111111" },
      { op: "drawImage", x: cover.x, y: cover.y, w: cover.w, h: cover.h },
      { op: "fillRect", x: 0, y: 0, w: 800, h: 600, fill: THEME.colours.lobbyArtShade },
    ]);
  });

  it("draws no picture without an art argument", () => {
    const { ctx, calls } = recorder();
    drawRoom(ctx, lobbyScene(800, 600, true));
    expect(calls.some((c) => c.op === "drawImage")).toBe(false);
  });

  it("draws no picture when the frame has no lobbyArt part (Playing, Won and Lost)", () => {
    const { ctx, calls } = recorder();
    drawRoom(ctx, lobbyScene(800, 600, false), art);
    expect(calls.some((c) => c.op === "drawImage")).toBe(false);
    expect(calls.some((c) => c.op === "fillRect" && c.fill === THEME.colours.lobbyArtShade)).toBe(false);
  });
});
