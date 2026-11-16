import { describe, expect, it } from "vitest";
import { ROLES } from "./rules.ts";
import type { ShownClue } from "./rules.ts";
import { cluesMsg, intensityMsg, isStateRequest, parseHostMsg, rolesMsg, wrongMsg } from "./wire.ts";
import type { HostMsg } from "./wire.ts";

const real: ShownClue = { text: "starts with a vowel", letters: ["A"], fake: false };
const fake: ShownClue = { text: "has two Ls", letters: [], fake: true };

const ln = { n: 2, m: 5 };

const roundTrip = (m: HostMsg): HostMsg | null => parseHostMsg(JSON.parse(JSON.stringify(m)));

describe("parseHostMsg", () => {
  it("parses each HostMsg kind", () => {
    const msgs: HostMsg[] = [
      { k: "roles", r: ["guide"] },
      { k: "roles", r: [...ROLES], c: [{ t: "a" }, { t: "b", f: 1 }], n: 2, m: 5 },
      { k: "watch" },
      { k: "clues", c: [], n: 1, m: 4 },
      { k: "clues", c: [{ t: "a" }], n: 6, m: 6 },
      { k: "beat" },
      { k: "signal" },
      { k: "phase", ph: "lobby" },
      { k: "phase", ph: "won", name: "ABEL" },
      { k: "phase", ph: "lost", name: "ABEL" },
    ];
    for (const m of msgs) expect(roundTrip(m)).toEqual(m);
  });

  it("marks a Fake_Clue with f: 1 and leaves a Real_Clue without f", () => {
    expect(cluesMsg([real, fake], ln)).toEqual({ k: "clues", c: [{ t: real.text }, { t: fake.text, f: 1 }], n: 2, m: 5 });
    expect("f" in (rolesMsg(["seer"], { clues: [real], ln }) as { c: object[] }).c[0]!).toBe(false);
    expect(rolesMsg(["guide"])).toEqual({ k: "roles", r: ["guide"] });
    expect(rolesMsg(["seer"], { clues: [fake], ln })).toEqual({
      k: "roles",
      r: ["seer"],
      c: [{ t: fake.text, f: 1 }],
      n: 2,
      m: 5,
    });
  });

  it("6.3, 6.12: a valid Seer roles message and a valid clues message parse", () => {
    const seerMsg = rolesMsg(["seer", "medium"], { clues: [real, fake], ln });
    expect(roundTrip(seerMsg)).toEqual(seerMsg);
    const cluesOut = cluesMsg([real], { n: 5, m: 5 });
    expect(roundTrip(cluesOut)).toEqual(cluesOut);
  });

  it("10.11: a clues message without n or m, or with a bad n or m, is unreadable", () => {
    const base = { k: "clues", c: [{ t: "a" }] };
    expect(parseHostMsg({ ...base, m: 5 })).toBeNull();
    expect(parseHostMsg({ ...base, n: 1 })).toBeNull();
    expect(parseHostMsg({ ...base, n: 1, m: 5 })).not.toBeNull();
    for (const [n, m] of [[6, 5], [0, 5], [1, 3], [1, 7], [1.5, 5], [1, 4.5], ["1", 5], [1, null]]) {
      expect(parseHostMsg({ ...base, n, m })).toBeNull();
    }
  });

  it("10.11: c, n and m on a roles message without the Seer are unreadable", () => {
    for (const r of [["guide"], ["medium", "keeper"]]) {
      expect(parseHostMsg({ k: "roles", r, c: [{ t: "a" }], n: 1, m: 5 })).toBeNull();
    }
    expect(parseHostMsg({ k: "roles", r: ["guide"], c: [{ t: "a" }] })).toBeNull();
  });

  it("10.11: a Seer roles message without c, n or m, or with a bad one, is unreadable", () => {
    const full = { k: "roles", r: ["seer"], c: [{ t: "a" }], n: 1, m: 5 };
    expect(parseHostMsg(full)).not.toBeNull();
    for (const key of ["c", "n", "m"]) {
      const { [key]: _gone, ...rest } = full as Record<string, unknown>;
      expect(parseHostMsg(rest)).toBeNull();
    }
    expect(parseHostMsg({ k: "roles", r: ["seer"] })).not.toBeNull();
    expect(parseHostMsg({ ...full, n: 6 })).toBeNull();
    expect(parseHostMsg({ ...full, m: 7 })).toBeNull();
    expect(parseHostMsg({ ...full, n: 0.5 })).toBeNull();
  });

  it("10.11: an extra field on a roles or clues message is unreadable", () => {
    expect(parseHostMsg({ k: "roles", r: ["seer"], c: [], n: 1, m: 5, x: 1 })).toBeNull();
    expect(parseHostMsg({ k: "roles", r: ["guide"], x: 1 })).toBeNull();
    expect(parseHostMsg({ k: "clues", c: [], n: 1, m: 5, x: 1 })).toBeNull();
  });

  it("returns null for an unknown k", () => {
    expect(parseHostMsg({ k: "nope" })).toBeNull();
    expect(parseHostMsg({})).toBeNull();
  });

  it("returns null for an unknown Role", () => {
    expect(parseHostMsg({ k: "roles", r: ["ghost"] })).toBeNull();
    expect(parseHostMsg({ k: "roles", r: ["guide", "guide"] })).toBeNull();
    expect(parseHostMsg({ k: "roles", r: [] })).toBeNull();
  });

  it("returns null for f other than 1", () => {
    expect(parseHostMsg({ k: "clues", c: [{ t: "a", f: 2 }], n: 1, m: 5 })).toBeNull();
    expect(parseHostMsg({ k: "clues", c: [{ t: "a", f: 0 }], n: 1, m: 5 })).toBeNull();
  });

  it("returns null for an extra or missing field", () => {
    expect(parseHostMsg({ k: "beat", x: 1 })).toBeNull();
    expect(parseHostMsg({ k: "watch", x: 1 })).toBeNull();
    expect(parseHostMsg({ k: "clues", c: [{ t: "a", x: 1 }], n: 1, m: 5 })).toBeNull();
    expect(parseHostMsg({ k: "clues" })).toBeNull();
    expect(parseHostMsg({ k: "phase", ph: "won" })).toBeNull();
    expect(parseHostMsg({ k: "phase", ph: "lobby", name: "A" })).toBeNull();
  });

  it("never throws on non-object input", () => {
    for (const p of [null, undefined, 1, "x", [], [{ k: "beat" }]]) expect(parseHostMsg(p)).toBeNull();
  });
});

