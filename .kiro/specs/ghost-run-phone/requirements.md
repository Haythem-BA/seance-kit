# Requirements Document

## Introduction

This spec draws the Ghost Run Phone in the Stitchwork look: light, flat shapes on denim, linen text, mustard buttons and linen ghosts in their seat colours. It replaces the text stub in `games/ghost-run/phone.ts` with Phone views for each state of a round: Ready, Play, Tap mode, Snagged, Watch and the round end. (Changed by the ghost-run-kit-look spec, 2026-11-26: the Phone now uses the shared phone kit look: purple night page with stars, pumpkin buttons, white text fields, Fredoka.)

The Phone keeps the stub's structure. The Phone_Shell still runs the "Touch to start" tap, the join form and the joined view. `mountGhostRunPhone` still starts the Flick_Input after that tap, with the motion grant from the shell. The Round_Host, the rules and the Screen are not changed by this spec.

The `games/ghost-run/phone.ts` file also exports `preparePhonePage`. The page entry calls it before the Phone_Shell starts, so the start and join views get the Phone_Style and fonts too.

Files changed by this spec are limited to `games/ghost-run/phone.ts` and its folder (new view and look files and tests, and the `preparePhonePage` export), `games/ghost-run/theme.ts` (phone-only values), `kit/inputs/flick-input.ts` and its test (Requirement 4), `clients/phone/ghost-run.ts` (calls `preparePhonePage` before the Phone_Shell starts), `clients/ghost-run/phone/index.html`, and tests.

Out of scope: Tilt, hang back, pull, shake rescue and Knot Dead Yet.

## Glossary

- **Phone**: A player's controller. It runs the Ghost_Run_Phone page.
- **Screen**: The big shared display that shows the Ghost Run scene.
- **Phantom**: A fake Phone that the Screen runs in solo mode. Phantoms have no Phone views.
- **Phone_Shell**: The shared shell in `clients/phone/shell.ts`. It shows the Touch to start view, the join form and the joined view.
- **Ghost_Run_Phone**: The game part in `games/ghost-run/phone.ts`, exported as `mountGhostRunPhone`.
- **Ghost_Run_Page**: The page entry `clients/phone/ghost-run.ts`, which calls `preparePhonePage` and then starts the Phone_Shell, and its HTML `clients/ghost-run/phone/index.html`.
- **preparePhonePage**: The function exported from `games/ghost-run/phone.ts`. It calls `ensureFonts(doc)` and `injectPhoneStyle(doc)`. The Ghost_Run_Page calls it once per page before the Phone_Shell starts.
- **Phone_Style**: The CSS text in `games/ghost-run/look/phone-style.ts`. `preparePhonePage` adds it to the page through `injectPhoneStyle(doc)`. Only the Ghost Run phone uses it.
- **Ghost_Index**: The 0-based ghost number from the `ghost-index` message. Index 0 is the front ghost, and index 3 is the last ghost in the row.
- **Seat_Colour**: The colour from `SEAT_COLOURS` for a Ghost_Index.
- **Seat_Name**: The colour name from `SEAT_NAMES` for a Ghost_Index: RED, MUSTARD, MINT or SKY-WHITE.
- **Ghost_Badge**: An inline SVG drawing of one ghost. Its path is `GHOST_BODY_PATH` from `theme.ts`, filled with a Seat_Colour.
- **Flick_Input**: The `mountFlickInput` object from `kit/inputs/flick-input.ts`. It counts Jumps.
- **Tap_Mode**: The Flick_Input mode that counts taps. The Flick_Input reports it as mode code 1 in `setInput`.
- **Ready_View**: The view shown after a join, until a Ghost_Index is known.
- **Play_View**: The view shown while the Phone holds a Ghost_Index and the round is running.
- **Snagged_View**: The view shown for 1 second after a `snag` message.
- **Watch_View**: The view shown after a `watch` message.
- **End_View**: The view shown after a `round-end` message.
- **Phone_View**: Any of the views above.

## Requirements

### Requirement 1: Theme, fonts and Phone style

**User Story:** As a player, I want the phone to use the same Stitchwork look as the screen, so that the game feels like one set.

#### Acceptance Criteria

