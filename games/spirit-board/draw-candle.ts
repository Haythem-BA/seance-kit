// Canvas drawing of the Candle (Requirements 1.6, 10.1, 10.3, 10.5, 10.7, 10.8, 10.9): the brass
// dish, the cream wax with drips, the wick, the three Flame_Layers on the blue base, the Glow, the
// Smoke_Wisps, the Stub with its Wick_Ember and the Cost_Text. It draws only what the `SceneFrame`
// holds, reads colours and font names from `THEME`, and reads no clock, state or random source.
// The flame's soft edge is made with radial gradients, never `ctx.filter`.
import { fontStack } from "./look.ts";
import { CANDLE_DISH_H, FLAME_CALM_H, WICK_H } from "./scene-layout.ts";
import type { Box } from "./scene-layout.ts";
import type { CandleLook, SceneFrame } from "./screen-frame.ts";
import { THEME } from "./theme.ts";

/** The part of a 2D canvas context the drawing uses (a fake can implement it). */
export type Ctx2D = Pick<
  CanvasRenderingContext2D,
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "font"
  | "textAlign"
  | "textBaseline"
  | "globalAlpha"
  | "shadowBlur"
  | "shadowColor"
  | "save"
  | "restore"
  | "setTransform"
  | "translate"
  | "rotate"
  | "scale"
  | "fillRect"
  | "strokeRect"
  | "fillText"
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "bezierCurveTo"
  | "quadraticCurveTo"
  | "arc"
  | "closePath"
  | "fill"
  | "stroke"
  | "createLinearGradient"
  | "createRadialGradient"
  | "measureText"
  | "drawImage"
>;

// ---- shapes in Board units (scale 1), before the layout scale ----
const DISH_OVERHANG = 14; // the dish is wider than the wax on each side, inside the 25-unit flame room
const WAX_SHADE_SHARE = 0.22; // the right part of the wax in shade
const WICK_W = 4;
const GLOW_RADIUS = 80;
const FLAME_BASE_W = 14;
const FLAME_BASE_H = 12;
// (width, height, bottom) of each Flame_Layer at 100 %: the outer is 36 × 90 units.
const LAYERS = [
  { w: 36, h: 90, colour: THEME.colours.flameOuter },
  { w: 24, h: 62, colour: THEME.colours.flameMiddle },
  { w: 12, h: 36, colour: THEME.colours.flameCore },
] as const;
const SMOKE_W = 3;
const EMBER_R = 5;
const COST_FONT_UNITS = 32;
const COST_FONT_MIN_UNITS = 12;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** `#rrggbb` plus an opacity in [0, 1] as `#rrggbbaa`. */
function withAlpha(hex: string, a: number): string {
  const v = Math.round(clamp01(a) * 255);
  return hex.slice(0, 7) + v.toString(16).padStart(2, "0");
}

/** A teardrop standing on (0, 0), `w` wide and `h` tall, tip at (0, -h). */
function teardrop(ctx: Ctx2D, w: number, h: number): void {
  const hw = w / 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(hw * 1.1, 0, hw * 1.15, -h * 0.35, hw * 0.45, -h * 0.7);
  ctx.bezierCurveTo(hw * 0.2, -h * 0.85, 0, -h * 0.95, 0, -h);
  ctx.bezierCurveTo(0, -h * 0.95, -hw * 0.2, -h * 0.85, -hw * 0.45, -h * 0.7);
  ctx.bezierCurveTo(-hw * 1.15, -h * 0.35, -hw * 1.1, 0, 0, 0);
  ctx.closePath();
}

