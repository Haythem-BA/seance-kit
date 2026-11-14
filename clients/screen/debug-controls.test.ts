import { describe, expect, it } from "vitest";
import {
  addLogEntry,
  closeVote,
  EVENT_LOG_SIZE,
  INITIAL_DEBUG_VOTE_STATE,
  logText,
  openTestVote,
} from "./debug-controls.ts";
import type { EventLogEntry } from "./debug-controls.ts";
import type { PlayerEntry } from "../../kit/sync/screen-link.ts";

function player(id: number, name: string, slot: number, st: PlayerEntry["st"]): PlayerEntry {
  return { id, name, slot, st };
}

describe("openTestVote", () => {
  it("first open gives id 1 with connected names in Slot order", () => {
    const players = [
      player(3, "Cy", 2, "connected"),
      player(1, "Ann", 0, "connected"),
      player(2, "Dee", 1, "dropped"),
    ];
    const r = openTestVote(players, INITIAL_DEBUG_VOTE_STATE);
    expect(r?.cmd).toEqual({ k: "vote-open", id: 1, ch: ["Ann", "Cy"] });
    expect(r?.next).toEqual({ nextId: 2, lastSentId: 1 });
  });

  it("gives null and keeps the state when no Player is connected", () => {
    const s = { nextId: 5, lastSentId: 4 };
    expect(openTestVote([player(2, "Dee", 0, "dropped")], s)).toBeNull();
    expect(openTestVote([], s)).toBeNull();
    expect(s).toEqual({ nextId: 5, lastSentId: 4 });
  });
});

describe("closeVote", () => {
  it("gives null before any open", () => {
    expect(closeVote(INITIAL_DEBUG_VOTE_STATE)).toBeNull();
  });

  it("gives the same id twice", () => {
    const next = openTestVote([player(1, "Ann", 0, "connected")], INITIAL_DEBUG_VOTE_STATE)!.next;
    expect(closeVote(next)).toEqual({ k: "vote-close", id: 1 });
    expect(closeVote(next)).toEqual({ k: "vote-close", id: 1 });
  });
});

describe("event log", () => {
  it("the 11th entry drops the oldest", () => {
    let log: EventLogEntry[] = [];
    for (let i = 1; i <= EVENT_LOG_SIZE + 1; i++) {
      log = addLogEntry(log, { name: `P${i}`, ev: { k: "tap" } });
    }
    expect(log).toHaveLength(EVENT_LOG_SIZE);
    expect(log[0]?.name).toBe("P11");
    expect(log[EVENT_LOG_SIZE - 1]?.name).toBe("P2");
  });

  it("logText for tap, shake and vote", () => {
    expect(logText({ name: "Ann", ev: { k: "tap" } })).toBe("Ann: tap");
    expect(logText({ name: "Ann", ev: { k: "shake" } })).toBe("Ann: shake");
    expect(logText({ name: "Bob", ev: { k: "vote", id: 3, c: 1 } })).toBe("Bob: vote 3 → 1");
  });
});
