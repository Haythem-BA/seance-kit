# Design Document: kiro-agents-power

## Overview

This design follows `requirements.md` in this folder. It adds two project agent files in `.kiro/agents/`, one Power folder in `powers/seance-kit/`, one README section and one Vitest file. No game code changes.

Four facts from the probes below shape the design:

1. The agent config accepts the `tools`, `allowedTools`, `toolsSettings`, `permissions.rules`, `resources` and `model` fields. Write and shell limits must go in `toolsSettings` and `permissions.rules`, not in the tool list.
2. Putting a tool in `allowedTools` removes every limit on that tool. That rule is the most important one in this design.
3. Kiro powers use `plugin.json`, not `POWER.md`. The requirements name `POWER.md`, so Requirement 3 needs a correction (see "Corrections to requirements").
4. `kiro-cli powers install` copies the whole Power folder into `~/.kiro/powers/installed/<name>/`. The relative MCP path in `mcp.json` therefore resolves from a different folder after install.

## Verified formats

Each item below comes from a command run on 20 Nov 2026 with kiro-cli 3.5.0. The probe files are in `/tmp/kiro-probe/` and `/tmp/power-probe*` was removed afterwards. No file in the repo changed.

### (a) Agent config

`kiro-cli agent create probe -d /tmp/kiro-probe` wrote `/tmp/kiro-probe/probe.json`. The command then opened vim and waited for input, so it was stopped by timeout. The file was already written. Its content:

```json
{
  "name": "probe",
  "description": "",
  "prompt": null,
  "mcpServers": {},
  "tools": ["*"],
  "toolAliases": {},
  "allowedTools": [],
  "resources": [],
  "toolsSettings": {},
  "includeMcpJson": true,
  "model": null,
  "permissions": {
    "rules": [
      { "capability": "fs_read", "match": ["./**"], "effect": "allow" }
    ]
  },
  "kiroUpgrade": { "revision": 3, "fingerprint": "sha256:…", "source": "sha256:…" }
}
```

`kiro-cli agent validate --path` checks shape only:

| Input | Result |
|---|---|
| The probe file | exit 0 |
| `{"name":"a", "tools":["read","grep","glob","write","shell"], …}` | exit 0 |
| Unknown tool names (`nonsense_tool`) | exit 0 (not checked) |
| Unknown field (`bogusField`) | exit 0 (not checked) |
| `"tools": "read"` (a string, not an array) | exit 1, "expected a sequence" |
| `{}` (no name) | exit 1, "missing field `name`" |

`kiroUpgrade` is written by `create`. Hand-written files without it validate and run, so the design omits it.

Tool names, checked by a headless run (`kiro-cli chat --agent <name> --no-interactive --trust-tools= "<prompt>"`). Each name was given to an agent with one task.

| Name | Result |
|---|---|
| `read` and `fs_read` | Both read a file. |
| `write` (in `tools`) | Writes a file when `allowedTools` lists it. |
| `fs_write` (in `tools`) | Writes a file with the rules below. Used in this design. |
| `shell` | Runs commands. |
| `grep`, `glob` | Named in the example config. Not run. |
| `@playwright/browser_snapshot` | Resolved to the Playwright tool. The call reached the permission check. The browser was not run. |

Write limit, tested with no `allowedTools` entry and `--no-interactive`:

| Config | Write inside `.kiro/reports/` | Write outside |
|---|---|---|
| `permissions.rules` with `fs_write` allow `.kiro/reports/**`, and no `toolsSettings` | Denied | Denied |
| `toolsSettings.fs_write.allowedPaths: [".kiro/reports/**"]` plus the same rule | Allowed | Denied |
| `allowedTools: ["fs_write"]` plus the `toolsSettings` above | Allowed | Allowed (the limit was bypassed) |

The `toolsSettings`-only variant was not tested alone.

Shell limit, tested the same way:

| Config | Result |
|---|---|
| `permissions.rules` with `capability: shell`, match `git status*` | `git status` denied |
| `toolsSettings.shell.allowedCommands: ["git status.*", "git diff.*", "git show.*", "git log.*"]` | `git status` ran. `touch pwned.txt` denied. `git status && touch pwned2.txt` denied. |
| `allowedTools: ["shell"]` with no other limit | `touch pwned.txt` ran. |

Resources and model:

