// Canvas drawing of the room (Requirements 7.1, 7.6, 7.7, 14.3): the room colour, in the Lobby the
// Lobby_Art under the Art_Shade, the Fog, the Dust_Motes, the Board_Light and, in the Lobby, the
// Lobby_Candle. It draws only what the
// `SceneFrame` holds, reads colours from `THEME`, and reads no clock, state or random source.
import { blend } from "../../look/blend.ts";
import { drawCandle, drawFlameLook } from "./draw-candle.ts";
import type { Ctx2D } from "./draw-candle.ts";
import type { SpiritBoardArt } from "../art.ts";
import {
  BOARD_LIGHT_REACH,
  CANDLE_DISH_H,
  CANDLE_H,
  CANDLE_W,
  DUST_MOTE_R,
  FLAME_CALM_H,
  WAX_FULL_H,
  WICK_H,
} from "../scene-layout.ts";
import { FOG_BANDS, FOG_PATCH_OPACITY_SHARE, FRENZY_TINT_MAX, STAR_ALPHA_MIN, STAR_ALPHA_SPAN, STAR_COUNT, STAR_R_MIN, STAR_R_SPAN } from "../../look/motion.ts";
import { hash01 } from "../../look/motion-paths.ts";
import type { SceneFrame } from "../screen-frame.ts";
import { THEME } from "../../theme.ts";

const FOG_PATCH_X = [0.4, 0.62]; // each patch's centre, as a share of the window width
const FOG_PATCH_Y = [0.7, 0.4]; // each patch's centre, as a share of the window height
const FOG_PATCH_H = 0.22; // half a patch's height, as a share of the window height
const FOG_PATCH_W = 0.5; // half a patch's width, as a share of the window width

const clamp01 = (x: number): number => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

/** `#rrggbb` plus an opacity in [0, 1] as `#rrggbbaa`. */
function withAlpha(hex: string, a: number): string {
  const v = Math.round(clamp01(a) * 255);
  return hex.slice(0, 7) + v.toString(16).padStart(2, "0");
}

