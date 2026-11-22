// The Brush of one player: colours, sizes, the Brush_Input array and its parser.
// Pure functions only. This file imports nothing.

export const COLOURS = [
  { id: "orange", name: "Orange", hex: "#f08a24" },
  { id: "black", name: "Black", hex: "#1a120c" },
  { id: "purple", name: "Purple", hex: "#8a4fd8" },
  { id: "green", name: "Green", hex: "#4fae5a" },
  { id: "white", name: "Bone white", hex: "#f3ecd8" },
  { id: "yellow", name: "Yellow", hex: "#f2c230" },
] as const;

export const SIZES = [
  { id: "small", name: "Small", stagePx: 18, listPx: 14, phonePx: 12 },
  { id: "medium", name: "Medium", stagePx: 30, listPx: 20, phonePx: 24 },
  { id: "big", name: "Big", stagePx: 46, listPx: 26, phonePx: 40 },
] as const;

/** Index of the Medium size in SIZES. */
export const DEFAULT_SIZE = 1;

export type Brush = { x: number; y: number; down: boolean; colour: number; size: number };

/** Rounds to 4 decimal places, as sent in a Brush_Input. */
function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

/**
 * Parses `[x, y, down, colour, size]`. Returns null unless it has exactly 5 finite numbers,
 * x and y are in 0 to 1, down is 0 or 1, colour is a whole number 0 to 5 and size is a whole
 * number 0 to 2. Never throws.
 */
export function parseBrushInput(v: unknown): Brush | null {
  if (!Array.isArray(v) || v.length !== 5) return null;
  if (!v.every((n) => typeof n === "number" && Number.isFinite(n))) return null;
  const [x, y, down, colour, size] = v as number[];
  if (x! < 0 || x! > 1 || y! < 0 || y! > 1) return null;
  if (down !== 0 && down !== 1) return null;
  if (!Number.isInteger(colour) || colour! < 0 || colour! > COLOURS.length - 1) return null;
  if (!Number.isInteger(size) || size! < 0 || size! > SIZES.length - 1) return null;
  return { x: x!, y: y!, down: down === 1, colour: colour!, size: size! };
}

/** Builds the Brush_Input array. x and y are rounded to 4 decimal places. */
export function brushInput(b: Brush): number[] {
  return [round4(b.x), round4(b.y), b.down ? 1 : 0, b.colour, b.size];
}

/** The first colour of a player: `slot mod 6`. A slot that is not a whole number >= 0 gives 0. */
export function defaultColour(slot: number): number {
  if (!Number.isInteger(slot) || slot < 0) return 0;
  return slot % COLOURS.length;
}
