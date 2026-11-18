# Implementation Plan: game-picker

## Overview

The plan adds the game picker at `/` in small steps. It first builds the game list (`clients/picker/games.ts`) with its Pictures, and the picker's render function (`clients/picker/picker.ts`) that draws one card per entry. Then it adds the page entry, the CSS with the Theme copies and the fonts, and the look test that checks those copies against `games/spirit-board/theme.ts`. Last, the server and the Dev_Server map `/` to the picker, with a test for the Prod_Server mapping. The screen page and the phone page keep their paths.

The picker imports nothing from `games/`, so the list and the CSS hold copies that the tests keep in step with the real files. The picker code has no per-game branches, so a new game only needs a new entry in `GAMES`.

Each task is one commit. Tasks in the same wave touch different files and can run in parallel. Property-based tests are not used for this feature: the design has no Correctness Properties section.

## Tasks

- [x] 1. Game list and Pictures
  - [x] 1.1 Create the Game_List
    - Create `clients/picker/games.ts` with `GameStatus`, `GameEntry` and `GAMES` as in the design section "games.ts"
    - Add the Spirit Board entry (name "Spirit Board", line "Spell the word together", status `live`, href `/spirit-board/`) and the Ghost Run entry (name "Ghost Run", line "Jump together, escape the Shroud", status `coming-soon`, no href)
    - Write each Picture as an inline SVG string (`viewBox="0 0 64 64"`, `fill="none"`, strokes `#d9b86a` or `#a8833f`, no `<image>`, `<img>` or external reference, under about 600 characters): a round dial with a triangle pointer and three ticks for Spirit Board, a ghost outline with two eyes for Ghost Run
    - The file holds a plain array of plain objects and no enums
    - _Requirements: 2.1, 2.4, 3.2, 5.3_

  - [x] 1.2 Test the Game_List
    - Create `clients/picker/games.test.ts` with example tests: `GAMES` has the Spirit Board entry first, with its name, line, status `live` and href `/spirit-board/`; the Ghost Run entry follows, with its name, line, status `coming-soon` and no href; every entry has a `picture` that starts with `<svg`
    - _Requirements: 2.4, 3.2, 5.3_

- [ ] 2. Picker render
  - [ ] 2.1 Create the render function
    - Create `clients/picker/picker.ts` with `renderPicker(doc, root, games)` as in the design section "picker.ts"
    - Write the title "SÉANCE KIT" first, then one card per entry in list order
    - A live entry gives an `<a class="card card-live">` whose href is the entry's href; a coming-soon entry, or a live entry with no href, gives a `<div class="card card-soon" aria-disabled="true">` with no `href`, no `tabindex` and no link, and shows the text "Coming soon"
    - Each card holds the Picture (inserted SVG, `aria-hidden="true"`), the name as an `<h2>` and the line as a paragraph; text is set with `textContent`
    - _Requirements: 1.1, 2.1, 2.2, 3.1, 4.1, 4.2, 4.3_

  - [ ] 2.2 Test the render function
    - Create `clients/picker/picker.test.ts` with example tests: the title "SÉANCE KIT" and one card per entry, in order; a live card is an `<a>` with its href; a coming-soon card has the text "Coming soon", no `<a>`, no `href` and no `tabindex`; a live entry without an href renders as coming-soon; a fourth entry added to a test array renders a fourth card with no other code change
    - _Requirements: 1.1, 2.2, 2.3, 3.1, 4.1, 4.2, 4.3_

- [ ] 3. Page entry and CSS
  - [ ] 3.1 Add the page entry and main.ts
    - Create `clients/picker/index.html` with a viewport meta tag, an empty `<div id="app">`, and links to `picker.css` and `main.ts`
    - Create `clients/picker/main.ts` that calls `renderPicker(document, document.getElementById("app"), GAMES)` and holds no other logic
    - _Requirements: 2.1, 2.2_

  - [ ] 3.2 Add the picker CSS
    - Create `clients/picker/picker.css` with no imports: `@font-face` for "IM Fell English" (`/fonts/IMFeENrm28P.ttf`) and "IM Fell English SC" (`/fonts/IMFeENsc28P.ttf`) with `font-display: swap`; the colour custom properties `--room`, `--cream`, `--gold`, `--gold-bright`, `--brass`, `--wood` and `--muted` copied from `THEME.colours` and the design table; the layout (one column, max 360 px, 16 px padding, cards that fit the width with `min-width: 0` and `overflow-wrap: anywhere`, a 56 × 56 px Picture box); the gold caps title at 28 px with `letter-spacing: 0.08em`; the `:focus-visible` outline on live cards only
    - Use the Theme colours for background, text, title and card border, and the font families for all text; the fallback is `Palatino, Georgia, serif`
    - _Requirements: 1.2, 5.1, 5.2, 5.4, 4.3_

- [ ] 4. Look check against the Theme
  - [ ] 4.1 Test the colour copies in picker.css
    - Create `tests/picker-look.test.ts`: read `clients/picker/picker.css` and `games/spirit-board/theme.ts` from disk, and check that every Theme_Colours copy in `picker.css` equals the same key in `THEME.colours` (`--room`, `--cream`, `--gold`, `--brass`); the test fails if a Theme value changes and the copy does not
    - Check that the picker code under `clients/picker/` does not import from `games/` and that `picker.css` contains no `url(` to an image file
    - _Requirements: 5.1, 5.3_

- [ ] 5. Server and dev root mapping
  - [ ] 5.1 Map `/` to the picker on both servers
    - Create `server/root-path.ts` with `PICKER_DIR = "/picker/"`
    - `server/static-files.ts`: the `/` case in `handle` serves `/picker/index.html` (it served `/screen/index.html`); `/screen/` and `/phone/` are unchanged
    - `vite.config.ts`: rename the plugin to `picker-at-root`, rewrite `/` and `/?…` to `/picker/` and `/picker/?…` using `PICKER_DIR`, and add a `picker` entry to the build input so the build writes `dist/picker/index.html`
    - _Requirements: 5.5, 5.6_

  - [ ] 5.2 Test the root mapping
    - Update `server/static-files.test.ts`: the `/` test uses the fixture `picker/index.html` instead of `screen/index.html`; add examples that `/screen/` and `/phone/` still serve their own `index.html`; keep the existing 404 test
    - Give each changed test a title that names Requirement 5.5 or 5.6
    - _Requirements: 5.5, 5.6_

- [ ] 6. Checkpoint - Picker complete
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP. This plan has none.
- Each task references specific requirements for traceability.
- The manual checks in the design (the Dev_Server routes and the 360 px layout) are not coding tasks, so they are not in this plan. The user runs them after the checkpoint.
- Checkpoints ensure incremental validation.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "3.2", "5.1"] },
    { "id": 1, "tasks": ["1.2", "2.1", "4.1", "5.2"] },
    { "id": 2, "tasks": ["2.2", "3.1"] },
    { "id": 3, "tasks": ["6"] }
  ]
}
```
