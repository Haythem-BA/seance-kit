# Requirements Document

## Introduction

This spec adds two Kiro custom agents and one Kiro Power to the Séance Kit repo. The Look_Checker opens a game page at phone widths and writes a look report. The Reviewer checks one spec task's diff against the task text and the spec requirements. The seance-kit Power, defined by `plugin.json`, bundles the `seance-kit` MCP server config and three steering files, so another project can install the Power with one command. The server path is relative to the repo root, so the server starts only from this repo. The agents and the Power do not change game code under `games/`, `kit/` or `clients/`, and the Power contains no `.ts` files.

## Glossary

- **Look_Checker**: The Kiro custom agent defined in `.kiro/agents/look-checker.json`.
- **Reviewer**: The Kiro custom agent defined in `.kiro/agents/reviewer.json`.
- **Power**: The Kiro Power in the folder `powers/seance-kit/`.
- **Power_Manifest**: The file `powers/seance-kit/plugin.json`. It holds the Power's name, version, description, author and keywords as JSON.
- **Power_MCP_Config**: The file `powers/seance-kit/mcp.json`. It defines the MCP server the Power starts.
- **Report_File**: The file `.kiro/reports/look-<slug>.md` that the Look_Checker writes for one page. The slug is the URL path in lower case, with each run of characters other than `a-z` and `0-9` replaced by one hyphen.
- **Task_Diff**: The output of `git diff HEAD`.
- **Read_Only_Git**: The git commands `git status`, `git diff`, `git show` and `git log`, without any option that writes a file.
- **Playwright_Server**: The MCP server named `playwright` in `.kiro/settings/mcp.json`.
- **Phone_Width**: A viewport width from 320 px to 390 px inclusive.
- **Spec_Task**: One task line in `.kiro/specs/<spec>/tasks.md`, identified by its task id.

## Requirements

### Requirement 1: Look-checker agent

**User Story:** As a developer, I want a look-checker agent that opens a page at phone widths and writes a look report, so that I can check the look of a game without editing code.

#### Acceptance Criteria

1. THE file `.kiro/agents/look-checker.json` SHALL set the `model` field to `claude-haiku-5.5`.
2. THE Look_Checker SHALL have the tools `fs_read`, `grep`, `glob`, `fs_write`, `@playwright/browser_navigate`, `@playwright/browser_resize`, `@playwright/browser_snapshot`, `@playwright/browser_take_screenshot`, `@playwright/browser_console_messages` and `@playwright/browser_close`, and SHALL have no other tool.
3. THE Look_Checker SHALL load the steering file `.kiro/steering/look-and-motion.md` as a resource.
4. WHEN the developer gives a page URL, THE Look_Checker SHALL open that URL at each of the widths 320 px and 390 px.
5. WHEN the Look_Checker finishes a check, THE Look_Checker SHALL write one Report_File that covers layout, theme colours, the flash rule, Phone_Width, and console errors, with each item marked pass or fail.
6. THE file `.kiro/agents/look-checker.json` SHALL set `toolsSettings.fs_write.allowedPaths` to `.kiro/reports/**`, SHALL set a `permissions.rules` entry that allows `fs_write` on `.kiro/reports/**`, and SHALL NOT list `fs_write` in `allowedTools`.
7. THE Look_Checker SHALL have no shell tool.
8. THE Report_File SHALL contain no more than 60 lines.
9. IF the page at the URL does not open, THEN THE Look_Checker SHALL write a Report_File that names the URL and the failure, and SHALL state the failure in chat.

### Requirement 2: Reviewer agent

**User Story:** As a developer, I want a reviewer agent that checks one spec task's diff against the task and the spec, so that I can catch gaps before I mark the task done.

#### Acceptance Criteria