1. THE Ghost_Run_Phone SHALL take every colour from `PALETTE`, `SEAT_COLOURS` and `SHROUD` in `games/ghost-run/theme.ts`, and SHALL NOT define a colour of its own.
2. THE `theme.ts` file SHALL export `SEAT_NAMES` as the list RED, MUSTARD, MINT and SKY-WHITE, in Ghost_Index order 0 to 3.
3. WHEN the Ghost_Run_Page starts, THE Ghost_Run_Page SHALL call `preparePhonePage` with `document` before the Phone_Shell starts, and `preparePhonePage` SHALL call `ensureFonts` with the document and `injectPhoneStyle` with the document, once per page.
4. THE Phone_Style SHALL set the body background to denim `#2B3F73`, the body text colour to linen `#F3E7CF` and the body font to the Figtree text stack from `FONTS`. (Changed by the ghost-run-kit-look spec, 2026-11-26: the body background is the purple night `#1b1038` with a gradient and stars, and the body font is Fredoka.)
5. THE Phone_Style SHALL style every `#app > section` element, the game's Phone_View element, the `.join-form` form and every button so that titles and buttons use the Londrina Solid title stack, and body text uses the Figtree text stack. (Changed by the ghost-run-kit-look spec, 2026-11-26: titles, buttons and text now all use Fredoka.)
6. THE Phone_Style SHALL draw every button with a mustard background, an ink text colour, a 2 px ink outline and a height of at least 56 px. (Changed by the ghost-run-kit-look spec, 2026-11-26: main buttons are now pumpkin.)
7. THE Ghost_Run_Page HTML SHALL set the body background to denim `#2B3F73`, replacing the current `#07060a`. (Changed by the ghost-run-kit-look spec, 2026-11-26: the page background is now the purple night `#1b1038`.)
8. THE Phone_Style SHALL NOT be added to the Spirit Board phone pages, so their current styles stay unchanged.
9. WHEN any Phone_View is shown, THE Phone_View SHALL fit inside a 390 x 664 CSS px viewport with no horizontal scrolling and no vertical scrolling.
10. IF a font fails to load, THEN THE Ghost_Run_Phone SHALL keep the fallback font stacks from `FONTS` and SHALL keep showing Phone_Views.
11. WHILE the Play_View is shown, THE Play_View SHALL fill the whole phone viewport with a minimum height of 100vh, so that a tap anywhere on the screen counts as a jump in Tap_Mode.

### Requirement 2: Ready view

**User Story:** As a player, I want to see that I have joined and wait for the host to start, so that I know when to get ready.

#### Acceptance Criteria

1. WHEN the Phone joins a room and no Ghost_Index is held, THE Ghost_Run_Phone SHALL show the Ready_View.
2. WHILE the Ready_View is shown and no Ghost_Index is held, THE Ready_View SHALL show a linen Ghost_Badge and the text "YOU ARE A GHOST". (Changed by the ghost-run-kit-look spec, 2026-11-26: the badge uses the kit ghost face and the text is "You are a ghost".)
3. THE Ready_View SHALL show a non-interactive badge with the text "I'M READY". (Changed by the ghost-run-kit-look spec, 2026-11-26: the badge is a moon-colour pill and the text is "I'm ready".)
4. THE Ready_View SHALL NOT show any button other than the shell's views.
5. WHEN a `phase` message with `ph` set to "lobby" arrives, THE Ghost_Run_Phone SHALL clear the held Ghost_Index and SHALL show the Ready_View.

### Requirement 3: Play view and flick text

**User Story:** As a player, I want to see my ghost colour, my place in the row and how to jump, so that I can jump at the right time.

#### Acceptance Criteria

