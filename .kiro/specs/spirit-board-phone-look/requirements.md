# Requirements Document

## Introduction

This spec gives the Spirit Board phone (the Game_Phone) the kit look that the Spirit Board TV screen got in the spirit-board-kit-look spec (its Decision 1: "the phone gets the same look later, in a separate small spec"). Today the phone is a brown, near-black page in IM Fell with gold small capitals and brass borders. After this spec it is the purple kit night in Fredoka, with the shared phone parts of the phone-kit-look spec, one kit panel per role, the cartoon seat candle of the TV lobby, and pumpkin for "you act here".

The look was made as an in-browser mockup (20 phone frames at 390 x 844) and its decisions were taken on 2026-11-25 (see Decisions). All values and the CSS are copied into this spec folder, so the spec needs nothing outside the repo.

Only the look of the Game_Phone changes. Roles, inputs, texts, sounds and every motion value stay, except one: the phone flash layer opacity goes from 0.35 to 0.29, so the signal flash stays under the flash limit on the lighter page. The Game_Screen does not change.

This spec needs the phone-kit-look spec (`kit/look/phone-kit.ts`).

The checkpoint for this spec is that `.kiro/hooks/check.sh`, `npx tsc --noEmit` and `npx vitest --run` all pass from the workspace root.

## Glossary

- **Game_Phone**, **Game_Screen**, **Role_View**, **Role_Header**, **Guide_Dial**, **Drag_Pad**, **Spirit_Glass**, **Shake_Button**, **Heart_Button**, **Clue_Card**, **Fake_Tell**, **Clue_Blink**, **Grant_Dots**, **Seat_View**, **Flash_Guard**: as in the spirit-board-look and spirit-board specs.
- **Phone_Kit_Css**: `phoneKitCss(c, fontStack)` from `kit/look/phone-kit.ts` (phone-kit-look spec).
- **Kit_Font**: Fredoka, the Screen_Font that the Game_Screen already loads (`loadScreenFont`).
- **Seat_Candle_Look**: The cartoon candle of the TV lobby seats: `wax` with a `waxShade` side, a 3 px `ink` outline, a `pumpkinDark` dish with an `ink` edge, an `ink` wick.
- **Role_Panel**: One kit panel per held Role: `tile` fill, radius 20, a soft `shadow`, a 2 px inner `tileLine` line.

## Requirements

### Requirement 1: Tokens, font and page

**User Story:** As a player, I want my phone to use the kit colours and font, so that it matches the TV.

#### Acceptance Criteria

1. THE Theme (`games/spirit-board/theme.ts`) SHALL hold the changed phone values and the two new tokens of design.md "Tokens"; every other token SHALL keep its value.
2. `PHONE_FLASH_OPACITY` (`look/motion.ts`) SHALL be 0.29 (was 0.35); every other Motion_Value SHALL keep its value.
3. THE Game_Phone SHALL load the Kit_Font with `loadScreenFont` instead of `loadThemeFonts`; no page of the game SHALL use IM Fell any more.
4. THE HTML body background of `clients/spirit-board/phone/index.html` SHALL be `#1b1038` and equal `phoneBg`.
5. THE page background SHALL keep a relative luminance of at most 0.05 (spirit-board-look Requirement 1.3).

### Requirement 2: Shared parts and the candle

**User Story:** As a player, I want the start, join and waiting views to look like the other kit phones, so that the kit feels like one product.

#### Acceptance Criteria

1. `PHONE_CSS` SHALL start with the Phone_Kit_Css, called with the `var(--c-…)` colours of design.md section 2 and the font `var(--f-screen)`.
2. THE old `PHONE_CSS` rules for the page, `#app`, headings, `p`, `label`, `button`, `input`, sections, the start view, the join form, the join message, the upright note, the away overlay and the grants SHALL be removed (the Phone_Kit_Css covers them).
3. THE join header, candle, Seat_View, end, waiting and watcher texts and the Grant_Dots SHALL have the rules of design.md section 2 ("Part A").
4. THE candle SHALL have the Seat_Candle_Look in px sizes; its flame, sway, glow and smoke animations and the three candle `@keyframes` SHALL NOT change.
5. THE `.signal-flash` rule SHALL keep `opacity: var(--m-phone-flash-opacity)`.
6. `PHONE_CSS` SHALL hold no `url(`, no `@import`, no `@media` and no colour literal; every colour SHALL be a `var(--c-…)` from `themeVars()`.

### Requirement 3: Role views

**User Story:** As a player, I want my role card to be clear and friendly, so that I know what to do at a glance.

