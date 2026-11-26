// Canvas drawing of the ghosts of the Ghost Run Screen (Requirements 3.1 to 3.11, 5.3, 5.4):
// the body in its Seat_Colour with an ink outline, the highlight arc, the face, the pill name tag,
// and the Moon_Rope with its knots. Ghost k sits at ghostX(k). A jump lifts it along a sine arc. A
// Snag_Visual keeps it on the ground, leans it and wobbles it. Every pose comes from `credits`,
// `course` and `time`, with no smoothing. The body is built from canvas calls, not Path2D, so a
// recording fake can read it.
import { HOP_S, JUMP_LIFT_PX, LEAN_DEG, WOBBLE_DEG, WOBBLE_HZ } from "../look/motion.ts";
import { GHOST_FACE, GHOST_OUTLINE } from "../look/ghost-face.ts";
import type { RoundState } from "../rules/step.ts";
import { FONTS, PALETTE, SCENE, SEAT_COLOURS } from "../theme.ts";
import type { Ctx2D } from "./ctx2d.ts";
import type { GhostRunArt } from "./art.ts";
import { ghostX, jumpOf } from "./frame.ts";
import type { JumpState } from "./frame.ts";

/** What the ghost layers read. A test can pass a RoundState with any time and credits. */
export type GhostScene = Pick<RoundState, "time" | "ghostCount" | "course" | "credits"> & {
  /** lastJump[k] is the round time of the last counted human Jump of ghost k, or null. */
  lastJump?: readonly (number | null)[];
};

/** One ghost's position for this frame, in scene pixels. */
export type GhostPose = {
  readonly k: number;
  /** Centre x on the feet line. */
  readonly pivotX: number;
  /** Feet y after the jump lift. */
  readonly pivotY: number;
  /** Rotation in radians about the feet. Zero unless the ghost is in a Snag_Visual. */
  readonly angle: number;
  /** Jump lift in scene pixels. */
  readonly lift: number;
  readonly snag: boolean;
  /** Left hand point of the Rope, in scene pixels. */
  readonly leftHandX: number;
  readonly leftHandY: number;
  /** Right hand point of the Rope, in scene pixels. */
  readonly rightHandX: number;
  readonly rightHandY: number;
};

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;

/** Ghost path space: the body is 60 wide and 72 tall, with its feet at y 72. */
const BODY_W = 60;
const BODY_H = 72;
const BODY_HALF_W = BODY_W / 2;
const BODY_SCALE = SCENE.ghostScale;
/** The body height in scene pixels, after the ghost scale. */
const BODY_HEIGHT_PX = BODY_H * BODY_SCALE;

/**
 * The two Hand_Points, as offsets from the feet in scene pixels, before the ghost rotation. They
 * are the hands of the Ghost picture (design.md "Hand_Points").
 */
const HAND_LEFT = { x: -33.5, y: -47.2 };
const HAND_RIGHT = { x: 33.0, y: -48.6 };

/** The Ghost picture box, in path units (ghost-run-art design.md, "Ghost" row). */
const GHOST_PICTURE_BOX = { x: -4.12, y: -1.67, w: 67.81, h: 75.35 } as const;

const KNOT_RADIUS = 5.5;
const KNOT_OUTLINE_WIDTH = 2;
const THREAD_WIDTH = 4.5;
/** The ink outline under the Moon_Rope is wider than the rope, so it shows as an edge. */
const ROPE_OUTLINE_WIDTH = 8;
/** Control point offset of a slack segment. The rope sags half of this, 12 px, at its midpoint. */
const SLACK_CONTROL_DROP_PX = 24;

const TAG = {
  height: 21,
  radius: 10.5,
  /** The tag is this many pixels wider than its text width, 3 px each side. */
  padX: 6,
  outline: 2,
  minWidth: 34,
  basePad: 12,
  perChar: 5.5,
  /** The tag top sits this many pixels above the top of the ghost. */
  gapAboveBody: 28,
} as const;

const NO_JUMP: JumpState = { kind: "none" };

/** Rotates the vector (x, y) by `angle` radians, the same way `ctx.rotate` does. */
function rotateVec(x: number, y: number, angle: number): { x: number; y: number } {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c - y * s, y: x * s + y * c };
}

/**
 * The jump state of ghost k from the first obstacle that gives one. Obstacles are more than a
 * window apart, so at most one obstacle affects a ghost at a time.
 */
function jumpFor(scene: GhostScene, k: number): JumpState {
  for (let i = 0; i < scene.course.length; i += 1) {
    const state = jumpOf(scene.credits[i] ?? [], k, scene.course[i].t0, scene.time);
    if (state.kind !== "none") return state;
  }
  return NO_JUMP;
}

/**
 * The hop lift of ghost k (Requirement 4.3). It is a sine arc of JUMP_LIFT_PX over HOP_S seconds
 * that starts at lastJump[k]. It is 0 when there is no counted human Jump, or when the time since
 * that Jump is negative or at least HOP_S.
 */
