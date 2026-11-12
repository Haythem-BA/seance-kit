export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ"; // 24 letters, no I, no O

const BASE = CODE_ALPHABET.length;
const CODE_LENGTH = 4;
const CODE_COUNT = BASE ** CODE_LENGTH; // 331_776

function indexToCode(index: number): string {
  let code = "";
  let rest = index;
  for (let i = 0; i < CODE_LENGTH; i++) {
    code = CODE_ALPHABET[rest % BASE] + code;
    rest = Math.floor(rest / BASE);
  }
  return code;
}

/**
 * Turns 4 random bytes (read as a big-endian uint32) into a Room_Code.
 * The value is taken modulo 24^4 and written as 4 base-24 digits, most
 * significant first. If the code is taken, the index moves +1 (wrapping)
 * until a free code is found. Throws RangeError if rand4 is not 4 bytes or
 * if every code is taken.
 */
export function makeRoomCode(rand4: Uint8Array, taken: (code: string) => boolean): string {
  if (rand4.length !== 4) throw new RangeError("rand4 must be 4 bytes");
  const view = new DataView(rand4.buffer, rand4.byteOffset, rand4.byteLength);
  const start = view.getUint32(0, false) % CODE_COUNT;
  for (let step = 0; step < CODE_COUNT; step++) {
    const code = indexToCode((start + step) % CODE_COUNT);
    if (!taken(code)) return code;
  }
  throw new RangeError("no free Room_Code");
}
