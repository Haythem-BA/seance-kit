// Colour maths (pure): parsing Theme colours, the alpha mix, WCAG 2 Relative_Luminance and
// contrast, Linear_RGB and the red measures of the red flash rule. No canvas, clock, random
// source, DOM or network. Imports nothing, so every game can use it.
//
// Requirements: 1.3 (Theme colours give their red, green, blue and alpha parts), 4.5 (the flash
// and red models are pure), 4.13 (Saturated_Red and Red_Measure from Linear_RGB).

// Red flash numbers
export const RED_SATURATED_SHARE = 0.8; // R / (R + G + B) in Linear_RGB at or above this is Saturated_Red
export const RED_MEASURE_FACTOR = 320; // Red_Measure = (R - G - B) * this, in Linear_RGB

/** A colour: `r`, `g` and `b` are sRGB channels from 0 to 255, `a` is the alpha from 0 to 1. */
export type Rgba = { r: number; g: number; b: number; a: number };

const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})?$/i;

/** Parses `#rrggbb` or `#rrggbbaa` (any letter case). Throws on any other text. */
export function parseHex(text: string): Rgba {
  const m = HEX.exec(text);
  if (m === null) throw new Error(`not a #rrggbb or #rrggbbaa colour: ${JSON.stringify(text)}`);
  const byte = (h: string): number => Number.parseInt(h, 16);
  return { r: byte(m[1]), g: byte(m[2]), b: byte(m[3]), a: m[4] === undefined ? 1 : byte(m[4]) / 255 };
}

/** `x` clamped to [0, 1]; NaN gives 0. */
const unit = (x: number): number => (Number.isNaN(x) ? 0 : Math.min(1, Math.max(0, x)));

/**
 * `colour` drawn at `opacity` over `under`: the sRGB source-over alpha mix that canvas and CSS
 * use, with no rounding. The colour's own alpha is multiplied by `opacity` (clamped to [0, 1],
 * NaN as 0). At an effective alpha of 0 the result is `under`; at 1 it is `colour` with alpha 1.
 */
export function over(colour: Rgba, opacity: number, under: Rgba): Rgba {
  const k = unit(colour.a) * unit(opacity);
  const ua = unit(under.a);
  const a = k + ua * (1 - k);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const mix = (c: number, u: number): number => (c * k + u * ua * (1 - k)) / a;
  return { r: mix(colour.r, under.r), g: mix(colour.g, under.g), b: mix(colour.b, under.b), a };
}

/** One sRGB channel (0 to 255) in Linear_RGB (0 to 1), by the WCAG 2 formula. */
function linearChannel(v255: number): number {
  const v = v255 / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** The Linear_RGB parts [R, G, B] of a colour, each 0 to 1 (WCAG 2). Alpha is ignored. */
export function linearRgb(c: Rgba): [number, number, number] {
  return [linearChannel(c.r), linearChannel(c.g), linearChannel(c.b)];
}

/** WCAG 2 Relative_Luminance: 0.2126 R + 0.7152 G + 0.0722 B of `linearRgb`. Alpha is ignored. */
export function relLum(c: Rgba): number {
  const [r, g, b] = linearRgb(c);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2 contrast ratio of two colours, (lighter + 0.05) / (darker + 0.05), in either order. */
export function contrast(a: Rgba, b: Rgba): number {
  const la = relLum(a);
  const lb = relLum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** R / (R + G + B) of `linearRgb`; 0 for black. */
export function redShare(c: Rgba): number {
  const [r, g, b] = linearRgb(c);
  const sum = r + g + b;
  return sum === 0 ? 0 : r / sum;
}

/** A Saturated_Red: `redShare` at or above `RED_SATURATED_SHARE` (0.8). */
export function isSaturatedRed(c: Rgba): boolean {
  return redShare(c) >= RED_SATURATED_SHARE;
}

/** The Red_Measure: max(0, (R − G − B) × `RED_MEASURE_FACTOR` (320)) of `linearRgb`. */
export function redMeasure(c: Rgba): number {
  const [r, g, b] = linearRgb(c);
  return Math.max(0, (r - g - b) * RED_MEASURE_FACTOR);
}
