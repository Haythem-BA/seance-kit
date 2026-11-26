# Requirements Document

## Introduction

This spec gives Ghost Run (the TV screen and the phone) the same "Fun Halloween" kit look as the front page, the lobby pictures and the Spirit Board screen (spirit-board-kit-look spec). Today the play view is a sewing world (felt, a button moon, pin cushions, a spool, a pocket) in Londrina Solid and Figtree, and the phone is blue felt with capital letters. After this spec the play view is the purple graveyard night of the Ghost Run lobby picture (a smiling moon, a violet far hill, a green near hill with a fog line, grass, tombstones and a lit gate), the ghosts have the kit ghost face, every text is in Fredoka, and pumpkin orange means "you act here".

The look was made as an in-browser mockup (7 TV frames at 1280 x 720 and 16 phone frames at 390 x 844). Its decisions were taken on 2026-11-25 (see Decisions). All values are copied into this spec folder (`design.md`, and the mockup CSS in `mockup-css.css` for reference), so the spec needs nothing outside the repo.

Only the look changes. The rules, every position and size of a thing on the screen, the sounds and every motion number stay. Three kinds of text change: "pocket" becomes "gate", and the capital-only texts become sentence case. The flash limits of the ghost-run-screen spec (Requirement 8) and of the ghost-run-phone spec still hold.

This spec needs the phone-kit-look spec (`kit/look/phone-kit.ts`) for its phone task.

The checkpoint for this spec is that `.kiro/hooks/check.sh`, `npx tsc --noEmit` and `npx vitest --run` all pass from the workspace root.

## Glossary

- **Game_Screen**, **Game_Phone**, **Ghost**, **Shroud**, **Gap_Tape**, **Team_Marker**, **Obstacle**, **Door**, **Snag_Flash**, **Stat_Plate**, **Start_Button**, **Lobby_Art**: as in the ghost-run-screen, ghost-run-phone and lobby-art specs.
- **Kit_Look**: The agreed look: purple night, Fredoka, flat kit panels, `ink` cartoon outlines, pumpkin for actions, moon for state.
- **Kit_Font**: Fredoka (variable, weights 300 to 700), file `clients/public/fonts/Fredoka-Variable.ttf` (already in the repo). Stack `"Fredoka", "Trebuchet MS", sans-serif`.
- **Night_Scene**: The new play background: flat `denim` sky, sparkle stars, the Smiling_Moon, the far hill, the near hill with its fog line, the grass ground.
- **Smiling_Moon**: The moon of the lobby picture drawn with flat fills: halo discs, the disc, a highlight, craters, closed eyes, a smile and cheeks.
- **Kit_Ghost_Face**: Two oval `ink` eyes each with one `linen` dot, an `ink` smile, two `blush` cheeks, an `ink` body outline and a soft white highlight arc. It replaces the two eyes with two dots each.
- **Tombstone**: The new Obstacle drawing (72 x 88) at the old Obstacle place.
- **Gate**: The new Door drawing: a stone arch (88 x 108) with a warm light inside, at the old Door place. Also the small Gate_Icon on the Gap_Tape.
- **Moon_Rope**: The thread drawn as a `moon` line over a wider `ink` line.
- **Kit_Pill**: A lobby text box: `tilePanel` fill, radius 14, an inner 2 px `tileLine` line.

## Requirements

### Requirement 1: Tokens, font and page

**User Story:** As a player, I want Ghost Run to use the kit colours and font, so that it looks like the rest of the kit.

#### Acceptance Criteria

1. THE Theme (`games/ghost-run/theme.ts`) SHALL hold the changed values and the new tokens of design.md "Tokens"; `LOBBY_ART`, `SEAT_NAMES`, `SCENE` and `GHOST_BODY_PATH` SHALL NOT change.
2. THE Theme header SHALL say that a colour is `#rrggbb` or `#rrggbbaa`, and `theme.test.ts` SHALL accept both forms.
3. EVERY Ghost Run text on the Game_Screen and the Game_Phone SHALL use the Kit_Font with the weights of design.md "Font"; Londrina Solid and Figtree SHALL no longer be loaded.
4. THE Snag_Flash tint SHALL use the new token `snagTint` (`#d63a45`, the old `red`), so its colour does not change.
5. THE HTML body background SHALL be `#2d1a5c` on `clients/ghost-run/index.html` and `#1b1038` on `clients/ghost-run/phone/index.html`.
6. THE page buttons SHALL be pumpkin with `ink` text and no border; a disabled page button SHALL be `tileFoot` with `linenShade` text; the keyboard focus ring SHALL be 3 px `slime`.

### Requirement 2: Night_Scene

**User Story:** As a player, I want the run to happen in the graveyard of the lobby picture, so that the lobby and the run are one world.

#### Acceptance Criteria

