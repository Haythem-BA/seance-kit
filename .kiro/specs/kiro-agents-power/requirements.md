# Requirements Document

## Introduction

This spec adds two Kiro custom agents and one Kiro Power to the Séance Kit repo.

The look-checker agent opens a game page at phone widths and writes a short look report. The reviewer agent checks one spec task's diff against the task text and the spec requirements. The seance-kit Power bundles the `seance-kit` MCP server and three steering files, so another project can install them with one command.

The agents and the Power are configuration and docs. They do not change game code under `games/`, `kit/` or `clients/`, and the Power contains no `.ts` files.

## Glossary

- **Look_Checker**: The Kiro custom agent defined in `.kiro/agents/look-checker.json`.
- **Reviewer**: The Kiro custom agent defined in `.kiro/agents/reviewer.json`.
- **Power**: The Kiro Power in the folder `powers/seance-kit/`.
- **Power_Manifest**: The file `powers/seance-kit/POWER.md`. It holds the Power's front matter.
- **Power_MCP_Config**: The file `powers/seance-kit/mcp.json`. It defines the MCP server the Power starts.
- **Report_File**: The file `.kiro/reports/look-<slug>.md` that the Look_Checker writes for one page. The slug is the URL path in lower case, with each run of characters other than `a-z` and `0-9` replaced by one hyphen.
- **Task_Diff**: The output of `git diff HEAD`, limited to the files that the spec task changed.
- **Read_Only_Git**: The git commands `git diff`, `git show`, `git log` and `git status`. No other git command is allowed.
- **Playwright_Server**: The MCP server named `playwright` in `.kiro/settings/mcp.json`.
- **Phone_Width**: A viewport width from 320 px to 390 px inclusive.
- **Spec_Task**: One task line in `.kiro/specs/<spec>/tasks.md`, identified by its task id.

## Requirements

### Requirement 1: Look-checker agent

**User Story:** As a developer, I want a look-checker agent that opens a page at phone widths and writes a look report, so that I can check the look of a game without editing code.

#### Acceptance Criteria

1. THE file `.kiro/agents/look-checker.json` SHALL set the `model` field to `claude-haiku-5.5`.
2. THE Look_Checker SHALL have the read-only tools `read`, `grep` and `glob`, the Playwright_Server tools `browser_navigate`, `browser_resize`, `browser_snapshot`, `browser_take_screenshot`, `browser_console_messages` and `browser_close`, and the write tool `write`, and SHALL have no other tool.
3. THE Look_Checker SHALL load the steering file `.kiro/steering/look-and-motion.md` as a resource.
4. WHEN the developer gives a page URL, THE Look_Checker SHALL open that URL at each of the widths 320 px and 390 px.
5. WHEN the Look_Checker finishes a check, THE Look_Checker SHALL write one Report_File that covers layout, theme colours, the flash rule, Phone_Width, and console errors, with each item marked pass or fail.
6. THE Look_Checker SHALL NOT edit any file other than its Report_File, and SHALL NOT run a shell command.
7. THE Report_File SHALL contain no more than 60 lines.
8. IF the page at the URL does not open, THEN THE Look_Checker SHALL write a Report_File that names the URL and the failure, and SHALL state the failure in chat.

### Requirement 2: Reviewer agent

**User Story:** As a developer, I want a reviewer agent that checks one spec task's diff against the task and the spec, so that I can catch gaps before I mark the task done.

#### Acceptance Criteria

1. THE file `.kiro/agents/reviewer.json` SHALL set the `model` field to `claude-haiku-5.5`.
2. THE Reviewer SHALL have the read-only tools `read`, `grep` and `glob`, and the shell tool limited to Read_Only_Git, and SHALL have no write tool.
3. WHEN the developer gives a spec name and a Spec_Task id, THE Reviewer SHALL read that Spec_Task and the requirements in `.kiro/specs/<spec name>/requirements.md`.
4. WHEN the Reviewer runs, THE Reviewer SHALL take the Task_Diff with `git diff HEAD`.
5. WHEN the Reviewer has the Task_Diff, THE Reviewer SHALL compare the Task_Diff with the Spec_Task text and the requirements, and SHALL list each finding with its file path, its line, and a grade of High, Medium or Low.
6. THE Reviewer SHALL give its findings in chat only, and SHALL NOT create, edit or delete any file.
7. IF the Task_Diff is empty, THEN THE Reviewer SHALL report that the Spec_Task has no change, and SHALL list no finding.
8. IF the spec name or the Spec_Task id does not exist, THEN THE Reviewer SHALL stop and name the missing item.

### Requirement 3: seance-kit Power

**User Story:** As a developer, I want the seance-kit Power to bundle the MCP server and the three steering files, so that I can install them in another Kiro project with one command.

#### Acceptance Criteria

1. THE Power_Manifest SHALL contain front matter with the fields `name` set to `seance-kit`, `description` with one non-empty line, and `keywords` that include `party game`, `phone controller` and `new game`.
2. THE Power_MCP_Config SHALL define one server named `seance-kit` whose `command` is `node` and whose `args` include the path `tools/mcp/server.ts`.
3. THE folder `powers/seance-kit/` SHALL contain copies of the steering files `new-game.md`, `controller-protocol.md` and `look-and-motion.md`, and each copy SHALL be byte-identical to its original in `.kiro/steering/`.
4. THE folder `powers/seance-kit/` SHALL contain no file with the extension `.ts`, and SHALL NOT import or copy any file from `games/`, `kit/` or `clients/`.
5. WHEN `kiro-cli powers install ./powers/seance-kit` is run from the workspace root, THE install command SHALL exit with code 0.

### Requirement 4: README section

**User Story:** As a developer, I want a short README section on the agents and the Power, so that I know how to use them and how to install the Power.

