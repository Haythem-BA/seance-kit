import { describe, expect, it } from "vitest";
import {
  parseCommand,
  signalCommand,
  voteCloseCommand,
  voteOpenCommand,
} from "./commands.ts";
import { MAX_VOTE_ID } from "./events.ts";

describe("parseCommand", () => {
  it("accepts the three shapes and copies ch", () => {
    const ch = ["a", "b"];
    const input = { k: "vote-open", id: 3, ch };
    const r = parseCommand(input);
    expect(r).toEqual({ ok: true, value: { k: "vote-open", id: 3, ch: ["a", "b"] } });
    expect(r.ok && r.value.k === "vote-open" && r.value.ch).not.toBe(ch);
    expect(parseCommand({ k: "signal" })).toEqual({ ok: true, value: signalCommand() });
    expect(parseCommand({ k: "vote-close", id: 0 })).toEqual({ ok: true, value: voteCloseCommand(0) });
  });

  it.each([
    ["an unknown k", { k: "Signal" }],
    ["an extra field", { k: "signal", x: 1 }],
    ["a missing field", { k: "vote-open", id: 1 }],
    ["a negative id", { k: "vote-close", id: -1 }],
    ["a non-whole id", { k: "vote-open", id: 1.5, ch: ["a"] }],
    ["an empty ch", { k: "vote-open", id: 1, ch: [] }],
    ["9 Choices", { k: "vote-open", id: 1, ch: Array(9).fill("a") }],
    ["an empty label", { k: "vote-open", id: 1, ch: ["a", ""] }],
    ["a 41-unit label", { k: "vote-open", id: 1, ch: ["a".repeat(41)] }],
  ])("rejects %s", (_name, payload) => {
    expect(parseCommand(payload).ok).toBe(false);
  });
});

describe("command builders", () => {
  it("copies the choices", () => {
    const ch = ["a"];
    const cmd = voteOpenCommand(1, ch);
    ch.push("b");
    expect(cmd).toEqual({ k: "vote-open", id: 1, ch: ["a"] });
  });

  it.each([
    ["a negative id", () => voteOpenCommand(-1, ["a"])],
    ["a non-whole id", () => voteOpenCommand(1.5, ["a"])],
    ["a too-large id", () => voteCloseCommand(MAX_VOTE_ID + 1)],
    ["0 Choices", () => voteOpenCommand(1, [])],
    ["9 Choices", () => voteOpenCommand(1, Array(9).fill("a"))],
    ["an empty label", () => voteOpenCommand(1, [""])],
    ["a 41-unit label", () => voteOpenCommand(1, ["a".repeat(41)])],
  ])("throws for %s", (_name, build) => {
    expect(build).toThrow(RangeError);
  });
});