export function hopLift(scene: GhostScene, k: number): number {
  const at = scene.lastJump?.[k] ?? null;
  if (at === null) return 0;
  const elapsed = scene.time - at;
  if (elapsed < 0 || elapsed >= HOP_S) return 0;
  return JUMP_LIFT_PX * Math.sin((Math.PI * elapsed) / HOP_S);
}

/**
 * The pose of every ghost at `scene.time`. A jump lifts the ghost with a sine arc of up to
 * JUMP_LIFT_PX over the jump window. With no jump, a counted human Jump gives a short hop (hopLift).
 * A snag keeps it on the ground, leans it to +LEAN_DEG and wobbles it by WOBBLE_DEG at WOBBLE_HZ.
 */
export function ghostPoses(scene: GhostScene): GhostPose[] {
  const poses: GhostPose[] = [];
  for (let k = 0; k < scene.ghostCount; k += 1) {
    const state = jumpFor(scene, k);
    const lift = state.kind === "jump" ? state.lift : state.kind === "none" ? hopLift(scene, k) : 0;
    const snag = state.kind === "snag";
    const angle = snag
      ? (LEAN_DEG + WOBBLE_DEG * Math.sin(TAU * WOBBLE_HZ * scene.time)) * DEG
      : 0;
    const pivotX = ghostX(k);
    const pivotY = SCENE.feetY - lift;
    const hl = rotateVec(HAND_LEFT.x, HAND_LEFT.y, angle);
    const hr = rotateVec(HAND_RIGHT.x, HAND_RIGHT.y, angle);
    poses.push({
      k,
      pivotX,
      pivotY,
      angle,
      lift,
      snag,
      leftHandX: pivotX + hl.x,
      leftHandY: pivotY + hl.y,
      rightHandX: pivotX + hr.x,
      rightHandY: pivotY + hr.y,
    });
  }
  return poses;
}

/**
 * The ghost body outline in ghost path space (Requirement 3.1). It is the same path as the brief's
 * `M0,72 L0,30 A30,30 0 0 1 60,30 L60,72`, then four scallops along the bottom edge. The Shroud
 * reuses it (Requirement 4.1), so it is exported.
 */
export function bodyPath(ctx: Ctx2D): void {
  ctx.beginPath();
  ctx.moveTo(0, BODY_H);
  ctx.lineTo(0, BODY_H - 42);
  ctx.arc(BODY_HALF_W, BODY_H - 42, 30, Math.PI, TAU, false);
  ctx.lineTo(BODY_W, BODY_H);
  let x = BODY_W;
  for (let i = 0; i < 4; i += 1) {
    ctx.quadraticCurveTo(x - 7.5, BODY_H - 10, x - 15, BODY_H);
    x -= 15;
  }
  ctx.closePath();
}