#### Acceptance Criteria

1. THE README SHALL contain a section titled "Kiro agents and Power".
2. THE section SHALL contain one line for each of the Look_Checker, the Reviewer and the Power, and each line SHALL state the use of that item in one sentence.
3. THE section SHALL state the install command `kiro-cli powers install ./powers/seance-kit`.
4. THE section SHALL state that the two agents are project agents in `.kiro/agents/`, and that `kiro-cli agent list` shows them.

### Requirement 5: Config tests

**User Story:** As a developer, I want automated checks on the agent and Power files, so that a broken field or a missing file fails the test run.

#### Acceptance Criteria

1. THE test file `tests/kiro-agents-power.test.ts` SHALL run with `vitest --run`.
2. WHEN the test runs, THE test SHALL parse `.kiro/agents/look-checker.json` and `.kiro/agents/reviewer.json` as JSON and SHALL assert that each has a non-empty `name`, `description`, `model` and `prompt`, and a `tools` array.
3. THE test SHALL assert that the Look_Checker's tool list includes `write` and no shell tool, and that the Reviewer's tool list includes no `write` tool and no shell tool other than the Read_Only_Git commands.
4. WHEN the test parses the Power_Manifest, THE test SHALL assert the fields `name`, `description` and `keywords` as stated in Requirement 3.1.
5. THE test SHALL parse the Power_MCP_Config and SHALL assert the server `seance-kit` as stated in Requirement 3.2.
6. THE test SHALL assert the three steering copies as stated in Requirement 3.3.
7. THE test file SHALL contain example tests only, and SHALL NOT contain property-based tests.

## Findings

- `kiro-cli agent --help` lists the subcommands `list`, `create`, `edit`, `validate`, `migrate`, `upgrade`, `set-default` and `help`.
- `kiro-cli agent create [NAME] [-d DIRECTORY] [-f FROM]` writes to the global agent directory `~/.kiro/agents` when `-d` is not given.
- `kiro-cli agent validate --path <PATH>` validates one config file.
- A probe with `{"name":"probe"}` validates with exit 0. A probe with `{}` fails with "missing field `name`". So `name` is the required field. No other field is confirmed.
- `kiro-cli agent list` shows the project agent directory `.kiro/agents` and the global `~/.kiro/agents`.
- `kiro-cli powers install <NAME_OR_PATH>` installs by catalog name or by local path. The help text gives no further format.
- The help text does not document the agent JSON fields `model`, `tools`, `allowedTools`, `mcpServers`, `prompt` or `resources`. These fields are open items.
- The Power file layout is not confirmed. The design phase must confirm whether `POWER.md` and `mcp.json` are the right names.
- The repo already has `.kiro/steering/look-and-motion.md`, `.kiro/steering/new-game.md` and `.kiro/steering/controller-protocol.md`.
- The repo already has `tools/mcp/server.ts`.
- `.kiro/agents/` and `powers/` do not exist yet.
- The README already has a section "Kiro MCP tools". The new section sits next to it.
- Open items for the design phase: the built-in tool names used in the `tools` field (`read`, `grep`, `glob`, `write`, `shell` are assumed); whether `write` can be limited to `.kiro/reports/` by the config or only by the prompt; whether the Power's relative path `tools/mcp/server.ts` resolves from the workspace root when the Power is installed from `powers/seance-kit`; whether `kiro-cli agent validate` checks more than `name`.

## Decisions

- **Feature spec, requirements first.** The user asked for `requirements.md` only. Design and tasks come in a later step.
- **Agent JSON fields.** The files use `name`, `description`, `model`, `prompt`, `tools` and `resources`, which the tests check. These fields are not confirmed by the CLI help. The design phase must confirm them before the files are written.
- **Tool names.** The `tools` lists use `read`, `grep`, `glob`, `write` and `shell`, with the Playwright tools named in Requirement 1.2. These names are assumed and the design phase confirms them.
- **Shell conflict resolved for the Reviewer.** The user's read-only rule forbids shell tools, but the Reviewer must run `git diff`. The simplest fix is a shell tool limited to Read_Only_Git. The Reviewer has no other shell access and no write tool.
- **Look_Checker write access.** The Look_Checker has the `write` tool, because it must write its Report_File. The prompt limits writes to `.kiro/reports/look-<slug>.md`. If the config cannot scope the write path, the prompt rule is the only limit, and the design phase records that.
- **Report file name.** One Report_File per page path. A new run for the same page overwrites the old report. No timestamp is used, because the agent has no shell to get the time.
- **Reviewer output.** The Reviewer writes findings in chat, not to a file. This keeps it read-only.
- **Reviewer diff.** `git diff HEAD` covers the working tree against the last commit. A task's changes are assumed to be uncommitted. If the task is already committed, the Reviewer reports no change.
- **Look_Checker widths.** The two widths named in Requirement 1.4 are the ends of the Phone_Width range, so one run covers both.
- **Power copies the steering files.** The Power folder holds copies, so the Power installs from one folder. Requirement 3.3 and the test keep the copies equal to the originals. The alternative, a path to `.kiro/steering/`, would break when the Power is installed elsewhere.
- **Power MCP server path.** The Power_MCP_Config points to `tools/mcp/server.ts` with `node`, as the user asked. The server code stays in `tools/mcp/`. The Power copies none of it.
- **Power manifest.** The manifest is `POWER.md` with front matter, the simplest format. The design phase confirms it against the CLI.
- **Test location.** The test file is `tests/kiro-agents-power.test.ts`. It is an example test only, with no property-based tests.
- **Install check.** Requirement 3.5 is checked by hand with the CLI. The test does not run the CLI.
- **Trademark rule.** No file in this spec uses a name from `.kiro/trademarks.txt`. The text "spirit board" stays lowercase if it appears.
