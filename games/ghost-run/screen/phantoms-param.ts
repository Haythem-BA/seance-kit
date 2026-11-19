// Reads the `phantoms` switch from the Screen URL (ghost-run-players Requirements 3.1 and 3.2).
// Only the integers 1 to 3 are valid. 0 means no Phantoms, and 4 would leave no seat for a player,
// so both count as absent, like any other value. The file has no DOM, so Vitest runs it in Node.

/** The Phantoms_Option for a URL query string, or undefined when the switch is absent or invalid. */
export function phantomsOption(search: string): number | undefined {
  const raw = new URLSearchParams(search).get("phantoms");
  if (raw === null || !/^[1-3]$/.test(raw)) return undefined;
  return Number(raw);
}
