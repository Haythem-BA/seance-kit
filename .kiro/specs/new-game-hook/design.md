# Design Document: new-game-hook

## Overview

This design follows `requirements.md` in this folder. It adds one manual steering file, one bash check script, one command hook file, one Vitest test file and one README section. The developer types `/new-game <id>` in the Kiro chat. Kiro then follows a fixed checklist that copies the layout of `games/ghost-run/`, registers the new game where Ghost Run is registered, and creates a spec folder with three stubs.

No game code changes. The spec does not add a third game to the repo. The Dry_Run in Requirement 6.8 proves the checklist on the throwaway id `dry-run-test`, then deletes what it made.

The design rests on three facts from kiro.dev:

1. The steering docs (kiro.dev/docs/steering) say manual steering files also appear as slash commands. So `.kiro/steering/new-game.md` gives the `/new-game` command. The docs do not document how an id typed after the command reaches the steering file. That point is an open item (see Open items).
2. Hook files in this repo use the `trigger`, `matcher`, `action` and `timeout` fields (`.kiro/hooks/auto-commit.json`, `.kiro/hooks/trademark-guard.json`). The Check_Hook follows that shape. The repo's `trademark-guard.json` uses `PreToolUse`, so `PostToolUse` is not proven in this repo. The Dry_Run checks it.

## Architecture

```mermaid
flowchart TD
  U["Developer types /new-game my-game"] --> S[".kiro/steering/new-game.md (inclusion: manual)"]
  S --> K["Kiro runs the Checklist"]
  K -->|"writes games/my-game/game.yaml"| H[".kiro/hooks/new-game-check.json (PostToolUse, matcher write, command only)"]
  H -->|"stdin JSON, hook mode (--hook)"| C[".kiro/hooks/new-game-check.sh"]
  K -->|"runs by hand, and after each fix (Req 3.4)"| C
  C -->|"PASS/FAIL lines, exit 0 or 1"| K
  K -->|"Check_Script passes"| R["Registration_Points (search, Req 4.1)"]
  K -->|"Check_Script passes"| SP[".kiro/specs/my-game/ stubs (Req 5.1)"]
  T["tests/new-game-check.test.ts"] -->|"NEW_GAME_ROOT = temp folder"| C
```

The Check_Script is the only code. The steering file is the instruction set. The Check_Hook is a convenience: when a write tool call writes `games/<id>/game.yaml`, it prints the same PASS/FAIL report. The Checklist still works when the hook does not fire, because Kiro runs the script itself (see Decisions, "Command hook, not agent hook").

## Files

| File | Kind | Change |
|---|---|---|
| `.kiro/steering/new-game.md` | steering (new, `inclusion: manual`) | The Checklist. At most 120 lines. |
| `.kiro/hooks/new-game-check.sh` | script (new, executable) | Two modes: plain mode checks the ten Required_Entries for one Game_Id; hook mode (`--hook`) reads tool-call JSON. At most 60 lines. |
| `.kiro/hooks/new-game-check.json` | hook (new) | One command action that runs the script in hook mode. Trigger `PostToolUse`, matcher `write`. |
| `tests/new-game-check.test.ts` | test (new) | Two plain-mode examples and one hook-mode example from Requirement 6.7. |
| `README.md` | docs | Adds the "Build your own game" section (Requirement 7). |

No file under `games/`, `kit/`, `clients/`, `server/` or `tools/` changes. The Auto_Commit_Hook (`.kiro/hooks/auto-commit.json`) is not touched (Requirement 6.6).

## Components and Interfaces

### 1. `.kiro/steering/new-game.md`

Front-matter:

```yaml
---
inclusion: manual
---
```

Kiro loads the file only when the developer sends `/new-game`. No `fileMatchPattern` is set, so the file does not load with ordinary coding work.

Outline and line budget:

| Section | Lines | Content |
|---|---|---|
| Front-matter and title | 5 | Front-matter, H1, one sentence on purpose |
| Input | 8 | Reads the Game_Id, checks the pattern and the 40-character limit (Req 1.2, 1.3) |
| Skip rule | 6 | Game_Folder or Spec_Folder already exists, stop (Req 2.1, 2.2) |
| Checklist | 60 | Steps 1 to 7, table below |
| Registration table | 14 | The Registration_Points and the form each one uses |
| Report | 8 | Created files, changed files, search matches left unchanged (Req 4.3) |
| Guards | 6 | No commit, no edit under `games/ghost-run/`, `games/spirit-board/`, `kit/` (Req 3.3, 4.4) |

