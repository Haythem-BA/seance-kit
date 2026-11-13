import { describe, expect, it } from "vitest";
import {
  BAD_NAME_TEXT,
  CHECK_CODE_TEXT,
  NAME_TAKEN_TEXT,
  NO_SUCH_ROOM_TEXT,
  ROOM_FULL_TEXT,
  ROOM_LOCKED_TEXT,
  TOO_MANY_TRIES_TEXT,
  rejectView,
  roomFromSearch,
} from "./join-form.ts";

describe("rejectView", () => {
  // Feature: lobby-sync, Requirement 3.11 (example test)
  it("keeps the room code on bad-name and name-taken", () => {
    expect(rejectView("bad-name")).toEqual({ lines: [BAD_NAME_TEXT], keep: "room" });
    expect(rejectView("name-taken")).toEqual({ lines: [NAME_TAKEN_TEXT], keep: "room" });
  });
  // Feature: lobby-sync, Requirement 3.21 (example test)
  it("keeps the name on no-such-room, room-locked and room-full", () => {
    expect(rejectView("no-such-room")).toEqual({
      lines: [NO_SUCH_ROOM_TEXT, CHECK_CODE_TEXT],
      keep: "name",
    });
    expect(rejectView("room-locked")).toEqual({
      lines: [ROOM_LOCKED_TEXT, CHECK_CODE_TEXT],
      keep: "name",
    });
    expect(rejectView("room-full")).toEqual({
      lines: [ROOM_FULL_TEXT, CHECK_CODE_TEXT],
      keep: "name",
    });
  });
  // Feature: lobby-sync, Requirement 3.18 (example test)
  it("tells the player to wait one minute and keeps both fields", () => {
    expect(rejectView("too-many-tries")).toEqual({
      lines: [TOO_MANY_TRIES_TEXT],
      keep: "both",
    });
    expect(TOO_MANY_TRIES_TEXT).toContain("one minute");
  });
  it("returns null for reasons the form does not show", () => {
    expect(rejectView("bad-token")).toBeNull();
    expect(rejectView("nonsense")).toBeNull();
  });
});

describe("roomFromSearch", () => {
  // Feature: lobby-sync, Requirement 3.1 (example test)
  it("uppercases the room value", () => {
    expect(roomFromSearch("?room=abcd")).toBe("ABCD");
  });
  it("returns an empty string when absent", () => {
    expect(roomFromSearch("")).toBe("");
    expect(roomFromSearch("?x=1")).toBe("");
  });
});
