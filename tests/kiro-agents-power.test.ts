// Config tests for the Kiro agents and the seance-kit Power (kiro-agents-power spec, task 3.1).
// Reads the files directly. Never calls the kiro-cli.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));
const agentsDir = path.join(root, ".kiro", "agents");
const steeringDir = path.join(root, ".kiro", "steering");
const powerDir = path.join(root, "powers", "seance-kit");
const powerSteeringDir = path.join(powerDir, "steering");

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

describe("seance-kit Power manifest (plugin.json)", () => {
  const manifest = readJson(path.join(powerDir, "plugin.json")) as {
    name?: unknown;
    version?: unknown;
    description?: unknown;
    author?: { name?: unknown };
    keywords?: unknown;
  };

  it("has name seance-kit", () => {
    expect(manifest.name).toBe("seance-kit");
  });

  it("has a non-empty version", () => {
    expectNonEmptyString(manifest.version);
  });

  it("has a one-line non-empty description", () => {
    expectNonEmptyString(manifest.description);
    expect(manifest.description as string).not.toMatch(/[\r\n]/);
  });

  it("has an author with a non-empty name", () => {
    expectNonEmptyString(manifest.author?.name);
  });

  it("lists the keywords party game, phone controller and new game", () => {
    expect(Array.isArray(manifest.keywords)).toBe(true);
    const keywords = manifest.keywords as string[];
    expect(keywords).toContain("party game");
    expect(keywords).toContain("phone controller");
    expect(keywords).toContain("new game");
  });
});

describe("seance-kit Power MCP config (mcp.json)", () => {
  const config = readJson(path.join(powerDir, "mcp.json")) as {
    $schema?: unknown;
    mcpServers?: Record<string, { command?: unknown; args?: unknown }>;
  };

  it("has the agent-plugins MCP $schema (the Kiro IDE needs it)", () => {
    expect(config.$schema).toBe("https://agent-plugins.org/schemas/1.0.0/mcp.schema.json");
  });

  it("defines the seance-kit server with command node and the server path in args", () => {
    const server = config.mcpServers?.["seance-kit"];
    expect(server).toBeDefined();
    expect(server?.command).toBe("node");
    expect(Array.isArray(server?.args)).toBe(true);
    expect(server?.args as string[]).toContain("tools/mcp/server.ts");
  });
});

describe("seance-kit Power steering copies", () => {
  const files = ["new-game.md", "controller-protocol.md", "look-and-motion.md"];

  for (const file of files) {
    it(`${file} is byte-identical to .kiro/steering/${file}`, () => {
      const original = readFileSync(path.join(steeringDir, file));
      const copy = readFileSync(path.join(powerSteeringDir, file));
      expect(copy.equals(original)).toBe(true);
    });
  }
});

describe("seance-kit Power folder", () => {
  it("contains no .ts file", () => {
    expect(existsSync(powerDir)).toBe(true);
    const entries = readdirSync(powerDir, { recursive: true }) as string[];
    expect(entries.filter((entry) => entry.endsWith(".ts"))).toEqual([]);
  });
});
