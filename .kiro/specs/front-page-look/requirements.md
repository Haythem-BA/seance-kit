# Requirements Document

## Introduction

This spec gives the kit a cheerful front page and tells players how to get the most fun from their phone. It makes four changes:

1. The Picker gets a new "Fun Halloween" look: a purple night background, pumpkin orange and ghost white, the round Fredoka font, and a logo row with a small ghost.
2. Each Picker card becomes a store-like Tile: a square picture on top, then the name and line, then a foot with the player count and a "Play" pill.
3. The Picker shows one Fun_Tip line: silent mode off, volume up, allow motion.
4. The Phone start view (the "Touch to start" view in every game) shows Ready_Steps with the same three tips above the "Touch to start" button. The steps take the game's own colours and font.

The look was agreed with the user from the mockup `ui-review/front-page-mockup/` in the planning folder (2026-11-24). The games' own Screen and Phone looks do not change, except for the Ready_Steps in the start view. What the Start_Tap does does not change.

The checkpoint for this spec is that `npx tsc --noEmit` and `npx vitest --run` both pass from the workspace root.

## Glossary

- **Picker**: The front page at `/`, in `clients/picker/`. It shows one card for each entry in `clients/picker/games.ts`.
- **Game_Entry**: One object in the list exported from `clients/picker/games.ts`.
- **Tile**: One Picker card in the new look: Tile_Image, name, line and Tile_Foot.
- **Live_Tile**: A Tile for a Game_Entry with status "live" and an `href`. It renders as an `<a class="card card-live">`.
- **Coming_Soon_Tile**: A Tile for any other Game_Entry. It renders as a `<div class="card card-soon" aria-disabled="true">` with no link and no tab stop.
- **Tile_Image**: The square JPG picture at the top of a Tile, one file per game in `clients/public/tiles/`.
- **Tile_Foot**: The bottom row of a Tile: the Players_Text on the left, and on the right the "Play" pill (Live_Tile) or the text "Coming soon" (Coming_Soon_Tile).
- **Players_Text**: The text "Up to 8 players", the constant `PLAYERS_TEXT` in `clients/picker/picker.ts`. 8 is `MAX_PLAYERS` in `kit/lobby/lobby.ts`.
- **Fun_Tip**: The line "For the most fun: silent mode off, volume up, allow motion." at the bottom of the Picker.
- **Kit_Colours**: The Picker colours: night `#1b1038`, night-high `#2d1a5c`, tile `#2a1d4f`, tile-foot `#221640`, pumpkin `#ff8a2a`, pumpkin-dark `#d9621a`, slime `#8cf06a`, ghost `#f4f0ff`, ghost-dim `#c9bfe8`, moon `#f3d98a`.
- **Kit_Font**: Fredoka, the variable font file `clients/public/fonts/Fredoka-Variable.ttf` (official Google Fonts release, unchanged), with its licence `clients/public/fonts/Fredoka-OFL.txt`.
- **Phone_Shell**: `clients/phone/shell.ts`, the shared phone page code every game uses.
- **Start_View**: The Phone_Shell section that holds the "Touch to start" button (`START_TEXT`).
- **Start_Tap**: The tap on "Touch to start", defined in the controller and lobby-sync specs.
- **Ready_Steps**: A block in the Start_View with a lead line "Get ready to haunt!" and three steps: Silent mode off, Volume up, Allow motion.
- **Phone_Width**: 360 CSS px.

## Requirements

### Requirement 1: Front page look

**User Story:** As a player, I want a cheerful front page, so that the kit feels like a party and not like one dark game.

#### Acceptance Criteria

1. THE Picker SHALL use the Kit_Colours for its background, text, Tiles, pill and focus ring, written once each as CSS custom properties in `clients/picker/picker.css`.
2. THE Picker background SHALL be a purple night gradient from night-high at the top to night at the bottom, with a moon-coloured glow in the top right corner, drawn in CSS only.
3. THE Picker SHALL use the Kit_Font for all its text, loaded with `@font-face` from `/fonts/Fredoka-Variable.ttf` with `font-display: swap`.
4. THE Picker SHALL start with a logo row: a small smiling ghost drawn as inline SVG (marked `aria-hidden="true"`), and an `h1` with the text "Séance Kit", where the word "Kit" is pumpkin.
5. THE Picker SHALL show the line "Apps powered by motion and feedback, built with Kiro." under the `h1`, in ghost-dim.
6. THE Picker SHALL show the heading text "Pick a game" above the Tiles, as a `p` with the class `shelf-title`.
7. THE Picker SHALL load no file from another host.

### Requirement 2: Game Tiles

**User Story:** As a player, I want each game to look like a game box with a picture, so that I can see what each game is before I open it.

#### Acceptance Criteria

