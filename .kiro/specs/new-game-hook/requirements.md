# Requirements Document

## Introduction

This spec adds a way for a developer to create a third game with the Séance Kit. The developer sends `/new-game <id>` in the Kiro chat, and Kiro follows a fixed checklist. The checklist copies the layout of `games/ghost-run`, registers the new game where Ghost Run is registered, creates a spec folder, and reports the files it changed.

Two parts make this work:

1. A manual steering file, `.kiro/steering/new-game.md`, holds the checklist. Kiro reads it only when the developer invokes it.
2. A command hook runs a check script, `.kiro/hooks/new-game-check.sh`. The script reports which required files and folders exist for a game.

The spec does not depend on an agent action that runs on file creation. The only automatic part is the command hook.

This spec does not add a third game to the repository. A dry run proves the checklist on a throwaway id, and the throwaway files are deleted afterwards.

Game behaviour does not change. Spirit Board and Ghost Run keep their current rules, screens and phone views.

## Glossary

- **Kiro_Assistant**: The Kiro agent that reads the checklist and makes the file changes for a new game.
- **Game_Id**: The new game's id. It is kebab-case, for example `my-game`. It matches the pattern `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`. It is also the name of the game folder.
- **Game_Folder**: The folder `games/<Game_Id>/`.
- **Reference_Game**: The folder `games/ghost-run/`. It is the smallest real game in the repo and the template for the Game_Folder.
- **Required_Entry**: One file or folder that every Game_Folder SHALL contain. The Required_Entries are `game.yaml`, `constants.ts`, `theme.ts`, `screen.ts`, `phone.ts`, and the folders `rules/`, `host/`, `screen/`, `phone/` and `look/`.
- **Checklist**: The numbered steps in the Steering_File that Kiro follows for one Game_Id.
- **Steering_File**: The file `.kiro/steering/new-game.md`. Its front matter sets `inclusion: manual`, so Kiro loads it only when the developer names it in chat.
- **Check_Script**: The bash script `.kiro/hooks/new-game-check.sh`. It has two modes. Plain mode takes a Game_Id argument and exits 0 or 1. Hook mode is used by the Check_Hook. It reads one JSON object from standard input and never blocks.
- **Check_Hook**: The command hook file `.kiro/hooks/new-game-check.json`. It is a command hook with trigger `PostToolUse` and matcher `write`. After a write tool call it runs the Check_Script in hook mode.
- **Registration_Point**: A file outside `games/ghost-run/` and `clients/ghost-run/` that names `ghost-run`. The Checklist finds these by searching the repo.
- **Spec_Folder**: The folder `.kiro/specs/<Game_Id>/`.
- **Spec_Stub**: A file `requirements.md`, `design.md` or `tasks.md` inside the Spec_Folder that holds only a title and a placeholder line.
- **Auto_Commit_Hook**: The existing file `.kiro/hooks/auto-commit.json`.
- **Dry_Run**: One full run of the Checklist on a throwaway Game_Id in a temporary copy of the repo or a scratch branch, followed by deletion of that copy or branch.
- **Readme_Section**: The section titled "Build your own game" in `README.md`.

## Requirements

### Requirement 1: Invocation and Game_Id check

**User Story:** As a developer, I want to start a new game by typing `/new-game <id>` in the chat, so that Kiro starts the Checklist for the id I chose.

#### Acceptance Criteria

