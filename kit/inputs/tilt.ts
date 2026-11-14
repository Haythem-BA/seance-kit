export const MAX_ANGLE = 90;

export type TiltValue = [number, number];

/** Rounds to an integer in -90..90. Non-finite gives 0; halves round toward +90. */
export function roundAngle(v: number): number {
  if (!Number.isFinite(v)) return 0;
  const clamped = Math.min(MAX_ANGLE, Math.max(-MAX_ANGLE, v));
  return Math.round(clamped) + 0;
}

export function tiltToValue(gamma: number, beta: number): TiltValue {
  return [roundAngle(gamma), roundAngle(beta)];
}

/** Maps a point on the Drag_Pad to a tilt value. An empty pad gives [0, 0]. */
export function dragToValue(px: number, py: number, width: number, height: number): TiltValue {
  if (!(width > 0) || !(height > 0)) return [0, 0];
  return [
    roundAngle((px / width) * 180 - MAX_ANGLE),
    roundAngle((py / height) * 180 - MAX_ANGLE),
  ];
}
