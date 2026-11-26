// Canvas drawing of the play background of the Ghost Run Screen (Requirements 2.1 to 2.4): the night
// sky, sparkle stars, the Smiling_Moon, far and near hills, the ground with its pads and ground line,
// and the ghost shadows. It reads only the ground scroll position and the ghost count, so the same
// inputs always give the same picture. Scene units are 960 x 540; the caller sets the canvas
// transform.
import { MAX_GHOSTS } from "../constants.ts";
import { FAR_FACTOR, NEAR_FACTOR, STAR_FACTOR } from "../look/motion.ts";
import { PALETTE, SCENE } from "../theme.ts";
import type { Ctx2D } from "./ctx2d.ts";
import type { GhostRunArt } from "./art.ts";
import { ghostX } from "./frame.ts";
import type { ViewRect } from "./stage.ts";

/** What the background reads each frame. */
export type BackdropScene = {
  /** Ground scroll in scene pixels, integrated by `scrollStep`. */
  readonly groundPx: number;
  /** Number of ghosts in the round. Shadows are drawn for each one. */
  readonly ghostCount: number;
};

const TAU = Math.PI * 2;
const W = SCENE.width;
const H = SCENE.height;
const GROUND_Y = SCENE.groundY;

const STAR_COUNT = 12;
const STAR_SKY_HEIGHT = 260;
const SPARKLE_RADIUS = 6;
const DOT_RADIUS = 1.7;

const MOON = { x: 872, y: 150, radius: 46 } as const;
/** Halo discs around the moon: radius and alpha, drawn from the outside in. */
const MOON_HALO = [
  { radius: 84, alpha: 0.06 },
  { radius: 70, alpha: 0.08 },
  { radius: 58, alpha: 0.1 },
] as const;
/** The moon picture box in scene units, drawn after the halos when the Art_Set is loaded. */
const MOON_PICTURE = { x: 823.6, y: 101.6, width: 96.7, height: 96.7 } as const;

const FAR_HILL_TOP = "M0,372 Q160,292 330,352 T640,342 T960,322";
const FAR_HILL_FILL = `${FAR_HILL_TOP} L960,540 L0,540Z`;
const NEAR_HILL_TOP = "M0,428 Q200,378 420,418 T960,396";
const NEAR_HILL_FILL = `${NEAR_HILL_TOP} L960,540 L0,540Z`;

const PAD = { period: 240, width: 140, y: 462, height: 78 } as const;
const PAD_RADIUS = 14;
const GROUND_LINE_Y = 452;
const SHADOW = { y: 446, rx: 32, ry: 5 } as const;

/** Wraps `value` into [0, period). Negative values wrap too. */
function wrap(value: number, period: number): number {
  return ((value % period) + period) % period;
}

/**
 * Makes the offscreen tile that the screen passes to `drawBackdrop`. The night sky has no felt
 * pattern now, so the tile is blank. It is kept so the screen wiring does not change.
 */
export function makeFeltTile(doc: Document): HTMLCanvasElement {
  const tile = doc.createElement("canvas");
  tile.width = 7;
  tile.height = 7;
  return tile;
}

/** Traces a four-point sparkle of radius `r` centred on the current origin. */
function sparkle(ctx: Ctx2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.quadraticCurveTo(0, 0, 0, r);
  ctx.quadraticCurveTo(0, 0, -r, 0);
  ctx.quadraticCurveTo(0, 0, 0, -r);
  ctx.closePath();
  ctx.fill();
}

/**
 * Twelve stars in the sky. Every third star (4 of 12) is a sparkle; the others are small dots. They
 * scroll at STAR_FACTOR of the ground speed.
 */
