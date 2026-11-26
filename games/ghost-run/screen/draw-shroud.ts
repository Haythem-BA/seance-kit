// Canvas drawing of the Shroud of the Ghost Run Screen (Requirements 4.1, 4.2, 4.5): the big dark
// pursuer at the left edge with its reaching hands, and the mini copy on the Gap_Tape. Both use the
// same face shapes. The big Shroud is drawn before the ghosts, so it chases them from behind.
import { SHROUD } from "../theme.ts";
import type { Ctx2D } from "./ctx2d.ts";
import type { GhostRunArt } from "./art.ts";
import { FRONT_X } from "./frame.ts";
import { bodyPath } from "./draw-ghosts.ts";

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

/** The big Shroud sits at translate (-56, 1.6) and scale 6.2 (Requirement 4.1). */
const BIG = { x: -56, y: 1.6, scale: 6.2 } as const;
/** The mini Shroud sits at translate (275, 20) and scale 0.5 (Requirement 4.5). */
const MINI = { x: 275, y: 20, scale: 0.5 } as const;

/**
 * Picture boxes in scene units, drawn when the Art_Set is loaded (ghost-run-art spec, design
 * "Components and Interfaces — boxes"). The arms keep their left edge and height; their width runs
 * from that edge to the hand tip `handTipX(gap)`.
 */
const SHROUD_PICTURE = {
  body: { x: -56, y: 102.1, width: 372, height: 345.9 },
  armUpper: { x: 222.3, y: 123.7, height: 112.6 },
  armLower: { x: 226.8, y: 254.3, height: 118 },
  mini: { x: 275, y: 24.05, width: 30, height: 27.9 },
} as const;

/** Reaching hands (design, Decision 5). Both strokes use this path. */
const HAND = { startX: 150, startY: 330, tipY: 410, controlY: 300, width: 11 } as const;
/** The solid violet rim under each hand, drawn wider than the body stroke. */
const HAND_RIM_WIDTH = 16;
/** The hand tip sits 40 px left of the Front_Ghost, and moves 6 px left per metre of lost gap. */
const HAND_TIP_BASE_OFFSET = 40;
const HAND_TIP_PX_PER_M = 6;
const GAP_CAP_M = 20;

/**
 * The x of the hand tips for a gap in metres. The gap is clamped to 0..20, so a small gap pulls
 * the hands to the front ghost and a large gap leaves them at the far end.
 */
export function handTipX(gap: number): number {
  const clamped = Math.min(GAP_CAP_M, Math.max(0, gap));
  return FRONT_X - HAND_TIP_BASE_OFFSET - HAND_TIP_PX_PER_M * clamped;
}

/**
 * The Shroud face in its own path space: the body, the solid rim, the ears, the
 * mouth and the two rows of teeth (Requirement 4.1). The caller sets the transform.
 */
function drawFace(ctx: Ctx2D): void {
  ctx.save();
  ctx.fillStyle = SHROUD.body;
  bodyPath(ctx);
  ctx.fill();

  ctx.strokeStyle = SHROUD.dashedOutline;
  ctx.lineWidth = 1;
  bodyPath(ctx);
  ctx.stroke();

  ctx.fillStyle = SHROUD.linen;
  for (const [ex, angle] of [
    [21, 10],
    [41, -10],
  ] as const) {
    ctx.beginPath();
    ctx.ellipse(ex, 25, 5.4, 8.4, angle * DEG, 0, TAU);
    ctx.fill();
  }

  ctx.fillStyle = SHROUD.mouth;
  ctx.beginPath();
  ctx.roundRect(19, 41, 24, 17, 7.5);
  ctx.fill();

  ctx.fillStyle = SHROUD.linen;
  ctx.beginPath();
  ctx.moveTo(21.5, 41.6);
  ctx.lineTo(24.5, 47);
  ctx.lineTo(27.5, 41.6);
  ctx.lineTo(31, 47.6);
  ctx.lineTo(34.5, 41.6);
  ctx.lineTo(37.5, 47);
  ctx.lineTo(40.5, 41.6);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(22, 57.4);
  ctx.lineTo(25, 52.6);
  ctx.lineTo(28, 57.4);
  ctx.lineTo(31, 52);
  ctx.lineTo(34, 57.4);
  ctx.lineTo(37, 52.6);
  ctx.lineTo(40, 57.4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Draws the big Shroud at the left edge, then its two reaching hands toward the Front_Ghost
 * (Requirements 4.1, 4.2). `gap` is the drawn gap, so the hands move as it changes. The hands are
 * in scene space, so they are drawn outside the Shroud transform. With the Art_Set loaded, the
 * arms go first and the body is drawn over their roots (Requirements 4.1, 4.2, 4.4).
 */
export function drawBigShroud(ctx: Ctx2D, gap: number, art: GhostRunArt | null): void {
  const tipX = handTipX(gap);
  if (art !== null) {
    const { body, armUpper, armLower } = SHROUD_PICTURE;
    ctx.drawImage(art.shroudArmLower, armLower.x, armLower.y, tipX - armLower.x, armLower.height);
    ctx.drawImage(art.shroudArmUpper, armUpper.x, armUpper.y, tipX - armUpper.x, armUpper.height);
    ctx.drawImage(art.shroudBody, body.x, body.y, body.width, body.height);
    return;
  }

  ctx.save();
  ctx.translate(BIG.x, BIG.y);
  ctx.scale(BIG.scale, BIG.scale);
  drawFace(ctx);
  ctx.restore();

  ctx.save();
  ctx.lineCap = "round";
  // Pass 0 is the violet rim, pass 1 the body colour on top of it.
  const passes = [
    { colour: SHROUD.dashedOutline, width: HAND_RIM_WIDTH },
    { colour: SHROUD.body, width: HAND.width },
  ] as const;
  for (const pass of passes) {
    ctx.strokeStyle = pass.colour;
    ctx.lineWidth = pass.width;
    for (let hand = 0; hand < 2; hand += 1) {
      ctx.beginPath();
      ctx.moveTo(HAND.startX, HAND.startY);
      ctx.quadraticCurveTo(tipX * 0.6, HAND.controlY, tipX, HAND.tipY);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/**
 * Draws the mini Shroud on the Gap_Tape (Requirement 4.5). With the Art_Set loaded it is the
 * Shroud_Body picture in its box, with no arms; otherwise the code face at scale 0.5.
 */
export function drawMiniShroud(ctx: Ctx2D, art: GhostRunArt | null): void {
  if (art !== null) {
    const { mini } = SHROUD_PICTURE;
    ctx.drawImage(art.shroudBody, mini.x, mini.y, mini.width, mini.height);
    return;
  }
  ctx.save();
  ctx.translate(MINI.x, MINI.y);
  ctx.scale(MINI.scale, MINI.scale);
  drawFace(ctx);
  ctx.restore();
}