/** The white highlight arc on the upper left of the body (design section 3). */
function drawHighlight(ctx: Ctx2D): void {
  const h = GHOST_FACE.highlight;
  ctx.save();
  ctx.beginPath();
  ctx.arc(h.cx, h.cy, h.r, h.from, h.to, false);
  ctx.strokeStyle = PALETTE.white;
  ctx.globalAlpha = h.alpha;
  ctx.lineWidth = h.width;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

/**
 * The face in ghost path space (Requirement 3.5): two ink eyes, each with a linen dot, a smile and
 * two pink cheeks. The numbers come from GHOST_FACE, the same ones the SVG ghosts use.
 */
function drawFace(ctx: Ctx2D): void {
  const f = GHOST_FACE;
  ctx.save();
  for (const eyeX of f.eyeX) {
    ctx.fillStyle = PALETTE.ink;
    ctx.beginPath();
    ctx.ellipse(eyeX, f.eyeY, f.eyeRx, f.eyeRy, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.linen;
    ctx.beginPath();
    ctx.arc(eyeX + f.dotDx, f.eyeY + f.dotDy, f.dotR, 0, TAU);
    ctx.fill();
  }

  ctx.beginPath();
  ctx.moveTo(f.smile.fromX, f.smile.fromY);
  ctx.quadraticCurveTo(f.smile.cx, f.smile.cy, f.smile.toX, f.smile.toY);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = f.smile.width;
  ctx.lineCap = "round";
  ctx.stroke();

  ctx.fillStyle = PALETTE.blush;
  ctx.globalAlpha = f.cheekAlpha;
  for (const [cx, cy] of f.cheeks) {
    ctx.beginPath();
    ctx.arc(cx, cy, f.cheekR, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * The ghost body, its ink outline, the highlight and the face, in local ghost space (Requirements
 * 3.1, 3.2, 3.5). With art, the Ghost picture replaces the body, the highlight and the face. The
 * picture is drawn inside the same transform, in path units.
 */
function drawBody(ctx: Ctx2D, pose: GhostPose, art: GhostRunArt | null): void {
  ctx.save();
  ctx.translate(pose.pivotX, pose.pivotY);
  ctx.rotate(pose.angle);
  ctx.scale(BODY_SCALE, BODY_SCALE);
  ctx.translate(-BODY_HALF_W, -BODY_H);
  if (art !== null) {
    const b = GHOST_PICTURE_BOX;
    ctx.drawImage(art.ghosts[pose.k], b.x, b.y, b.w, b.h);
    ctx.restore();
    return;
  }
  ctx.fillStyle = SEAT_COLOURS[pose.k];
  bodyPath(ctx);
  ctx.fill();
  bodyPath(ctx);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = GHOST_OUTLINE.run;
  ctx.lineJoin = "round";
  ctx.stroke();
  drawHighlight(ctx);
  drawFace(ctx);
  ctx.restore();
}

/** The width of a name tag: 12 + 5.5 per character, with a minimum of 34 (Requirement 3.6). */
export function nameTagWidth(name: string): number {
  return Math.max(TAG.minWidth, TAG.basePad + TAG.perChar * [...name].length);
}

/**
 * The pill name tag above the ghost (Requirement 3.6). It is the text width plus TAG.padX, with an
 * ink outline. The tag is not rotated, so the name stays readable during a lean.
 */
function drawNameTag(ctx: Ctx2D, pose: GhostPose, name: string): void {
  const width = nameTagWidth(name) + TAG.padX;
  const left = pose.pivotX - width / 2;
  const top = pose.pivotY - BODY_HEIGHT_PX - TAG.gapAboveBody;
  ctx.save();
  ctx.fillStyle = SEAT_COLOURS[pose.k];
  ctx.beginPath();
  ctx.roundRect(left, top, width, TAG.height, TAG.radius);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(left, top, width, TAG.height, TAG.radius);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = TAG.outline;
  ctx.stroke();
  ctx.fillStyle = PALETTE.ink;
  ctx.font = `600 13px ${FONTS.textStack}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(name, pose.pivotX, top + TAG.height / 2);
  ctx.restore();
}

/**
 * Draws the ghosts with their bodies and name tags, in ghost index order (Requirements 3.1 to 3.7,
 * 3.10, 5.3, 5.4). `names[k]` names ghost k. A missing name shows "Phantom".
 */
export function drawGhosts(
  ctx: Ctx2D,
  scene: GhostScene,
  names: readonly string[],
  art: GhostRunArt | null,
): void {
  for (const pose of ghostPoses(scene)) {
    drawBody(ctx, pose, art);
    drawNameTag(ctx, pose, names[pose.k] ?? "Phantom");
  }
}

/**
 * Traces the Rope as one sub-path per neighbour pair (a is the right ghost, b the left one). Each
 * sub-path runs from a's left hand to b's right hand. A segment next to a snagged ghost is straight.
 */
function tracePath(ctx: Ctx2D, poses: readonly GhostPose[]): void {
  ctx.beginPath();
  for (let j = 1; j < poses.length; j += 1) {
    const a = poses[j - 1];
    const b = poses[j];
    ctx.moveTo(a.leftHandX, a.leftHandY);
    if (a.snag || b.snag) {
      ctx.lineTo(b.rightHandX, b.rightHandY);
    } else {
      const midX = (a.leftHandX + b.rightHandX) / 2;
      const midY = (a.leftHandY + b.rightHandY) / 2;
      ctx.quadraticCurveTo(midX, midY + SLACK_CONTROL_DROP_PX, b.rightHandX, b.rightHandY);
    }
  }
}

/**
 * Draws the Moon_Rope through the hand points, then a knot on each hand that holds a Rope end
 * (Requirements 2.4, 2.5, 3.8 to 3.11). Each pair gives the knots a.leftHand and b.rightHand. A ghost
 * alone has no Rope and no knot. The rope has an ink outline first (ROPE_OUTLINE_WIDTH), then the
 * moon-coloured line (THREAD_WIDTH). A slack segment sags 12 px. A segment next to a snagged ghost
 * is straight.
 */
export function drawThread(ctx: Ctx2D, scene: GhostScene): void {
  const poses = ghostPoses(scene);
  if (poses.length < 2) return;

  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  tracePath(ctx, poses);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = ROPE_OUTLINE_WIDTH;
  ctx.stroke();
  tracePath(ctx, poses);
  ctx.strokeStyle = PALETTE.moon;
  ctx.lineWidth = THREAD_WIDTH;
  ctx.stroke();

  const knots: { x: number; y: number }[] = [];
  for (let j = 1; j < poses.length; j += 1) {
    knots.push({ x: poses[j - 1].leftHandX, y: poses[j - 1].leftHandY });
    knots.push({ x: poses[j].rightHandX, y: poses[j].rightHandY });
  }
  for (const knot of knots) {
    ctx.fillStyle = PALETTE.moon;
    ctx.beginPath();
    ctx.arc(knot.x, knot.y, KNOT_RADIUS, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = KNOT_OUTLINE_WIDTH;
    ctx.beginPath();
    ctx.arc(knot.x, knot.y, KNOT_RADIUS, 0, TAU);
    ctx.stroke();
  }
  ctx.restore();
}
