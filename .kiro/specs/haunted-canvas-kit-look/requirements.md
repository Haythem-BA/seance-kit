# Requirements Document

## Introduction

This spec gives Haunted Canvas (the TV screen and the phone) the "Fun Halloween" kit look of the front page, Spirit Board and Ghost Run. Today the whole game is white (the White_Theme of the haunted-canvas spec, chosen by the user on 2026-11-23) in Nunito from Google Fonts. After this spec the room is the purple kit night and only the canvas is white paper, with a thick ink outline, like a picture on an easel. The vote cards are dark kit tiles with coloured picture icons, pumpkin orange is only for the main action, moon yellow marks state, and every text is in Fredoka from the repo.

The look was made as an in-browser mockup (4 TV frames at 1280 x 800, the stage size, and 13 phone frames at 390 x 844). Its decisions were taken on 2026-11-25 (see Decisions). All values and the CSS are copied into this spec folder, so the spec needs nothing outside the repo.

Only the look changes. The vote, the painting, every position and size on the TV, every text and the brush colours stay. Two phone sizes change (Requirement 4.4). The game still adds no flash, sound or vibration (haunted-canvas Requirement 8.4), and `clients/phone/shell.ts` and `join-form.ts` do not change (haunted-canvas Requirement 9.6).

This spec needs the phone-kit-look spec (`kit/look/phone-kit.ts`) for its phone task.

The checkpoint for this spec is that `.kiro/hooks/check.sh`, `npx tsc --noEmit` and `npx vitest --run` all pass from the workspace root.

## Glossary

- **Pick_View**, **Paint_View**, **Vote_Card**, **Lead_Card**, **Join_Card**, **Canvas_Area**, **Player_Dot**, **Paint_Pad**, **Settings_Sheet**, **Join_Header**, **Brush_Colour**, **Lobby_Art**: as in the haunted-canvas and lobby-art specs.
- **Kit_Look**: The agreed look: purple night room, white canvas paper, dark kit tiles, `ink` outlines, pumpkin for the main action, moon for state, Fredoka.
- **Kit_Font**: Fredoka (variable, weights 300 to 700), file `clients/public/fonts/Fredoka-Variable.ttf` (already in the repo). Stack `'Fredoka', 'Trebuchet MS', sans-serif`.
- **Picture_Icon_Colours**: The six fixed stroke colours of the picture icons on the Vote_Cards (TV and phone), by card order: Pumpkin, Ghost, Bat, Haunted House, Black Cat, Witch Hat. Blank stays a dashed box.
- **Phone_Kit_Css**: `phoneKitCss(c, fontStack)` from `kit/look/phone-kit.ts` (phone-kit-look spec).

## Requirements

### Requirement 1: Tokens and page

**User Story:** As a player, I want Haunted Canvas to use the kit colours, so that it belongs to the kit.

#### Acceptance Criteria

1. THE Theme (`games/haunted-canvas/theme.ts`) SHALL hold the changed values and the new tokens of design.md "Tokens"; `white`, `PICTURES`, `LOBBY_ART_PATH`, the brush `COLOURS` and `SIZES` and every number in `constants.ts` SHALL NOT change.
2. EVERY Theme colour SHALL be a `#rrggbb` or an `rgba()` string (colours with alpha as `rgba()`).
3. THE Theme header SHALL describe the kit look (not the White_Theme and Nunito).
4. THE HTML body background SHALL be `#1b1038` on `clients/haunted-canvas/index.html` and on `clients/haunted-canvas/phone/index.html`.

### Requirement 2: Font

**User Story:** As a player, I want the game to load its font from the kit, so that it looks like the other games and makes no request to another site.

#### Acceptance Criteria

1. `FONTS.ui` SHALL be "Fredoka", and both style files SHALL use the stack `'Fredoka', 'Trebuchet MS', sans-serif`.
2. `ensureFonts` SHALL load `/fonts/Fredoka-Variable.ttf` with `FontFace` (weight `"300 700"`), add it to `document.fonts` after it loaded, and return a promise that always resolves.
3. THE game SHALL add no Google Fonts link; `FONT_CSS_URL` and `FONT_LINK_ID` SHALL be removed.
4. Font weights SHALL be at most 700 (Fredoka has no 800).

### Requirement 3: Screen look

**User Story:** As a player at the TV, I want a purple room with a white canvas, so that the paint stands out and the game matches the kit.

#### Acceptance Criteria