1. WHEN a `ghost-index` message with `ghost` set to a number from 0 to 3 arrives, THE Ghost_Run_Phone SHALL store that number as the Ghost_Index and SHALL show the Play_View.
2. WHILE the Play_View is shown in Flick mode, THE Play_View SHALL show a large linen up-arrow, the text "FLICK UP to jump" and a Ghost_Badge in the Seat_Colour of the Ghost_Index. (Changed by the ghost-run-kit-look spec, 2026-11-26: the up-arrow is pumpkin with an ink outline of 5, the text is "Flick up to jump" and the badge has the kit face.)
3. WHILE the Play_View is shown, THE Play_View SHALL show the position text "1st in the row" for Ghost_Index 0, "2nd in the row" for 1, "3rd in the row" for 2 and "4th in the row" for 3.
4. WHEN a `ghost-index` message arrives with a `ghost` value that is not a number from 0 to 3, THE Ghost_Run_Phone SHALL ignore the message and SHALL keep the current view.
5. THE Ghost_Run_Phone SHALL keep the Ghost_Index across a reconnect in the same page, so that a reconnected Phone during a round shows the Play_View again without a new `ghost-index` message.
6. THE Ghost_Run_Phone SHALL start the Flick_Input with `mountFlickInput` after the Touch to start tap and the shell's motion grant, as the stub does.

### Requirement 4: Tap mode

**User Story:** As a player whose phone blocks motion, I want to jump by tapping, so that I can still play the round.

#### Acceptance Criteria

1. THE `kit/inputs/flick-input.ts` file SHALL accept an optional `onMode` callback in its dependencies, and SHALL call `onMode` with the new mode each time the Flick_Input mode changes.
2. THE `kit/inputs/flick-input.ts` file SHALL NOT call `onMode` after `stop()` has been called.
3. WHEN the Flick_Input reports Tap_Mode, THE Play_View SHALL show the text "TAP TO JUMP" and SHALL NOT show the text "FLICK UP to jump" or the up-arrow. (Changed by the ghost-run-kit-look spec, 2026-11-26: the text is now "Tap to jump" and "Flick up to jump".)
4. WHILE the Play_View is in Tap_Mode, THE Play_View SHALL treat the whole screen as the jump button, so that each tap on the screen counts one Jump.
5. WHEN the Flick_Input changes from Tap_Mode to flick mode, THE Play_View SHALL show the flick text and the up-arrow again.
6. WHILE the Phone is in Ready_View, Snagged_View, Watch_View or End_View, THE Ghost_Run_Phone SHALL show no jump text.
7. THE `kit/inputs/flick-input.ts` file SHALL accept an optional `countTaps` gate in its dependencies and SHALL count a page tap only while `countTaps` returns true, and THE Ghost_Run_Phone SHALL pass a `countTaps` gate that returns true only while the Play_View is shown, so that taps on the Join button or the name field are not counted as Jumps.

### Requirement 5: Snagged view

**User Story:** As a player, I want a clear snag message for one second, so that I know the thread caught me.

#### Acceptance Criteria

1. WHEN a `snag` message arrives while a Ghost_Index is held, THE Ghost_Run_Phone SHALL show the Snagged_View for 1000 ms and then return to the Play_View.
2. WHEN a `snag` message arrives while no Ghost_Index is held, THE Ghost_Run_Phone SHALL show the Snagged_View for 1000 ms and then return to the Ready_View.
3. WHILE the Snagged_View is shown, THE Snagged_View SHALL show the text "SNAGGED!" and the text "The team is hauling you over". (Changed by the ghost-run-kit-look spec, 2026-11-26: the text is now "Snagged!".)
4. WHILE the Snagged_View is shown, THE Snagged_View SHALL show a tangled-thread knot drawn with inline SVG in linen and ink, and SHALL NOT show any name. (Changed by the ghost-run-kit-look spec, 2026-11-26: the knot is moon colour over ink.)
5. WHEN a `snag` message arrives, THE Ghost_Run_Phone SHALL call the `signal` part once, which plays the snag sound and shows the screen flash. (Changed by the ghost-run-kit-look spec, 2026-11-26: the kit snag flash layer is at 29 % opacity (was 100 %).)

### Requirement 6: Watch view, round end and phone safety

**User Story:** As a player, I want to see the round result and know when I am only watching, so that I know how the round went.

#### Acceptance Criteria

