import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Checks the Ghost Run game spec, games/ghost-run/game.yaml. This file lives in tests/
// because the import guard allows node:fs only outside games/.

// A small reader for the two-level game.yaml format used by Ghost Run.
// Top-level keys start at column 1. Child lines are indented by two spaces,
// and grandchild lines by four. Comments and blank lines are skipped.
type Node = { [key: string]: string | Node };

function readSpec(text: string): Node {
  const root: Node = {};
  let top: Node | null = null;
  let second: Node | null = null;
  for (const raw of text.split("\n")) {
    if (raw.trim() === "" || raw.trimStart().startsWith("#")) continue;
    const indent = raw.length - raw.trimStart().length;
    const [key, ...rest] = raw.trim().split(":");
    const value = rest.join(":").trim();
    if (indent === 0) {
      top = {};
      second = null;
      if (value === "") {
        root[key] = top;
      } else {
        root[key] = value;
        top = null;
      }
    } else if (indent === 2 && top !== null) {
      if (value === "") {
        second = {};
        top[key] = second;
      } else {
        top[key] = value;
        second = null;
      }
    } else if (indent === 4 && second !== null) {
      second[key] = value;
    }
  }
  return root;
}

const spec = readSpec(
  readFileSync(new URL("../games/ghost-run/game.yaml", import.meta.url), "utf8"),
);

describe("ghost-run game spec", () => {
  // Requirement 1.1: the id is ghost-run.
  it("has id ghost-run", () => {
    expect(spec.id).toBe("ghost-run");
  });

  // Requirement 1.2: players min 1, max 4.
  it("has player bounds min 1 and max 4", () => {
    const players = spec.players as Node;
    expect(players.min).toBe("1");
    expect(players.max).toBe("4");
  });

  // Requirement 1.3: exactly one role, ghost, with the single input flick.
  it("declares one role, ghost, with input flick", () => {
    expect(Object.keys(spec.roles as Node)).toEqual(["ghost"]);
    expect(spec.inputs).toEqual({ ghost: "flick" });
  });

  // Requirement 1.4: the only output is snag for ghost, with exactly
  // the values sound and screen flash.
  it("has one output, snag for ghost, with values sound and screen flash", () => {
    const outputs = spec.outputs as Node;
    expect(Object.keys(outputs)).toEqual(["ghost"]);
    const ghost = outputs.ghost as Node;
    expect(Object.keys(ghost)).toEqual(["snag"]);
    const values = (ghost.snag as string).split(",").map((s) => s.trim());
    expect(values).toEqual(["sound", "screen flash"]);
  });
});
