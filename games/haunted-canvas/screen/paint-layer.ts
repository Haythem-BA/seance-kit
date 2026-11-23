// The 2D context calls of the Paint_Layer. Only these calls touch the canvas. The context is typed
// structurally, so a test can pass a recording fake. Positions are canvas pixels.

export type Point = { x: number; y: number };

/** The part of CanvasRenderingContext2D that the Paint_Layer uses. */
export type PaintContext = Pick<
  CanvasRenderingContext2D,
  "beginPath" | "moveTo" | "lineTo" | "stroke" | "clearRect" | "lineCap" | "lineWidth" | "strokeStyle"
>;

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
