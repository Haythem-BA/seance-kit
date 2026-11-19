// Host side of a Simulation. It starts sim-worker.ts in a child Node process with the
// override hook loaded, passes the overrides in SEANCE_OVERRIDES, and returns the
// parsed SimResult. The child is killed when the timeout runs out.

import { spawn } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { Skill } from "./jump-plan.ts";
import { SIM_TIMEOUT_MS } from "./limits.ts";

export type SimParams = { ghosts: number; rounds: number; skill: Skill; seed: number };
export type Overrides = Readonly<Record<string, number>>;
export type SimResult = {
  escapeRate: number; // 0 to 1
  avgEndGapM: number;
  avgSnags: number;
  avgTimeCaughtS: number | null; // null when no Round is LOST
};

const WORKER_PATH = fileURLToPath(new URL("./sim-worker.ts", import.meta.url));
const REGISTER_URL = pathToFileURL(fileURLToPath(new URL("./register-overrides.ts", import.meta.url))).href;

function firstLine(text: string): string {
  return text.split("\n").find((line) => line.trim() !== "")?.trim() ?? "";
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The four SimResult fields from the child's stdout, or null when they are not all there. */
function parseResult(text: string): SimResult | null {
  let value: unknown;
  try {
    value = JSON.parse(text.trim());
  } catch {
    return null;
  }
  if (!isObject(value)) return null;
  const { escapeRate, avgEndGapM, avgSnags, avgTimeCaughtS } = value;
  if (typeof escapeRate !== "number" || typeof avgEndGapM !== "number" || typeof avgSnags !== "number") {
    return null;
  }
  if (avgTimeCaughtS !== null && typeof avgTimeCaughtS !== "number") return null;
  return { escapeRate, avgEndGapM, avgSnags, avgTimeCaughtS };
}

/**
 * Runs one Simulation in a child process and resolves with its SimResult. Rejects on a
 * timeout, a non-zero exit, or stdout that is not a SimResult.
 */
export function runSimulation(
  params: SimParams,
  overrides: Overrides,
  options: { timeoutMs?: number } = {},
): Promise<SimResult> {
  const timeoutMs = options.timeoutMs ?? SIM_TIMEOUT_MS;
  return new Promise<SimResult>((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--disable-warning=ExperimentalWarning",
        "--import",
        REGISTER_URL,
        WORKER_PATH,
        JSON.stringify(params),
      ],
      {
        env: { ...process.env, SEANCE_OVERRIDES: JSON.stringify(overrides) },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );

    let stdout = "";
    let stderr = "";
    let timedOut = false;
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code, signal) => {
      clearTimeout(timer);
      if (timedOut) {
        reject(new Error(`Simulation timed out after ${String(timeoutMs)} ms`));
        return;
      }
      if (code !== 0) {
        reject(new Error(`Simulation exited with code ${String(code ?? signal)}: ${firstLine(stderr)}`));
        return;
      }
      const result = parseResult(stdout);
      if (result === null) {
        reject(new Error(`Simulation output was unreadable: ${firstLine(stderr)}`));
        return;
      }
      resolve(result);
    });
  });
}
