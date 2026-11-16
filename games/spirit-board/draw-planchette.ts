// Canvas drawing of the Planchette (Requirements 9.1 to 9.4): the drop shadow, the wooden teardrop
// body with its Glass_Window, the brass ring and the engraved arrow. It is sized in Board units
// (110 × 140, window radius 40, window centre 45 below the top), stands upright with its point
// toward the bottom of the Board, and is drawn at the `SceneFrame` place inside the Board_Shake
// transform plus the Pointer_Tremble. It draws only what the `SceneFrame` holds, reads colours from
// `THEME`, and reads no clock, state or random source.
import { BOARD_H, BOARD_W } from "./board.ts";
import type { Ctx2D } from "./draw-candle.ts";
import { PLANCHETTE_SHADOW } from "./scene-layout.ts";
import type { SceneFrame } from "./screen-frame.ts";
import { THEME } from "./theme.ts";

// ---- shapes in Board units, relative to the Glass_Window centre (0, 0); y grows downward ----
const TOP = -45; // the body's top
const SIDE = 55; // half the body width (110 wide)
const WIDEST = 10; // where the body is widest
const TIP = 95; // the point: 45 + 95 = 140 units tall
const WINDOW_R = 40; // inner radius of the brass ring: the Glass_Window
const RING_W = 4; // the ring lies outside the window, inside the body's top edge
const SHADOW_DX = 6; // the shadow is the body shifted by this much, inside PLANCHETTE_SHADOW
const SHADOW_DY = 8;
const SHADOW_ALPHA = 0.5;
const GLASS_ALPHA = 0.12; // the glass tint: the letters show through it
const GRAIN_ALPHA = 0.35;
const ARROW_TOP = 52;
const ARROW_TIP = 84;
const ARROW_HALF_W = 12;
const ARROW_STEM_HALF_W = 4;
const ARROW_STEM_TOP = 50;
const ARROW_NECK = 66;
const HIGHLIGHT_ALPHA = 0.3;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** `#rrggbb` plus an opacity in [0, 1] as `#rrggbbaa`. */
function withAlpha(hex: string, a: number): string {
  const v = Math.round(clamp01(a) * 255);
  return hex.slice(0, 7) + v.toString(16).padStart(2, "0");
}

/** The teardrop outline: round at the top, the point at the bottom, shifted by (dx, dy). */
function bodyPath(ctx: Ctx2D, dx: number, dy: number): void {
  ctx.beginPath();
  ctx.moveTo(dx, TIP + dy);
  ctx.bezierCurveTo(dx + 10, 70 + dy, dx + SIDE, 45 + dy, dx + SIDE, WIDEST + dy);
  ctx.bezierCurveTo(dx + SIDE, -22 + dy, dx + 30, TOP + dy, dx, TOP + dy);
  ctx.bezierCurveTo(dx - 30, TOP + dy, dx - SIDE, -22 + dy, dx - SIDE, WIDEST + dy);
  ctx.bezierCurveTo(dx - SIDE, 45 + dy, dx - 10, 70 + dy, dx, TIP + dy);
  ctx.closePath();
}

/** The engraved arrow under the window, pointing at the bottom of the Board. */
function arrowPath(ctx: Ctx2D, dy: number): void {
  ctx.beginPath();
  ctx.moveTo(-ARROW_STEM_HALF_W, ARROW_STEM_TOP + dy);
  ctx.lineTo(ARROW_STEM_HALF_W, ARROW_STEM_TOP + dy);
  ctx.lineTo(ARROW_STEM_HALF_W, ARROW_NECK + dy);
  ctx.lineTo(ARROW_HALF_W, ARROW_NECK + dy);
  ctx.lineTo(0, ARROW_TIP + dy);
  ctx.lineTo(-ARROW_HALF_W, ARROW_NECK + dy);
  ctx.lineTo(-ARROW_STEM_HALF_W, ARROW_NECK + dy);
  ctx.closePath();
}

/** The body, its Glass_Window, the brass ring and the engraved arrow, at the origin, in Board units. */
function drawBody(ctx: Ctx2D): void {
  // the drop shadow: the body shifted down and right, so part of it shows outside the outline
  if (SHADOW_DX < PLANCHETTE_SHADOW && SHADOW_DY < PLANCHETTE_SHADOW) {
    bodyPath(ctx, SHADOW_DX, SHADOW_DY);
    ctx.fillStyle = withAlpha(THEME.colours.blackout, SHADOW_ALPHA);
    ctx.fill();
  }
  // the wooden body with a hole for the Glass_Window (even-odd fill)
  bodyPath(ctx, 0, 0);
  ctx.moveTo(WINDOW_R, 0);
  ctx.arc(0, 0, WINDOW_R, 0, Math.PI * 2);
  ctx.fillStyle = THEME.colours.woodGrain;
  ctx.fill("evenodd");
  // a few grain lines on the wood below the window
  ctx.strokeStyle = withAlpha(THEME.colours.brass, GRAIN_ALPHA);
  ctx.lineWidth = 1;
  for (const x of [-40, 40]) {
    ctx.beginPath();
    ctx.moveTo(x, WIDEST);
    ctx.quadraticCurveTo(x * 0.8, 40, x * 0.3, 72);
    ctx.stroke();
  }
  // the glass: a faint tint, so the letter under the window shows
  ctx.beginPath();
  ctx.arc(0, 0, WINDOW_R, 0, Math.PI * 2);
  ctx.fillStyle = withAlpha(THEME.colours.glassLit, GLASS_ALPHA);
  ctx.fill();
  // the brass ring just outside the window
  ctx.beginPath();
  ctx.arc(0, 0, WINDOW_R + RING_W / 2, 0, Math.PI * 2);
  ctx.strokeStyle = THEME.colours.brass;
  ctx.lineWidth = RING_W;
  ctx.stroke();
  // the engraved arrow: a light edge one unit below, then the dark cut
  arrowPath(ctx, 1);
  ctx.fillStyle = withAlpha(THEME.colours.goldCream, HIGHLIGHT_ALPHA);
  ctx.fill();
  arrowPath(ctx, 0);
  ctx.fillStyle = THEME.colours.crack;
  ctx.fill();
}

/** Draws the Planchette of this frame. Draws nothing when the frame has none. */
export function drawPlanchette(ctx: Ctx2D, scene: SceneFrame): void {
  const p = scene.planchette;
  const k = scene.layout.scale;
  if (p === undefined || !(k > 0)) return;
  const opacity = clamp01(p.opacity);
  if (opacity <= 0) return;
  ctx.save();
  // Board_Shake: a shift and a turn round the Board centre, as for the Board
  const sh = scene.boardShake;
  const board = scene.board;
  if (sh !== undefined && board !== undefined) {
    const cx = board.box.x + (BOARD_W / 2) * k;
    const cy = board.box.y + (BOARD_H / 2) * k;
    ctx.translate(cx + sh.dx, cy + sh.dy);
    ctx.rotate((sh.rot * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }
  // the Glass_Window centre at the drawn Pointer plus the Pointer_Tremble; upright, scaled by the layout
  ctx.translate(p.cx + p.tremble.dx, p.cy + p.tremble.dy);
  ctx.scale(k, k);
  ctx.globalAlpha = opacity;
  drawBody(ctx);
  ctx.restore();
}
