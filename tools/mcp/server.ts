// The MCP_Server entry point. Started by Kiro over stdio (`node tools/mcp/server.ts`).
// It registers the four Tools and wires the real dependencies into tools.ts.
// It writes nothing to stdout except protocol messages, and it logs nothing.

import { readFile } from "node:fs/promises";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { runSimulation } from "./simulate.ts";
import type { SettingsGame, ToolDeps } from "./tools.ts";
import {
  getGameSettings,
  ghostRunBalanceReport,
  ghostRunSimulate,
  setGameSetting,
} from "./tools.ts";

// Setting_Overrides live in memory only. The map starts empty on every server start (Requirement 4.10).
const overrides: Record<string, number> = {};

// Reads the source text of games/<game>/constants.ts. The server never imports that file.
async function readSettingsFile(game: SettingsGame): Promise<string> {
  return readFile(new URL(`../../games/${game}/constants.ts`, import.meta.url), "utf8");
}

const deps: ToolDeps = {
  runSimulation: (params, current) => runSimulation(params, current),
  readSettingsFile,
  overrides,
};

const server = new McpServer({ name: "seance-kit", version: "0.0.0" });

// Every input is z.unknown(), so the SDK never rejects an argument value. tools.ts validates
// each value and returns an error result (isError: true) for a bad one.
server.registerTool(
  "ghost_run_simulate",
  {
    description:
      "Run one Ghost Run Simulation of many Rounds and return escapeRate, avgEndGapM, avgSnags and avgTimeCaughtS as JSON.",
    inputSchema: {
      ghosts: z.unknown().optional().describe("integer 1 to 4: number of ghosts in the team"),
      rounds: z.unknown().optional().describe("integer 1 to 1000, default 200: number of Rounds"),
      skill: z
        .unknown()
        .optional()
        .describe("object { missRate: number 0 to 1, timingErrorMs: number 0 to 450 }"),
      seed: z
        .unknown()
        .optional()
        .describe("integer 0 to 4294967295, default 1: Round r uses seed + r"),
    },
  },
  (args) => ghostRunSimulate(args, deps),
);

server.registerTool(
  "ghost_run_balance_report",
  {
    description:
      "Run 12 Simulations (ghosts 1 to 4 with perfect, good and casual skill) and return a plain-text table.",
    inputSchema: {
      rounds: z.unknown().optional().describe("integer 1 to 1000, default 200: Rounds per row"),
      seed: z.unknown().optional().describe("integer 0 to 4294967295, default 1: base seed"),
    },
  },
  (args) => ghostRunBalanceReport(args, deps),
);

server.registerTool(
  "get_game_settings",
  {
    description:
      "List the numeric settings of games/ghost-run/constants.ts, with overrides and the read-only Spirit Board settings marked.",
    inputSchema: {},
  },
  () => getGameSettings(deps),
);

server.registerTool(
  "set_game_setting",
  {
    description:
      "Change one of the seventeen balance settings in memory for later Simulations. The change lasts until the server restarts.",
    inputSchema: {
      name: z
        .unknown()
        .optional()
        .describe(
          "one of JUMP_WINDOW_S, GHOST_SPACING_S, BASE_SPEED_MPS, SNAG_SLOW_S, SNAG_SPEED_FACTOR, START_GAP_M_1 to START_GAP_M_4, SNAG_GAP_M_1 to SNAG_GAP_M_4, CLEAN_PASS_GAP_M_1 to CLEAN_PASS_GAP_M_4",
        ),
      value: z
        .unknown()
        .optional()
        .describe(
          "number inside that setting's range, e.g. JUMP_WINDOW_S 0.1 to 1, BASE_SPEED_MPS 1 to 30, START_GAP_M_1 1 to 40, SNAG_GAP_M_1 -10 to 0, CLEAN_PASS_GAP_M_1 0 to 5",
        ),
    },
  },
  (args) => setGameSetting(args, deps),
);

await server.connect(new StdioServerTransport());
