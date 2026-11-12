// Player_Name validation. Pure: no DOM, network or timers.

export const NAME_MAX_BYTES = 64;
export const NAME_MAX_GRAPHEMES = 16;

export type NameCheck = { ok: true; name: string; key: string } | { ok: false };

const encoder = new TextEncoder();
const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

function countGraphemes(s: string): number {
  let n = 0;
  for (const _ of segmenter.segment(s)) n += 1;
  return n;
}

// Cheapest checks first, so the grapheme count runs on at most 64 bytes.
export function checkName(raw: string): NameCheck {
  const name = raw.trim();
  if (name === "") return { ok: false };
  if (!name.isWellFormed()) return { ok: false };
  if (/\p{Cc}/u.test(name)) return { ok: false };
  if (encoder.encode(name).length > NAME_MAX_BYTES) return { ok: false };
  if (countGraphemes(name) > NAME_MAX_GRAPHEMES) return { ok: false };
  return { ok: true, name, key: name.toLowerCase() };
}
