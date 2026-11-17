// Canvas drawing of the Red_Edge_Pulse and the Blackout (Requirements 12.1, 12.7). The
// Red_Edge_Pulse is four bands of width `redEdgeW` along the window edges, drawn outside the
// Board_Shake. The Blackout covers the whole window at the frame's depth. It draws only what the
// `SceneFrame` holds, reads colours from `THEME`, and reads no clock, state or random source.
import type { Ctx2D } from "./draw-candle.ts";
import type { SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";
const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** Draws the Red_Edge_Pulse of this frame. Draws nothing when the frame has none. */
export function drawRedEdge(ctx: Ctx2D, scene: SceneFrame, dpr = 1): void {
  const e = scene.redEdge;
  if (e === undefined) return;
  const { w, h } = scene.layout.win;
  const a = clamp01(e.opacity);
  if (!(a > 0) || !(e.width > 0) || !(w > 0) || !(h > 0)) return;
  const bw = Math.min(e.width, w / 2, h / 2);
  ctx.save();
  const d = dpr > 0 ? dpr : 1;
  ctx.setTransform(d, 0, 0, d, 0, 0); // fill in CSS pixels
  ctx.globalAlpha = a;
  const clear = THEME.colours.redEdge + "00";
  const solid = THEME.colours.redEdge + "ff";
  // A side band: `redEdge` at the window edge (x0, y0), clear at the band's inner edge (x1, y1).
  const side = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number): void => {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, solid);
    g.addColorStop(1, clear);
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  };
  side(0, 0, 0, bw, bw, 0, w - 2 * bw, bw); // top
  side(0, h, 0, h - bw, bw, h - bw, w - 2 * bw, bw); // bottom
  side(0, 0, bw, 0, 0, bw, bw, h - 2 * bw); // left, between top and bottom
  side(w, 0, w - bw, 0, w - bw, bw, bw, h - 2 * bw); // right
  // A corner square: a radial gradient centred on the square's inner corner, clear there and
  // full from `bw` away, so the vignette is round and meets the side gradients without a seam.
  const corner = (cx: number, cy: number, rx: number, ry: number): void => {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, bw);
    g.addColorStop(0, clear);
    g.addColorStop(1, solid);
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, bw, bw);
  };
  corner(bw, bw, 0, 0);
  corner(w - bw, bw, w - bw, 0);
  corner(bw, h - bw, 0, h - bw);
  corner(w - bw, h - bw, w - bw, h - bw);
  ctx.restore();
}

/** Draws the Blackout of this frame over the whole window. Draws nothing when the frame has none. */
export function drawBlackout(ctx: Ctx2D, scene: SceneFrame, dpr = 1): void {
  const b = scene.blackout;
  if (b === undefined) return;
  const { w, h } = scene.layout.win;
  const a = clamp01(b.opacity);
  if (!(a > 0) || !(w > 0) || !(h > 0)) return;
  ctx.save();
  const d = dpr > 0 ? dpr : 1;
  ctx.setTransform(d, 0, 0, d, 0, 0); // fill in CSS pixels
  ctx.globalAlpha = a;
  ctx.fillStyle = THEME.colours.blackout;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}