1. WHEN the developer sends `/new-game <id>` in the Kiro chat, THE Kiro_Assistant SHALL load the Steering_File and SHALL run the Checklist for that Game_Id, beginning with the first Required_Entry.
2. IF, after removing leading and trailing whitespace, the text after `/new-game` is not exactly one Game_Id, or the Game_Id does not match the pattern `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, or the Game_Id is longer than 40 characters, THEN THE Kiro_Assistant SHALL stop, SHALL reply with the allowed pattern and the 40-character limit, and SHALL change no file.
3. IF the developer sends `/new-game` with no Game_Id, or with only whitespace after it, THEN THE Kiro_Assistant SHALL ask for the Game_Id in one line, SHALL not run the Checklist until a Game_Id is given, and SHALL change no file.

### Requirement 2: Skip rule for an existing game

**User Story:** As a developer, I want Kiro to leave an existing game alone, so that a second run never overwrites work.

#### Acceptance Criteria

1. IF the Game_Folder for the Game_Id exists (the path is present on disk, whether or not it contains files), THEN THE Kiro_Assistant SHALL stop before creating, changing, or deleting any file, SHALL report to the developer that the Game_Folder for that Game_Id already exists, and SHALL leave every file in the repository unchanged.
2. IF the Spec_Folder for the Game_Id exists and the Game_Folder for that Game_Id does not exist, THEN THE Kiro_Assistant SHALL stop before creating, changing, or deleting any file, SHALL report to the developer that the Spec_Folder for that Game_Id already exists, and SHALL leave every file in the repository unchanged.

### Requirement 3: Game_Folder layout

**User Story:** As a developer, I want the new game to start from the layout of Ghost Run, so that the new game follows the same structure as the existing game.

#### Acceptance Criteria

1. WHEN the Checklist runs for a Game_Id that passes Requirement 1 and Requirement 2, THE Kiro_Assistant SHALL create the folder `games/<Game_Id>/` containing every Required_Entry: the files `game.yaml`, `constants.ts`, `theme.ts`, `screen.ts` and `phone.ts`, and the folders `rules/`, `host/`, `screen/`, `phone/` and `look/`.
2. WHEN the Kiro_Assistant creates `theme.ts` in the Game_Folder, THE Kiro_Assistant SHALL write at least one colour value and at least one font name that do not appear in `theme.ts` of `games/ghost-run/` or in `theme.ts` of `games/spirit-board/`, comparing values as case-insensitive text, and THE Dry_Run SHALL report zero matches between the colour values and font names in the new `theme.ts` and those two files.
3. THE Kiro_Assistant SHALL NOT create, modify, rename or delete any file under `games/ghost-run/`, `games/spirit-board/` or `kit/` while creating the Game_Folder, and THE Dry_Run SHALL report an empty diff for those three paths.
4. WHEN the Game_Folder has been created, THE Kiro_Assistant SHALL run the Check_Script for the Game_Id, fix each FAIL line, and rerun the Check_Script, repeating until the Check_Script reports zero FAIL lines, with at most 3 fix-and-rerun cycles.
5. IF the Check_Script still reports one or more FAIL lines after 3 fix-and-rerun cycles, THEN THE Kiro_Assistant SHALL stop, list each remaining FAIL line in its report, leave the Game_Folder in place, and SHALL NOT start Requirement 4.

### Requirement 4: Registration and change list

**User Story:** As a developer, I want the new game to appear in the picker and the server like Ghost Run does, so that players can find it.

#### Acceptance Criteria

1. WHEN the Game_Folder passes the Check_Script, THE Kiro_Assistant SHALL search every file in the repo for the exact, case-sensitive text `ghost-run` outside `games/ghost-run/` and `clients/ghost-run/`, and SHALL register the Game_Id at each match that is a Registration_Point, using the same form that the existing `ghost-run` entry uses in that file.
2. WHEN the Kiro_Assistant adds the Game_Id to `clients/picker/games.ts`, THE Kiro_Assistant SHALL set the status field of the new entry to `coming-soon` and SHALL NOT change the status field of any other entry.
3. WHEN the Checklist finishes, THE Kiro_Assistant SHALL list every file it created or changed with its path, SHALL list every Registration_Point it used, and SHALL list each other match of the search text that it left unchanged, with the reason it was left unchanged.
4. THE Kiro_Assistant SHALL NOT create a git commit or push, and SHALL leave every file that the Checklist created or changed uncommitted.
5. IF the search in criterion 1 finds no Registration_Point, THEN THE Kiro_Assistant SHALL NOT report the Checklist as finished and SHALL tell the developer that the Game_Id is not registered in any file.

### Requirement 5: Spec_Folder stubs

**User Story:** As a developer, I want a spec folder ready for the new game, so that I can write its requirements, design and tasks with the spec workflow.

#### Acceptance Criteria

1. WHEN the Game_Folder passes the Check_Script, THE Kiro_Assistant SHALL create the Spec_Folder containing exactly three Spec_Stubs named `requirements.md`, `design.md` and `tasks.md`.
2. THE Spec_Stub for each file SHALL contain exactly two non-empty lines: a title line that contains the Game_Id spelled as in the Game_Folder name, and a placeholder line that states the section is not written yet.
3. THE Kiro_Assistant SHALL create no other file and no subfolder inside the Spec_Folder.
4. IF the Game_Folder fails the Check_Script, THEN THE Kiro_Assistant SHALL create no Spec_Folder and no Spec_Stub, and SHALL show an error message that names the failed check.
5. IF the Spec_Folder already exists, THEN THE Kiro_Assistant SHALL leave every existing file in it unchanged, create no Spec_Stub, and SHALL show an error message that says the Spec_Folder already exists.

### Requirement 6: Check_Script, Check_Hook and Dry_Run

**User Story:** As a developer, I want a script that reports the missing game files and a hook that runs it on file creation, so that I can see gaps at once and prove the Checklist works.

#### Acceptance Criteria

1. WHEN the Check_Script runs with a Game_Id, THE Check_Script SHALL print exactly ten lines, one per Required_Entry, and each line SHALL start with `PASS` when the entry exists in `games/<Game_Id>/` or `FAIL` when it does not. A file entry (`game.yaml`, `constants.ts`, `theme.ts`, `screen.ts`, `phone.ts`) SHALL count as existing only when it is a regular file, and a folder entry (`rules/`, `host/`, `screen/`, `phone/`, `look/`) SHALL count as existing only when it is a directory.
2. WHEN all ten Required_Entries exist, THE Check_Script SHALL exit with code 0, and WHEN one or more of the ten Required_Entries are missing, THE Check_Script SHALL exit with code 1.
3. IF the Check_Script runs with no Game_Id, or with a Game_Id that does not match the pattern `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, THEN THE Check_Script SHALL print one usage line to standard error, SHALL print no PASS or FAIL line, and SHALL exit with code 1.
4. WHEN a write tool call completes, THE Check_Hook SHALL run the Check_Script in hook mode. In hook mode the Check_Script SHALL read the tool-call JSON from standard input, SHALL take the path from `tool_input.path`, `tool_input.file_path` or `tool_input.targetFile`, and SHALL check the ten Required_Entries only when that path is `games/<Game_Id>/game.yaml`. For any other path, the Check_Script SHALL print nothing. In hook mode the Check_Script SHALL exit with code 0 whatever the result, and THE Check_Hook SHALL NOT block the write.
5. THE Check_Hook SHALL contain one command action and no agent action.
6. THE change for this spec SHALL NOT modify the Auto_Commit_Hook, so the file `.kiro/hooks/auto-commit.json` has no diff against its state before this spec's change.
7. WHEN the Check_Script is tested with Vitest, THE test SHALL run the Check_Script against a temporary folder that contains all ten Required_Entries and SHALL assert exit code 0, and SHALL run the Check_Script against a temporary folder that is missing exactly one Required_Entry and SHALL assert exit code 1 and a `FAIL` line for that entry. AND WHEN the Check_Script runs in hook mode with JSON on standard input whose path is `games/<Game_Id>/game.yaml`, THE test SHALL assert that it prints PASS or FAIL lines and exits with code 0, AND WHEN the JSON path is any other file, THE test SHALL assert that it prints nothing and exits with code 0.
8. WHEN the Dry_Run finishes, THE Dry_Run SHALL record a pass or fail result for each item in Requirements 3, 4 and 5 for a throwaway Game_Id, and SHALL record whether the Check_Hook printed output when `games/<Game_Id>/game.yaml` was written. THE Dry_Run SHALL then delete the throwaway copy or scratch branch, and SHALL confirm that no folder `games/<throwaway Game_Id>/` and no Spec_Folder for that id remain, and that no commit for the throwaway Game_Id exists in the repo.

