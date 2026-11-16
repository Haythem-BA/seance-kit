// Canvas drawing of the end looks: the Ghost_Figure and the Won text of Won, "The candle died" of
// Lost, and the jump scare face (Requirements 13.2, 13.3, 14.1, 14.6). It draws only what the
// `SceneFrame` holds, reads colours and font names from `THEME`, and reads no clock, state or
// random source. The Ghost_Name in the blanks is drawn with the blanks row, not here.
import type { Ctx2D } from "./draw-candle.ts";
import { fontStack } from "./look.ts";
import type { SceneFrame, TextLook } from "./screen-frame.ts";
import { THEME } from "./theme.ts";

/** The part of a 2D canvas context the jump scare uses. */
export type ScareCtx = Pick<
  Ctx2D,
  | "fillStyle"
  | "save"
  | "restore"
  | "setTransform"
  | "fillRect"
  | "beginPath"
  | "moveTo"
  | "bezierCurveTo"
  | "arc"
  | "closePath"
  | "fill"
>;

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** `#rrggbb` plus an opacity in [0, 1] as `#rrggbbaa`. */
function withAlpha(hex: string, a: number): string {
  const v = Math.round(clamp01(a) * 255);
  return hex.slice(0, 7) + v.toString(16).padStart(2, "0");
}

// The torn lower edge: (share of the width, share of the height above the bottom) of each tooth,
// from right to left. Heights differ so the edge looks ragged.
const TEETH = [
  [1, 0.1], [0.88, 0.02], [0.78, 0.12], [0.66, 0.03], [0.55, 0.15], [0.44, 0.01],
  [0.33, 0.11], [0.22, 0.04], [0.11, 0.13], [0, 0.08],
] as const;

/**
 * The Ghost_Figure: a tall see-through sheet in `box`, moved up by `offset` and drawn at `opacity`,
 * with two hollow eyes and a torn lower edge that fades to nothing.
 */
function drawGhostFigure(ctx: Ctx2D, g: NonNullable<SceneFrame["ghost"]>): void {
  const a = clamp01(g.opacity);
  const { x, w, h } = g.box;
  const y = g.box.y - (Number.isFinite(g.offset) ? g.offset : 0);
  if (!(a > 0) || !(w > 0) || !(h > 0)) return;
  const bottom = y + h;
  ctx.save();
  ctx.globalAlpha = a;
  const fade = ctx.createLinearGradient(0, y, 0, bottom);
  fade.addColorStop(0, withAlpha(g.colour, 1));
  fade.addColorStop(0.7, withAlpha(g.colour, 0.8));
  fade.addColorStop(1, withAlpha(g.colour, 0));
  ctx.fillStyle = fade;
  ctx.beginPath();
  ctx.moveTo(x, bottom);
  ctx.bezierCurveTo(x - w * 0.05, y + h * 0.3, x + w * 0.05, y, x + w / 2, y); // left side and dome
  ctx.bezierCurveTo(x + w * 0.95, y, x + w * 1.05, y + h * 0.3, x + w, bottom); // dome and right side
  for (const [sx, sy] of TEETH) ctx.lineTo(x + w * sx, bottom - h * sy);
  ctx.closePath();
  // Two eyes as extra sub-paths: the even-odd rule leaves them hollow.
  const r = w * 0.09;
  for (const ex of [0.34, 0.66]) {
    ctx.moveTo(x + w * ex + r, y + h * 0.2);
    ctx.arc(x + w * ex, y + h * 0.2, r, 0, Math.PI * 2);
    ctx.closePath();
  }
  ctx.fill("evenodd");
  ctx.restore();
}

/** One line of text centred on (x, y); the size shrinks to fit `maxW` when the line is wider. */
function drawLine(ctx: Ctx2D, t: TextLook, style: string, family: string, maxW: number): void {
  if (t.text === "" || !(t.size > 0)) return;
  const stack = fontStack(family);
  let size = t.size;
  ctx.font = `${style}${size}px ${stack}`;
  const w = ctx.measureText(t.text).width; // measured each frame, so a font that just loaded is used
  if (w > maxW && maxW > 0 && w > 0) {
    size = (size * maxW) / w;
    ctx.font = `${style}${size}px ${stack}`;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = t.colour;
  ctx.fillText(t.text, t.x, t.y);
}

/** Draws the end looks of this frame. Draws nothing for a part the frame lacks. */
export function drawEnds(ctx: Ctx2D, scene: SceneFrame): void {
  const maxW = scene.layout.win.w * 0.9;
  ctx.save();
  if (scene.ghost !== undefined) drawGhostFigure(ctx, scene.ghost);
  if (scene.wonText !== undefined) drawLine(ctx, scene.wonText, "italic ", THEME.fonts.body, maxW);
  if (scene.lostText !== undefined) drawLine(ctx, scene.lostText, "", THEME.fonts.caps, maxW);
  ctx.restore();
}

/**
 * The jump scare image on a canvas of `width` × `height` CSS pixels (device pixels = CSS × `dpr`): the whole canvas is
 * filled, then a pale face with two dark eyes and an open mouth is drawn in the middle.
 * It draws no text.
 */
export function drawScare(ctx: ScareCtx, width: number, height: number, dpr = 1): void {
  const d = dpr > 0 ? dpr : 1;
  ctx.save();
  ctx.setTransform(d, 0, 0, d, 0, 0); // `width` and `height` are CSS pixels
  ctx.fillStyle = THEME.colours.scareBg;
  ctx.fillRect(0, 0, width, height);
  if (width > 0 && height > 0) {
    const s = Math.min(width, height) / 100;
    ctx.setTransform(d * s * 0.85, 0, 0, d * s, d * (width / 2), d * (height / 2)); // a face a little taller than wide
    ctx.fillStyle = THEME.colours.scareFace;
    ctx.beginPath();
    ctx.arc(0, 0, 48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = THEME.colours.scareDark;
    for (const x of [-17, 17]) {
      ctx.beginPath();
      ctx.arc(x, -12, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-12, 14);
    ctx.bezierCurveTo(-16, 46, 16, 46, 12, 14); // open mouth
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}
