// The Board layout (pure). Board units, origin top-left, y grows down.
// Letters A-M sit in row 0 and N-Z in row 1, 13 columns each. YES and NO are
// decoration far below the letters. No two fields overlap or touch.
export const BOARD_W = 1000;
export const BOARD_H = 600;
/** The Board centre. It lies in no field. */
export const POINTER_START = { x: 500, y: 300 };

/** A rectangle with its edges included. */
export type Rect = { x0: number; y0: number; x1: number; y1: number };
export type FieldId = string; // "A".."Z", "YES", "NO"
export type Field = { id: FieldId; rect: Rect; row: 0 | 1 | null; col: number | null };

const COLUMNS = 13;
const LETTER_W = 60;
const LETTER_H = 80;
const FIRST_CENTRE_X = 80;
const COLUMN_STEP = 70;
const ROW_Y0: readonly [number, number] = [70, 170];
const A_CODE = 65;

function letterField(index: number): Field {
  const row: 0 | 1 = index < COLUMNS ? 0 : 1;
  const col = index % COLUMNS;
  const cx = FIRST_CENTRE_X + COLUMN_STEP * col;
  const y0 = ROW_Y0[row];
  return {
    id: String.fromCharCode(A_CODE + index),
    rect: { x0: cx - LETTER_W / 2, y0, x1: cx + LETTER_W / 2, y1: y0 + LETTER_H },
    row,
    col,
  };
}

export const FIELDS: readonly Field[] = [
  ...Array.from({ length: 26 }, (_, i) => letterField(i)),
  { id: "YES", rect: { x0: 40, y0: 480, x1: 180, y1: 560 }, row: null, col: null },
  { id: "NO", rect: { x0: 820, y0: 480, x1: 960, y1: 560 }, row: null, col: null },
];

/**
 * The Pointer_Range: the smallest rectangle that holds every field (x 40 to 960, y 70 to 560).
 * The Rules keep the Pointer inside it, edges included.
 */
export const POINTER_RANGE: Rect = {
  x0: Math.min(...FIELDS.map((f) => f.rect.x0)),
  y0: Math.min(...FIELDS.map((f) => f.rect.y0)),
  x1: Math.max(...FIELDS.map((f) => f.rect.x1)),
  y1: Math.max(...FIELDS.map((f) => f.rect.y1)),
};
/** The field that holds the point, edges included, or null. */
export function fieldAt(p: { x: number; y: number }): FieldId | null {
  for (const f of FIELDS) {
    const r = f.rect;
    if (p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1) return f.id;
  }
  return null;
}

/** The letter of the field that holds the point. Null for YES, NO and empty space. */
export function letterAt(p: { x: number; y: number }): string | null {
  const id = fieldAt(p);
  return id === null || id === "YES" || id === "NO" ? null : id;
}

/** Row (0 or 1) and column (0-12) of a letter A-Z. */
export function letterPos(letter: string): { row: 0 | 1; col: number } {
  const index = letter.length === 1 ? letter.charCodeAt(0) - A_CODE : -1;
  if (index < 0 || index > 25) throw new RangeError(`not a letter A-Z: ${letter}`);
  return { row: index < COLUMNS ? 0 : 1, col: index % COLUMNS };
}
