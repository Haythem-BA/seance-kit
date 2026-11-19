import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// A child process that imports the real games/ghost-run/constants.ts through the
// override hook and prints JUMP_WINDOW_S.
const CONSTANTS_URL = new URL("../../games/ghost-run/constants.ts", import.meta.url).href;
const REGISTER_URL = new URL("./register-overrides.ts", import.meta.url).href;
const SCRIPT = `const m = await import(${JSON.stringify(CONSTANTS_URL)});\nconsole.log(String(m.JUMP_WINDOW_S));`;

function runChild(overrides: string | undefined) {
  const env: NodeJS.ProcessEnv = { ...process.env };
  delete env.SEANCE_OVERRIDES;
  if (overrides !== undefined) env.SEANCE_OVERRIDES = overrides;
  return spawnSync(
    process.execPath,
    [
      "--disable-warning=ExperimentalWarning",
      "--import",
      REGISTER_URL,
      "--input-type=module",
      "-e",
      SCRIPT,
    ],
    { encoding: "utf8", env, timeout: 60_000 },
  );
}

describe("override hook seam", () => {
  it("prints the file value 0.45 when there are no overrides", { timeout: 60_000 }, () => {
    const result = runChild(undefined);
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe("0.45");
  });

  it("prints the override 0.2 for JUMP_WINDOW_S", { timeout: 60_000 }, () => {
    const result = runChild(JSON.stringify({ JUMP_WINDOW_S: 0.2 }));
    expect(result.status).toBe(0);
    expect(result.stdout.trim()).toBe("0.2");
  });

  it("exits non-zero and names NOPE when the name is not in constants.ts", { timeout: 60_000 }, () => {
    const result = runChild(JSON.stringify({ NOPE: 1 }));
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("NOPE");
  });

  it("exits non-zero and names JUMP_WINDOW_S when the value is not a number", { timeout: 60_000 }, () => {
    const result = runChild(JSON.stringify({ JUMP_WINDOW_S: "x" }));
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("JUMP_WINDOW_S");
  });
});
