// The Clue_Phrase_List and the clue makers (pure). A Clue text describes 1 to 3
// letters by where they sit on the Board. matchSet reads the text and the Board
// layout only, so a test can check any text against the letters it claims.
import { FIELDS, letterPos } from "./board.ts";
import { nextRandom, randomInt } from "./random.ts";
import type { Rng } from "./random.ts";

export type Clue = { text: string; letters: readonly string[] }; // letters sorted A to Z

export const ROW_WORDS = ["top row", "bottom row"] as const;
export const PART_WORDS = [
  "far left",
  "left of centre",
  "dead centre",
  "right of centre",
  "far right",
] as const;
/** Columns (0-12) of each part in PART_WORDS. */
export const PART_COLUMNS: readonly (readonly number[])[] = [
  [0, 1, 2],
  [3, 4, 5],
  [6],
  [7, 8, 9],
  [10, 11, 12],
];
export const NEIGHBOUR_WORDS = "beside the "; // + one letter

const ZONE_SEPARATOR = ", ";
/** Chance that a Real_Clue is a zone clue rather than a neighbour clue. */
const ZONE_CHANCE = 0.5;

/** The letter that sits in a row and column of the Board, or null. */
function letterAtSlot(row: number, col: number): string | null {
  for (const f of FIELDS) {
    if (f.row === row && f.col === col) return f.id;
  }
  return null;
}

/** The letters directly left and right of a letter in its row, sorted A to Z. */
function neighboursOf(letter: string): string[] {
  const pos = letterPos(letter);
  const out: string[] = [];
  for (const col of [pos.col - 1, pos.col + 1]) {
    const n = letterAtSlot(pos.row, col);
    if (n !== null) out.push(n);
  }
  return out.sort();
}

/** The letters a Clue text describes, or null when the text is not in the Clue_Phrase_List. */
export function matchSet(text: string): readonly string[] | null {
  if (text.startsWith(NEIGHBOUR_WORDS)) {
    const letter = text.slice(NEIGHBOUR_WORDS.length);
    if (!/^[A-Z]$/.test(letter)) return null;
    return neighboursOf(letter);
  }
  for (let row = 0; row < ROW_WORDS.length; row += 1) {
    for (let part = 0; part < PART_WORDS.length; part += 1) {
      if (text !== `${ROW_WORDS[row]}${ZONE_SEPARATOR}${PART_WORDS[part]}`) continue;
      const letters: string[] = [];
      for (const col of PART_COLUMNS[part] ?? []) {
        const l = letterAtSlot(row, col);
        if (l !== null) letters.push(l);
      }
      return letters.sort();
    }
  }
  return null;
}

function zoneText(row: number, part: number): string {
  return `${ROW_WORDS[row]}${ZONE_SEPARATOR}${PART_WORDS[part]}`;
}

let cache: readonly Clue[] | null = null;

/** The 10 zone clues and the 26 neighbour clues. Each `letters` comes from matchSet. */
export function allClues(): readonly Clue[] {
  if (cache !== null) return cache;
  const texts: string[] = [];
  for (let row = 0; row < ROW_WORDS.length; row += 1) {
    for (let part = 0; part < PART_WORDS.length; part += 1) texts.push(zoneText(row, part));
  }
  for (let i = 0; i < 26; i += 1) texts.push(`${NEIGHBOUR_WORDS}${String.fromCharCode(65 + i)}`);
  cache = texts.map((text) => ({ text, letters: matchSet(text) ?? [] }));
  return cache;
}

/** A clue whose letters contain `letter`: a zone clue or a "beside the X" clue. */
export function makeRealClue(letter: string, rng: Rng): { clue: Clue; rng: Rng } {
  const pos = letterPos(letter);
  const kind = nextRandom(rng);
  let text: string;
  let next = kind.rng;
  if (kind.value < ZONE_CHANCE) {
    const part = PART_COLUMNS.findIndex((cols) => cols.includes(pos.col));
    text = zoneText(pos.row, part);
  } else {
    const near = neighboursOf(letter);
    const pick = randomInt(next, near.length);
    next = pick.rng;
    text = `${NEIGHBOUR_WORDS}${near[pick.value]}`;
  }
  return { clue: { text, letters: matchSet(text) ?? [] }, rng: next };
}

/** A clue whose letters leave out `letter` and whose text differs from `real.text`. */
export function makeFakeClue(letter: string, real: Clue, rng: Rng): { clue: Clue; rng: Rng } {
  const pool = allClues().filter((c) => !c.letters.includes(letter) && c.text !== real.text);
  const pick = randomInt(rng, pool.length);
  return { clue: pool[pick.value] as Clue, rng: pick.rng };
}
