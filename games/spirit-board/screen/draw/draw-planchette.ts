// Canvas drawing of the Planchette (Requirements 9.1 to 9.4): the drop shadow, the wood teardrop
// body with its Glass_Window, the brass lens ring and the engraved arrow. It is sized in Board units
// (132 × 168, window radius 48, window centre 54 below the top), stands upright with its point
// toward the bottom of the Board, and is drawn at the `SceneFrame` place inside the Board_Shake
// transform plus the Pointer_Tremble. It draws only what the `SceneFrame` holds, reads colours from
// `THEME`, and reads no clock, state or random source.
import { BOARD_H, BOARD_W } from "../../rules/board.ts";
import type { Ctx2D } from "./draw-candle.ts";
import { PLANCHETTE_ENGRAVE_W, PLANCHETTE_OUTLINE_W, PLANCHETTE_RING_W } from "../../look/motion.ts";
import { PLANCHETTE_SHADOW } from "../scene-layout.ts";
import type { SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";

// ---- shapes in Board units, relative to the Glass_Window centre (0, 0); y grows downward ----
const TOP = -54; // the body's top
const SIDE = 66; // half the body width (132 wide)
const WIDEST = 12; // where the body is widest
const TIP = 114; // the point: 54 + 114 = 168 units tall
const WINDOW_R = 48; // inner radius of the brass ring: the Glass_Window
const SHADOW_DX = 5; // the shadow is the body shifted by this much; offset plus blur stays <= 15
const SHADOW_DY = 7;
const SHADOW_ALPHA = 0.5;
const GLASS_ALPHA = 0.06; // the glass tint: nearly clear, the letters show through it
const HIGHLIGHT_ALPHA = 0.45;
const ARROW_HALF_W = 14;
const ARROW_STEM_HALF_W = 5;
const ARROW_STEM_TOP = 64;
const ARROW_NECK = 84;
const ARROW_TIP = 104;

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
  ctx.bezierCurveTo(dx + 12, 84 + dy, dx + SIDE, 54 + dy, dx + SIDE, WIDEST + dy);
  ctx.bezierCurveTo(dx + SIDE, -26 + dy, dx + 36, TOP + dy, dx, TOP + dy);
  ctx.bezierCurveTo(dx - 36, TOP + dy, dx - SIDE, -26 + dy, dx - SIDE, WIDEST + dy);
  ctx.bezierCurveTo(dx - SIDE, 54 + dy, dx - 12, 84 + dy, dx, TIP + dy);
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
    ctx.fillStyle = withAlpha(THEME.colours.planchetteShadow, SHADOW_ALPHA);
    ctx.fill();
  }
  // the wood body with a hole for the Glass_Window (even-odd fill), so the Board letter shows through
  const wood = ctx.createLinearGradient(-SIDE, TOP, SIDE * 0.4, TIP);
  wood.addColorStop(0, THEME.colours.planchetteWoodLight);
  wood.addColorStop(1, THEME.colours.planchetteWoodDark);
  bodyPath(ctx, 0, 0);
  ctx.moveTo(WINDOW_R, 0);
  ctx.arc(0, 0, WINDOW_R, 0, Math.PI * 2);
  ctx.fillStyle = wood;
  ctx.fill("evenodd");
  // the dark outline along the body's edge
  bodyPath(ctx, 0, 0);
  ctx.strokeStyle = THEME.colours.planchetteOutline;
  ctx.lineWidth = PLANCHETTE_OUTLINE_W;
  ctx.stroke();
  // the glass: a faint tint and a thin highlight arc, so the letter under the window stays visible
  ctx.beginPath();
  ctx.arc(0, 0, WINDOW_R, 0, Math.PI * 2);
  ctx.fillStyle = withAlpha(THEME.colours.glassLit, GLASS_ALPHA);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, WINDOW_R - 5, Math.PI * 1.1, Math.PI * 1.45);
  ctx.strokeStyle = withAlpha(THEME.colours.goldCream, HIGHLIGHT_ALPHA);
  ctx.lineWidth = 2;
  ctx.stroke();
  // the brass lens ring just outside the window: its inner edge stays at the window radius
  ctx.beginPath();
  ctx.arc(0, 0, WINDOW_R + PLANCHETTE_RING_W / 2, 0, Math.PI * 2);
  ctx.strokeStyle = THEME.colours.planchetteRing;
  ctx.lineWidth = PLANCHETTE_RING_W;
  ctx.stroke();
  // the engraved arrow: a thin dark line
  arrowPath(ctx, 0);
  ctx.strokeStyle = THEME.colours.planchetteArrow;
  ctx.lineWidth = PLANCHETTE_ENGRAVE_W;
  ctx.stroke();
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
