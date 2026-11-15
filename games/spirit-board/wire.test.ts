import { describe, expect, it } from "vitest";
import { ROLES } from "./rules.ts";
import type { ShownClue } from "./rules.ts";
import { cluesMsg, isStateRequest, parseHostMsg, rolesMsg } from "./wire.ts";
import type { HostMsg } from "./wire.ts";

const real: ShownClue = { text: "starts with a vowel", letters: ["A"], fake: false };
const fake: ShownClue = { text: "has two Ls", letters: [], fake: true };

const roundTrip = (m: HostMsg): HostMsg | null => parseHostMsg(JSON.parse(JSON.stringify(m)));

describe("parseHostMsg", () => {
  it("parses each HostMsg kind", () => {
    const msgs: HostMsg[] = [
      { k: "roles", r: ["guide"] },
      { k: "roles", r: [...ROLES], c: [{ t: "a" }, { t: "b", f: 1 }] },
      { k: "watch" },
      { k: "clues", c: [] },
      { k: "clues", c: [{ t: "a" }] },
      { k: "beat" },
      { k: "signal" },
      { k: "phase", ph: "lobby" },
      { k: "phase", ph: "won", name: "ABEL" },
      { k: "phase", ph: "lost", name: "ABEL" },
    ];
    for (const m of msgs) expect(roundTrip(m)).toEqual(m);
  });

  it("marks a Fake_Clue with f: 1 and leaves a Real_Clue without f", () => {
    expect(cluesMsg([real, fake])).toEqual({ k: "clues", c: [{ t: real.text }, { t: fake.text, f: 1 }] });
    expect("f" in (rolesMsg(["seer"], [real]) as { c: object[] }).c[0]!).toBe(false);
    expect(rolesMsg(["guide"])).toEqual({ k: "roles", r: ["guide"] });
    expect(rolesMsg(["seer"], [fake])).toEqual({ k: "roles", r: ["seer"], c: [{ t: fake.text, f: 1 }] });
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
    expect(parseHostMsg({ k: "clues", c: [{ t: "a", f: 2 }] })).toBeNull();
    expect(parseHostMsg({ k: "clues", c: [{ t: "a", f: 0 }] })).toBeNull();
  });

  it("returns null for an extra or missing field", () => {
    expect(parseHostMsg({ k: "beat", x: 1 })).toBeNull();
    expect(parseHostMsg({ k: "watch", x: 1 })).toBeNull();
    expect(parseHostMsg({ k: "clues", c: [{ t: "a", x: 1 }] })).toBeNull();
    expect(parseHostMsg({ k: "clues" })).toBeNull();
    expect(parseHostMsg({ k: "phase", ph: "won" })).toBeNull();
    expect(parseHostMsg({ k: "phase", ph: "lobby", name: "A" })).toBeNull();
  });

  it("never throws on non-object input", () => {
    for (const p of [null, undefined, 1, "x", [], [{ k: "beat" }]]) expect(parseHostMsg(p)).toBeNull();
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