- `"resources": ["file://.kiro/steering/x.md"]` loaded the file. The agent quoted its contents. The path is relative to the workspace root.
- `"model": "claude-haiku-5.5"` returned a reply with exit 0. The run did not show which model answered.
- `kiro-cli agent list` lists the agents in the workspace `.kiro/agents/` folder, and the global `~/.kiro/agents/` folder under "Global".

Prompt: an inline string in `prompt` worked. A `file://` prompt was not tested.

### (b) Power layout

(Removed by the user, 2026-11-25: the Power added no value to this project, and its MCP server could not start from the installed copy, because the relative server path resolves from `~/.kiro/powers/installed/`. The `powers/` folder, its README lines and its tests were deleted. The MCP tools stay in `.kiro/settings/mcp.json`.)

The docs at kiro.dev/docs/powers/create (page updated 8 Oct 2026) describe this layout:

- `plugin.json` is required. Fields in the example: `$schema`, `name` (kebab-case), `version`, `description`, `author` (with `name`), `keywords`. The docs call `version`, `author`, `description`, `keywords` and `name` the minimum.
- `mcp.json` is optional. Its `mcpServers` entries carry `type` (`"stdio"`), `command`, `args` and `env`. Kiro renames each server on install, for example `supabase-local` becomes `power-supabase-supabase-local`.
- `skills/<name>/SKILL.md` is optional.

The docs do not name `POWER.md` or a `steering/` folder. The docs page for install (`kiro.dev/docs/powers/install/`) returned HTTP 404 when fetched.

`~/.kiro/powers/` holds `installed.json` (with `installedPowers`), `installed/` and `registries/`. No installed Power exists there, so there is no example to read.

`kiro-cli powers install <NAME_OR_PATH>` with a local folder:

| Folder content | Result |
|---|---|
| Neither `plugin.json` nor `POWER.md` | exit 1: "is not a power: expected a plugin.json or POWER.md" |
| `plugin.json` (name `probe-pj`) + `steering/s.md` + `mcp.json` | exit 0. Installed as `probe-pj`. The whole folder was copied to `~/.kiro/powers/installed/probe-pj/`, including `steering/` and `mcp.json`. |
| `POWER.md` (front matter `name: probe-md`) + `steering/` + `mcp.json`, folder `power-probe-md` | exit 0. Installed as `power-probe-md`, the folder name. The front matter `name` was not used. |
| `kiro-cli powers uninstall <name>` | exit 0. The probe Powers were removed, and `installed.json` returned to an empty list. |

The install takes an absolute path in these tests. A relative path was not tested.

Both layouts install. The `plugin.json` layout follows the documented format, so this design uses it.

## Architecture

```mermaid
flowchart TD
  D["Developer"] -->|"kiro-cli chat --agent look-checker, or Kiro chat"| LC[".kiro/agents/look-checker.json"]
  D -->|"kiro-cli chat --agent reviewer"| RV[".kiro/agents/reviewer.json"]
  LC -->|"@playwright/* tools"| PW["Playwright MCP (server from .kiro/settings/mcp.json)"]
  PW -->|"open URL, screenshot"| SC["Page on localhost:5173"]
  LC -->|"fs_write, allowedPaths .kiro/reports/**"| RP[".kiro/reports/look-slug.md"]
  RV -->|"shell, allowedCommands git status/diff/show/log"| GIT["git (read only)"]
  RV -->|"fs_read"| SP[".kiro/specs/name/tasks.md and requirements.md"]
  P["kiro-cli powers install ./powers/seance-kit"] -->|"copies folder"| INST["~/.kiro/powers/installed/seance-kit/"]
  INST -->|"mcp.json: node tools/mcp/server.ts"| MCP["seance-kit MCP server (tools/mcp/server.ts)"]
  T["tests/kiro-agents-power.test.ts"] -->|"parses JSON, compares bytes"| LC
  T --> RV
  T --> INST
```

The two agents are project files. They run in the workspace, so the relative paths in them resolve from the repo root. The Power is a copy. Its MCP server is the repo server, started by path (see Decisions).

## Files

