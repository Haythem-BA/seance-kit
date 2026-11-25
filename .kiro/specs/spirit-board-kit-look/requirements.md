# Requirements Document

## Introduction

This spec gives the Spirit Board TV screen (the Game_Screen) the same "Fun Halloween" kit look as the front page (front-page-look spec) and the lobby picture (lobby-art spec). Today the lobby and the round look like a proof of concept: a black room, a serif font, gold glow borders. After this spec they use the purple night of the front page, the Fredoka font, flat kit panels and pumpkin orange for "you act here".

The look was agreed with the user on 2026-11-25 from an in-browser mockup (five frames at 1280 x 720: Lobby with 0 players, Lobby with 3 players, Round, Won, Lost), plus ten user decisions (see Decisions). All values and the mockup CSS are copied into this spec folder (`design.md`, `screen-css-v2.css`), so the spec needs nothing outside the repo.

Only the look of the Game_Screen changes. The game rules, the layout logic, the phone (Game_Phone), the sounds and every motion value stay as they are, except the Ghost_Figure opacity (Requirement 6.5). The flash limits of the spirit-board-look spec still hold.

The checkpoint for this spec is that `.kiro/hooks/check.sh`, `npx tsc --noEmit` and `npx vitest --run` all pass from the workspace root.

## Glossary

- **Game_Screen**, **Game_Phone**, **Board**, **Planchette**, **Glass_Window**, **Candle**, **Heart**, **Ghost_Figure**, **Seat_Candle**, **Option_Row**, **Dark_Letter**, **Drawn_Intensity**, **Flash_Guard**: as in the spirit-board-look spec.
- **Kit_Look**: The agreed look: purple night room, Fredoka, flat tile panels, cartoon outlines in `ink`, pumpkin for actions.
- **Screen_Font**: Fredoka (variable, weights 300 to 700), file `clients/public/fonts/Fredoka-Variable.ttf` (already in the repo, licence `Fredoka-OFL.txt`). Used only by the Game_Screen.
- **Kit_Panel**: A lobby column box: `tilePanel` fill, radius 20 px, a 1 px inner line in `tileLine`, a soft `shadow`.
- **Seat_Shelf**: The lobby seat list as four candles in a row on one shelf line, the slot number on the wax and the name under the shelf.
- **Wait_Hint**: The short text "Waiting for players…" in the middle lobby panel while no human Player has joined.
- **Room_Stars**: About 24 small fixed moon-coloured dots on the room behind the Board, in the Round and Won phases. They do not move or blink.
- **Night_Shade**: A full-window fill in the Theme token `nightShade` over the room fill. Its opacity follows the Drawn_Intensity, so the room gets slowly darker and colder as the candle burns low ("cozy start, creepy end").
- **Planchette_Shape**: The new Planchette body: a soft heart (shield) shape, wide with round top corners, sides that curve in to a round point at the bottom. Not the round-top "map pin" teardrop.

## Requirements

### Requirement 1: Tokens and font

**User Story:** As a player, I want the TV screen to use the kit colours and font, so that the game looks like the front page.

#### Acceptance Criteria

