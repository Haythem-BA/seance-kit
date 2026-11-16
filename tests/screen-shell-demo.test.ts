import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("kit demo screen page", () => {
  // Feature: spirit-board-look, Requirement 23.6 (example test)
  it("still appends the shell elements", () => {
    const src = readFileSync(new URL("../clients/screen/main.ts", import.meta.url), "utf8");
    for (const part of ["shell.status", "shell.room", "shell.players"]) expect(src).toContain(part);
  });
});
