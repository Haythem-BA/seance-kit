// Source-level check for games/ghost-run/constants.ts (ghost-run-rules, Requirement 1.5).
// It lives in tests/ because games/ may not import node:* (tests/imports.test.ts).

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const source = readFileSync(
  path.join(ROOT, "games/ghost-run/constants.ts"),
  "utf8",
);

describe("games/ghost-run/constants.ts source", () => {
  // Requirement 1.5: constants.ts contains no import statement.
  it("has no line starting with import and no require( call", () => {
    const importLines = source.split("\n").filter((line) => line.startsWith("import"));
    expect(importLines).toEqual([]);
    expect(source.includes("require(")).toBe(false);
  });
});