/** The Glow round the flame: a radial gradient that falls to nothing at its edge. */
function drawGlow(ctx: Ctx2D, cx: number, wickY: number, k: number, glow: number): void {
  const level = clamp01(glow);
  if (level <= 0) return;
  const cy = wickY - (FLAME_CALM_H / 2) * k;
  const r = GLOW_RADIUS * k;
  if (!(r > 0)) return;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, withAlpha(THEME.colours.glow, 0.55 * level));
  g.addColorStop(1, withAlpha(THEME.colours.glow, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
}

/** One Flame_Layer with a gradient soft edge: `soft` (0 to 1) is the share of the radius that fades. */
function drawLayer(ctx: Ctx2D, w: number, h: number, colour: string, alpha: number, soft: number): void {
  const r = Math.max(w, h * 0.6) / 2;
  const cy = -h * 0.4;
  const g = ctx.createRadialGradient(0, cy, 0, 0, cy, r * 1.4);
  const solid = Math.max(0, 1 - soft);
  g.addColorStop(0, withAlpha(colour, alpha));
  g.addColorStop(Math.min(0.95, 0.7 * solid + 0.05), withAlpha(colour, alpha));
  g.addColorStop(1, withAlpha(colour, 0));
  ctx.fillStyle = g;
  teardrop(ctx, w, h);
  ctx.fill();
}

/**
 * The flame: the blue base, then the outer, middle and core layers, turned by the sway and lean
 * round the wick, scaled by the size and each layer's own squash. `flameLevel` is the brightness.
 */
function drawFlame(ctx: Ctx2D, look: CandleLook, cx: number, wickY: number, k: number): void {
  const level = clamp01(look.flameLevel);
  if (level <= 0 || !(k > 0)) return;
  const f = look.flame;
  ctx.save();
  ctx.translate(cx, wickY);
  ctx.rotate(((f.sway + f.lean) * Math.PI) / 180);
  ctx.scale(k * f.size, k * f.size);
  // the blue base
  const bg = ctx.createRadialGradient(0, -FLAME_BASE_H * 0.4, 0, 0, -FLAME_BASE_H * 0.4, FLAME_BASE_W * 0.7);
  bg.addColorStop(0, withAlpha(THEME.colours.flameBase, level));
  bg.addColorStop(1, withAlpha(THEME.colours.flameBase, 0));
  ctx.fillStyle = bg;
  teardrop(ctx, FLAME_BASE_W, FLAME_BASE_H * 1.6);
  ctx.fill();
  // the layers, back to front; the outer layer has the soft edge (the blur value, 0 to ~10)
  const soft = clamp01(0.35 + f.blur * 0.1);
  for (let n = 0; n < LAYERS.length; n++) {
    const L = LAYERS[n]!;
    const s = f.layers[n] ?? { sx: 1, sy: 1 };
    drawLayer(ctx, L.w * s.sx, L.h * s.sy, L.colour, level, n === 0 ? soft : 0.12);
  }
  ctx.restore();
}

/** The Smoke_Wisps: a faint wavy line rising from (cx, startY). `rise` is in Board units. */
function drawSmoke(ctx: Ctx2D, look: CandleLook, cx: number, startY: number, k: number): void {
  for (const s of look.smoke) {
    const a = clamp01(s.alpha);
    if (a <= 0) continue;
    const top = startY - s.rise * k;
    const dx = s.wave * k;
    ctx.save();
    ctx.globalAlpha = a * 0.5;
    ctx.strokeStyle = THEME.colours.smoke;
    ctx.lineWidth = SMOKE_W * k;
    ctx.beginPath();
    ctx.moveTo(cx, startY);
    ctx.quadraticCurveTo(cx + dx * 2, (startY + top) / 2, cx + dx, top);
    ctx.stroke();
    ctx.restore();
  }
}

/**
 * The lit part of a candle, shared with the Lobby_Candle: Glow, Smoke_Wisps and flame, with the
 * wick top at (cx, wickY) and `k` CSS pixels per Board unit. Smoke leaves the flame tip while the
 * flame shows and the wick otherwise.
 */
export function drawFlameLook(ctx: Ctx2D, look: CandleLook, cx: number, wickY: number, k: number): void {
  drawGlow(ctx, cx, wickY, k, look.glow);
  const tip = look.flameLevel > 0 ? wickY - FLAME_CALM_H * k : wickY;
  drawSmoke(ctx, look, cx, tip, k);
  drawFlame(ctx, look, cx, wickY, k);
}

/** The dish, the wax with its drips and the wick of a candle in `box`. Returns nothing. */
function drawWax(ctx: Ctx2D, c: NonNullable<SceneFrame["candle"]>, k: number): void {
  const b = c.box;
  const bottom = b.y + b.h;
  const dishH = CANDLE_DISH_H * k;
  // the brass dish holder
  ctx.fillStyle = THEME.colours.brass;
  ctx.fillRect(b.x - DISH_OVERHANG * k, bottom - dishH, b.w + 2 * DISH_OVERHANG * k, dishH);
  // the cream wax stands on the dish
  const waxH = Math.max(0, c.waxHeight);
  const top = bottom - dishH - waxH;
  ctx.fillStyle = THEME.colours.cream;
  ctx.fillRect(b.x, top, b.w, waxH);
  const shadeW = b.w * WAX_SHADE_SHARE;
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = THEME.colours.woodGrain;
  ctx.fillRect(b.x + b.w - shadeW, top, shadeW, waxH);
  ctx.globalAlpha = 1;
  // the drips: rounded runs down the wax from its top edge
  ctx.fillStyle = THEME.colours.cream;
  for (const [share, len, w] of [[0.18, 38, 12], [0.52, 62, 10], [0.8, 26, 9]] as const) {
    const h = Math.min(len * k, waxH);
    const x = b.x + b.w * share;
    ctx.fillRect(x - (w * k) / 2, top, w * k, h);
    ctx.beginPath();
    ctx.arc(x, top + h, (w * k) / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // the wick
  ctx.fillStyle = THEME.colours.crack;
  ctx.fillRect(b.x + b.w / 2 - (WICK_W * k) / 2, c.wickY, WICK_W * k, WICK_H * k);
}

/** The Wick_Ember: a glowing dot on the wick top, `level` in [0, 1]. */
function drawEmber(ctx: Ctx2D, cx: number, y: number, k: number, level: number): void {
  const a = clamp01(level);
  if (a <= 0 || !(k > 0)) return;
  const r = EMBER_R * k;
  const g = ctx.createRadialGradient(cx, y, 0, cx, y, r * 2);
  g.addColorStop(0, withAlpha(THEME.colours.wickEmber, a));
  g.addColorStop(1, withAlpha(THEME.colours.wickEmber, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, y, r * 2, 0, Math.PI * 2);
  ctx.fill();
}

/** The Cost_Text, right-aligned in its box, in danger red, centred on `y` (Requirement 10.9). */
function drawCostText(ctx: Ctx2D, text: string, box: Box, y: number, k: number): void {
  if (text === "" || !(k > 0)) return;
  const stack = fontStack(THEME.fonts.body);
  let size = COST_FONT_UNITS * k;
  const min = COST_FONT_MIN_UNITS * k;
  ctx.font = `bold ${size}px ${stack}`;
  const w = ctx.measureText(text).width; // measured each frame, so a font that just loaded is used
  if (w > box.w && w > 0) {
    size = Math.max(min, (size * box.w) / w);
    ctx.font = `bold ${size}px ${stack}`;
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.fillStyle = THEME.colours.danger;
  ctx.fillText(text, box.x + box.w, y);
}

/** Draws the Candle and the Cost_Text of this frame. Draws nothing for a part the frame lacks. */
export function drawCandle(ctx: Ctx2D, scene: SceneFrame): void {
  const c = scene.candle;
  const k = scene.layout.scale;
  if (c !== undefined && k > 0) {
    ctx.save();
    const cx = c.box.x + c.box.w / 2;
    drawWax(ctx, c, k);
    if (c.lit) {
      drawFlameLook(ctx, c, cx, c.wickY, k);
    } else {
      // the Stub: Smoke_Wisps rise from the wick and the Wick_Ember pulses on it
      drawSmoke(ctx, c, cx, c.wickY, k);
      drawEmber(ctx, cx, c.wickY, k, c.ember ?? 0);
    }
    ctx.restore();
  }
  const t = scene.costText;
  if (t !== undefined && t !== null && k > 0) {
    // halfway between the wax top and the top of the flame at Drawn_Intensity 0
    const waxTop = c !== undefined ? c.wickY + WICK_H * k : t.box.y + t.box.h / 2;
    const y = c !== undefined ? waxTop - ((WICK_H + FLAME_CALM_H) / 2) * k : waxTop;
    ctx.save();
    drawCostText(ctx, t.text, t.box, y, k);
    ctx.restore();
  }
}
