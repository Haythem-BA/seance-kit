import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { checkMessage } from "./check.ts";
import { MAX_MESSAGE_BYTES, encode } from "./messages.ts";
import type { MutationKind } from "./test-arbitraries.ts";
import {
  mutatedMessage,
  validMessage,
  validMessageText,
} from "./test-arbitraries.ts";

const utf8 = new TextEncoder();
const byteLength = (s: string): number => utf8.encode(s).length;

function rejection(text: string, maxBytes?: number): string {
  const result = maxBytes === undefined ? checkMessage(text) : checkMessage(text, maxBytes);
  if (result.ok) throw new Error(`expected a rejection, got ok for: ${text.slice(0, 80)}`);
  return result.reason;
}

// A valid `broadcast` message whose UTF-8 size is exactly `bytes`.
// The payload mixes 2-byte and 1-byte characters, or 3-byte ones when `wide` is true.
function broadcastOfSize(bytes: number, wide = false): string {
  const base = byteLength(encode({ type: "broadcast", p: "" }));
  const room = bytes - base;
  if (room < 0) throw new Error("size too small for a broadcast message");
  const unit = wide ? "€" : "é";
  const unitBytes = wide ? 3 : 2;
  const p = unit.repeat(Math.floor(room / unitBytes)) + "a".repeat(room % unitBytes);
  const text = encode({ type: "broadcast", p });
  if (byteLength(text) !== bytes) throw new Error("size helper is wrong");
  return text;
}

const REASON_PREFIX: Record<MutationKind, string> = {
  "removed": "missing field: ",
  "retyped": "bad field: ",
  "added": "unknown field: ",
  "bad-type": "unknown type",
};

