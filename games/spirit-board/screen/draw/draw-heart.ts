// Canvas drawing of the Heart (Requirements 11.1, 11.3, 11.6): a heart shape 110 × 100 units at
// scale 1 over its glow, at the `SceneFrame` scale and glow level, in `heart` or, when Lost,
// `heartDull`. A dull Heart has no glow. It draws only what the `SceneFrame` holds, reads colours
// from `THEME`, and reads no clock, state or random source.
import type { Ctx2D } from "./draw-candle.ts";
import { HEART_REST_H, HEART_REST_W } from "../scene-layout.ts";
import type { SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";
import type { SpiritBoardArt } from "../art.ts";

const GLOW_RADIUS = 90; // Board units from the Heart centre to where the glow falls to nothing
const GLOW_PEAK_ALPHA = 1; // the frame's glow level is the opacity at the centre
const HEART_OUTLINE_UNITS = 5; // ink outline, in Board units
const HEART_HIGHLIGHT_ALPHA = 0.45;
// the highlight ellipse: centre at (27 %, 26 %) of the heart box, radii as shares of the box
const HIGHLIGHT_X = 0.27;
const HIGHLIGHT_Y = 0.26;
const HIGHLIGHT_RX = 0.1;
const HIGHLIGHT_RY = 0.08;
// the heart picture's box, in Board units inside the heart transform (design.md, Heart)
const HEART_ART_BOX = { x: -55, y: -49.4, w: 110, h: 98.8 } as const;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** `#rrggbb` plus an opacity in [0, 1] as `#rrggbbaa`. */
function withAlpha(hex: string, a: number): string {
  const v = Math.round(clamp01(a) * 255);
  return hex.slice(0, 7) + v.toString(16).padStart(2, "0");
}

/** The heart outline centred on (0, 0), `w` wide and `h` tall, point down. */
function heartPath(ctx: Ctx2D, w: number, h: number): void {
  const hw = w / 2;
  const hh = h / 2;
  ctx.beginPath();
  ctx.moveTo(0, hh); // the point
  ctx.bezierCurveTo(-hw * 0.35, hh * 0.65, -hw, hh * 0.2, -hw, -hh * 0.35);
  ctx.bezierCurveTo(-hw, -hh * 0.9, -hw * 0.25, -hh * 1.1, 0, -hh * 0.5);
  ctx.bezierCurveTo(hw * 0.25, -hh * 1.1, hw, -hh * 0.9, hw, -hh * 0.35);
  ctx.bezierCurveTo(hw, hh * 0.2, hw * 0.35, hh * 0.65, 0, hh);
  ctx.closePath();
}

/**
 * Draws the Heart of this frame, with its glow under it. Draws nothing when the frame has none. With `art`
 * and a Heart that is not Lost, the picture replaces the code heart; a Lost Heart keeps the code Fallback.
 */
export function drawHeart(ctx: Ctx2D, scene: SceneFrame, art: SpiritBoardArt | null): void {
  const h = scene.heart;
  const k = scene.layout.scale;
  if (h === undefined || !(k > 0)) return;
  const s = Number.isFinite(h.scale) && h.scale > 0 ? h.scale : 1;
  const cx = h.box.x + h.box.w / 2;
  const cy = h.box.y + h.box.h / 2;
  const dull = h.colour === THEME.colours.heartDull;
  const glow = dull ? 0 : clamp01(h.glow);

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(k * s, k * s);
  if (glow > 0) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, GLOW_RADIUS);
    g.addColorStop(0, withAlpha(THEME.colours.heartGlow, GLOW_PEAK_ALPHA * glow));
    g.addColorStop(1, withAlpha(THEME.colours.heartGlow, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, GLOW_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  }
  if (art !== null && !dull) {
    ctx.drawImage(art.heart, HEART_ART_BOX.x, HEART_ART_BOX.y, HEART_ART_BOX.w, HEART_ART_BOX.h);
    ctx.restore();
    return;
  }
  ctx.fillStyle = dull ? THEME.colours.heartDull : THEME.colours.heart;
  heartPath(ctx, HEART_REST_W, HEART_REST_H);
  ctx.fill();
  ctx.strokeStyle = dull ? THEME.colours.roomLost : THEME.colours.ink;
  ctx.lineWidth = HEART_OUTLINE_UNITS;
  heartPath(ctx, HEART_REST_W, HEART_REST_H);
  ctx.stroke();
  if (!dull) {
    // one fixed highlight, upper left; it does not move or pulse
    ctx.fillStyle = withAlpha(THEME.colours.ghostWhite, HEART_HIGHLIGHT_ALPHA);
    ctx.save();
    ctx.translate(-HEART_REST_W / 2 + HEART_REST_W * HIGHLIGHT_X, -HEART_REST_H / 2 + HEART_REST_H * HIGHLIGHT_Y);
    ctx.scale(HEART_REST_W * HIGHLIGHT_RX, HEART_REST_H * HIGHLIGHT_RY);
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}
