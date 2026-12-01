---
inclusion: manual
---

# New game checklist

Run this when the developer sends `/new-game <id>`. It creates one game folder, registers the game, and adds spec stubs. It never commits.

## 1. Input

- Read the id after `/new-game`.
- If no id is given or the id is blank, ask the developer for one line. Run nothing else.
- The id must match `^[a-z][a-z0-9]*(-[a-z0-9]+)*$` and be at most 40 characters. If it does not, stop. Reply with that pattern and the 40-character limit. Change no file.

## 2. Skip rule

Stop and change no file if either is true:

- `games/<id>/` exists.
- `.kiro/specs/<id>/` exists and `games/<id>/` does not.

Report which folder caused the stop.

## 3. Create the game folder

Copy the layout of `games/ghost-run/`. Create under `games/<id>/`:

- Files: `game.yaml`, `constants.ts`, `theme.ts`, `screen.ts`, `phone.ts`.
- Folders: `rules/`, `host/`, `screen/`, `phone/`, `look/`. Each folder gets at least one `.ts` file.
- Test files are optional.

Write `game.yaml` with the new id and name. Name the exports of `screen.ts` and `phone.ts` with the id in PascalCase, the way `games/ghost-run/` names its exports.

`theme.ts` must use at least one hex colour and one font family name that do not appear in `games/ghost-run/theme.ts` or `games/spirit-board/theme.ts`. Check with grep before saving. Example font: "Special Elite".

Do not edit anything under `games/ghost-run/`, `games/spirit-board/` or `kit/`.

## 4. Run the check

- Run `bash .kiro/hooks/new-game-check.sh <id>`.
- For each FAIL line, fix that entry and run the script again. Allow at most 3 fix-and-rerun cycles.
- If FAIL lines remain after 3 cycles, list each one, keep `games/<id>/`, and skip steps 5 and 6.
- Steps 5 and 6 run only after this step passes.

## 5. Register the game

Search the whole repo for the exact text `ghost-run` (case-sensitive). Skip `games/ghost-run/` and `clients/ghost-run/`. List any match under `.kiro/` as unchanged, since those files are docs and specs.

A match is a registration point if it is one of these kinds:

- An entry in the picker's game list (`clients/picker/games.ts`).
- A path in the server's redirect list (`server/static-files.ts`).
- A page input in the Vite build map (`vite.config.ts`).
- A page entry in `clients/screen/` or `clients/phone/` that starts a game.

Any other match, such as a test, a fixture or a tool file, stays unchanged. List it in the report with its reason.

Register each registration point the way Ghost Run is registered there:

- Picker list: add one object with `id`, `name` (Title Case), a short `line`, `image: "/tiles/<id>.jpg"`, and `status: "coming-soon"`. Do not add `href`. The type allows it only for live games. Do not create the tile file. If `clients/public/tiles/<id>.jpg` does not exist, say in the report that the tile art is still missing.
- Redirect list: add `"/<id>"` and `"/<id>/phone"`.
- Vite build map: add a camelCase key for the id and another with `Phone` added. Point them at `clients/<id>/index.html` and `clients/<id>/phone/index.html`.
- Page entries: copy the Ghost Run page entry under the new id name. Import the same names from the new `games/<id>/` files. Set `phonePath` to `/<id>/phone/`. Keep the shell calls the same.
- Page HTML: copy `clients/ghost-run/index.html` and `clients/ghost-run/phone/index.html` to `clients/<id>/` and `clients/<id>/phone/`. Point their script at the new page entry.

Set the picker status to `coming-soon`. Change no other status and no other game's entry.

If the search finds no registration point, say the id is not registered. Do not call the checklist finished.

## 6. Create the spec stubs

Run this only after step 4 passes. Create `.kiro/specs/<id>/` with three files:

- `requirements.md`: `# Requirements: <id>`, then `TODO: write the requirements for <id>.`
- `design.md`: `# Design: <id>`, then `TODO: write the design for <id>.`
- `tasks.md`: `# Tasks: <id>`, then `TODO: write the tasks for <id>.`

Create no other file or folder. If `.kiro/specs/<id>/` already exists, leave its files unchanged and show an error.

## 7. Report

Report these, in order:

1. Files created.
2. Files changed, and what changed in each.
3. Registration points used.
4. Each `ghost-run` match left unchanged, with its reason.
5. The check script's PASS and FAIL lines.
6. That nothing was committed.

## Guards

- Do not commit or push.
- Do not edit `games/ghost-run/`, `games/spirit-board/`, `kit/` or `.kiro/hooks/auto-commit.json`.
- Write "spirit board" in lowercase only. Use no name from `.kiro/trademarks.txt`.