1. `screenStyleText()` SHALL keep its first rules (page, `html`, `html:has(.hc-stage-paint)`, `body`, `[hidden]`, `.hc-stage`) and the two Lobby_Art rules (`html:has(.hc-stage-lobby)`, `.hc-stage.hc-stage-lobby`), and SHALL replace every other rule with the screen block of design.md section 3.
2. THE Vote_Cards SHALL be `card` tiles with radius 20; THE Lead_Card SHALL have a 3 px `moon` border on `tint`; the picture icons SHALL use the Picture_Icon_Colours.
3. THE Join_Card SHALL be a solid `paper` card with `ink` text and a flat `cardFoot` edge.
4. THE Canvas_Area SHALL stay white (`white`) with a 5 px `ink` outline and a flat shadow 14 px below.
5. THE vote dots, the list swatch dots and the Player_Dots SHALL have a light ring; a Player_Dot SHALL have an `ink` edge; a name tag SHALL be `white` text on `ink`.
6. "New picture" SHALL be a pumpkin pill with `ink` text and a flat `accentDark` edge; "Clear all" SHALL be a quiet `cardFoot` pill; THE focus ring SHALL be 3 px `slime`.
7. THE countdown number and "painting" SHALL be `moon`.
8. ON the Pick stage with the Lobby_Art, the title, line and count SHALL sit on `headGlass` pills and the non-lead cards SHALL be `cardGlass`, with the texts at their old places.
9. NO view file (`screen/pick-view.ts`, `screen/paint-view.ts`) SHALL change.

### Requirement 4: Phone look

**User Story:** As a player, I want my phone to look like the other kit phones, so that the kit feels like one product.

#### Acceptance Criteria

1. `phoneStyleText()` SHALL be the Phone_Kit_Css (with this game's colours and the Kit_Font) followed by the phone block of design.md section 4; the old rules SHALL be removed.
2. THE phone Vote_Cards SHALL be `card` tiles with the Picture_Icon_Colours; a marked card SHALL have a `moon` border on `tint`.
3. THE Paint_Pad SHALL have a 3 px dashed `accent` edge on `cardFoot`; WHILE a thumb is down it SHALL have a solid `accent` edge on `tint`; THE picked Speed and Size options SHALL be `moon` with `ink` text; "Done" SHALL be a pumpkin button.
4. THE phone Vote_Card height SHALL be 132 px (was 142, icon 70 px, was 74) and THE Settings_Sheet bottom padding SHALL be 72 px (was 30).
5. THE `.hc-sheet-dim` layer SHALL stay `position: fixed`.
6. NO view file (`phone/join-header.ts`, `phone/vote-view.ts`, `phone/paint-view.ts`, `phone/settings-sheet.ts`) SHALL change.

### Requirement 5: Kept behaviour

**User Story:** As a developer, I want the change to stay inside the look, so that nothing else breaks.

#### Acceptance Criteria

1. THE vote, the painting, the texts, the brush colours and sizes and every position and size on the TV SHALL NOT change.
2. THE new CSS SHALL have no `animation`, `transition` or `@keyframes`, and the game SHALL use no flash layer (haunted-canvas Requirement 8.4).
3. `clients/phone/shell.ts` and `clients/phone/join-form.ts` SHALL NOT change (haunted-canvas Requirement 9.6).
4. EVERY colour in the game's look files SHALL be a `PALETTE` value or a Brush_Colour (haunted-canvas design Property 10); the new CSS SHALL hold no colour literal.
5. THE text contrast of design.md "Checked numbers" SHALL hold (4.5:1 for text, 3:1 for large text and shapes).
6. THE change SHALL add no new dependency. THE tests that pin the old values SHALL be updated in the same task that changes the code.

## Decisions

Taken overnight 2026-11-25 (user: "take Fable's recommended pick" for every open decision):

1. Leave the White_Theme: the room is purple and only the canvas is white. This reverses the user's White_Theme choice of 2026-11-23 ("the picture and the colours are easy to see"); the colours stay as easy to see, and the game now belongs to the kit.
2. Marks are moon, not orange: the Lead_Card, a marked vote and the picked options (haunted-canvas Requirement 9.4 had orange). Pumpkin is only for the one main action.
3. Picture_Icon_Colours: six fixed colours set by CSS (`nth-child`), no view code. The cat is sky blue, because a black icon does not show on a dark card.
4. Font: Fredoka from the repo instead of Nunito from Google Fonts.
5. The Join_Card on the Pick_View is the white QR card (solid, no dashed border).
6. Canvas paper stays pure white `#ffffff`, so the paint looks the same as today.
7. Stage size stays 1280 x 800 (a 16:9 TV shows it at 1152 x 720 with two side bars in the page colour; the Lobby_Art fills them in the Pick_View).
8. Two phone sizes change: Vote_Cards 142 → 132 px, so "Your vote / Ends in" fits a 390 x 844 phone without scrolling, and more space under "Done", because the Sound button covers part of it today.
9. The Paint_Pad fill gets a little lighter while the thumb is down (a change of 0.026 relative luminance, far under the flash limit).
10. Open: the Sound button stays on this phone (shell behaviour), although the game has no sound. Hiding it needs a shell option, which is outside this look spec; the user can decide later.

This spec replaces lines of other specs; notes were added there: haunted-canvas requirements (introduction, glossary White_Theme, Requirements 2.3, 3.2, 4.1, 4.2, 6, 9.1, 9.3, 9.4, 9.5, 10.1, the Decisions "White theme" and "Fonts"), haunted-canvas design ("Screen layout", "Phone layout", fonts, Property 10 values) and tasks (look values), lobby-art (the Haunted Canvas shade and glass values).

No property-based tests; every criterion is a fixed example test or a Chrome look check by Claude.
