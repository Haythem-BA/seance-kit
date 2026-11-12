import { describe, expect, it } from "vitest";
import { checkName } from "./player-name.ts";

const FAMILY = "👨‍👩‍👧";

// Reference written differently from the implementation: code-point based
// checks and Buffer for the byte length.
function reference(raw: string): { ok: false } | { ok: true; name: string; key: string } {
  const name = raw.replace(/^[\s\uFEFF]+|[\s\uFEFF]+$/gu, "");
  if (name.length === 0) return { ok: false };
  for (let i = 0; i < name.length; i++) {
    const c = name.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = name.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) i += 1;
      else return { ok: false };
    } else if (c >= 0xdc00 && c <= 0xdfff) return { ok: false };
    else if (c <= 0x1f || (c >= 0x7f && c <= 0x9f)) return { ok: false };
  }
  if (Buffer.byteLength(name, "utf8") > 64) return { ok: false };
  const graphemes = [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(name)];
  if (graphemes.length > 16) return { ok: false };
  return { ok: true, name, key: name.toLowerCase() };
}

describe("checkName", () => {
  it("accepts a plain name and returns a lower-case key", () => {
    expect(checkName("Alice")).toEqual({ ok: true, name: "Alice", key: "alice" });
  });

  it("trims padding", () => {
    expect(checkName("  Bob \u00a0\n")).toEqual({ ok: true, name: "Bob", key: "bob" });
  });

  it("rejects whitespace-only and empty input", () => {
    expect(checkName("")).toEqual({ ok: false });
    expect(checkName(" \t\n\u3000 ")).toEqual({ ok: false });
  });

  it("counts a family emoji as one grapheme", () => {
    expect(checkName(FAMILY).ok).toBe(true);
    expect(checkName(FAMILY + "x".repeat(15)).ok).toBe(true); // 16 graphemes, 33 bytes
    expect(checkName(FAMILY + "x".repeat(16)).ok).toBe(false); // 17 graphemes
  });

  it("allows 16 graphemes and rejects 17", () => {
    expect(checkName("a".repeat(16)).ok).toBe(true);
    expect(checkName("a".repeat(17))).toEqual({ ok: false });
  });

  it("rejects 16 emoji that are over 64 bytes", () => {
    const name = FAMILY.repeat(16);
    expect([...new Intl.Segmenter().segment(name)]).toHaveLength(16);
    expect(checkName(name)).toEqual({ ok: false });
  });

  it("accepts exactly 64 bytes", () => {
    expect(checkName("😀".repeat(16)).ok).toBe(true);
  });

  it("rejects a control character inside the name, keeps edge ones trimmed", () => {
    expect(checkName("a\tb")).toEqual({ ok: false });
    expect(checkName("a\u0000b")).toEqual({ ok: false });
    expect(checkName("a\u007fb")).toEqual({ ok: false });
    expect(checkName("\tab\t").ok).toBe(true);
  });

  it("rejects lone surrogates", () => {
    expect(checkName("a\ud800b")).toEqual({ ok: false });
    expect(checkName("\udc00")).toEqual({ ok: false });
  });

  it("keeps case-insensitive keys equal and applies no normalisation", () => {
    const a = checkName("ÉLISE");
    const b = checkName("élise");
    expect(a.ok && b.ok && a.key === b.key).toBe(true);
    const composed = checkName("\u00e9");
    const decomposed = checkName("e\u0301");
    expect(composed.ok && decomposed.ok && composed.key !== decomposed.key).toBe(true);
  });

  // Property 6: Name validation matches a reference (example test).
  // **Validates: Requirements 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.22**
  it("matches the reference on a table of inputs", () => {
    const inputs = [
      "", " ", "Ann", "  Ann  ", "ANN", "a b", "a\tb", "a\nb", "\u0085x", "x\u200dy",
      "e\u0301e\u0301e\u0301", "e\u0301".repeat(16), "e\u0301".repeat(17),
      "a".repeat(16), "a".repeat(17), "a".repeat(64), "ä".repeat(16), "ä".repeat(17),
      "😀".repeat(15), "😀".repeat(16), "😀".repeat(17), FAMILY, FAMILY.repeat(3),
      FAMILY.repeat(16), "🇫🇷🇩🇪", "🇫🇷".repeat(8), "\ud800", "x\udfff", "\ud83d", "😀\ud83d",
      "漢字".repeat(8), "漢字".repeat(9), "  \u00a0😀\u00a0  ", "a\u0000", "\u007f",
    ];
    for (const raw of inputs) {
      expect(checkName(raw), JSON.stringify(raw)).toEqual(reference(raw));
    }
  });
});