1. WHEN a `watch` message arrives, THE Ghost_Run_Phone SHALL show the Watch_View with the text "You are watching this round".
2. WHEN a `round-end` message arrives with `outcome` set to "ESCAPED", THE Ghost_Run_Phone SHALL show the End_View with the text "ESCAPED!". (Changed by the ghost-run-kit-look spec, 2026-11-26: the text is now "Escaped!".)
3. WHEN a `round-end` message arrives with `outcome` set to "LOST", THE Ghost_Run_Phone SHALL show the End_View with the text "CAUGHT!". (Changed by the ghost-run-kit-look spec, 2026-11-26: the text is now "Caught!".)
4. WHILE the End_View is shown, THE End_View SHALL show the distance from `distance` in whole metres with the label "m run" and the snag count from `snags` with the label "snags". (Changed by the ghost-run-kit-look spec, 2026-11-26: the values are on dark tiles.)
5. WHEN a `round-end` message arrives with a `distance` or `snags` value that is not a number, THE Ghost_Run_Phone SHALL show "0" for that value.
6. THE Ghost_Run_Phone SHALL set the text of every Phone_View from constant strings or from message values with `textContent`, and SHALL NOT use `innerHTML` with message data.
7. WHILE any Phone_View is shown, THE Ghost_Run_Phone SHALL change the brightness of any element at most 3 times per second.
8. WHEN `dispose()` is called, THE Ghost_Run_Phone SHALL stop the Flick_Input, remove its message listener, and clear the Phone_View it drew, and SHALL NOT show any Phone_View after that.

## Decisions

- **Ready colour timing.** The Round_Host sends `ghost-index` only at round start (`round-host.ts`, line 131), not in the lobby. So the Ready_View cannot show a Seat_Name before the round starts. Requirement 2.2 shows a neutral linen ghost until the first `ghost-index` arrives. Showing the colour in the lobby needs a Round_Host change, which this spec does not make.
- **Play switch.** The Play_View starts on `ghost-index`. The Round_Host sends no "playing" phase message, so no other trigger is used.
- **Ghost position text.** Ghost 0 is the front ghost, so it reads "1st in the row".
- **No vibrate on snag.** The tech rule allows haptics only for the player's own tap and the Android jump-scare buzz. So the optional navigator.vibrate on snag is dropped from Requirement 5 (the brief listed it as optional).
- **Snag duration.** The Snagged_View lasts 1000 ms. The knot is static, so no animation timing is set.
- **Ghost_Index kept across reconnect.** The Ghost_Run_Phone object lives for the whole page, so the stored index survives a reconnect. It is cleared only by a lobby `phase` message.
- **Viewport.** 390 x 664 CSS px is the target for "fits a 390 px wide phone". Height is a simple fixed size, not a device list.
- **Button height.** 56 CSS px minimum, which is above the 44 px touch target guideline.
- **Round end fields.** `distance` and `snags` are read as numbers. A non-number shows "0" (Requirement 6.5), so a malformed message never shows raw data. `cleanWaves` is not shown, and the round end view shows only distance and snags.
- **Kit change.** `flick-input.ts` gets two optional dependencies: `onMode` (Requirement 4.1) and `countTaps` (Requirement 4.7). Neither needs new state, because `mode` already exists on the returned object.
- **Pre-round taps gated.** The page-tap listener is live from `createGame`, before the join form, so taps on Join or the name field could count as Jumps. The `countTaps` gate (Requirement 4.7) returns true only while the Play_View is shown.
- **Page style and fonts set before the shell.** `preparePhonePage(doc)` in `games/ghost-run/phone.ts` calls `ensureFonts` and `injectPhoneStyle`. The Ghost_Run_Page calls it before the Phone_Shell starts (Requirement 1.3). It is needed because the Phone_Shell shows the Touch to start view and the join form before `mountGhostRunPhone` runs, so `mountGhostRunPhone` cannot style those views. `mountGhostRunPhone` does not inject style or fonts. `look.ts` is the screen's style and is not changed. Only the Ghost Run page calls `preparePhonePage`, so Spirit Board pages are unaffected (Requirement 1.8).
- **Phone style targets the shell sections.** The start and join sections have no `.start-view` class, because `ghost-run` passes no `joinHeader`. The style targets `#app > section` and the game's Phone_View element (Requirement 1.5).
- **Existing tests.** `games/ghost-run/phone.test.ts` tests the stub's `.ghost-box` and text. Those tests are rewritten for the new views. The `setInput` expectations (`[0, 1]` with no motion grant) stay.
- **Fake Phones.** Phantoms need no Phone view, so no requirement covers them.