1. THE Picker SHALL render one Tile per Game_Entry, in list order, each with the Tile_Image, an `h2` with the name, a `p` with the class `line` holding the line, and the Tile_Foot.
2. THE Tile_Image SHALL be an `<img>` with the Game_Entry `image` path as `src`, `alt=""`, `width` and `height` 600, and `loading="lazy"`, shown square.
3. WHEN a player opens a Live_Tile, THE Picker SHALL go to the Game_Entry `href`.
4. THE Coming_Soon_Tile SHALL show "Coming soon" in its Tile_Foot instead of the "Play" pill, have no link, no `href` and no tab stop, and have `aria-disabled="true"`.
5. THE Tile_Foot SHALL show the Players_Text, and a test in `tests/` SHALL check that `PLAYERS_TEXT` equals `Up to ${MAX_PLAYERS} players`.
6. WHEN a Live_Tile has hover or keyboard focus, THE Picker SHALL lift the Tile a little and draw a pumpkin ring around it.
7. THE Tiles SHALL wrap in rows with no `@media` rule: three Tiles of at most 300 px side by side on a wide screen, and at Phone_Width two Tiles on the first row and one wider Tile on the second row, with no horizontal scroll.

### Requirement 3: Tile pictures and font files

**User Story:** As a player on a phone, I want the front page to load fast, so that I do not wait for big pictures.

#### Acceptance Criteria

1. THE repo SHALL hold one Tile_Image per game: `clients/public/tiles/spirit-board.jpg`, `clients/public/tiles/ghost-run.jpg` and `clients/public/tiles/haunted-canvas.jpg`, each 600 x 600 px and at most 200 KB.
2. THE Game_Entry type SHALL replace the `picture` field with an `image` field that holds the path `/tiles/<id>.jpg`.
3. THE repo SHALL hold the Kit_Font file and its full SIL Open Font License text, taken unchanged from the Google Fonts repository.
4. THE Tile_Images and the Kit_Font SHALL contain no trademarked name from `.kiro/trademarks.txt`.

### Requirement 4: Fun tip on the front page

**User Story:** As a host, I want the front page to tell everyone how to set up their phone, so that sounds and buzzes work for every player.

#### Acceptance Criteria

1. THE Picker SHALL show the Fun_Tip after the Tiles, with "For the most fun:" in slime and the rest in ghost.
2. THE Fun_Tip SHALL sit in a box with a dashed light border and rounded corners, and SHALL fit within Phone_Width with no horizontal scroll.

### Requirement 5: Ready steps on the phone

**User Story:** As a player, I want my phone to tell me to turn off silent mode, turn the volume up and allow motion before I start, so that I get sounds, buzzes and tilt.

#### Acceptance Criteria

1. THE Phone_Shell SHALL add the Ready_Steps to the Start_View of every game, before the "Touch to start" button, with or without a `joinHeader`.
2. THE Ready_Steps SHALL be a `div` with the class `ready-steps`, holding a `p` with the text "Get ready to haunt!" and a `ul` with three `li` items in this order:
   - icon "🔔", title "Silent mode off", detail "Silent mode mutes sounds and buzzes."
   - icon "🔊", title "Volume up", detail "The spirits talk through your phone."
   - icon "📱", title "Allow motion", detail "Tap Allow when your phone asks."
3. Each icon SHALL be a `span` with `aria-hidden="true"`; each title SHALL be a `b`; each detail SHALL be a `span`.
4. THE Ready_Steps SHALL take the font and text colour of the game page (`inherit`) and draw each step on a soft background made from the text colour (`color-mix` with `currentColor`), with inline styles only, so no game needs a style change.
5. THE Ready_Steps SHALL fit within 320 px width with no horizontal scroll.
6. THE "Touch to start" button SHALL stay a direct child of the Start_View, keep the text `START_TEXT`, and the Start_Tap SHALL do the same as before (same handler, same calls before any await).
7. WHEN the Start_View has a `joinHeader`, THE Start_View SHALL keep the order: header, Ready_Steps, button; a tap anywhere on it, Ready_Steps included, SHALL start once.

### Requirement 6: Kept behaviour

**User Story:** As a developer, I want the change to stay small, so that nothing else breaks.

#### Acceptance Criteria

1. THE Picker SHALL keep the stored-room cleanup in `clients/picker/main.ts` unchanged.
2. THE Picker `.ts` files SHALL import nothing from `games/`.
3. THE change SHALL add no new dependency to any `package.json`.
4. `/` SHALL keep serving the Picker, and `/screen/`, `/phone/` and every game page SHALL keep their routes.
5. THE tests that lock the old picker look (`tests/picker-look.test.ts`, `clients/picker/picker.test.ts`, `clients/picker/games.test.ts`) and the Start_View children test in `clients/phone/shell.test.ts` SHALL be updated to the new rules in the same task that changes the code.

## Decisions

- This spec replaces these parts of the game-picker spec: the dark Spirit Board look (Req 1.1, 1.2, 5.1, 5.2), "no image file is loaded" (Req 5.3 and the Picture glossary entry) and "No new font files are added". Req 2, 3, 4 (cards, links, coming soon) and 5.4-5.6 (width, routes) stay, restated here for Tiles.
- The Ready_Steps live in the shared Phone_Shell, not in each game, and use the game's own colours (user, 2026-11-24). No game look file changes.
- Tile_Images are made by the user with an AI image tool, with no text. The user keeps the tool's licence page for the video.
- The Picker does not import `kit/lobby/lobby.ts` (it pulls server-side token code into the page). The number is typed once in `PLAYERS_TEXT`, and a test in `tests/` keeps it equal to `MAX_PLAYERS`.
- No property-based tests: every criterion is a fixed example test or a look check in Chrome.
- The look is checked in Chrome by Claude against the mockup, at 1280 x 720 (Screen) and 360 and 390 px (Phone).