describe("Message_Checker properties", () => {
  // Feature: lobby-sync, Property 1: Encode then check is the identity
  // **Validates: Requirements 14.7, 14.8, 14.10, 14.11, 14.12, 8.6**
  it("Property 1: encode then check is the identity", () => {
    fc.assert(
      fc.property(validMessage, (msg) => {
        const result = checkMessage(encode(msg));
        expect(result.ok).toBe(true);
        // toEqual: fast-check builds records with a null prototype, JSON.parse does not.
        if (result.ok) expect(result.msg).toEqual(msg);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: lobby-sync, Property 2: The checker is total
  // **Validates: Requirements 14.2, 14.3, 14.4, 14.13**
  it("Property 2: never throws, always ok or a reason, mutated messages get the right reason", () => {
    const anyText = fc.oneof(
      fc.string({ unit: "binary", maxLength: 200 }),
      fc.string({ maxLength: 200 }),
      fc.json(),
      validMessageText,
    );
    fc.assert(
      fc.property(anyText, (text) => {
        const result = checkMessage(text);
        if (result.ok) {
          expect(typeof result.msg.type).toBe("string");
        } else {
          expect(typeof result.reason).toBe("string");
          expect(result.reason.length).toBeGreaterThan(0);
        }
      }),
      { numRuns: 100 },
    );

    fc.assert(
      fc.property(mutatedMessage, (m) => {
        const result = checkMessage(m.text);
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.reason.startsWith(REASON_PREFIX[m.kind])).toBe(true);
      }),
      { numRuns: 100 },
    );
  });

  // Feature: lobby-sync, Property 3: Size boundary
  // **Validates: Requirements 14.5, 14.6, 14.9**
  it("Property 3: size boundary, counted in UTF-8 bytes", () => {
    // Any mix of 1, 2, 3 and 4 byte characters: the text is "too big" exactly when its bytes exceed maxBytes.
    const mixedText = fc
      .array(fc.constantFrom("a", "é", "€", "😀"), { maxLength: 120 })
      .map((chars) => chars.join(""));
    fc.assert(
      fc.property(mixedText, (text) => {
        const bytes = byteLength(text);
        expect(rejection(text, bytes)).not.toBe("too big");
        if (bytes > 0) expect(rejection(text, bytes - 1)).toBe("too big");
      }),
      { numRuns: 100 },
    );

    // A valid message of exactly maxBytes is accepted, one byte more is "too big".
    fc.assert(
      fc.property(fc.integer({ min: 30, max: 600 }), fc.boolean(), (maxBytes, wide) => {
        const atLimit = broadcastOfSize(maxBytes, wide);
        expect(checkMessage(atLimit, maxBytes).ok).toBe(true);
        const over = broadcastOfSize(maxBytes + 1, wide);
        expect(checkMessage(over, maxBytes)).toEqual({ ok: false, reason: "too big" });
      }),
      { numRuns: 100 },
    );
  });
});

describe("Message_Checker examples", () => {
  describe("rejection reasons", () => {
    it('"too big" when the text is over maxBytes', () => {
      expect(rejection("x".repeat(MAX_MESSAGE_BYTES + 1))).toBe("too big");
      expect(rejection('{"type":"leave"}', 5)).toBe("too big");
    });

    it('"too big" is checked before parsing', () => {
      expect(rejection("{ not json " + " ".repeat(MAX_MESSAGE_BYTES))).toBe("too big");
    });

    it('"not a message object" for bad JSON, null, arrays and scalars', () => {
      for (const text of ["", "not json", "{", "null", "[]", '[{"type":"leave"}]', "42", '"leave"', "true"]) {
        expect(rejection(text)).toBe("not a message object");
      }
    });

    it('"unknown type" for a missing, non-string or unlisted type', () => {
      expect(rejection("{}")).toBe("unknown type");
      expect(rejection('{"type":5}')).toBe("unknown type");
      expect(rejection('{"type":null}')).toBe("unknown type");
      expect(rejection('{"type":"Join","room":"ABCD","name":"x"}')).toBe("unknown type");
      expect(rejection('{"type":"no-such-type"}')).toBe("unknown type");
    });

    it('"missing field: <f>" for a required field that is absent', () => {
      expect(rejection('{"type":"join","room":"ABCD"}')).toBe("missing field: name");
      expect(rejection('{"type":"broadcast"}')).toBe("missing field: p");
      expect(rejection('{"type":"input","seq":1,"t":2}')).toBe("missing field: v");
    });

    it('"bad field: <f>" for a field of the wrong kind', () => {
      expect(rejection('{"type":"join","room":"ABCD","name":7}')).toBe("bad field: name");
      expect(rejection('{"type":"input","seq":-1,"t":0,"v":[]}')).toBe("bad field: seq");
      expect(rejection('{"type":"input","seq":1.5,"t":0,"v":[]}')).toBe("bad field: seq");
      expect(rejection('{"type":"input","seq":1,"t":0,"v":[1,"a"]}')).toBe("bad field: v");
      expect(rejection('{"type":"input","seq":1,"t":0,"v":[],"d":"x"}')).toBe("bad field: d");
      expect(rejection('{"type":"input","seq":1,"t":0,"v":[1e999]}')).toBe("bad field: v");
      expect(rejection('{"type":"players","list":[{"id":1,"name":"a","slot":0}]}')).toBe("bad field: list");
      expect(rejection('{"type":"players","list":{}}')).toBe("bad field: list");
    });

    it('"unknown field: <f>" for a field that is not listed', () => {
      expect(rejection('{"type":"leave","extra":1}')).toBe("unknown field: extra");
      expect(rejection('{"type":"ping","n":1,"x":null}')).toBe("unknown field: x");
    });
  });

  it("a null payload is present, not missing", () => {
    expect(checkMessage('{"type":"broadcast","p":null}')).toEqual({
      ok: true,
      msg: { type: "broadcast", p: null },
    });
  });

  it("optional fields may be absent or present", () => {
    expect(checkMessage('{"type":"input","seq":1,"t":0.5,"v":[1,-2.5]}').ok).toBe(true);
    expect(checkMessage('{"type":"input","seq":1,"t":0.5,"v":[],"d":[3],"from":2}').ok).toBe(true);
  });

  // Feature: lobby-sync, Property 3 (example test)
  it("4096 bytes of multibyte text is accepted and 4097 is too big", () => {
    const atLimit = broadcastOfSize(4096, true);
    const over = broadcastOfSize(4097, true);
    expect(byteLength(atLimit)).toBe(4096);
    expect(byteLength(over)).toBe(4097);
    // Fewer characters than bytes: the size is counted in bytes, not characters.
    expect(over.length).toBeLessThan(MAX_MESSAGE_BYTES);
    expect(checkMessage(atLimit).ok).toBe(true);
    expect(checkMessage(over)).toEqual({ ok: false, reason: "too big" });
  });

  // Feature: lobby-sync, Property 2 (example test)
  it('type "__proto__" and other Object.prototype names are unknown types', () => {
    expect(rejection('{"type":"__proto__"}')).toBe("unknown type");
    expect(rejection('{"type":"toString"}')).toBe("unknown type");
    expect(rejection('{"type":"constructor"}')).toBe("unknown type");
    expect(rejection('{"__proto__":{"type":"leave"}}')).toBe("unknown type");
  });

  // Feature: lobby-sync, Property 1 (example test)
  it("ping and pong are accepted, ping without n is rejected", () => {
    expect(checkMessage('{"type":"ping","n":0}')).toEqual({ ok: true, msg: { type: "ping", n: 0 } });
    expect(checkMessage('{"type":"pong","n":12}')).toEqual({ ok: true, msg: { type: "pong", n: 12 } });
    expect(rejection('{"type":"ping"}')).toBe("missing field: n");
    expect(rejection('{"type":"ping","n":"1"}')).toBe("bad field: n");
  });
});