Checklist steps (the steps run in this order):

| Step | Action | Requirement | Checked by |
|---|---|---|---|
| 1 | Read the Game_Id. Stop with the rule if it fails the pattern or is over 40 characters. If no id was given, ask for one line. | 1.1 to 1.3 | Kiro |
| 2 | Stop if `games/<id>/` or `.kiro/specs/<id>/` exists. Change no file. | 2.1, 2.2 | Kiro (`test -e`) |
| 3 | Create the ten Required_Entries under `games/<id>/`, copying the structure of `games/ghost-run/`. Write `theme.ts` with at least one colour and one font name not used in the two reference themes. Replace the id and names. | 3.1, 3.2, 3.3 | Kiro, then the Check_Script |
| 4 | Run `bash .kiro/hooks/new-game-check.sh <id>`. Fix each FAIL line and rerun. At most 3 cycles. | 3.4, 3.5 | Check_Script |
| 5 | Search every file for `ghost-run` (exact, case-sensitive) outside `games/ghost-run/` and `clients/ghost-run/`. Register at each Registration_Point. Set the picker status to `coming-soon`. | 4.1, 4.2 | Kiro |
| 6 | Create `.kiro/specs/<id>/` with `requirements.md`, `design.md` and `tasks.md`, each with a title line and a placeholder line. | 5.1 to 5.3 | Kiro |
| 7 | Report: created files, changed files, Registration_Points used, unchanged matches with reasons. Do not commit. | 4.3, 4.4 | Kiro |

Step 5 runs only after step 4 passes. Step 6 runs only after step 4 passes (Req 5.4). If step 5's search finds no Registration_Point, the report says the id is not registered and does not say the Checklist is finished (Req 4.5).

### 2. `.kiro/hooks/new-game-check.sh`

Interface:

- Argument: one Game_Id. Environment variable `NEW_GAME_ROOT` sets the repo root. The default is the repo root, found from the script location as `$(cd "$(dirname "$0")/../.." && pwd)`.
- Output (plain mode): exactly ten lines on stdout, in this order: `game.yaml`, `constants.ts`, `theme.ts`, `screen.ts`, `phone.ts`, `rules/`, `host/`, `screen/`, `phone/`, `look/`. Each line is `PASS <entry>` or `FAIL <entry>`.
- Exit: 0 when all ten pass, 1 when any fails. A missing or invalid argument prints one usage line to stderr, prints no PASS or FAIL line, and exits 1.
- Hook mode: selected when the only argument is `--hook`. The script reads one JSON object from stdin and takes the path from `tool_input.path`, `tool_input.file_path` or `tool_input.targetFile`, the same keys `.kiro/hooks/trademark-guard.sh` reads. If the path is `games/<Game_Id>/game.yaml`, the script runs the ten-entry check and prints the same PASS/FAIL lines as plain mode. For any other path it prints nothing. In hook mode the script always exits 0.

Logic, in pseudo-code:

```text
if $1 == --hook:
    read stdin JSON; path = first non-empty of tool_input.path, tool_input.file_path, tool_input.targetFile
    if path is not games/<id>/game.yaml: exit 0 (print nothing)
    id = <id> from path
    run the ten-entry check below, print PASS/FAIL lines, exit 0

plain mode:
id = $1
if no $1 or id !~ ^[a-z][a-z0-9]*(-[a-z0-9]+)*$:
    stderr "usage: new-game-check.sh <game-id>"; exit 1
root = ${NEW_GAME_ROOT:-repo root}
dir = root/games/id
for f in game.yaml constants.ts theme.ts screen.ts phone.ts:
    [ -f dir/f ] ? PASS f : FAIL f
for d in rules host screen phone look:
    [ -d dir/d ] ? PASS d/ : FAIL d/
exit 1 if any FAIL, else 0
```

Notes:

