// Smoke test over stdio: starts `node tools/mcp/server.ts` like Kiro does and calls the Tools.

import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const WORKSPACE_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SMOKE_TIMEOUT_MS = 60000;

const EXPECTED_TOOLS = [
  "get_game_settings",
  "ghost_run_balance_report",
  "ghost_run_simulate",
  "set_game_setting",
].sort();

describe("MCP server smoke test", () => {
  let client: Client;

  beforeAll(async () => {
    const transport = new StdioClientTransport({
      command: "node",
      args: ["tools/mcp/server.ts"],
      cwd: WORKSPACE_ROOT,
    });
    client = new Client({ name: "seance-kit-smoke-test", version: "0.0.0" });
    await client.connect(transport);
  }, SMOKE_TIMEOUT_MS);

  afterAll(async () => {
    await client?.close();
  });

  it("runs on Node 25", () => {
    const version = execFileSync("node", ["--version"], { encoding: "utf8" }).trim();
    expect(version.startsWith("v25.")).toBe(true);
  }, SMOKE_TIMEOUT_MS);

  it("lists exactly the four Tools and no phantoms_join_room", async () => {
    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name).sort();
    expect(names).toEqual(EXPECTED_TOOLS);
    expect(names).not.toContain("phantoms_join_room");
  }, SMOKE_TIMEOUT_MS);

  it("returns identical results for two identical ghost_run_simulate calls", async () => {
    const args = {
      ghosts: 2,
      rounds: 20,
      skill: { missRate: 0.1, timingErrorMs: 50 },
      seed: 42,
    };
    const first = await client.callTool({ name: "ghost_run_simulate", arguments: args });
    const second = await client.callTool({ name: "ghost_run_simulate", arguments: args });
    expect(first.isError).not.toBe(true);
    expect(second.isError).not.toBe(true);
    expect(first.content).toEqual(second.content);
    expect(JSON.stringify(first.content)).toContain("escapeRate");
  }, SMOKE_TIMEOUT_MS);

  it("shows no override marker when no override is set", async () => {
    const result = await client.callTool({ name: "get_game_settings", arguments: {} });
    const text = JSON.stringify(result.content);
    expect(text).toContain("JUMP_WINDOW_S");
    expect(text).not.toContain("override");
  }, SMOKE_TIMEOUT_MS);

  it("accepts a call with no arguments for tools whose inputs all have defaults", async () => {
    const result = await client.callTool({ name: "ghost_run_balance_report", arguments: { rounds: 5 } });
    expect(result.isError).not.toBe(true);
    expect(JSON.stringify(result.content)).toContain("casual");
    const bare = await client.callTool({ name: "ghost_run_balance_report", arguments: {} });
    expect(bare.isError).not.toBe(true);
  }, SMOKE_TIMEOUT_MS);
});