describe("Wrong_Notice and Intensity_Notice", () => {
  it("20.8: each new message parses", () => {
    expect(roundTrip(wrongMsg())).toEqual({ k: "wrong" });
    expect(roundTrip(intensityMsg(0))).toEqual({ k: "intensity", i: 0 });
    expect(roundTrip(intensityMsg(20))).toEqual({ k: "intensity", i: 20 });
    expect(roundTrip(rolesMsg(["guide"], undefined, 7))).toEqual({ k: "roles", r: ["guide"], i: 7 });
    const both = rolesMsg(["guide", "seer"], { clues: [real], ln }, 20);
    expect(roundTrip(both)).toEqual(both);
  });

  it("20.11: a bad i, i without the Guide, or an extra field is unreadable", () => {
    for (const i of [0.5, -1, 21, "3", null]) {
      expect(parseHostMsg({ k: "intensity", i })).toBeNull();
      expect(parseHostMsg({ k: "roles", r: ["guide"], i })).toBeNull();
    }
    expect(parseHostMsg({ k: "roles", r: ["medium", "seer"], i: 3 })).toBeNull();
    expect(parseHostMsg({ k: "intensity" })).toBeNull();
  });

  it("20.14: extra fields on the new messages are unreadable", () => {
    expect(parseHostMsg({ k: "wrong", x: 1 })).toBeNull();
    expect(parseHostMsg({ k: "intensity", i: 3, x: 1 })).toBeNull();
    expect(parseHostMsg({ k: "roles", r: ["guide"], i: 3, x: 1 })).toBeNull();
  });
});

describe("isStateRequest", () => {
  it("accepts { k: 'sync' } only", () => {
    expect(isStateRequest({ k: "sync" })).toBe(true);
    expect(isStateRequest({ k: "sync", x: 1 })).toBe(false);
    expect(isStateRequest({ k: "other" })).toBe(false);
    expect(isStateRequest(null)).toBe(false);
    expect(isStateRequest("sync")).toBe(false);
  });
});