| File | Kind | Change |
|---|---|---|
| `.kiro/agents/look-checker.json` | agent config (new) | Look_Checker. Tools, write limit, one resource. |
| `.kiro/agents/reviewer.json` | agent config (new) | Reviewer. Read tools and read-only git. |
| `powers/seance-kit/plugin.json` | Power manifest (new) | Name, version, description, author, keywords. |
| `powers/seance-kit/mcp.json` | Power MCP config (new) | One `seance-kit` server, `node tools/mcp/server.ts`. |
| `powers/seance-kit/steering/new-game.md` | copy (new) | Byte copy of `.kiro/steering/new-game.md`. |
| `powers/seance-kit/steering/controller-protocol.md` | copy (new) | Byte copy of `.kiro/steering/controller-protocol.md`. |
| `powers/seance-kit/steering/look-and-motion.md` | copy (new) | Byte copy of `.kiro/steering/look-and-motion.md`. |
| `README.md` | docs | Adds "Kiro agents and Power" next to "Kiro MCP tools". |
| `tests/kiro-agents-power.test.ts` | test (new) | Example tests only. |

No file under `games/`, `kit/`, `clients/`, `server/` or `tools/` changes. `.kiro/settings/mcp.json` does not change. `.kiro/reports/` is created by the Look_Checker at run time, not by this spec.

## Components and Interfaces

### 1. `.kiro/agents/look-checker.json`

Intended content (shape verified, values to be checked after writing):

```json
{
  "name": "look-checker",
  "description": "Opens a game page at 320 px and 390 px and writes a look report to .kiro/reports/.",
  "prompt": "<one short paragraph: the URL comes from the developer; open it at 320 and 390 px; check layout, theme colours, the flash rule, phone width and console errors; write the report to .kiro/reports/look-<slug>.md with each item marked pass or fail; at most 60 lines; write nothing else; run no shell command.>",
  "model": "claude-haiku-5.5",
  "tools": [
    "fs_read", "grep", "glob", "fs_write",
    "@playwright/browser_navigate", "@playwright/browser_resize",
    "@playwright/browser_snapshot", "@playwright/browser_take_screenshot",
    "@playwright/browser_console_messages", "@playwright/browser_close"
  ],
  "allowedTools": [
    "@playwright/browser_navigate", "@playwright/browser_resize",
    "@playwright/browser_snapshot", "@playwright/browser_take_screenshot",
    "@playwright/browser_console_messages", "@playwright/browser_close"
  ],
  "toolsSettings": {
    "fs_write": { "allowedPaths": [".kiro/reports/**"] }
  },
  "permissions": {
    "rules": [
      { "capability": "fs_write", "match": [".kiro/reports/**"], "effect": "allow" }
    ]
  },
  "resources": ["file://.kiro/steering/look-and-motion.md"],
  "mcpServers": {},
  "includeMcpJson": true
}
```

Points:

- `fs_write` is not in `allowedTools`. If it were, every write would be allowed (see Verified formats). The write limit is `toolsSettings` plus the rule.
- The Playwright tools are listed in `allowedTools` so that a run does not stop for approval at each browser call. The prompt limits navigation to the URL the developer gave. The `allowedTools` form for MCP tools is not tested (see Open items).
- The Report_File layout follows Requirement 1.5 and 1.7. The prompt gives the five check names, and each has a pass or fail mark.
- The report slug is the URL path lowercased, with each run of characters outside `a-z0-9` replaced by one hyphen. The prompt states that rule. An overwrite of the same slug replaces the old report.

### 2. `.kiro/agents/reviewer.json`

Intended content:

```json
{
  "name": "reviewer",
  "description": "Checks one spec task's diff against the task text and the spec requirements. Read only. Findings in chat.",
  "prompt": "<one short paragraph: the developer gives a spec name and a task id; read the task in tasks.md and requirements.md; run git diff HEAD; list each finding with file, line and grade High, Medium or Low; write no file; report an empty diff as no change.>",
  "model": "claude-haiku-5.5",
  "tools": ["fs_read", "grep", "glob", "shell"],
  "allowedTools": [],
  "toolsSettings": {
    "shell": {
      "allowedCommands": ["git status.*", "git diff.*", "git show.*", "git log.*"]
    }
  },
  "resources": [],
  "mcpServers": {},
  "includeMcpJson": false
}
```

Points:

- The Reviewer has no `fs_write` in `tools`, so no write is possible.
- `shell` is in `tools` but not in `allowedTools`. Only the four commands in `allowedCommands` run without approval. Everything else is denied in non-interactive mode and asks in interactive mode.
- `git diff.*` also matches `git diff --output=<file>`, which writes a file. See Decisions.
- `includeMcpJson` is false, because the Reviewer needs no MCP tool. The effect of this flag on tool visibility is not tested.

### 3. `powers/seance-kit/`

(Removed by the user, 2026-11-25: see Requirement 3.)