- The script does not check the 40-character limit. The Checklist does that (Req 1.2). The Check_Script pattern check is only the one in Req 6.3.
- `-f` and `-d` are the regular-file and directory checks in Req 6.1. `-f` follows symlinks, so a symlink to a file passes. The Checklist does not create symlinks, so this is accepted.
- The script uses only bash builtins and `test` in plain mode. It needs no Node and no network. Hook mode reads the path the same way `.kiro/hooks/trademark-guard.sh` does.
- `NEW_GAME_ROOT` is a test seam. Without it the test in section 4 could not point the script at a temp folder.

### 3. `.kiro/hooks/new-game-check.json`

Proposed content:

```json
{
  "version": "v1",
  "hooks": [
    {
      "name": "New game check",
      "trigger": "PostToolUse",
      "matcher": "write",
      "description": "After a write tool call, run the new-game check in hook mode. Prints output only when the path is games/<id>/game.yaml.",
      "action": {
        "type": "command",
        "command": "bash .kiro/hooks/new-game-check.sh --hook"
      },
      "timeout": 60
    }
  ]
}
```

Design points:

- **One command action, no agent action** (Req 6.5). The `action` is `command` and runs the Check_Script in hook mode.
- **Trigger and matcher** (Req 6.4). Trigger `PostToolUse`, matcher `write`. The repo's `trademark-guard.json` uses `PreToolUse`, so the `PostToolUse` form is not proven in this repo. The Dry_Run checks that it fires.
- **Path from stdin.** The Check_Script reads the path from `tool_input.path`, `tool_input.file_path` or `tool_input.targetFile`. Only `games/<Game_Id>/game.yaml` produces output. Other paths print nothing.
- **Exit code.** The Check_Script exits 0 in hook mode, so the hook never blocks the write. The Checklist reads the script output, not the hook's exit code.
- **Timeout** 60 seconds, the default (Requirements' Decisions, "Hook timeout"). The script is quick, so the value does not matter.

### 4. `tests/new-game-check.test.ts`

Three examples, as Requirement 6.7 asks. Examples A and B use a temp folder from `mkdtempSync` and set `NEW_GAME_ROOT` to it.

- Example A: all ten entries exist (ten files and folders created). Run the script with id `sample-game`. Assert exit code 0, ten lines, every line starts with `PASS`.
- Example B: all entries exist except `theme.ts`. Assert exit code 1 and a line `FAIL theme.ts`.
- Example C (hook mode): run the script with `--hook` and JSON on stdin. With path `games/sample-game/game.yaml`, assert exit code 0 and that the output lines are PASS or FAIL lines. With any other path (for example `clients/picker/games.ts`), assert exit code 0 and empty output.

All three examples run through `spawnSync("bash", [script, ...args], { env, input })`, and each cleans up its temp folder in `afterEach`. The test is not PBT (see Testing Strategy).

## Data Models

The feature keeps no runtime data. Two shapes matter:

- **Game_Id**: a string matching `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, at most 40 characters. The folder name, the spec folder name and the picker `id` all use the same string.
- **Check line**: `PASS <entry>` or `FAIL <entry>`, where `<entry>` is a file name or a folder name with a trailing `/`. This is the only output format the Checklist reads.

Registration form (from the files found by search):

| Registration_Point | Current `ghost-run` form | New entry form |
|---|---|---|
| `clients/picker/games.ts` | object with `id`, `name`, `line`, `icon`, `status: "live"`, `href: "/ghost-run/"` | same fields, `status: "coming-soon"`, `href: "/<id>/"` |
| `server/static-files.ts` | `"/ghost-run"` and `"/ghost-run/phone"` in `REDIRECTED_PATHS` | `"/<id>"` and `"/<id>/phone"` |
| `vite.config.ts` | `ghostRun: here("./clients/ghost-run/index.html")` and `ghostRunPhone: here("./clients/ghost-run/phone/index.html")` in the input map | `<id>` and `<id>Phone` keys, with `clients/<id>/...` paths (camel-case key from the id) |
| `clients/screen/ghost-run.ts` | page entry that calls `mountGhostRunScreen` and passes `phonePath: "/ghost-run/phone/"` | copy with `games/<id>/screen.ts` and `phonePath: "/<id>/phone/"` |
| `clients/phone/ghost-run.ts` | page entry that calls `mountGhostRunPhone` and `preparePhonePage` | copy with `games/<id>/phone.ts` |
| `clients/ghost-run/index.html`, `clients/ghost-run/phone/index.html` | the page HTML that the two entries above load | copy into `clients/<id>/` and `clients/<id>/phone/` |

The clients page files are excluded from the search (Req 4.1), so the Checklist copies them by name, not by search. The copies are part of registration because `vite.config.ts` names them.

Matches the search finds that stay unchanged, to list in the report (Req 4.3):

- `server/static-files.test.ts`: a test fixture that builds a fake `ghost-run/` folder. It is a test, not a registration.
- `tests/ghost-run*.test.ts`, `tests/helpers/ghost-run-fakes.ts`: Ghost Run tests.
- `tools/mcp/sim-worker.ts`: Ghost Run simulation tooling.
- `.kiro/steering/*.md`: docs that describe Ghost Run.

The step-5 search is run at build time, not fixed in this design. The list above reflects one search made for this design.

## Correctness Properties

### Property 1: A Game_Id must match the pattern

**Validates: Requirements 1.2, 6.3**

A Game_Id that does not match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, or is longer than 40 characters, stops the Checklist. The Check_Script prints only a usage line and exits with code 1.
### Property 2: An existing game is never touched

**Validates: Requirements 2.1, 2.2**

If the Game_Folder or the Spec_Folder for the Game_Id already exists, the Kiro_Assistant stops before it creates, changes or deletes any file.
### Property 3: The other games and kit stay unchanged

**Validates: Requirements 3.3**

The Checklist creates, changes, renames or deletes nothing under `games/ghost-run/`, `games/spirit-board/` or `kit/`.
### Property 4: The Check_Script checks exactly ten entries

**Validates: Requirements 6.1, 6.2**

The Check_Script prints ten lines, one for each Required_Entry, each starting with `PASS` or `FAIL`. It exits with code 0 only when all ten exist.
### Property 5: A new game starts as coming soon

**Validates: Requirements 4.2**

The new picker entry has the status `coming-soon`. The status of every other entry stays the same.
### Property 6: Nothing is committed

**Validates: Requirements 4.4, 6.6**

The Kiro_Assistant makes no git commit and no push. The file `.kiro/hooks/auto-commit.json` has no change.
### Property 7: Spec stubs are small and exact

**Validates: Requirements 5.1, 5.2, 5.3**

The Spec_Folder has exactly three Spec_Stubs. Each stub has exactly two non-empty lines, a title with the Game_Id and a placeholder.
### Property 8: No stubs after a failed check or into an existing folder

**Validates: Requirements 5.4, 5.5**

If the Game_Folder fails the Check_Script, no Spec_Folder is made. If the Spec_Folder already exists, its files stay unchanged and no stub is made.

## Error Handling

| Case | Behaviour | Source |
|---|---|---|
| Game_Id fails the pattern or is over 40 characters | Kiro stops, replies with the pattern and limit, changes no file. The Check_Script prints usage and exits 1. | Req 1.2, 6.3 |
| No Game_Id after `/new-game` | Kiro asks for one line, runs nothing. | Req 1.3 |
| Game_Folder exists | Kiro stops and reports. No file changes. | Req 2.1 |
| Spec_Folder exists without Game_Folder | Kiro stops and reports. No file changes. | Req 2.2 |
| Check_Script still reports FAIL after 3 cycles | Kiro lists each FAIL line, keeps the Game_Folder, and skips registration and stubs. | Req 3.5 |
| Search finds no Registration_Point | Kiro says the id is not registered and does not call the Checklist finished. | Req 4.5 |
| Spec_Folder already exists after the check passes | Kiro leaves existing files, creates no stub, and shows the error. | Req 5.5 |
| Hook mode gets JSON with no usable path, or a path other than `games/<id>/game.yaml` | Script prints nothing and exits 0. The file stays. | Req 6.4 |
| PostToolUse hook does not fire | The Checklist still runs, because Kiro calls the script itself in step 4. The Dry_Run records "did not fire". | Req 6.8 |

## Testing Strategy

PBT does not apply. The Check_Script is a bash file with two states per entry: present or absent. The steering file is a set of instructions, and the Checklist has no pure function to generate inputs for. The Vitest test (Requirement 6.7) has three examples. A generator would add cost and no new cases.

Checks, in order:

1. **Vitest.** `vitest --run tests/new-game-check.test.ts`. Runs Examples A, B and C from section 4.
2. **Script by hand.** `bash .kiro/hooks/new-game-check.sh bad_id` prints usage to stderr and exits 1. `bash .kiro/hooks/new-game-check.sh my-game` in the repo prints ten lines and exits 1 (the game does not exist yet).
3. **Hook JSON.** Parse `.kiro/hooks/new-game-check.json` with `node -e` or `jq`. Confirm one hook, trigger `PostToolUse`, matcher `write`, action type `command`, no agent action (Req 6.5).
4. **Auto-commit untouched.** `git diff -- .kiro/hooks/auto-commit.json` is empty (Req 6.6).
5. **Trademarks.** Check the new files for each entry in `.kiro/trademarks.txt`, case-insensitive (Req 7.5). The steering file, the script, the hook file, the stubs and the README section must not match.
6. **Spirit Board spelling.** Any mention of the spirit board game in those files uses lowercase `spirit board` (Req 7.6).
7. **Dry_Run** (Req 6.8). Runs once, on a throwaway id, with the steps below.

Dry_Run procedure:

1. Confirm `git status` is clean. The Dry_Run changes files in the workspace, because the hook exists only in the workspace. It must not touch the developer's uncommitted work.
2. Create scratch branch `dry-run-new-game` from HEAD.
3. Send `/new-game dry-run-test`. Record the result of each item in Requirements 3, 4 and 5, and whether the Check_Hook printed output when `games/dry-run-test/game.yaml` was written.
4. Run `git diff --stat` and confirm: no change under `games/ghost-run/`, `games/spirit-board/` or `kit/` (Req 3.3). Record the diff for registration files.
5. Delete `games/dry-run-test/` and `.kiro/specs/dry-run-test/`. Revert the registration edits with `git checkout -- <file>` for each file listed in the report. Remove the untracked `clients/dry-run-test/` folder.
6. Switch back to the original branch and delete `dry-run-new-game` with `git branch -D`. Confirm `git log --all --oneline | grep dry-run-test` is empty (Req 6.8).

Steps 5 and 6 delete files and a branch. The Dry_Run asks the developer to confirm before it runs them.

## Open items

- **Argument passing.** The steering docs say manual steering files also appear as slash commands. The id after `/new-game <id>` is not documented, so it may not reach Kiro. If it does not, the steps in section 1 ask for the id (Req 1.3). The developer can then send the id in the next message.

## Decisions

- **`/new-game` is the file name, not a setting.** Per the steering docs, the manual steering file `new-game.md` is the command `/new-game`. The name is set by the file name, so the file must be named exactly `new-game.md`.
- **Manual steering file for the Checklist.** The steps sit in one file that loads only on request, so ordinary coding work does not carry the checklist.
- **Command hook, not agent hook, for the check.** The check is one shell command. It needs no model call, and the Checklist works without the hook (see Architecture).
- **Script has two modes, the hook passes `--hook`.** Req 6.1 and 6.3 define plain mode as a Game_Id tool. Req 6.4 defines hook mode, which reads the path from the tool-call JSON. The `--hook` flag selects hook mode, so the hook command needs no extraction step.
- **`NEW_GAME_ROOT` override.** It is the only addition beyond the requirements. The Vitest test needs it to run against a temp folder.
- **Hook always exits 0.** Req 6.4 says the file stays in place whatever the script returns. The Checklist reads the script output, so a hook failure is not a signal.
- **Registration by search, with the clients pages copied by name.** The search excludes `clients/ghost-run/` (Req 4.1), so the page copies are a named step. This follows the list of Registration_Points in the requirements' Decisions.
- **Dry_Run in the workspace on a scratch branch.** A temp copy would not load the hook, so the trigger check would be meaningless. The scratch branch keeps the developer's branch clean.
- **No PBT, three Vitest examples.** Req 6.7 asks for two plain-mode cases and one hook-mode case. The inputs are folder states and JSON paths, so a generator adds no coverage.
- **Trademark rule.** Every new file uses "spirit board" and no name from `.kiro/trademarks.txt`.