#### Acceptance Criteria

1. EACH held Role SHALL be a Role_Panel with "Your role" in `ghostDim`, the role name in 30 px white, a 2 px `pillLine` divider and the instruction in 18 px `ghostWhite` (design.md section 3, "Part B").
2. THE Clue_Cards SHALL be dark `tileFoot` cards with a 5 px `moon` left edge and 22 px `ghostWhite` text; THE Fake_Tell flick SHALL turn the card `fakeTell`.
3. THE Drag_Pad SHALL have a 3 px dashed `pumpkin` edge on `tileFoot`; THE Shake_Button SHALL be a pumpkin button with `ink` text and a flat `pumpkinDark` edge.
4. THE Spirit_Glass SHALL have a 5 px `moon` rim with a 3 px `ink` outline.
5. THE Heart_Button SHALL have a 4 px `ink` outline and a 48 px heart sign; its colours, its resting glow and its pulse SHALL NOT change.
6. THE Clue_Blink, the Fake_Tell timing, the heart pulse classes and the two heart `@keyframes` SHALL NOT change.
7. `phoneShadow` and `phonePressed` SHALL be removed from the Theme when nothing reads them.

### Requirement 4: Guide_Dial

**User Story:** As the Guide, I want the dial to look like the TV board, so that I see the same planchette on both.

#### Acceptance Criteria

1. THE Guide_Dial SHALL keep its 200 x 200 canvas and geometry, and draw the disc in `wood`, two rings in `woodGrainLine` at width 2, a `boardRim` rim at radius 89 width 4, an `ink` outline at radius 96 width 4, the crosshair and inner circle in `boardRim` at width 1.5, and the small planchette in `pumpkin` with a 3 px `ink` outline and the `goldCream` highlight.

### Requirement 5: Kept behaviour

**User Story:** As a developer, I want the change to stay inside the look, so that nothing else breaks.

#### Acceptance Criteria

1. THE roles, inputs, texts (including "Won: …" and "Lost: …"), sounds and the Game_Screen SHALL NOT change.
2. EVERY Flash_Guard test SHALL still pass; the signal flash layer over the page or a Role_Panel SHALL change the relative luminance by less than 0.1 (design.md "Checked numbers").
3. THE text contrast of design.md "Checked numbers" SHALL hold (4.5:1 for text, 3:1 for shapes).
4. THE change SHALL add no new dependency. THE tests that pin the old values SHALL be updated in the same task that changes the code.

## Decisions

Taken overnight 2026-11-25 (user: "take Fable's recommended pick" for every open decision):

1. Phone page colour: the kit night `#1b1038` with `#2d1a5c` at the top. This reverses spirit-board-kit-look Requirement 1.4 (the phone page stayed `#07060a`): the TV is now purple and Fredoka, and the phone was the last brown, serif page of the kit.
2. Font: Fredoka on the phone, no small capitals, no italic. The two IM Fell files stay in `clients/public/fonts/` for a later clean-up.
3. Signal flash 0.35 → 0.29 (`PHONE_FLASH_OPACITY`), the one motion value that changes, so the flash stays under the 0.1 limit on the purple page.
4. Fake flick violet `#7a5cc8` → `#7355c2`, so the white clue text passes 4.5:1 during the flick.
5. Clue cards are dark, not white paper, for the flash reason (a white card that turns violet would be a change of about 0.7).
6. The candle becomes the TV seat candle (Seat_Candle_Look), sized in px; same flame motion.
7. Heart_Button: `ink` outline instead of the pink border, and a bigger heart sign (48 px). The pulse and the reds do not change.
8. Open: the end texts stay "Won: EDITH" / "Lost: EDITH" (look only). The mockup notes they are dry next to the TV ("You found the spirit: EDITH", "The candle died"); the user can decide to change the words later.
9. Shared CSS: the phone uses the one shared Phone_Kit_Css (phone-kit-look Decision 1).

This spec replaces these lines of other specs; notes were added there: spirit-board-kit-look Requirements 1.3 and 1.4 (and the phone lines of its design: `phoneShadow`, `phonePressed`, the phone HTML colour); spirit-board-look Theme_Fonts (phone part), Requirement 1.4 (small capitals) for the phone, the glossary Role_Header, Guide_Dial and Spirit_Glass, Requirements 17.3, 17.4 and 17.12, the Role_View look in Requirement 18, and the design value of the flash layer opacity (0.35).

No property-based tests; every criterion is a fixed example test or a Chrome look check by Claude.