### Requirement 7: Readme_Section and naming

**User Story:** As a developer, I want a short guide in the README, so that I can build my own game from the steps and one example prompt.

#### Acceptance Criteria

1. THE `README.md` SHALL contain one heading whose text is exactly "Build your own game", and THE Readme_Section SHALL be the text from that heading to the next heading of the same or higher level.
2. THE Readme_Section SHALL contain between 5 and 8 top-level items in one ordered list, where each top-level item is a numbered step and nested items are not counted.
3. THE Readme_Section SHALL contain exactly one fenced code block whose text is `/new-game my-game <theme>`, where `<theme>` is one line of 1 to 15 words.
4. THE Readme_Section SHALL contain one sentence that says running the Checklist does not change the spirit board game or the Ghost Run game.
5. THE Steering_File, the Check_Script, the Check_Hook, the Spec_Stubs and the Readme_Section SHALL NOT contain any entry listed in `.kiro/trademarks.txt`, matched as a substring without regard to letter case.
6. THE Steering_File, the Check_Script, the Check_Hook, the Spec_Stubs and the Readme_Section SHALL write the Spirit Board game name only as the exact lowercase text `spirit board`.

## Decisions

- **Feature spec, requirements first.** The user asked for `requirements.md` only. Design and tasks come in a later step.
- **Manual steering file for the Checklist.** The Checklist sits in `.kiro/steering/new-game.md` with `inclusion: manual`. The Kiro steering docs list `manual` as a mode. The user includes it with `#<name>` in chat, and it also appears as the slash command `/<name>`. The docs list `always`, `fileMatch`, `manual` and `auto`.
- **`/new-game`, as the user asked.** The user asked for `/new-game <id>`. The Kiro steering docs (kiro.dev/docs/steering) say that a manual steering file is included with `#<name>` in chat and also appears as a slash command, so `/new-game` is the invocation. The file `.kiro/steering/run-task-groups.md` uses `#` for its own manual steering, and this does not conflict with the slash form. How the Game_Id after the command reaches Kiro is not documented, so the design phase confirms it.
- **Command hook, not agent hook, for the check.** The v1 hook schema allows `type: "agent"` actions, but the docs do not say whether an agent action runs on file creation. This spec uses a command hook only, so no requirement depends on that behaviour.
- **PostToolUse is not proven in this repo.** `.kiro/hooks/trademark-guard.json` uses trigger `PreToolUse`, and `trademark-guard.sh` describes itself as a Pre Tool Use hook. The repo does not prove the `PostToolUse` form. The Dry_Run records whether the hook fires and prints output. If it does not fire, the developer runs the check by hand with `bash .kiro/hooks/new-game-check.sh <id>`.
- **Hook trigger and matcher.** The Check_Hook uses trigger `PostToolUse` and matcher `write`, as the user asked. Its stdin is read the same way as `.kiro/hooks/trademark-guard.sh` reads it, which takes the path from `tool_input.path`, `tool_input.file_path` or `tool_input.targetFile`.
- **Hook timeout.** The Check_Hook uses the default timeout of 60 seconds. The check takes well under one second.
- **Id pattern.** The Game_Id pattern matches the kebab-case rule in `.kiro/steering/structure.md`.
- **Exit codes.** The Check_Script exits 0 when every Required_Entry exists, and 1 otherwise. Usage errors also exit 1. The script does not use exit code 2, because the Check_Hook does not block on any code.
- **Required_Entries list.** The list comes from the layout of `games/ghost-run/` and the layout rule in `.kiro/steering/structure.md`. It omits the optional `constants.test.ts` and the test files.
- **Registration by search.** The list of Registration_Points is not fixed in this spec. Kiro finds them with a search, because the file list is not complete. The Checklist names the files known so far: `clients/picker/games.ts`, `server/static-files.ts`, `vite.config.ts`, the `clients/<id>/` pages, the `clients/screen/<id>.ts` and `clients/phone/<id>.ts` shells, and `tests/imports.test.ts` if it lists games.
- **Picker status.** A new picker entry starts with status `coming-soon`, so a half-built game does not appear as playable.
- **Stub content.** Each Spec_Stub holds one title line and one placeholder line. A stub does not pass the spec format validator, so the Checklist does not run the validator on stubs.
- **No commit.** Kiro leaves the new files uncommitted, so the developer reviews them first.
- **Dry_Run throwaway id.** The Dry_Run uses a throwaway Game_Id such as `dry-run-test`. The copy or branch is deleted afterwards, and no third game is committed.
- **Trademark rule.** The new files use "spirit board" and never a name from `.kiro/trademarks.txt`, as the product rules require.
