// Config tests for the Kiro agents (kiro-agents-power spec, task 3.1; the Power was removed 2026-11-25).
// Reads the files directly. Never calls the kiro-cli.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));
const agentsDir = path.join(root, ".kiro", "agents");

type AgentConfig = {
  name?: unknown;
  description?: unknown;
  model?: unknown;
  prompt?: unknown;
  tools?: unknown;
  allowedTools?: unknown;
  toolsSettings?: { shell?: { allowedCommands?: unknown } };
};

function readJson(file: string): unknown {
  return JSON.parse(readFileSync(file, "utf8"));
}

function readAgent(file: string): AgentConfig {
  return readJson(path.join(agentsDir, file)) as AgentConfig;
}

function expectNonEmptyString(value: unknown): void {
  expect(typeof value).toBe("string");
  expect((value as string).trim().length).toBeGreaterThan(0);
}

function toolNames(agent: AgentConfig): string[] {
  expect(Array.isArray(agent.tools)).toBe(true);
  return agent.tools as string[];
}

function allowedToolNames(agent: AgentConfig): string[] {
  return Array.isArray(agent.allowedTools) ? (agent.allowedTools as string[]) : [];
}

const isShellTool = (name: string): boolean => name === "shell" || name.startsWith("shell");

describe("look-checker agent", () => {
  const agent = readAgent("look-checker.json");

  it("has non-empty name, description, model and prompt, and a tools array", () => {
    expect(agent.name).toBe("look-checker");
    expectNonEmptyString(agent.name);
    expectNonEmptyString(agent.description);
    expectNonEmptyString(agent.model);
    expectNonEmptyString(agent.prompt);
    toolNames(agent);
  });

  it("includes fs_write in tools", () => {
    expect(toolNames(agent)).toContain("fs_write");
  });

  it("has no shell tool", () => {
    expect(toolNames(agent).some(isShellTool)).toBe(false);
  });

  it("keeps fs_write and shell out of allowedTools", () => {
    const allowed = allowedToolNames(agent);
    expect(allowed).not.toContain("fs_write");
    expect(allowed.some(isShellTool)).toBe(false);
  });
});

describe("reviewer agent", () => {
  const agent = readAgent("reviewer.json");

  it("has non-empty name, description, model and prompt, and a tools array", () => {
    expect(agent.name).toBe("reviewer");
    expectNonEmptyString(agent.name);
    expectNonEmptyString(agent.description);
    expectNonEmptyString(agent.model);
    expectNonEmptyString(agent.prompt);
    toolNames(agent);
  });

  it("does not include fs_write in tools", () => {
    expect(toolNames(agent)).not.toContain("fs_write");
  });

  it("allows only the four read-only git patterns in shell allowedCommands", () => {
    const commands = agent.toolsSettings?.shell?.allowedCommands;
    expect(Array.isArray(commands)).toBe(true);
    expect([...(commands as string[])].sort()).toEqual(
      ["git diff.*", "git log.*", "git show.*", "git status.*"].sort(),
    );
  });

  it("keeps shell out of allowedTools", () => {
    expect(allowedToolNames(agent).some(isShellTool)).toBe(false);
  });
});