function drawStars(ctx: Ctx2D, groundPx: number): void {
  const shift = STAR_FACTOR * groundPx;
  ctx.save();
  ctx.fillStyle = PALETTE.moonLight;
  for (let i = 0; i < STAR_COUNT; i += 1) {
    const x = wrap(i * 131 + 40 - shift, W);
    const y = (i * 67 + 30) % STAR_SKY_HEIGHT;
    if (i % 3 === 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.globalAlpha = 0.8;
      sparkle(ctx, SPARKLE_RADIUS);
      ctx.restore();
    } else {
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(x, y, DOT_RADIUS, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * The Smiling_Moon. The three halo discs are always code. With art, the moon picture is drawn
 * after them and nothing else. Without art (the Fallback), it is the disc, a highlight, three
 * craters, a face (two eyes and a smile) and two cheeks, all flat fills with no gradient. It does
 * not scroll.
 */
function drawMoon(ctx: Ctx2D, art: GhostRunArt | null): void {
  ctx.save();
  ctx.translate(MOON.x, MOON.y);

  ctx.fillStyle = PALETTE.moon;
  for (const halo of MOON_HALO) {
    ctx.globalAlpha = halo.alpha;
    ctx.beginPath();
    ctx.arc(0, 0, halo.radius, 0, TAU);
    ctx.fill();
  }

  if (art !== null) {
    ctx.restore();
    ctx.drawImage(art.moon, MOON_PICTURE.x, MOON_PICTURE.y, MOON_PICTURE.width, MOON_PICTURE.height);
    return;
  }

  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(0, 0, MOON.radius, 0, TAU);
  ctx.fill();

  ctx.fillStyle = PALETTE.moonLight;
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.arc(-9, -9, 32, 0, TAU);
  ctx.fill();

  ctx.fillStyle = PALETTE.moonShade;
  for (const [cx, cy, r] of [
    [-22, -24, 6],
    [25, -20, 4.5],
    [20, 27, 6.5],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(-19, -3);
  ctx.quadraticCurveTo(-12.5, -12, -6, -3);
  ctx.moveTo(6, -3);
  ctx.quadraticCurveTo(12.5, -12, 19, -3);
  ctx.moveTo(-9, 9);
  ctx.quadraticCurveTo(0, 19, 9, 9);
  ctx.stroke();

  ctx.fillStyle = PALETTE.blush;
  ctx.globalAlpha = 0.6;
  for (const cx of [-25, 25]) {
    ctx.beginPath();
    ctx.arc(cx, 9, 6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * A hill band that tiles over the 960 px scene. It is drawn at `offset` and at `offset - 960`, so
 * the whole scene width is covered for any offset. When `topPath` is given, its edge gets a soft
 * fog line: a wide faint stroke, then a narrower stronger one.
 */
function drawHill(
  ctx: Ctx2D,
  fillPath: string,
  topPath: string | null,
  colour: string,
  offset: number,
): void {
  for (const x of [offset, offset - W]) {
    ctx.save();
    ctx.translate(x, 0);
    ctx.fillStyle = colour;
    ctx.fill(new Path2D(fillPath));
    if (topPath !== null) {
      ctx.strokeStyle = PALETTE.fogGlow;
      ctx.globalAlpha = 0.14;
      ctx.lineWidth = 22;
      ctx.stroke(new Path2D(topPath));
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 7;
      ctx.stroke(new Path2D(topPath));
    }
    ctx.restore();
  }
}

/** The ground: a plum band, the scrolling pads, and the ground line. */
function drawGround(ctx: Ctx2D, groundPx: number): void {
  ctx.save();
  ctx.fillStyle = PALETTE.plum;
  ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);

  const shift = wrap(groundPx, PAD.period);
  ctx.fillStyle = PALETTE.groundPad;
  for (let k = -1; k <= 4; k += 1) {
    const x = k * PAD.period - shift;
    ctx.beginPath();
    ctx.roundRect(x, PAD.y, PAD.width, PAD.height, PAD_RADIUS);
    ctx.fill();
  }

  ctx.strokeStyle = PALETTE.grassLight;
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 3;
  ctx.setLineDash([12, 9]);
  ctx.beginPath();
  ctx.moveTo(0, GROUND_LINE_Y);
  ctx.lineTo(W, GROUND_LINE_Y);
  ctx.stroke();
  ctx.restore();
}

/** One dark shadow ellipse under each ghost. The shadows stay on the ground when a ghost jumps. */
function drawShadows(ctx: Ctx2D, ghostCount: number): void {
  const count = Math.min(Math.max(0, ghostCount), MAX_GHOSTS);
  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
  for (let k = 0; k < count; k += 1) {
    ctx.beginPath();
    ctx.ellipse(ghostX(k), SHADOW.y, SHADOW.rx, SHADOW.ry, 0, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draws the play background in this order: night sky, stars, moon, far hill, near hill, ground with
 * pads and ground line, and ghost shadows. The stars scroll at STAR_FACTOR, the far hill at
 * FAR_FACTOR and the near hill at NEAR_FACTOR of the ground position. Each hill moves to the left
 * as the ground scrolls, so the sign of the offsets is negative. The `felt` tile is not used any
 * more; the argument stays so the screen wiring does not change.
 */
export function drawBackdrop(
  ctx: Ctx2D,
  felt: CanvasImageSource,
  scene: BackdropScene,
  art: GhostRunArt | null,
  // Accepted and ignored until the Backdrop covers the View_Rect (ghost-run-fullbleed task 2).
  _view?: ViewRect,
): void {
  const { groundPx, ghostCount } = scene;
  ctx.save();

  ctx.fillStyle = PALETTE.denim;
  ctx.fillRect(0, 0, W, GROUND_Y);

  drawStars(ctx, groundPx);
  drawMoon(ctx, art);
  drawHill(ctx, FAR_HILL_FILL, null, PALETTE.hill, wrap(-FAR_FACTOR * groundPx, W));
  drawHill(ctx, NEAR_HILL_FILL, NEAR_HILL_TOP, PALETTE.farHill, wrap(-NEAR_FACTOR * groundPx, W));
  drawGround(ctx, groundPx);
  drawShadows(ctx, ghostCount);

  ctx.restore();
}