1. THE Theme (`games/spirit-board/theme.ts`) SHALL hold the new screen tokens and the changed values of design.md "Tokens", and every other token SHALL keep its value.
2. THE Game_Screen SHALL draw and show every text in the Screen_Font with the weights of design.md "Font" (700, 600 or 500), with no italic, no uppercase transform and no wide letter-spacing.
3. THE Game_Phone SHALL look exactly as before this spec: it keeps IM Fell, and the two phone CSS places that read `room` and `wood` SHALL read the new phone tokens `phoneShadow` and `phonePressed` that hold the old values. (Changed by the spirit-board-phone-look spec, 2026-11-26: the Game_Phone now uses the kit look, Fredoka and no IM Fell; the tokens phoneShadow and phonePressed are removed.)
4. THE HTML body background of `clients/spirit-board/index.html` SHALL equal the new `room` value `#1b1038`; the one of `clients/spirit-board/phone/index.html` SHALL stay `#07060a` and equal `phoneShadow`. (Changed by the spirit-board-phone-look spec, 2026-11-26: the phone HTML body background is now #1b1038 (was #07060a).)
5. THE page background SHALL keep a relative luminance of at most 0.05 (spirit-board-look Requirement 1.3).

### Requirement 2: Lobby

**User Story:** As a host, I want the lobby to look like a kit screen, so that it is clear and friendly.

#### Acceptance Criteria

1. WHILE the Phase is Lobby, THE left and middle lobby columns SHALL each be a Kit_Panel over the Lobby_Art (this replaces the `overlayBg` panel of lobby-art Requirement 2.4).
2. THE title SHALL be weight 700 in `ghostWhite` with a flat `tileFoot` shadow; the task line SHALL be in `ghostDim`.
3. THE three rule lines SHALL each start with a moon number bubble (CSS counter) and SHALL read: "One of you reads the signs aloud.", "Another listens and moves the pointer.", "Together, spell the ghost's name."
4. THE QR_Card SHALL be a `ghostWhite` card with the QR on the left and "Scan to join", "Room code" and the code on the right, with its small tilt.
5. THE player list SHALL be a Seat_Shelf: four columns, one candle per Slot with the slot number in `ink` on the wax and the name under the shelf. A connected Player's candle is lit (wax, flame, glow); a `"dropped"` Player's candle is at 45 % with no glow and keeps "reconnecting"; an empty Slot is a dashed outline with no flame. Slots 5 to 8 add more seats in the same grid.
6. THE Option_Row buttons SHALL be pills with a `tileFoot` fill and a `pillLine` border; the pressed button SHALL have a `moon` fill with `ink` text.
7. THE Start button and the "Play again" button SHALL be pumpkin pills with `ink` text and a flat `pumpkinDark` bottom edge; WHILE disabled they SHALL be at 45 % opacity.
8. THE keyboard focus ring SHALL be 3 px `slime`.
9. WHILE no human Player has joined, THE middle panel SHALL show the Wait_Hint in `ghostDim` in the gap of the two hidden choice rows; WHILE one or more human Players have joined, the Wait_Hint SHALL be hidden.
10. THE lobby SHALL still fit a 1280 x 720 window with 8 Players with no scroll bar and no overlap (spirit-board-look Requirement 6.11).

### Requirement 3: Round screen texts

**User Story:** As a player, I want the round texts in the kit look, so that the round matches the lobby.

#### Acceptance Criteria

1. THE Corner_Title SHALL use the Screen_Font in `ghostWhite`; THE Corner_Room SHALL use the Screen_Font in `moon`; THE Round_Status_Line SHALL be in `ghostDim`.
2. THE "server full" and Phantom join failure messages SHALL be in `ghostDim`.

### Requirement 4: Room, Board and Planchette

**User Story:** As a player, I want the board to look like the wooden board of the lobby picture, so that the round is warm and clear.

#### Acceptance Criteria

1. THE Board SHALL be caramel wood (`wood`) with a few thick grain lines, a flat drop shadow (`shadow`, 12 units down), a 5-unit `ink` outline (Lost: `roomLost`), one `boardRim` rim line, no glow on the border, and a corner radius of 32 units.
2. THE letters A-Z, YES and NO SHALL be drawn in the Screen_Font weight 600 in `boardGold` (moon); Dark_Letters in `darkLetter`; Spelled_Letters in `ghostWhite`; the blank underlines, the divider and the moon ornament in `boardRim`.
3. THE Planchette SHALL have the Planchette_Shape, inside the same 132 x 168 box, with the Glass_Window centre at the pointer as before; pumpkin wood gradient (`planchetteWoodLight` to `planchetteWoodDark`), a 5-unit `ink` outline, a 6-unit `moon` lens ring, the glass highlight in `goldCream`, a filled arrow in `planchetteArrow`, and a flat shadow in `ink` at 40 % moved 4 right and 10 down.
4. WHILE the Phase is Playing or Won, THE room SHALL show the Room_Stars over the room fill and under the Fog; WHILE the Phase is Lobby or Lost, the Room_Stars SHALL NOT be drawn.
5. WHILE the Phase is Playing or Won, THE room SHALL draw the Night_Shade over the room fill and the Room_Stars, with opacity `NIGHT_SHADE_MAX × Drawn_Intensity`, and the Room_Stars SHALL fade to `1 − NIGHT_STAR_FADE × Drawn_Intensity` of their opacity. (In Won the Drawn_Intensity eases back to 0, so the room slowly gets cozy again.)
6. THE Night_Shade SHALL change only as fast as the Drawn_Intensity already changes (no new motion), and the largest luminance change it can make SHALL be below the Flash_Guard limit `FLASH_MIN_CHANGE` (0.1).
7. THE Night_Shade and the Room_Stars SHALL NOT be drawn over the Board, the Planchette, the Heart, the Candle or any text.

### Requirement 5: Candle, Heart and ends

**User Story:** As a player, I want the candle, heart and end screens to be cartoon-like, so that they match the kit.

#### Acceptance Criteria

1. THE Candle SHALL have `wax` wax and drips, `waxShade` shade and drip edge, a 4-unit `ink` outline, and a `pumpkinDark` dish with a 4-unit `ink` outline and a `pumpkin` rim line. Burn-down, flicker, stub, smoke, ember and glow SHALL NOT change.
2. THE Cost_Text SHALL be Screen_Font weight 700 in `danger` with a steady `room` shadow.
3. THE Heart SHALL keep its path and colours, with a 5-unit `ink` outline (Lost: `roomLost`) and, when not Lost, one fixed `ghostWhite` highlight at 45 %. Neither pulses.
4. THE Won text SHALL be Screen_Font weight 600 (no italic); THE text "The candle died" SHALL be Screen_Font weight 700.
5. THE Ghost_Figure SHALL keep its box, rise, float, halo and fade, with one smooth tail that curves to a point (no torn edge), round eyes with a small `ghostWhite` dot, a smile arc, and two `ghostBlush` cheeks at 55 %. `GHOST_OPACITY` SHALL be 0.85.
6. THE jump scare SHALL NOT change.

### Requirement 6: Kept behaviour

**User Story:** As a developer, I want the change to stay inside the look, so that nothing else breaks.

#### Acceptance Criteria

1. THE game rules, messages (except the two rule lines of 2.3 and the new Wait_Hint), sounds, layout logic and the Game_Phone SHALL NOT change.
2. THE Cracks, Wood_Face, Red_Edge, Frenzy_Tint, Blackout, Board_Shake, wrong-lock flash and jump scare SHALL keep their behaviour, with the new colours only.
3. EVERY Flash_Guard test SHALL still pass with the new colours; no dark effect SHALL reach a change of 0.1, and every red effect SHALL stay on the same side of `RED_MIN_CHANGE` as before.
4. THE text contrast of design.md "Checked numbers" SHALL hold (4.5:1 for text, 3:1 for large text and letters on wood; Lost letters between 1 and 1.5).
5. `SCREEN_CSS` SHALL still hold no `url(`, no `@import` and no colour literal; every colour is a `var(--c-…)` from `themeVars()`.
6. THE change SHALL add no new dependency. THE tests that pin the old values SHALL be updated in the same task that changes the code.

## Decisions

User, 2026-11-25 ("i agree to your suggestion"):

1. The phone gets the same look later, in a separate small spec. Not now. (Changed by the spirit-board-phone-look spec, 2026-11-26: done, in the spirit-board-phone-look spec.)
2. Shorter rule lines 2 and 3 (Requirement 2.3).
3. Won ghost opacity 0.6 -> 0.85.
4. Keep the caramel board `#6b3d1c`; a lighter board pushes crack glow and Wood_Face over the flash limit.
5. Lobby with 0 players shows the Wait_Hint.
6. Lost jump scare: unchanged.
7. Candle glow slightly grey-pink on purple: fine, `glow` unchanged.
8. The round background was too empty: add the Room_Stars.
9. The Planchette looked like a map pin: use the Planchette_Shape.
10. "Cozy start, creepy end": the Night_Shade, driven by the existing Drawn_Intensity. Look only, no rule change.

This spec replaces these lines of other specs; notes were added there: spirit-board-look requirements Theme_Fonts (screen part), "gold small capitals" and "cream italics" lobby texts (6.1, 6.7, 6.9, 12.6), Seat_Row list (6.5), Planchette and Glass_Window glossary (brass, teardrop), Dark_Letter "brown-grey", brass divider (8.6) and dish (10.1), Ghost_Figure "torn lower edge" and Won-phase figure (11.2), "The candle died" in small capitals (13.6); spirit-board-look design `GHOST_OPACITY`, `darkLetter`; lobby-art Requirement 2.4.

No property-based tests; every criterion is a fixed example test or a Chrome look check by Claude.
