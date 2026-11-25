// Every string the Ghost Run phone shows, and the two text helpers. Pure: imports nothing, so tests
// can read it in Node. Message values never reach the DOM here; the views set text with textContent.

/** A Ghost_Index: 0 is the front ghost, 3 the last one in the row (Requirement 3.1). */
export type GhostIndex = 0 | 1 | 2 | 3;

export const TEXT = {
  // Ready view (Requirement 2)
  ready: "You are a ghost",
  readyBadge: "I'm ready",
  // Play view (Requirement 3 and 4)
  flickJump: "Flick up to jump",
  tapJump: "Tap to jump",
  // Snagged view (Requirement 5)
  snagged: "Snagged!",
  snagHauling: "The team is hauling you over",
  // Watch view (Requirement 6.1)
  watching: "You are watching this round",
  // End view (Requirement 6.2 to 6.4)
  escaped: "Escaped!",
  caught: "Caught!",
  metresLabel: "m run",
  snagsLabel: "snags",
} as const;

const POSITION_TEXT: readonly string[] = [
  "1st in the row",
  "2nd in the row",
  "3rd in the row",
  "4th in the row",
];

/** The position text for a Ghost_Index: "1st in the row" for 0 up to "4th in the row" for 3. */
export function positionText(ghost: GhostIndex): string {
  return POSITION_TEXT[ghost] ?? "";
}

/**
 * The round end strings for the End view. `title` is "Escaped!" or "Caught!", or null when the
 * outcome is neither "ESCAPED" nor "LOST". `distance` is whole metres (Math.floor). `snags` is a
 * whole number. A value that is not a finite number shows "0" (Requirement 6.5).
 */
export type RoundEnd = { title: string | null; distance: string; snags: string };

export function formatRoundEnd(p: Record<string, unknown>): RoundEnd {
  const title = p.outcome === "ESCAPED" ? TEXT.escaped : p.outcome === "LOST" ? TEXT.caught : null;
  return { title, distance: wholeOrZero(p.distance), snags: wholeOrZero(p.snags) };
}

function wholeOrZero(v: unknown): string {
  return typeof v === "number" && Number.isFinite(v) ? String(Math.floor(v)) : "0";
}
