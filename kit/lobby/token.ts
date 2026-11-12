// Rejoin tokens: base64url of 16 random bytes (128 bits), no padding.
// Random bytes are passed in by the caller. No Buffer, no crypto, no btoa.

export const TOKEN_BYTES = 16;

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

export function makeToken(rand: Uint8Array): string {
  if (rand.length < TOKEN_BYTES) {
    throw new RangeError(`makeToken needs at least ${TOKEN_BYTES} bytes, got ${rand.length}`);
  }
  let out = "";
  // 15 bytes = 5 full groups of 3 bytes -> 20 characters.
  for (let i = 0; i < 15; i += 3) {
    const n = (rand[i]! << 16) | (rand[i + 1]! << 8) | rand[i + 2]!;
    out +=
      ALPHABET[(n >> 18) & 63]! +
      ALPHABET[(n >> 12) & 63]! +
      ALPHABET[(n >> 6) & 63]! +
      ALPHABET[n & 63]!;
  }
  // Last byte: 8 bits -> 2 characters (6 bits + 2 bits padded with zeros).
  const last = rand[15]!;
  out += ALPHABET[last >> 2]! + ALPHABET[(last & 3) << 4]!;
  return out;
}
