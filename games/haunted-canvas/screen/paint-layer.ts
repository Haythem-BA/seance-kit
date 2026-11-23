// The 2D context calls of the Paint_Layer, and the smoothing of a Player_Dot toward its Brush.
// Only the context calls touch the canvas. The context is typed structurally, so a test can pass
// a recording fake. Positions are canvas pixels.
import { SMOOTH_KEEP, SMOOTH_REF_FRAME_MS } from "../constants.ts";

export type Point = { x: number; y: number };

/** The part of CanvasRenderingContext2D that the Paint_Layer uses. */
export type PaintContext = Pick<
  CanvasRenderingContext2D,
  "beginPath" | "moveTo" | "lineTo" | "stroke" | "clearRect" | "lineCap" | "lineWidth" | "strokeStyle"
>;

/**
 * Moves `drawn` part of the way toward `target`. The part kept is SMOOTH_KEEP per
 * SMOOTH_REF_FRAME_MS of `dt`, so the result stays on the line between the two points and never
 * passes `target`. A `dt` of 0 (or a bad `dt`) returns `drawn` unchanged.
 */
export function smoothToward(drawn: Point, target: Point, dt: number): Point {
  const elapsed = Number.isFinite(dt) && dt > 0 ? dt : 0;
  const keep = SMOOTH_KEEP ** (elapsed / SMOOTH_REF_FRAME_MS);
  return {
    x: target.x + (drawn.x - target.x) * keep,
    y: target.y + (drawn.y - target.y) * keep,
  };
}

/** Draws a round-capped line from `from` to `to` in `colour`, `width` pixels wide. */
export function paintSegment(
  ctx: PaintContext,
  from: Point,
  to: Point,
  colour: string,
  width: number,
): void {
  ctx.lineCap = "round";
  ctx.strokeStyle = colour;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

/** Empties the whole Paint_Layer of `width` by `height` canvas pixels. */
export function clearLayer(ctx: PaintContext, width: number, height: number): void {
  ctx.clearRect(0, 0, width, height);
}