`plugin.json`:

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json",
  "name": "seance-kit",
  "version": "1.0.0",
  "description": "Party game kit: a phone controller, a shared screen, and the MCP tools for Ghost Run and Spirit Board.",
  "author": { "name": "Seance Kit" },
  "keywords": ["party game", "phone controller", "new game"],
  "license": "AGPL-3.0"
}
```

`mcp.json` (the `$schema` line is needed: without it the Kiro IDE says "unsupported or missing $schema" and loads no server; found 2026-11-25):

```json
{
  "$schema": "https://agent-plugins.org/schemas/1.0.0/mcp.schema.json",
  "mcpServers": {
    "seance-kit": {
      "type": "stdio",
      "command": "node",
      "args": ["tools/mcp/server.ts"]
    }
  }
}
```

`steering/` holds three byte copies of the repo's steering files. The install copies the folder as it is (verified). Requirement 3.3 keeps the copies equal to the originals, and the test checks that.

Requirement 3.4 holds: the Power folder has no `.ts` file. The MCP server stays in `tools/mcp/`.

### 4. README section

A section titled "Kiro agents and Power", placed after "Kiro MCP tools". It holds:

- one sentence each for the Look_Checker, the Reviewer and the Power,
- the install command `kiro-cli powers install ./powers/seance-kit`, run from the workspace root,
- a note that the two agents are project agents in `.kiro/agents/`, and that `kiro-cli agent list` shows them.

The section states that the Power's MCP server starts from the repo root (see Decisions). (Changed by the user, 2026-11-25: the section is titled "Kiro agents" and has no Power line or install command.)

### 5. `tests/kiro-agents-power.test.ts`

Example tests only. They read files with `readFileSync` and parse JSON with `JSON.parse`. They make no CLI call.

- Look_Checker: `name`, `description`, `model`, `prompt` non-empty; `tools` is an array; `tools` includes `fs_write`; no tool name starts with `shell`; `toolsSettings.fs_write.allowedPaths` is `[".kiro/reports/**"]`; `allowedTools` does not include `fs_write` or `shell`.
- Reviewer: the same field checks; `tools` includes no `fs_write`; `tools` includes `shell`, and `toolsSettings.shell.allowedCommands` has only entries starting with `git status`, `git diff`, `git show` or `git log`; `allowedTools` does not include `shell`.
- Power manifest: `plugin.json` has `name` `seance-kit`, a non-empty `description`, and `keywords` with the three phrases.
- Power MCP config: `mcpServers["seance-kit"].command` is `node` and `args` includes `tools/mcp/server.ts`.
- Steering copies: each file in `powers/seance-kit/steering/` equals its original byte for byte.
- Power folder: no `.ts` file under `powers/seance-kit/`.

## Data Models

No runtime data. Two shapes matter:

- **Report_File**: `.kiro/reports/look-<slug>.md`, at most 60 lines. Five check items: layout, theme colours, flash rule, phone width, console errors. Each has a pass or fail mark and a short note.
- **Task_Diff**: the output of `git diff HEAD`. Empty output means no change.

## Correctness Properties

### Property 1: The Look_Checker can write only reports

**Validates: Requirements 1.2, 1.6, 1.7**

The Look_Checker has no shell tool. Its `fs_write` is limited to `.kiro/reports/**` and is not in `allowedTools`.
### Property 2: Both agents use the small model

**Validates: Requirements 1.1, 2.1**

The `model` field of the Look_Checker and of the Reviewer is `claude-haiku-5.5`.
### Property 3: The Reviewer changes no file

**Validates: Requirements 2.2, 2.3, 2.8**

The Reviewer has no `fs_write` tool. It gives its findings in chat only. It creates, edits and deletes nothing.
### Property 4: The Reviewer runs only read-only git

**Validates: Requirements 2.3, 2.4**

The Reviewer's shell allows only `git status`, `git diff`, `git show` and `git log`. Its prompt forbids any git option that writes a file.
### Property 5: A report is short

**Validates: Requirements 1.8**

A Report_File has no more than 60 lines.
### Property 6: An empty or wrong request gives no findings

**Validates: Requirements 2.9, 2.10**

An empty Task_Diff gives a "no change" report with no finding. A spec name or Spec_Task id that does not exist stops the Reviewer, and it names the missing item.
### Property 7: Power steering copies are identical

(Removed by the user, 2026-11-25: see Requirement 3.)

**Validates: Requirements 3.3**

Each steering file in `powers/seance-kit/steering/` is byte-identical to its original in `.kiro/steering/`.
### Property 8: The Power holds no game code

(Removed by the user, 2026-11-25: see Requirement 3.)

**Validates: Requirements 3.4**

The folder `powers/seance-kit/` has no `.ts` file and copies nothing from `games/`, `kit/` or `clients/`.

## Error Handling

| Case | Behaviour | Source |
|---|---|---|
| Page does not open | Look_Checker writes a report that names the URL and the failure, and states the failure in chat. | Req 1.8 |
| Look_Checker tries to write outside `.kiro/reports/` | Denied by the write rule. In non-interactive mode the call fails with "tool permission approval is not supported". | Req 1.6 |
| Look_Checker tries a shell command | No shell tool in the agent. Nothing runs. | Req 1.6 |
| Reviewer runs a git command other than the four | Denied by `allowedCommands` (not approved). | Req 2.2 |
| Reviewer's Task_Diff is empty | Reports no change, lists no finding. | Req 2.7 |
| Spec name or task id missing | Reviewer stops and names the missing item. | Req 2.8 |
| `kiro-cli powers install` gets a folder with neither `plugin.json` nor `POWER.md` | Exit 1 with "is not a power". The folder is not installed. | Verified formats |
| Power installed, MCP path does not resolve | Server does not start. The Power still installs. The README tells the developer to run from the repo root. | Open items |
| Browser tools need approval in non-interactive mode | Calls are denied and the run reports it. Use interactive mode. | Verified formats |

## Testing Strategy

PBT does not apply. The inputs are fixed config files and fixed Power files, so one example per rule covers each case.

Checks, in order:

1. **Validate both agent files.** `kiro-cli agent validate --path .kiro/agents/look-checker.json` and the same for `reviewer.json`. Both exit 0. This checks shape only, so step 2 matters too.
2. **Vitest.** `vitest --run tests/kiro-agents-power.test.ts`.
3. **List.** `kiro-cli agent list` from the repo root shows `look-checker` and `reviewer` under Workspace (Req 4.4).
4. **Write limit, headless.** From a temp folder with the Look_Checker config, ask for a write to `.kiro/reports/ok.md` (allowed) and to `forbidden.txt` (denied). Repeat the same check on the real config.
5. **Shell limit, headless.** From a temp folder with the Reviewer config, ask for `git status` (runs) and `touch pwned.txt` (denied). Also ask for `git status && touch pwned2.txt` (denied).
6. **Reviewer on a real diff.** Change one line in a scratch file, commit nothing, run the Reviewer on a spec task. Check that it names the file and line. Revert the scratch change with `git checkout -- <file>`.
7. **Power install.** `kiro-cli powers install ./powers/seance-kit` from the repo root exits 0 (Req 3.5). Then `kiro-cli powers uninstall seance-kit`. The install writes to `~/.kiro/powers/`, so the Power is removed after the check.
8. **Trademarks.** The new files do not contain any name in `.kiro/trademarks.txt` (case-insensitive). The Power keyword list does not include one.
9. **Spirit Board spelling.** Any mention of the spirit board game in the new files uses lowercase `spirit board`.

Steps 4 and 5 cost model calls and need the Builder ID login. Step 7 changes user state, so it runs last and is undone in the same step.

## Open items

- **Relative MCP path.** `tools/mcp/server.ts` resolves from the process working directory. The docs do not say what that directory is for an installed Power. Not tested. If it fails, the server needs an absolute path or a different launch.
- **Playwright names in `allowedTools`.** Listing `@playwright/*` names in `allowedTools` is not tested. If it does not match, each browser call asks for approval in interactive mode.
- **`toolsSettings` alone.** The write limit was tested with both `toolsSettings` and the rule. Whether `toolsSettings` alone is enough is not known. Both stay in the file.
- **`grep` and `glob`.** Named in the example config. Not run.
- **`includeMcpJson: false`.** Its effect on the Reviewer's visible tools is not tested.
- **Model.** The `claude-haiku-5.5` run replied. It did not show the model in use.
- **Power steering.** The install copies `steering/`. The docs do not list steering as a Power part. Whether Kiro loads those files from an installed Power is not tested.
- **Relative install path.** `kiro-cli powers install ./powers/seance-kit` was not run. Tests used absolute paths.

## Corrections to requirements

These items conflict with the verified formats. The next step syncs `requirements.md`. `requirements.md` is not changed in this step.

1. **Req 3.1 and the Power_Manifest glossary entry.** The manifest is `plugin.json`, not `POWER.md` with front matter. Required fields in the docs are `name`, `version`, `description`, `author` (with `name`) and `keywords`. Req 3.1 should name these JSON fields.
2. **Req 5.4.** The test parses `plugin.json` as JSON. It cannot parse front matter.
3. **Req 3.2 and the portability claim in the Introduction.** The `args` value `tools/mcp/server.ts` is relative. An installed Power lives in `~/.kiro/powers/installed/seance-kit/`, so the path does not point at the repo from another project. The Introduction says another project can install the Power with one command. That holds for the install step only, not for the server. Req 3.2 should say the server starts from the repo root.
4. **Req 3.2, server name.** Kiro renames servers on install (docs: `supabase-local` becomes `power-supabase-supabase-local`). The name `seance-kit` holds in the source file only. Req 3.2 should say so.
5. **Req 1.2 and 2.2, tool names.** The verified names are `fs_read`, `fs_write` and `shell`. The short names `read` and `write` work as aliases. Playwright tools are `@playwright/browser_navigate` and the other names with the same prefix. The bare `browser_*` names in Req 1.2 do not resolve. The Look_Checker and Reviewer lists should use the names in the design.
6. **Req 1.6, write limit.** The requirements' Decisions say the write limit is only in the prompt. It can be enforced by config: `toolsSettings.fs_write.allowedPaths` plus a `fs_write` rule, with `fs_write` kept out of `allowedTools`.
7. **Req 2.2, shell limit.** The requirement assumes the shell tool can be limited by tool name. The verified mechanism is `toolsSettings.shell.allowedCommands`, a list of patterns. A `permissions.rules` entry with `capability: shell` did not allow `git status` in the test.
8. **Req 5.3, Reviewer test.** A check on the tool list cannot show that the shell is limited to read-only git. The test must read `toolsSettings.shell.allowedCommands`.
9. **Req 2.2 and Glossary, Read_Only_Git.** `git diff` accepts `--output=<file>`, which writes a file. Req 2.2 does not forbid it. See Decisions.
10. **Requirements' Findings.** The open items "write limit" and "tool names" are answered above. The open question "whether POWER.md is the right name" is answered: the manifest is `plugin.json`. `mcp.json` is confirmed.

## Decisions

- **`plugin.json` as the manifest.** The docs use it, and the CLI installs it with the steering folder copied. `POWER.md` also installs, but the docs do not describe it.
- **Canonical tool names.** `fs_read`, `fs_write`, `shell` in `tools`, and the same names as keys in `toolsSettings`.
- **Playwright names in `@playwright/<tool>` form.** That is the form the CLI resolved.
- **Write limit by config, not prompt.** `toolsSettings.fs_write.allowedPaths` and a rule. The prompt repeats the path but does not carry the limit.
- **No write or shell tool in `allowedTools`.** Verified: an entry there removes every limit on that tool.
- **Reviewer shell by `allowedCommands`.** Four read-only git commands, matched with the verified `git <cmd>.*` pattern. The `--output` option of `git diff` is accepted as a risk: a Reviewer run would need the developer to type it, and the agent's prompt forbids it. The prompt says "never use an option that writes a file".
- **Look_Checker Playwright calls in `allowedTools`.** So a run does not stop at each browser call. The prompt keeps navigation to the URL the developer gave. The alternative, approval per call, costs six or more prompts per check.
- **Relative MCP path kept.** The requirement asks for `tools/mcp/server.ts`. The README tells the developer to run the Power from the repo root. The absolute-path option is not portable, and a copy of the server would break Req 3.4.
- **Power author name "Seance Kit".** Requirements do not name an author. The field is required by the docs.
- **Power license AGPL-3.0.** The workspace tech rule sets the license. The field is optional in the docs.
- **No `kiroUpgrade` block.** The CLI writes it, but validation and runs pass without it.
- **`includeMcpJson` true for the Look_Checker, false for the Reviewer.** The Look_Checker needs the Playwright server from `.kiro/settings/mcp.json`. The Reviewer needs no MCP tool.
- **Model `claude-haiku-5.5` in both agents.** As Req 1.1 and 2.1 say.
- **No hooks, no skills folder in the Power.** The Power's content is the MCP server and the steering copies. Skills are not needed.
- **Trademark rule.** No file in this spec uses a name from `.kiro/trademarks.txt`. The text "spirit board" stays lowercase if it appears.
