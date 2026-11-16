// Canvas drawing of the Red_Edge_Pulse and the Blackout (Requirements 12.1, 12.7). The
// Red_Edge_Pulse is four bands of width `redEdgeW` along the window edges, drawn outside the
// Board_Shake. The Blackout covers the whole window at the frame's depth. It draws only what the
// `SceneFrame` holds, reads colours from `THEME`, and reads no clock, state or random source.
import type { Ctx2D } from "./draw-candle.ts";
import type { SceneFrame } from "./screen-frame.ts";
import { THEME } from "./theme.ts";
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
  ctx.fillStyle = THEME.colours.redEdge;
  ctx.fillRect(0, 0, w, bw); // top
  ctx.fillRect(0, h - bw, w, bw); // bottom
  ctx.fillRect(0, bw, bw, h - 2 * bw); // left, between top and bottom
  ctx.fillRect(w - bw, bw, bw, h - 2 * bw); // right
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