1. THE sky SHALL be a plain `denim` fill with no felt texture.
2. THE 12 stars SHALL keep their places and scroll; every third star (`i % 3 === 0`) SHALL be a four-point sparkle of radius 6 in `moonLight` at 0.8, the others a dot of radius 1.7 in `moonLight` at 0.6.
3. THE moon SHALL be the Smiling_Moon at the same centre (872, 150) with radius 46, with the values of design.md section 2; it SHALL have no ring and no holes.
4. THE far hill SHALL be `hill` with no dashed line; THE near hill SHALL be `farHill` with its top edge stroked twice in `fogGlow` (width 22 at 0.14, width 7 at 0.3).
5. THE ground SHALL be `plum`, the pads `groundPad` rounded rects of radius 14 with no dashed outline, and the ground line `grassLight` at 0.5, width 3, dash 12 9.
6. THE end view stage background SHALL be six star dots over `denim`, with no felt dots; the lobby stage stays transparent over the Lobby_Art.
7. THE scroll factors, positions and ghost shadows SHALL NOT change.

### Requirement 3: Ghosts, Moon_Rope and Shroud

**User Story:** As a player, I want the ghosts to be the cute kit ghost, so that they are the same on the TV, the lobby, the end screen and my phone.

#### Acceptance Criteria

1. EVERY Ghost on the Game_Screen (run, lobby seats, end art) and the Game_Phone badge SHALL have the Kit_Ghost_Face of design.md section 3, with the outline widths of that section; the dashed stitch and the patch SHALL NOT be drawn.
2. THE face numbers SHALL come from one source, `games/ghost-run/look/ghost-face.ts`, for the canvas and the SVG drawings.
3. THE name tag SHALL be a pill (radius 10.5) 6 units wider than before, with a 2-unit `ink` outline and `600 13px` text.
4. THE thread SHALL be the Moon_Rope: the same path stroked first in `ink` at width 8, then in `moon` at width 4.5; the knots SHALL be `moon` with an `ink` outline.
5. THE Shroud body SHALL be stroked with a solid rim in `SHROUD.dashedOutline` (width 1 in path space, no dash, no inset); the patch SHALL NOT be drawn; the eyes, mouth and teeth SHALL NOT change.
6. EACH Shroud hand SHALL be stroked twice: in `SHROUD.dashedOutline` at width 16, then in `SHROUD.body` at width 11.
7. THE ghost poses, wobble, lean, hop and the rope path SHALL NOT change.

### Requirement 4: HUD, Tombstone and Gate

**User Story:** As a player, I want the HUD and the things on the track to fit the graveyard, so that the run reads at a glance.

#### Acceptance Criteria

1. THE Gap_Tape SHALL keep its box, with radius 12, a `moon` fill, ticks in `ink` at 0.4, the dark part up to the Team_Marker clipped to the rounded bar, and a 3-unit `ink` outline.
2. THE Team_Marker SHALL be `linen` with a 3-unit `ink` outline.
3. THE Pocket icon SHALL be replaced by the Gate_Icon at the same place (design.md section 4).
4. THE HUD title SHALL read "Ghost Run" in `600 28px` with no letter-spacing; THE clock SHALL be `700 30px` in `moon`; THE gap text SHALL be `500 15px` in `linen` at full opacity.
5. THE gap text SHALL read "· N m to the gate" (was "to the pocket").
6. THE Door SHALL be drawn as the Gate at the same x and y, with no 1.7 scale (design.md section 4).
7. EVERY Obstacle SHALL be drawn as a Tombstone at the same x and y (design.md section 4).
8. THE Tombstone SHALL have no cross or other religious sign (user, 2026-11-26).
8. THE Obstacle and Door positions and the draw ranges SHALL NOT change.

### Requirement 5: Lobby

**User Story:** As a host, I want the lobby texts to be easy to read on the picture, so that players can join fast.

#### Acceptance Criteria

1. THE lobby title SHALL read "Ghost Run" and sit with the tagline each on a Kit_Pill (design.md section 5).
2. THE QR card SHALL be `linen`, radius 16, with a flat `tileFoot` edge and no dashed red border.
3. THE room code SHALL be on a Kit_Pill in `moon`, `700 28px`, letter-spacing 0.06em.
4. THE three rule lines SHALL sit on one rule panel (326, 158, 578 x 184, radius 20), with `moon` number bubbles and `ink` numbers.
5. THE lobby thread SHALL be the Moon_Rope; THE seat ghosts SHALL have the Kit_Ghost_Face; an empty seat SHALL be a dashed `linenShade` outline.
6. THE Phantom tag SHALL be a dashed `linenShade` pill on `tilePanel`; a player tag SHALL be a pill in its seat colour with an `ink` ring.
7. THE notice SHALL be on a Kit_Pill and SHALL be hidden while its text is empty; THE hint SHALL be on a Kit_Pill placed 44 px from the right.
8. THE Start_Button SHALL be a pumpkin pill (radius 999) with `700 26px` `ink` text, a flat 5 px `pumpkinDark` edge and no dashed inner border; WHILE disabled it SHALL be `tileFoot` with `linenShade` text and a `pillLine` inner line.
9. THE lobby texts, element order and click behaviour SHALL NOT change, except the title text.

### Requirement 6: End view

