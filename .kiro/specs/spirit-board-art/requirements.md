# Requirements Document

## Introduction

This spec swaps the code-drawn art of Spirit Board for SVG pictures. Each picture is drawn into the same box the code uses today and keeps the same motion. The pictures are flat sticker art (ink outline, flat fills) made in Figma. The files are added with this spec under `clients/public/art/spirit-board/`.

Pieces: Board (wood, brass border, corners, sun on the divider, moon at the bottom), Planchette (with a see-through window), Heart (Screen, and the phone Heart_Button), Candle (body in three slices, and the flame), Ghost_Figure (win screen).

Stays code (not changed): letters A-Z and YES/NO, cracks, hold mark, wood face, wrong flash, Board_Shake, board shade, room (stars, fog, dust, Board_Light), every glow (heart glow, candle Glow, ghost halo, letter glow, crack glow), smoke, the wick ember, cost text, red edge, blackout, the jump scare (JPG and its fallback face), all motion.

While the pictures are not loaded yet (or fail to load), the Screen draws the code art of today. So the old draw code stays as the fallback.

This spec supersedes the drawing texts of `.kiro/specs/spirit-board/`, `.kiro/specs/spirit-board-look/` and `.kiro/specs/spirit-board-kit-look/` for these pieces where they differ. Spirit Board and Ghost Run do not share look code (steering `look-and-motion.md`).

Out of scope: the room moon (none added; user, 2026-11-26), rules, timing, the flash model and its numbers.

## Glossary

- **Screen**: The big shared display (lobby-sync glossary).
- **Art_Set**: The loaded pictures of this spec: Board, Planchette, Heart, Candle_Body, Candle_Flame, Ghost.
- **Fallback**: The code drawing of today, used for a piece while the Art_Set is `null`.
- **Board unit**: One unit of the 1000x600 Board space; `k` CSS px per unit (`sceneLayout`).
- **Heart_Button**: The round phone button with class `heart-button` (spirit-board glossary).

## Requirements

### Requirement 1: Art files and loading

**User Story:** As a player, I want the Screen to show the new pictures, so that Spirit Board looks like the kit art.

#### Acceptance Criteria

1. THE repo SHALL hold `board.svg`, `planchette.svg`, `heart.svg`, `candle-body.svg`, `candle-flame.svg` and `ghost.svg` under `clients/public/art/spirit-board/`, served at `/art/spirit-board/<name>.svg`.
2. WHEN the Screen starts, THE Screen SHALL load and decode every picture once, and SHALL hold the Art_Set only after all pictures are decoded.
3. WHILE the Art_Set is `null`, THE Screen SHALL draw every piece with its Fallback.
4. IF any picture fails to load or decode, THEN THE Screen SHALL keep the Art_Set `null` and keep drawing the Fallback, with no error shown.

### Requirement 2: Board and Planchette

**User Story:** As a player, I want the board and the planchette to look carved and warm, so that the séance feels real.

#### Acceptance Criteria

1. WHILE the Art_Set is loaded, THE Screen SHALL draw the Board picture over the whole Board box (0, 0, 1000, 600 Board units), after the panel drop shadow and before the cracks and letters, inside the Board_Shake transform.
2. WHILE the Art_Set is loaded, THE Screen SHALL NOT draw the code wood, brass border, divider or moon mark.
3. WHILE the Art_Set is loaded, THE Screen SHALL draw the Planchette picture with its window centre on the Glass_Window centre and its width 132 Board units, inside the same glide, tremble and shake transforms as today.
4. THE Planchette window SHALL stay see-through, so the letter under it shows.
5. WHILE the Art_Set is loaded, THE Screen SHALL NOT draw the code planchette body, arrow, glass tint, highlight or brass ring.

### Requirement 3: Heart

**User Story:** As the Keeper, I want the heart to look like a heart on the Screen and on my phone, so that I know what to tap.

#### Acceptance Criteria

1. WHILE the Art_Set is loaded and the round is not Lost, THE Screen SHALL draw the Heart picture 110 Board units wide, centred in the heart box, with the same pulse scale as today, on top of the code heart glow.
2. WHILE the Art_Set is loaded, THE Screen SHALL NOT draw the code heart path or its highlight, except in Lost, where the code dull heart (Fallback) is drawn as today.
3. THE Heart_Button SHALL show the Heart picture centred on the button, over the round button background of today, and SHALL NOT show its text glyph (the text stays for tests and screen readers, but is transparent).
4. THE Heart_Button SHALL keep its size, ink border, pulse and glow animations as today.

### Requirement 4: Candle

**User Story:** As a player, I want the candle to burn down as one candle, so that I can read the time left.

#### Acceptance Criteria

1. WHILE the Art_Set is loaded, THE Screen SHALL draw the Candle_Body picture 150 Board units wide in three slices: the top slice (rim, drips, wick) at its own height under the wick top, the bottom slice (dish) at its own height on the candle base, and the middle slice (plain wax) stretched to fill between them.
2. WHEN the candle is shorter than the top and bottom slices together, THE Screen SHALL draw no middle slice and SHALL scale the top and bottom slices down in height so the wick top stays at the wick of today.
3. WHILE the Art_Set is loaded and the candle is lit, THE Screen SHALL draw the Candle_Flame picture on the wick top with today's sway, lean, size and Candle_Flicker level.
4. WHILE the Art_Set is loaded, THE Screen SHALL NOT draw the code wax, drips, dish, wick or flame layers.
5. THE Screen SHALL keep the candle Glow, smoke, wick ember and cost text as today, and SHALL use the same Candle for the lobby candle.

### Requirement 5: Ghost_Figure

**User Story:** As a player, I want the winning ghost to be the same friendly ghost, so that the kit looks like one family.

#### Acceptance Criteria

1. WHILE the Art_Set is loaded and the round is Won, THE Screen SHALL draw the Ghost picture 150 Board units wide, centred in the Ghost_Figure box, with today's rise, float and opacity.
2. WHILE the Art_Set is loaded, THE Screen SHALL NOT draw the code ghost sheet, eyes, smile or cheeks, and SHALL keep the code halo.

### Requirement 6: Safety and tests

**User Story:** As a developer, I want the swap to keep the flash limits and the tests, so that nothing else breaks.

#### Acceptance Criteria

1. THE flash model (`look/flash-guard.ts`) and its tests SHALL NOT change; every layout box (`layout.heart`, `layout.candle`, planchette box, ghost box) SHALL stay the same.
2. THE Screen SHALL draw the pieces in the same order as today.
3. THE existing draw tests SHALL keep passing against the Fallback (Art_Set `null`).
4. THE tests SHALL check, with a fake Art_Set, that each piece calls `drawImage` with its picture and box, and does not draw the code shape it replaces.