/** A warm radial light centred on (cx, cy): `opacity` at the centre, 0 at `radius` and beyond. */
function drawLight(ctx: Ctx2D, cx: number, cy: number, radius: number, opacity: number): void {
  const a = clamp01(opacity);
  if (a <= 0 || !(radius > 0)) return;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
  g.addColorStop(0, withAlpha(THEME.colours.glow, a));
  g.addColorStop(1, withAlpha(THEME.colours.glow, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * The Room_Stars: STAR_COUNT dots in `dust` colour. Each star's place, radius and alpha come from
 * `hash01` on its index, so the same window size gives the same stars on every frame. No clock.
 */
function drawStars(ctx: Ctx2D, scene: SceneFrame, stars: NonNullable<SceneFrame["stars"]>): void {
  const { w, h } = scene.layout.win;
  const k = scene.layout.scale;
  if (!(w > 0) || !(h > 0) || !(k > 0)) return;
  ctx.save();
  for (let i = 0; i < STAR_COUNT; i++) {
    const a = clamp01((STAR_ALPHA_MIN + hash01(i, 4) * STAR_ALPHA_SPAN) * stars.opacity);
    if (a <= 0) continue;
    ctx.fillStyle = withAlpha(THEME.colours.dust, a);
    ctx.beginPath();
    ctx.arc(hash01(i, 1) * w, hash01(i, 2) * h, (STAR_R_MIN + hash01(i, 3) * STAR_R_SPAN) * k, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** The Night_Shade: the whole window filled in `nightShade` at the given opacity. */
function drawNightShade(ctx: Ctx2D, scene: SceneFrame, opacity: number): void {
  const { w, h } = scene.layout.win;
  const a = clamp01(opacity);
  if (a <= 0 || !(w > 0) || !(h > 0)) return;
  ctx.save();
  ctx.fillStyle = withAlpha(THEME.colours.nightShade, a);
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** The Fog: two soft elliptic patches at different heights that drift sideways in opposite ways. */
function drawFog(ctx: Ctx2D, scene: SceneFrame, fog: NonNullable<SceneFrame["fog"]>): void {
  const a = clamp01(fog.opacity * FOG_PATCH_OPACITY_SHARE);
  const { w, h } = scene.layout.win;
  if (a <= 0 || !(w > 0) || !(h > 0)) return;
  for (let p = 0; p < FOG_BANDS; p++) {
    const sign = p % 2 === 0 ? 1 : -1; // the second patch drifts by −offset
    const cx = w * FOG_PATCH_X[p % FOG_PATCH_X.length]! + sign * fog.offset * scene.layout.scale;
    const cy = h * FOG_PATCH_Y[p % FOG_PATCH_Y.length]!;
    const rx = w * FOG_PATCH_W;
    const ry = h * FOG_PATCH_H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx); // a round gradient squashed into an ellipse
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, withAlpha(THEME.colours.fog, a));
    g.addColorStop(1, withAlpha(THEME.colours.fog, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * The Dust_Motes: small dots at their CSS pixel places, each with its own opacity. The places
 * cover the whole window height (a mote rises from the bottom edge to the top edge), so nothing
 * here clips them to a strip.
 */
function drawDust(ctx: Ctx2D, scene: SceneFrame, dust: NonNullable<SceneFrame["dust"]>): void {
  const r = DUST_MOTE_R * scene.layout.scale;
  if (!(r > 0)) return;
  ctx.save();
  ctx.fillStyle = THEME.colours.dust;
  for (const m of dust) {
    const a = clamp01(m.alpha);
    if (a <= 0) continue;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** The Lobby_Candle: full wax on its dish and a burning flame, standing on `base`. `art` is passed to the candle drawing. */
function drawLobbyCandle(ctx: Ctx2D, scene: SceneFrame, c: NonNullable<SceneFrame["lobbyCandle"]>, art: SpiritBoardArt | null): void {
  const k = c.scale;
  if (!(k > 0)) return;
  const box = { x: c.base.x - (CANDLE_W / 2) * k, y: c.base.y - CANDLE_H * k, w: CANDLE_W * k, h: CANDLE_H * k };
  const wickY = c.base.y - (CANDLE_DISH_H + WAX_FULL_H + WICK_H) * k;
  // The Candle drawing takes its scale from the layout; the Lobby_Candle has its own scale field.
  drawCandle(ctx, {
    parts: scene.parts,
    layout: { ...scene.layout, scale: k },
    drawnI: scene.drawnI,
    candle: { ...c, smoke: [], box, waxHeight: WAX_FULL_H * k, wickY, lit: false },
  }, art);
  // `drawCandle` with `lit: false` draws the dish, wax and wick (no smoke, no ember); the burning
  // flame, Glow and Smoke_Wisps come from the shared flame drawing.
  drawFlameLook(ctx, c, c.base.x, wickY, k, art);
}

/** The part of a 2D canvas context the room drawing uses: the shared part plus `drawImage` for the Lobby_Art. */
export type RoomCtx = Ctx2D & Pick<CanvasRenderingContext2D, "drawImage">;

/** The Lobby_Art picture once it has decoded: its natural size is what the Cover maths reads. */
export type ArtImage = CanvasImageSource & { naturalWidth: number; naturalHeight: number };

/**
 * Cover: the picture scaled up until it fills `w` x `h`, centred, the overflow cut off.
 * Returns the draw box in CSS pixels. A picture with no size gives a zero-size box.
 */
export function coverBox(w: number, h: number, iw: number, ih: number): { x: number; y: number; w: number; h: number } {
  if (!(iw > 0) || !(ih > 0) || !(w > 0) || !(h > 0)) return { x: 0, y: 0, w: 0, h: 0 };
  const s = Math.max(w / iw, h / ih);
  const dw = iw * s;
  const dh = ih * s;
  return { x: (w - dw) / 2, y: (h - dh) / 2, w: dw, h: dh };
}

/** Draws the room parts of this frame, back to front. Draws nothing for a part the frame lacks.
 * `lobbyPicture` is the Lobby_Art; `art` is the Spirit Board art (passed to the Lobby_Candle, not used yet). */
export function drawRoom(ctx: RoomCtx, scene: SceneFrame, lobbyPicture: ArtImage | undefined, art: SpiritBoardArt | null): void {
  const { w, h } = scene.layout.win;
  ctx.save();
  if (scene.room !== undefined) {
    ctx.fillStyle = scene.room.colour;
    ctx.fillRect(0, 0, w, h);
  }
  // Lobby_Art: the picture with Cover, then the Art_Shade over the whole window (design section 1).
  if (scene.lobbyArt === true && lobbyPicture !== undefined) {
    const b = coverBox(w, h, lobbyPicture.naturalWidth, lobbyPicture.naturalHeight);
    ctx.drawImage(lobbyPicture, b.x, b.y, b.w, b.h);
    ctx.fillStyle = THEME.colours.lobbyArtShade;
    ctx.fillRect(0, 0, w, h);
  }
  // Room_Stars, then the Night_Shade over them (design section 4). Both sit under the Frenzy_Tint and the rest.
  if (scene.stars !== undefined) drawStars(ctx, scene, scene.stars);
  if (scene.nightShade !== undefined) drawNightShade(ctx, scene, scene.nightShade);
  // Frenzy_Tint: a function of the Drawn_Intensity only, so it never pulses.
  if (scene.room !== undefined && scene.drawnI > 0) {
    ctx.fillStyle = withAlpha(THEME.colours.frenzyTint, blend(0, FRENZY_TINT_MAX, scene.drawnI));
    ctx.fillRect(0, 0, w, h);
  }
  if (scene.fog !== undefined) drawFog(ctx, scene, scene.fog);
  if (scene.dust !== undefined) drawDust(ctx, scene, scene.dust);
  // Board_Light: in a Round, round the lit Candle's flame; in the Lobby, round the Lobby_Candle.
  const k = scene.layout.scale;
  const reach = BOARD_LIGHT_REACH;
  const c = scene.candle;
  if (c !== undefined && c.lit) {
    const cx = c.box.x + c.box.w / 2;
    drawLight(ctx, cx, c.wickY - (FLAME_CALM_H / 2) * k, reach * k, c.boardLight);
  }
  const lc = scene.lobbyCandle;
  if (lc !== undefined) {
    const cy = lc.base.y - (CANDLE_DISH_H + WAX_FULL_H + WICK_H + FLAME_CALM_H / 2) * lc.scale;
    drawLight(ctx, lc.base.x, cy, reach * lc.scale, lc.boardLight);
    drawLobbyCandle(ctx, scene, lc, art);
  }
  ctx.restore();
}