**User Story:** As a player, I want the end screen to show how we did in the same look, so that the round ends well.

#### Acceptance Criteria

1. THE end title SHALL read "Escaped!" or "Caught!" in `700 96px` (line height 112) `linen` with a flat `tileFoot` shadow; THE end line SHALL be `500 24px` `linenShade`.
2. THE escaped end lines SHALL say "through the gate" instead of "in the pocket" (design.md section 6).
3. THE Stat_Plates SHALL be `tile` with radius 16 and an inner `tileLine` line, the value `700 30px` `moon` and the label `600 18px` `linenShade`; the third plate SHALL be `moon` with `ink` value and label.
4. THE "Another run" button SHALL look like the enabled Start_Button.
5. THE escaped end art SHALL show the big Gate on a grass mound with the four ghosts standing in its light (design.md section 6); THE caught end art SHALL keep its places with the new ghost and Shroud drawings.
6. THE end view SHALL have no animation (ghost-run-screen Requirement 7.9).

### Requirement 7: Phone

**User Story:** As a player, I want my phone to look like the kit, so that it matches the TV.

#### Acceptance Criteria

1. THE Phone_Style SHALL be `phoneKitCss(…)` with this game's colours and the Kit_Font, followed by the Ghost Run block of design.md section 7.
2. THE ghost badge SHALL have the Kit_Ghost_Face with outline 3 and viewBox `-2 -2 64 76`; THE flick arrow SHALL be `pumpkin` with a 5-unit `ink` outline and round joins; THE knot SHALL be `moon` (width 6) over `ink` (width 12).
3. THE phone texts SHALL be sentence case: "You are a ghost", "I'm ready", "Flick up to jump", "Tap to jump", "Snagged!", "Escaped!", "Caught!".
4. THE kit flash layer on the Game_Phone SHALL be at `SNAG_FLASH_OPACITY` = 0.29 (was full strength).
5. THE game view SHALL keep a maximum width of 390 px (steering `look-and-motion.md`).
6. THE flick brightness feedback, the Flash_Limiter and every phone timing SHALL NOT change.

### Requirement 8: Kept behaviour

**User Story:** As a developer, I want the change to stay inside the look, so that nothing else breaks.

#### Acceptance Criteria

1. THE rules, the Phantoms, the sounds, every position and size of a drawn thing (except the Tombstone, Gate and tag sizes of Requirements 3 and 4) and every number in `look/motion.ts`, `look/flash.ts` and `constants.ts` SHALL NOT change.
2. `look/flash.test.ts` and `phone/flash-limiter.test.ts` SHALL pass unchanged.
3. THE text contrast of design.md "Checked numbers" SHALL hold (4.5:1 for text, 3:1 for large text and shapes).
4. EVERY new colour of this spec SHALL come from `theme.ts` (steering `look-and-motion.md`); the fixed colours of the spool and the pin cushion in `draw-hud.ts` and the two of the felt tile in `draw-scene.ts` SHALL be gone.
5. THE change SHALL add no new dependency. THE tests that pin the old values or texts SHALL be updated in the same task that changes the code.

## Decisions

The user chose the graveyard world on 2026-11-25 ("pocket" → "gate" in the texts). The other decisions were taken overnight 2026-11-25 (user: "take Fable's recommended pick" for every open decision):

1. The world: the play view becomes the graveyard of the lobby picture (tombstones, gate, smiling moon, rope). (User's own choice.)
2. Words: "gap 2 m · 6 m to the gate" and the four end lines "… through the gate. Still tied.". "Thread" and "snag" stay.
3. No capitals-only text (the kit rule): "Ghost Run", "Escaped!", "Caught!", and the phone texts of Requirement 7.3. Tests pin these strings and are updated.
4. Ghost face: the Kit_Ghost_Face replaces the two eyes with two dots, in all four places.
5. Seat colours get lighter so they read on the night: red `#ff6b6b`, mustard `#ffc93c`, mint `#4fd8a8`. Names stay.
6. Phone snag flash at 29 % (the same strength as the Spirit Board phone), not 100 %.
7. Lobby texts on Kit_Pills and the three rules on one panel, so every text passes 4.5:1 on the picture (not a darker shade over the whole picture).
8. End screen, won: the four ghosts stand in the light of a big gate.
9. No game header on the phone start and join views (it needs a new builder; left out).
10. The sky and the page are both the flat `#2d1a5c`, so a window that is not 16:9 shows no bars; no canvas gradient.

This spec replaces lines of other specs; notes were added there: ghost-run-screen (introduction, glossary and Requirements 1 to 8 where they name the Stitchwork look, felt, stitches, the button moon, the pin cushion, the spool, the pocket, mustard, linen plates or the old fonts), ghost-run-polish Requirement 1 and the End lines, ghost-run-feel Requirement 2.3 (Eye_Pair), ghost-run-phone Requirements 1 to 6 (colours, fonts, capital texts, badge, arrow, knot), lobby-art Requirement 3.4 (denim background).

No property-based tests; every criterion is a fixed example test or a Chrome look check by Claude.
