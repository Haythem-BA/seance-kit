// Tests for .kiro/hooks/new-game-check.sh (new-game-hook, task 4 Cases A, B and C).
// Each case builds a temporary games/ folder and points the script at it with NEW_GAME_ROOT.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("../.kiro/hooks/new-game-check.sh", import.meta.url));
const requiredFiles = ["game.yaml", "constants.ts", "theme.ts", "screen.ts", "phone.ts"];
const requiredFolders = ["rules", "host", "screen", "phone", "look"];

let root: string | undefined;

afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
  root = undefined;
});

function makeGame(id: string, skip?: string): string {
  root = mkdtempSync(path.join(tmpdir(), "new-game-check-"));
  const gameDir = path.join(root, "games", id);
  mkdirSync(gameDir, { recursive: true });
  for (const file of requiredFiles) {
    if (file !== skip) writeFileSync(path.join(gameDir, file), "");
  }
  for (const folder of requiredFolders) {
    if (folder !== skip) mkdirSync(path.join(gameDir, folder));
  }
  return root;
}

function runPlain(id: string, newGameRoot: string) {
  return spawnSync("bash", [script, id], {
    env: { ...process.env, NEW_GAME_ROOT: newGameRoot },
    encoding: "utf8",
  });
}

describe("new-game-check.sh plain mode", () => {
  it("Case A: all ten entries present gives exit 0 and ten PASS lines", () => {
    const base = makeGame("sample-game");
    const result = runPlain("sample-game", base);

    expect(result.status).toBe(0);
    const lines = result.stdout.trimEnd().split("\n");
    expect(lines).toHaveLength(10);
    for (const line of lines) expect(line.startsWith("PASS ")).toBe(true);
  });

  it("Case B: theme.ts missing gives exit 1 and a FAIL theme.ts line", () => {
    const base = makeGame("sample-game", "theme.ts");
    const result = runPlain("sample-game", base);

    expect(result.status).toBe(1);
    expect(result.stdout.split("\n")).toContain("FAIL theme.ts");
  });

  it("Case C: hook mode checks games/<id>/game.yaml and prints nothing for other paths", () => {
    const base = makeGame("sample-game");
    const runHook = (filePath: string) =>
      spawnSync("bash", [script, "--hook"], {
        env: { ...process.env, NEW_GAME_ROOT: base },
        input: JSON.stringify({ tool_input: { path: filePath } }),
        encoding: "utf8",
      });

    const checked = runHook("games/sample-game/game.yaml");
    expect(checked.status).toBe(0);
    const lines = checked.stdout.trimEnd().split("\n");
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line.startsWith("PASS ") || line.startsWith("FAIL ")).toBe(true);
    }

    const ignored = runHook("clients/picker/games.ts");
    expect(ignored.status).toBe(0);
    expect(ignored.stdout).toBe("");
  });
});