1. THE file `.kiro/agents/reviewer.json` SHALL set the `model` field to `claude-haiku-5.5`.
2. THE Reviewer SHALL have the tools `fs_read`, `grep`, `glob` and `shell`, and SHALL NOT have the tool `fs_write`.
3. THE file `.kiro/agents/reviewer.json` SHALL set `toolsSettings.shell.allowedCommands` to the patterns `git status.*`, `git diff.*`, `git show.*` and `git log.*`, and SHALL NOT list `shell` in `allowedTools`.
4. THE Reviewer prompt SHALL forbid any git option that writes a file, such as `git diff --output=`.
5. WHEN the developer gives a spec name and a Spec_Task id, THE Reviewer SHALL read that Spec_Task and the requirements in `.kiro/specs/<spec name>/requirements.md`.
6. WHEN the Reviewer runs, THE Reviewer SHALL take the Task_Diff.
7. WHEN the Reviewer has the Task_Diff, THE Reviewer SHALL compare the Task_Diff with the Spec_Task text and the requirements, and SHALL list each finding with its file path, its line, and a grade of High, Medium or Low.
8. THE Reviewer SHALL give its findings in chat only, and SHALL NOT create, edit or delete any file.
9. IF the Task_Diff is empty, THEN THE Reviewer SHALL report that the Spec_Task has no change, and SHALL list no finding.
10. IF the spec name or the Spec_Task id does not exist, THEN THE Reviewer SHALL stop and name the missing item.

### Requirement 3: seance-kit Power

(Removed by the user, 2026-11-25: the Power added no value to this project, and its MCP server could not start from the installed copy, because the relative server path resolves from `~/.kiro/powers/installed/`. The `powers/` folder, its README lines and its tests were deleted. The MCP tools stay in `.kiro/settings/mcp.json`.)

**User Story:** As a developer, I want the seance-kit Power to bundle the MCP server config and the three steering files, so that I can install them in another Kiro project with one command.

#### Acceptance Criteria

1. THE Power_Manifest SHALL contain the field `name` with the value `seance-kit`, the field `version`, the field `description` with one non-empty line, the field `author` with a `name` value, and the field `keywords` that includes `party game`, `phone controller` and `new game`.
2. THE Power_MCP_Config SHALL have the `$schema` `https://agent-plugins.org/schemas/1.0.0/mcp.schema.json` (the Kiro IDE loads no MCP server without it) and SHALL define one server named `seance-kit` whose `command` is `node` and whose `args` include the path `tools/mcp/server.ts`, which resolves from the repo root. Kiro MAY rename the server when it installs the Power.
3. THE folder `powers/seance-kit/steering/` SHALL contain copies of `new-game.md`, `controller-protocol.md` and `look-and-motion.md`, and each copy SHALL be byte-identical to its original in `.kiro/steering/`.
4. THE folder `powers/seance-kit/` SHALL contain no file with the extension `.ts`, and SHALL NOT import or copy any file from `games/`, `kit/` or `clients/`.
5. WHEN `kiro-cli powers install ./powers/seance-kit` is run from the workspace root, THE install command SHALL exit with code 0.

### Requirement 4: README section

**User Story:** As a developer, I want a short README section on the agents and the Power, so that I know how to use them and how to install the Power.

#### Acceptance Criteria

1. THE README SHALL contain a section titled "Kiro agents and Power". (Changed by the user, 2026-11-25: the section is titled "Kiro agents" and has no Power line; see Requirement 3.)
2. THE section SHALL contain one line for each of the Look_Checker, the Reviewer and the Power, and each line SHALL state the use of that item in one sentence. (Changed by the user, 2026-11-25: the section is titled "Kiro agents" and has no Power line; see Requirement 3.)
3. THE section SHALL state the install command `kiro-cli powers install ./powers/seance-kit`, run from the workspace root, and SHALL state that the Power's MCP server path resolves from the repo root. (Removed by the user, 2026-11-25: see Requirement 3.)
4. THE section SHALL state that the two agents are project agents in `.kiro/agents/`, and that `kiro-cli agent list` shows them.

