import { describe, expect, it } from "vitest";
import { CODE_ALPHABET, makeRoomCode } from "./room-code.ts";

const bytes = (n: number): Uint8Array => {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n, false);
  return b;
};
const none = (): boolean => false;
const LAST = "ZZZZ";

describe("CODE_ALPHABET", () => {
  it("has 24 distinct letters, no I and no O", () => {
    expect(CODE_ALPHABET).toHaveLength(24);
    expect(new Set(CODE_ALPHABET).size).toBe(24);
    expect(CODE_ALPHABET).not.toMatch(/[IO]/);
    expect(CODE_ALPHABET).toMatch(/^[A-Z]+$/);
  });
});

describe("makeRoomCode (Property 4: shape and uniqueness)", () => {
  it("maps values to 4 base-24 digits", () => {
    expect(makeRoomCode(bytes(0), none)).toBe("AAAA");
    expect(makeRoomCode(bytes(1), none)).toBe("AAAB");
    expect(makeRoomCode(bytes(24), none)).toBe("AABA");
    expect(makeRoomCode(bytes(331_775), none)).toBe(LAST);
  });

  it("takes the uint32 modulo 24^4", () => {
    expect(makeRoomCode(bytes(331_776), none)).toBe("AAAA");
    expect(makeRoomCode(bytes(331_777), none)).toBe("AAAB");
    expect(makeRoomCode(bytes(0xffffffff), none)).toBe(makeRoomCode(bytes(0xffffffff % 331_776), none));
  });

  it("returns 4 alphabet characters for assorted inputs", () => {
    const samples = [0, 1, 255, 65_535, 1_000_000, 0x7fffffff, 0x80000000, 0xffffffff];
    for (const n of samples) {
      expect(makeRoomCode(bytes(n), none)).toMatch(/^[A-HJ-NP-Z]{4}$/);
    }
  });

  it("probes +1 past taken codes", () => {
    const taken = new Set(["AAAB", "AAAC"]);
    expect(makeRoomCode(bytes(1), (c) => taken.has(c))).toBe("AAAD");
  });

  it("wraps from the last code to the first when probing", () => {
    expect(makeRoomCode(bytes(331_775), (c) => c === LAST)).toBe("AAAA");
    expect(makeRoomCode(bytes(331_775), (c) => c === LAST || c === "AAAA")).toBe("AAAB");
  });

  it("returns a free code when 99 codes in a row are taken", () => {
    const taken = new Set<string>();
    for (let i = 0; i < 99; i++) taken.add(makeRoomCode(bytes(331_700 + i), (c) => taken.has(c)));
    const code = makeRoomCode(bytes(331_700), (c) => taken.has(c));
    expect(taken.has(code)).toBe(false);
    expect(code).toMatch(/^[A-HJ-NP-Z]{4}$/);
  });

  it("is deterministic and does not modify its input", () => {
    const input = bytes(123_456);
    const copy = input.slice();
    expect(makeRoomCode(input, none)).toBe(makeRoomCode(copy, none));
    expect(input).toEqual(copy);
  });

  it("works on a Uint8Array view with an offset", () => {
    const buf = new Uint8Array([9, 9, 0, 0, 0, 1, 9]);
    expect(makeRoomCode(buf.subarray(2, 6), none)).toBe("AAAB");
  });

  it("throws RangeError for wrong length or when every code is taken", () => {
    expect(() => makeRoomCode(new Uint8Array(3), none)).toThrow(RangeError);
    expect(() => makeRoomCode(bytes(0), () => true)).toThrow(RangeError);
  });
});
