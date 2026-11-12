import { describe, expect, it } from "vitest";
import { TOKEN_BYTES, makeToken } from "./token.ts";

const bytes = (n: number, f: (i: number) => number): Uint8Array =>
  Uint8Array.from({ length: n }, (_, i) => f(i));

// Reference decoder, independent of the encoder.
function decode(tok: string): number[] {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let bits = "";
  for (const ch of tok) bits += abc.indexOf(ch).toString(2).padStart(6, "0");
  const out: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return out;
}

describe("makeToken", () => {
  it("has TOKEN_BYTES = 16", () => {
    expect(TOKEN_BYTES).toBe(16);
  });

  // Property 5: Tokens carry 128 bits
  // Validates: Requirements 15.1, 15.9
  it("encodes bytes 0..15 as 22 base64url characters without padding", () => {
    const tok = makeToken(bytes(16, (i) => i));
    expect(tok).toBe("AAECAwQFBgcICQoLDA0ODw");
    expect(tok).toHaveLength(22);
    expect(tok).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it("round-trips all 16 bytes (128 bits)", () => {
    const input = bytes(16, (i) => 255 - i * 7);
    expect(decode(makeToken(input))).toEqual([...input]);
  });

  it("uses - and _ for 62 and 63, never + / =", () => {
    expect(makeToken(bytes(16, () => 0xff))).toBe("_____________________w");
    const pattern = [0xfb, 0xef, 0xbe];
    expect(makeToken(bytes(16, (i) => pattern[i % 3]!))).toBe("-".repeat(20) + "-w");
  });

  it("ignores bytes past the first 16", () => {
    const a = bytes(20, (i) => i);
    expect(makeToken(a)).toBe(makeToken(a.subarray(0, 16)));
  });

  it("throws RangeError below 16 bytes", () => {
    expect(() => makeToken(new Uint8Array(15))).toThrow(RangeError);
    expect(() => makeToken(new Uint8Array(0))).toThrow(RangeError);
  });
});