### Requirement 5: Config tests

**User Story:** As a developer, I want automated checks on the agent and Power files, so that a broken field or a missing file fails the test run.

#### Acceptance Criteria

1. THE test file `tests/kiro-agents-power.test.ts` SHALL run with `vitest --run`.
2. WHEN the test runs, THE test SHALL parse `.kiro/agents/look-checker.json` and `.kiro/agents/reviewer.json` as JSON and SHALL assert that each has a non-empty `name`, `description`, `model` and `prompt`, and a `tools` array.
3. THE test SHALL assert that the Look_Checker's `tools` includes `fs_write`, that no Look_Checker tool is `shell`, and that `fs_write` is absent from the Look_Checker's `allowedTools`.
4. THE test SHALL assert that the Reviewer's `tools` includes no `fs_write`, and SHALL read `toolsSettings.shell.allowedCommands` and assert that it contains only the four Read_Only_Git patterns, and that `shell` is absent from the Reviewer's `allowedTools`.
5. WHEN the test parses the Power_Manifest, THE test SHALL assert the fields `name`, `version`, `description`, `author.name` and `keywords` as stated in Requirement 3.1. (Removed by the user, 2026-11-25: see Requirement 3.)
6. WHEN the test parses the Power_MCP_Config, THE test SHALL assert the `$schema` and the server `seance-kit` as stated in Requirement 3.2. (Removed by the user, 2026-11-25: see Requirement 3.)
7. THE test SHALL assert the three steering copies as stated in Requirement 3.3. (Removed by the user, 2026-11-25: see Requirement 3.)
8. THE test file SHALL contain example tests only, and SHALL NOT contain property-based tests.

## Findings

- The relative MCP path `tools/mcp/server.ts` is not tested after install from `~/.kiro/powers/installed/seance-kit/`.
- The `@playwright/*` names in the Look_Checker's `allowedTools` are not tested. If they do not match, each browser call asks for approval.
- `grep` and `glob` are not run.
- `toolsSettings` alone, without the `permissions.rules` entry, is not tested for the write limit.
- `kiro-cli powers install ./powers/seance-kit` with a relative path is not tested. Tests use absolute paths.

## Decisions

- **Requirements follow `design.md`.** The tool names, the manifest format, and the write and shell limits come from the verified formats in `design.md`.
- **Write limit by config.** The Look_Checker's write limit is set in `toolsSettings` and `permissions.rules`. The prompt repeats the path.
- **Shell limit by config.** The Reviewer's shell limit is `toolsSettings.shell.allowedCommands`. The `--output` ban is a prompt rule, because `allowedCommands` matches command prefixes only.
- **No write or shell tool in `allowedTools`.** An entry there removes every limit on that tool.
- **Report file name.** One Report_File per page path. A new run for the same page overwrites the old report.
- **Reviewer output.** The Reviewer writes findings in chat, not to a file, so it stays read-only.
- **Reviewer diff.** `git diff HEAD` covers the working tree against the last commit. A task's changes are assumed to be uncommitted.
- **Look_Checker widths.** The two widths in Requirement 1.4 are the ends of the Phone_Width range.
- **Power removed (user, 2026-11-25).** See the note at Requirement 3. The Power decisions below are kept as history.
- **Power copies the steering files.** The Power folder holds copies, so it installs from one folder. Requirement 3.3 and the test keep the copies equal to the originals.
- **Power MCP server path.** The Power_MCP_Config points to `tools/mcp/server.ts`, resolved from the repo root. The server code stays in `tools/mcp/`, and the Power copies none of it.
- **Power manifest.** `plugin.json`, as the design's verified formats show.
- **Install check.** Requirement 3.5 is checked by hand with the CLI. The test does not run the CLI.
- **Trademark rule.** No file in this spec uses a name from `.kiro/trademarks.txt`. The text "spirit board" stays lowercase if it appears.
