# Implementation Plan: new-game-hook

## Overview

The plan has seven top-level tasks. It writes the Checklist steering file, the Check_Script in plain mode and then hook mode, the Check_Hook file, the three Vitest cases, and the README section. Task 6 is a checkpoint. Task 7 is the Dry_Run on the throwaway id `dry-run-test`, followed by cleanup. `requirements.md` and `design.md` are not changed by this plan.

No task creates a game folder under `games/` for a real game. No task commits or pushes. No task changes `.kiro/hooks/auto-commit.json`.

The Dry_Run in task 7 is a set of scripted steps in the workspace. It deletes only the paths it created, and the cleanup step asks the developer to confirm first.

## Tasks

- [x] 1. Write the Checklist steering file
  - Create `.kiro/steering/new-game.md` with the front-matter `inclusion: manual` and no `fileMatchPattern`.
  - Write at most 120 lines, following the outline in design section 1.
  - Write the input step: the Game_Id must match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` and be at most 40 characters. If the id is missing or blank, ask for one line and run nothing. If the id is not exact, stop and reply with the pattern and the limit (Requirements 1.1 to 1.3).
  - Write the skip rule: stop and change no file if `games/<id>/` exists, or if `.kiro/specs/<id>/` exists while `games/<id>/` does not (Requirements 2.1 and 2.2).
  - Write steps 1 to 7 in the order of design section 1. Step 3 copies the layout of `games/ghost-run/`, writes `theme.ts` with at least one colour and one font name not in the two reference themes, and forbids edits under `games/ghost-run/`, `games/spirit-board/` and `kit/` (Requirements 3.1 to 3.3).
  - Step 4 runs `bash .kiro/hooks/new-game-check.sh <id>` and allows at most 3 fix-and-rerun cycles. Steps 5 and 6 run only after step 4 passes (Requirements 3.4, 3.5 and 5.4).
  - Step 5 searches for the exact text `ghost-run` outside `games/ghost-run/` and `clients/ghost-run/`. It registers at each Registration_Point with the form in design section "Data Models", sets the picker status to `coming-soon`, and rules out any other status change (Requirements 4.1 and 4.2). If the search finds no Registration_Point, the step tells the developer the id is not registered and does not report the Checklist as finished (Requirement 4.5).
  - Step 6 creates the three Spec_Stubs. Each has a title line with the id and a placeholder line, and no other file or folder is created (Requirements 5.1 to 5.3). If the Spec_Folder exists, leave its files unchanged and show an error (Requirement 5.5).
  - Step 7 reports each created file, each changed file, the Registration_Points used, and each other `ghost-run` match left unchanged with its reason. It states that nothing was committed (Requirements 4.3 and 4.4).
  - Use the words "spirit board" only in lowercase, and no name from `.kiro/trademarks.txt` (Requirements 7.5 and 7.6).
  - _Requirements: 1.1, 1.2, 1.3, 2.1, 2.2, 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 5.5, 7.5, 7.6_

- [x] 2. Write the Check_Script
  - [x] 2.1 Write plain mode in `.kiro/hooks/new-game-check.sh`
    - Create the file as an executable bash script. Read `.kiro/hooks/trademark-guard.sh` first and keep the style of that file.
    - Take one Game_Id argument. If it is missing or does not match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, print one usage line to stderr, print no PASS or FAIL line, and exit 1.
    - Set the root from `NEW_GAME_ROOT` when it is set. Otherwise find the repo root from the script location with `$(cd "$(dirname "$0")/../.." && pwd)`.
    - Print exactly ten lines in this order: `game.yaml`, `constants.ts`, `theme.ts`, `screen.ts`, `phone.ts`, `rules/`, `host/`, `screen/`, `phone/`, `look/`. Use `test -f` for the file entries and `test -d` for the folder entries. Print `PASS <entry>` or `FAIL <entry>`.
    - Exit 0 when all ten pass, and exit 1 otherwise (Requirements 6.1 and 6.2).
    - Keep the file at most 60 lines. Do not check the 40-character limit here; the Checklist does that.
    - _Requirements: 6.1, 6.2, 6.3_

  - [x] 2.2 Add hook mode to the Check_Script
    - When the only argument is `--hook`, read one JSON object from stdin. Take the path from the first non-empty value of `tool_input.path`, `tool_input.file_path` or `tool_input.targetFile`, using the same parsing as `.kiro/hooks/trademark-guard.sh`.
    - If the path is exactly `games/<Game_Id>/game.yaml`, run the ten-entry check from task 2.1 for that id and print the same PASS and FAIL lines.
    - For any other path, print nothing.
    - In hook mode, exit 0 in every case, including bad JSON and a missing path (Requirement 6.4).
    - Keep the whole file at most 60 lines.
    - _Requirements: 6.4_

- [x] 3. Write the Check_Hook file
  - Create `.kiro/hooks/new-game-check.json` with the content in design section 3: one hook named "New game check", trigger `PostToolUse`, matcher `write`, one command action running `bash .kiro/hooks/new-game-check.sh --hook`, and timeout 60.
  - The file has one action and no agent action (Requirement 6.5).
  - Check that the file parses as JSON. Do not edit `.kiro/hooks/auto-commit.json`.
  - _Requirements: 6.4, 6.5, 6.6_

- [x] 4. Write the Vitest tests in `tests/new-game-check.test.ts`
  - Use `spawnSync("bash", [script, ...args], { env, input })` for every case. Create a temp folder with `mkdtempSync` for each case and set `NEW_GAME_ROOT` to it. Remove the folder in `afterEach`.
  - Case A: create all ten Required_Entries for `sample-game` (ten files and folders). Run plain mode. Assert exit code 0, exactly ten output lines, and that every line starts with `PASS`.
  - Case B: create the same ten entries but leave out `theme.ts`. Run plain mode. Assert exit code 1 and that the output contains the line `FAIL theme.ts`.
  - Case C: run hook mode with `--hook` and JSON on stdin. With path `games/sample-game/game.yaml`, assert exit code 0 and that each output line starts with `PASS` or `FAIL`. With path `clients/picker/games.ts`, assert exit code 0 and empty output.
  - Do not use property-based tests. The inputs are folder states and JSON paths, so the three cases cover the requirement.
  - Run the file with `npx vitest --run tests/new-game-check.test.ts`. Do not use watch mode.
  - _Requirements: 6.7_

- [x] 5. Add the "Build your own game" section to `README.md`
  - Add one heading with the exact text `Build your own game`. The section ends at the next heading of the same or higher level.
  - Add one ordered list of 5 to 8 numbered steps. Nested items do not count toward that limit.
  - Add exactly one fenced code block containing `/new-game my-game <theme>`, where `<theme>` is one line of 1 to 15 words.
  - Add one sentence that says running the Checklist does not change the spirit board game or the Ghost Run game.
  - Write the Spirit Board name only as lowercase `spirit board`, and use no name from `.kiro/trademarks.txt`.
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

- [ ] 6. Checkpoint - Ensure all tests pass, ask the user if questions arise.
  - Run `npx vitest --run tests/new-game-check.test.ts`. All three cases must pass.
  - Run `bash .kiro/hooks/new-game-check.sh bad_id`. It must print one usage line to stderr, print no PASS or FAIL line, and exit 1.
  - Run `bash .kiro/hooks/new-game-check.sh ghost-run` in the repo. It must print ten PASS lines and exit 0.
  - Parse `.kiro/hooks/new-game-check.json` and confirm one hook, trigger `PostToolUse`, matcher `write`, action type `command`, and no agent action.
  - Run `git diff -- .kiro/hooks/auto-commit.json` and confirm it is empty.
  - Run `test ! -e games/dry-run-test` and confirm no throwaway folder exists before the Dry_Run.
  - Check the steering file, the script, the hook file and the README section against each term in `.kiro/trademarks.txt`, case-insensitively, and confirm no match.
  - Check that the steering file is at most 120 lines and the script is at most 60 lines.
  - _Requirements: 6.1, 6.2, 6.3, 6.5, 6.6, 6.7, 7.5, 7.6_

- [ ] 7. Dry_Run on the throwaway id `dry-run-test`
  - [ ] 7.1 Record the starting state and back up the files the Dry_Run may change
    - Run `git status --porcelain` and save the output to a temp file. This is the starting state, because the workspace may already hold uncommitted spec files.
    - Run `git diff --stat` and save the output.
    - Copy each file that already has uncommitted changes and that is a Registration_Point (`clients/picker/games.ts`, `server/static-files.ts`, `vite.config.ts` and any other file the search in step 5 finds) to a backup folder under the system temp directory. Do not use `git checkout` to undo these files later, because that would discard the developer's uncommitted work.
    - Create a scratch branch `dry-run-new-game` from HEAD with `git switch -c dry-run-new-game`. Make no commit on it.
    - _Requirements: 6.8_

  - [ ] 7.2 Run the Checklist on `dry-run-test` and record the results
    - Follow `.kiro/steering/new-game.md` for the id `dry-run-test`, as if the developer had sent `/new-game dry-run-test`.
    - Record a pass or fail result for each item in Requirements 3, 4 and 5.
    - Record whether the Check_Hook printed output when `games/dry-run-test/game.yaml` was written. If it printed nothing, record "did not fire" and confirm that the Checklist still ran step 4 by calling the script directly.
    - Run `git diff --stat` and confirm that `games/ghost-run/`, `games/spirit-board/` and `kit/` have no change (Requirement 3.3).
    - Confirm that no commit was made (Requirement 4.4).
    - Put the results in the final message to the parent agent. Do not write a results file into the repo.
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 4.1, 4.2, 4.3, 4.4, 4.5, 5.1, 5.2, 5.3, 5.4, 5.5, 6.8_

  - [ ] 7.3 Clean up the throwaway files and the scratch branch
    - Ask the developer to confirm before any deletion, with `user_input`. Stop if the answer is no.
    - Delete only the paths the Dry_Run created: `games/dry-run-test/`, `.kiro/specs/dry-run-test/` and `clients/dry-run-test/`, using their exact paths.
    - Restore each registration file that the Dry_Run changed from the backup copy made in task 7.1. For files that had no uncommitted changes at the start, use `git checkout -- <file>`.
    - Switch back to the original branch with `git switch <original branch>`. Delete the scratch branch with `git branch -D dry-run-new-game`. This is the only branch deletion in this plan.
    - Run `git status --porcelain` and compare it with the saved starting state from task 7.1. Confirm they match.
    - Run `git log --all --oneline | grep dry-run-test` and confirm the output is empty.
    - Confirm that `games/dry-run-test/` and `.kiro/specs/dry-run-test/` do not exist.
    - _Requirements: 6.8_

## Notes

- Tasks run in the order of the dependency graph. The graph is in the last section.
- Task 2.2 changes the same file as task 2.1, so the two are in different waves.
- The design lists an open item: the Game_Id after `/new-game` may not reach Kiro. Task 1 covers this, because the steering file asks for the id when it is missing (Requirement 1.3).
- The Check_Hook fires only if the PostToolUse trigger works in this repo. Task 7.2 records the result.
- No task is property-based. The design states why (Testing Strategy).
- Run tests with `npx vitest --run` only. Do not use watch mode.

## Decisions

- **Checkpoint is task 6.** It runs after all files are written and before the Dry_Run.
- **Vitest cases are not optional.** Requirement 6.7 names the three cases, so task 4 is a required task and not marked with `*`.
- **Dry_Run is task 7, with cleanup in 7.3.** The Dry_Run is the proof step in Requirement 6.8. Its steps are scripted in the workspace, and the deletions need developer confirmation (design, Testing Strategy).
- **Backup instead of `git checkout` for dirty files.** The design's cleanup used `git checkout -- <file>` for every registration file. That would discard uncommitted work the developer may have in those files. Task 7.1 backs them up, and task 7.3 restores from the backup.
- **Clean-tree check becomes a snapshot check.** The design asks for a clean `git status`. The workspace may already have uncommitted spec files, so task 7.1 saves the starting state and task 7.3 compares against it.
- **Dependency waves.** Wave 0 holds the steering file and the plain-mode script. Wave 1 holds hook mode, which edits the same script. Wave 2 holds the hook file, tests and README, which touch different files. Wave 3 is the checkpoint, and waves 4 to 6 hold the Dry_Run steps.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1", "2.1"] },
    { "id": 1, "tasks": ["2.2"] },
    { "id": 2, "tasks": ["3", "4", "5"] },
    { "id": 3, "tasks": ["6"] },
    { "id": 4, "tasks": ["7.1"] },
    { "id": 5, "tasks": ["7.2"] },
    { "id": 6, "tasks": ["7.3"] }
  ]
}
```
