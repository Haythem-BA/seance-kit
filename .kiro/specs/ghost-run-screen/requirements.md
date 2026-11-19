# Requirements Document

## Introduction

This spec draws the Ghost Run big screen in the Stitchwork look: felt, linen thread, linen ghosts and a button moon. It replaces the text stub drawing in `games/ghost-run/screen.ts` with a canvas scene for play, a DOM lobby and DOM end screens.

The Round_Host, the pure rules in `games/ghost-run/rules/`, `games/ghost-run/constants.ts` and the phone stub are not changed by this spec. The screen reads the Round_Host view and state and draws them. It does not compute game results. Files changed by this spec are limited to `games/ghost-run/` (new look, theme and screen files and their tests), `clients/screen/ghost-run.ts`, the Ghost Run page HTML, and tests.

All coordinates are in a 960 x 540 scene that scales to the window. The numbers below come from the ghost-run-screen brief and are final.

## Glossary

- **Screen**: The big shared display that runs `games/ghost-run/screen.ts`.
- **Phone**: A player's controller.
- **Stitchwork**: The look of this spec: felt, thread, linen ghosts and a button moon, with light flat shapes and dashed stitch lines.
- **Theme**: The file `games/ghost-run/theme.ts`. It holds colours, fonts and shape constants and imports nothing.
- **Scene**: The 960 x 540 drawing area used for the play view, the lobby and the end screens.
- **Round_Host**: The screen-side module in `games/ghost-run/host/` that owns the lobby, the round loop and the view.
- **Host_View**: The object `host.view` with `phase`, `waiting`, `joinFailed`, `humans` and `state`.
- **Round_State**: The state from the rules, with `time`, `gap`, `distance`, `ghostCount`, `course`, `credits`, `resolved`, `slowUntil`, `doorDistance`, `doorVisible`, `snags`, `cleanWaves` and `result`.
- **Ghost**: One of the four ghosts, with index 0 to 3. Index 0 is the front ghost, drawn rightmost.
- **Front_Ghost**: The ghost at index 0.
- **Seat_Colour**: The colour of a ghost index from `SEAT_COLOURS`: red for 0, mustard for 1, mint for 2, sky-white for 3.
- **Shroud**: The large dark pursuer at the left edge of the play scene, and the mini Shroud on the gap tape.
- **Gap_Tape**: The mustard ruler at the top of the play scene that shows the gap.
- **Team_Marker**: The linen circle on the Gap_Tape that shows the team position.
- **Obstacle**: A pin cushion on the ground. Obstacle i is the element at `course[i]`.
- **Drawn_Value**: A value the Screen draws. It moves toward the latest Round_State value each frame.
- **PX_PER_M**: 32 scene pixels per metre.
- **FRONT_X**: 740 scene pixels, the x of the Front_Ghost.
- **GHOST_SPACING_PX**: `GHOST_SPACING_S * BASE_SPEED_MPS * PX_PER_M`, which is 89.6 scene pixels.
- **Snag_Visual**: The visual state of a ghost that has `credits[i][k]` false from time `t0 + k * GHOST_SPACING_S + JUMP_WINDOW_S` for SNAG_SLOW_S seconds.
- **Snag_Flash**: The one soft linen-red tint over the whole play scene that marks a snag.
- **Flash_Level**: The alpha of the Snag_Flash tint, from 0 to 0.25.
- **Lobby_View**: The DOM lobby, shown when `host.view.phase` is `lobby`.
- **End_View**: The DOM end screen, shown when `host.view.phase` is `ended`.
- **Stat_Plate**: A linen rounded rectangle of 330 x 50 scene units that shows one result number and its label.
- **Pocket**: The stitched pocket at the end of the round, shown on the gap tape and the end screen.
- **Start_Button**: The mustard button that calls `host.start()`.
- **Another_Run_Button**: The button that calls `host.playAgain()`.
- **Shell**: The Screen_Shell part passed in as `shell`, with `drawQr`, `info` and `onInfo`.

## Requirements

### Requirement 1: Theme, fonts and screen contract

**User Story:** As a player, I want the screen to use the Stitchwork palette and fonts, so that the game looks like felt and linen and not like a spirit board.

#### Acceptance Criteria

1. THE Theme SHALL define these colours: denim `#2B3F73`, hill `#3A5391`, far hill `#1E2B55`, plum `#2A2350`, ground pad `#352C63`, linen `#F3E7CF`, linen shade `#D9C9A8`, ink `#1B1B33`, mustard `#F6BC3A`, red `#D63A45`, mint `#35B39A` and sky-white `#D3EAFF`.
2. THE Theme SHALL export `SEAT_COLOURS` as the list red, mustard, mint and sky-white, in ghost index order 0 to 3.
3. THE Theme SHALL define the Shroud colours body `#17132E`, dashed outline `#6C5FB0`, patch `#2E2559`, linen `#F3E7CF` and mouth `#8A1E3C`.
4. THE Theme SHALL import no DOM API and no other module, so that tests can read it in Node.
5. WHEN the Screen starts, THE Screen SHALL load `/fonts/LondrinaSolid-Black.ttf` as the font family "Londrina Solid" and `/fonts/Figtree-Variable.ttf` as the font family "Figtree", using FontFace, and SHALL add each font to the document after it loads.
6. IF a font fails to load, THEN THE Screen SHALL keep the fallback stacks `"Londrina Solid", "Arial Black", Impact, sans-serif` for titles and `Figtree, system-ui, sans-serif` for text, and SHALL keep the round running.
7. THE Ghost Run page CSS SHALL use only the Londrina Solid and Figtree fonts and the colours in the Theme.
8. THE files in `games/ghost-run/` SHALL import only from `kit/lobby`, `kit/sync`, `kit/inputs`, `kit/outputs`, `kit/phantoms` and their own folder, and SHALL NOT import from `kit/look`.
9. THE Screen SHALL keep the existing host creation in `mountGhostRunScreen`, SHALL keep the `dispose()` function, SHALL call `host.start()` from the Start_Button and SHALL call `host.playAgain()` from the Another_Run_Button.
10. THE `GhostRunScreenParts` type SHALL add a `shell` part of type `Pick<ScreenShell, "drawQr" | "info" | "onInfo">`, and `clients/screen/ghost-run.ts` SHALL pass the Shell in that part.

### Requirement 2: Scrolling felt scene and smoothing

**User Story:** As a player, I want the play scene to scroll smoothly as the run goes on, so that the ghosts seem to run and the team can read the gap without jerky jumps.

#### Acceptance Criteria

1. WHILE the Host_View phase is `playing`, THE Screen SHALL draw the scene in this order: denim sky with felt texture, stars, moon, far hill, near hill, ground with pads and ground line, shadows, ghosts, obstacles, thread, the Snag_Flash tint and the HUD.
2. THE Screen SHALL draw the felt texture as a 7 x 7 pattern tile, created once in an offscreen canvas and applied with `createPattern` over the denim sky and the ground.
3. THE Screen SHALL draw about 12 stars as 2 px linen "x" stitches at 45 % opacity, and SHALL scroll them at the Front_Ghost distance rate multiplied by the fixed factor 0.05.
4. THE Screen SHALL scroll the far hill at 0.15 times the ground position, and the near hill at 0.3 times the ground position, where the ground position moves at `distance * PX_PER_M` scene pixels.
5. WHILE the Front_Ghost is in a Snag_Visual, THE Screen SHALL scroll the scene at 0.6 times its normal speed.
6. WHEN a new Round_State arrives, THE Screen SHALL move each Drawn_Value for distance, gap and ghost offsets toward the new value by a part of the difference on each animation frame, and SHALL NOT set a Drawn_Value directly to the new value except at the start of a round.
7. THE Screen SHALL scale the smoothing step by the frame time, so that the Drawn_Value moves 25 % of the remaining difference per 16.67 ms of frame time.
8. WHILE the Host_View phase is `playing`, THE Screen SHALL draw at most one frame per animation frame request, and SHALL use frame time from `requestAnimationFrame` for all motion.

### Requirement 3: Ghosts, name tags and thread

**User Story:** As a player, I want to see my ghost, its name and the thread that ties the team, so that I know who is running and when the thread snags.

#### Acceptance Criteria

1. THE Screen SHALL draw each ghost with the ghost body path `M0,72 L0,30 A30,30 0 0 1 60,30 L60,72 q-7.5,-10 -15,0 q-7.5,-10 -15,0 q-7.5,-10 -15,0 q-7.5,-10 -15,0 Z` filled with its Seat_Colour, at scale 1.15, with its feet at about y 430.
2. THE Screen SHALL place ghost k at x = `FRONT_X - k * GHOST_SPACING_PX`.
3. THE Screen SHALL draw each ghost with a dashed stitch line along the same path in ink at 50 % opacity, width 2.2, dash 5 3.5, round caps, drawn with translate (4.8, 5) and scale 0.84.
4. THE Screen SHALL draw each ghost with a patch rectangle at (33, 45) of size 14 x 11 with corner radius 1.5, in ink at 16 % opacity, rotated -8 degrees about (40, 50).
5. THE Screen SHALL draw each ghost with two eyes as ink circles of radius 5.6 at (21, 29) and (39, 29), each with two linen dots of radius 1 at x offsets -1.7 and +1.7.
6. THE Screen SHALL draw a name tag above each ghost as a rounded rectangle with corner radius 3 and height 21, with width `12 + 5.5 * characters` and a minimum width of 34, in its Seat_Colour, with the ghost name in Figtree 800 at 13 px in ink, centred.
7. THE Screen SHALL take each ghost name from the Host_View players in slot order, and SHALL show the name "Phantom" for a ghost played by a Phantom.
8. WHILE the thread is drawn, THE Screen SHALL draw a linen rope of width 4.5 with round caps and joins, as a smooth curve through each ghost's hand point at its top centre plus 43 scene pixels in y.
9. WHILE the thread is slack, THE Screen SHALL sag the rope about 12 scene pixels between neighbouring ghosts with a quadratic curve.
10. WHILE a ghost is in a Snag_Visual, THE Screen SHALL draw the thread straight and tight, lean that ghost back by about +14 degrees, and wobble it by about ±8 degrees at 2 cycles per second.
11. THE Screen SHALL draw a knot at each hand point as a linen circle of radius 5.5 with a 2 px ink outline.

### Requirement 4: Shroud, gap tape, clock and door

**User Story:** As a player, I want to see the Shroud closing in, the gap and the time left, so that I know how close the team is to being caught.

#### Acceptance Criteria

1. THE Screen SHALL draw the Shroud at the left edge at scale 6.2 with its translate about (-56, 1.6), with the body in Shroud body colour, a dashed outline in `#6C5FB0` width 1 dash 3 2.2, the patch, two linen ears and a mouth with linen zig-zag teeth, using the shapes in the brief.
2. WHILE the Round_State gap is shown, THE Screen SHALL draw two reaching hands in Shroud body colour from the Shroud toward the Front_Ghost, and SHALL move the hands closer to the Front_Ghost as the Drawn_Value of gap decreases.
3. THE Screen SHALL draw the Gap_Tape at x 290 to 770 and y 28 to 52 as a rounded rectangle of corner radius 3, filled mustard, with ruler ticks every 20 scene pixels, where every 5th tick is 14 px tall and the others are 8 px tall, with ink lines of width 1.5.
4. THE Screen SHALL scale the Gap_Tape at 24 scene pixels per metre, and SHALL fill the tape at 20 metres.
5. THE Screen SHALL fill the part of the Gap_Tape between the mini Shroud and the Team_Marker with the dark colour `#17132E`, and SHALL place the mini Shroud at the left end of the Gap_Tape at scale 0.5 and translate (275, 20).
6. THE Screen SHALL place the Team_Marker at x = `290 + min(gap, 20) * 24` as a linen circle of radius 9 with a 2 px ink outline at y 40.
7. THE Screen SHALL draw a Pocket icon at the right end of the Gap_Tape with the path `M762,24 h30 v20 q0,12 -15,13 q-15,-1 -15,-13z`, filled `#3A5391`, with a dashed linen outline of width 2 and dash 4 3.
8. THE Screen SHALL draw the text "GHOST RUN" at (28, 50) in Londrina Solid at 30 px in linen with letter-spacing 1.
9. THE Screen SHALL draw centred at x 545 and y 76 the text `gap N m` in Figtree 600 at 14 px in linen at 90 % opacity, with N the gap rounded to whole metres, and WHEN `doorDistance` is set, THE Screen SHALL append ` · M m to the pocket`, where M is `max(0, doorDistance - distance)` rounded to whole metres.
10. THE Screen SHALL draw the clock at (932, 50), right-aligned, in Londrina Solid at 30 px in linen, showing the time left as `m:ss` from `max(0, ROUND_S - time)`, rounded down to whole seconds.
11. THE Screen SHALL change the clock text at most once per second.
12. WHEN `doorVisible` is true, THE Screen SHALL draw a stitched spool at x `FRONT_X + (doorDistance - distance) * PX_PER_M` and y 444, at scale 1.7, with its spool body and flanges in the colours and shapes of the brief, and SHALL slide it in from the right edge of the scene.

### Requirement 5: Obstacles, jumps and snag motion

**User Story:** As a Human_Ghost player, I want to see each pin obstacle reach my ghost and my jump clear it, so that I can judge the timing and see when a snag happens.

#### Acceptance Criteria

1. THE Screen SHALL draw the pin cushion for obstacle i at x `FRONT_X + (course[i].t0 - time) * BASE_SPEED_MPS * PX_PER_M` and y 444, with the body, stitch dashes, base and five pins of length between 62 and 86 scene pixels with white heads of radius 10, as given in the brief.
2. WHILE obstacle x is between -80 and 1040, THE Screen SHALL draw that obstacle, and SHALL NOT draw an obstacle outside that range.
3. WHILE `credits[i][k]` is true and `|time - (t0 + k * GHOST_SPACING_S)| <= JUMP_WINDOW_S`, THE Screen SHALL lift ghost k along a smooth arc with a height of up to 90 scene pixels, using a sine over the 0.6 s window.
4. WHEN `credits[i][k]` is false and `time` is at or after `t0 + k * GHOST_SPACING_S + JUMP_WINDOW_S`, THE Screen SHALL show ghost k in a Snag_Visual for SNAG_SLOW_S seconds, with the ghost on the ground, leaning back and wobbling as in Requirement 3.10.
5. THE Screen SHALL derive every jump and Snag_Visual from the Round_State values and their times, and SHALL NOT draw any jump or snag that the Round_State does not support.
6. WHEN the Screen first detects a Snag_Visual for each (obstacle, ghost) pair in a round, THE Screen SHALL start one Snag_Flash for that pair, as described in Requirement 8.

### Requirement 6: Lobby with QR code, rule lines and seat row

**User Story:** As a host, I want the big screen to show the room code, the rules and the seats before a run, so that friends can join and know what to do.

#### Acceptance Criteria

1. WHILE the Host_View phase is `lobby`, THE Lobby_View SHALL show the title "GHOST RUN" in Londrina Solid at 72 px in linen at left 56 and top 24, and below it the text "Four little ghosts. One thread. Run." in Figtree 600 at 22 px in linen at 80 % opacity.
2. WHILE the Host_View phase is `lobby`, THE Lobby_View SHALL show a QR card of linen, 236 px square with corner radius 8, containing a dashed red inner border of 2 px with dash 7 5 and a 196 px QR canvas drawn with `Shell.drawQr` for the room URL.
3. WHEN `Shell.info()` returns a room code, THE Lobby_View SHALL show the text "Room" followed by the room code in Londrina Solid at 30 px in mustard with letter-spacing 2, under the QR card.
4. WHEN `Shell.onInfo` reports a new room, THE Lobby_View SHALL redraw the QR canvas and the room code.
5. WHILE the Host_View phase is `lobby`, THE Lobby_View SHALL show three rule lines, each with a linen circle of radius 19 holding the number 1, 2 or 3 in Londrina Solid at 26 px in ink, and the text in Figtree 600 at 23 px in linen, at x 346 and y 192, 250 and 308: "Flick your phone up to jump.", "One after another, like a wave." and "Miss it and the thread snags the whole team."
6. WHILE the Host_View phase is `lobby`, THE Lobby_View SHALL show a seat row at y 412 to 460 with four ghost slots on a wavy linen thread of width 4 along the path `M400,452 Q470,476 540,452 Q610,476 680,452 Q750,476 820,452`.
7. WHILE the Host_View phase is `lobby`, THE Lobby_View SHALL show each connected human in its ghost slot as a solid ghost in its Seat_Colour with a name tag, and SHALL show each empty slot as a dashed linen ghost outline with stroke 2.4, dash 5 4 at 60 % opacity with the text "Phantom".
8. WHILE the Host_View phase is `lobby`, THE Lobby_View SHALL show the hint "Empty seats run as Phantoms · Press Start" in Figtree 600 at 14 px in linen at 70 % opacity at the bottom right.
9. WHILE the Host_View phase is `lobby`, THE Lobby_View SHALL show the Start_Button in mustard with ink text in Londrina Solid at 32 px, a corner radius of 6, and a stitched dashed inner outline.
10. WHILE the Host_View `humans` count is 0, THE Start_Button SHALL be disabled and SHALL show the text "Waiting for a phone...".
11. WHILE the Host_View `waiting` flag is set, THE Lobby_View SHALL show the text "The ghosts are joining...".
12. WHILE the Host_View `joinFailed` flag is set, THE Lobby_View SHALL show the text "The ghosts could not join. Press Start to try again.".
13. WHEN the Start_Button is pressed and it is enabled, THE Screen SHALL call `host.start()`.

### Requirement 7: End screens with three stat plates

**User Story:** As a player, I want a clear end screen that shows whether the ghosts escaped and the numbers of the run, so that the team can see how it went.

#### Acceptance Criteria

1. WHILE the Host_View phase is `ended` and the result outcome is ESCAPED, THE End_View SHALL show the text "ESCAPED!" in Londrina Solid at 112 px in linen at left 56 with its baseline near y 150, and the text "All four in the pocket. Still tied." in Figtree 600 at 24 px below it.
2. WHILE the Host_View phase is `ended` and the result outcome is ESCAPED, THE End_View SHALL draw four ghosts in their Seat_Colours peeking out of the Pocket shape `M540,262 H900 V410 Q900,486 720,496 Q540,486 540,410Z` filled `#3A5391`, with a top band `#1E2B55` and a dashed linen stitch line.
3. WHILE the Host_View phase is `ended` and the result outcome is LOST, THE End_View SHALL show the text "CAUGHT!" in the same style as the ESCAPED title, and the text "The Shroud got the last ghost." below it.
4. WHILE the Host_View phase is `ended` and the result outcome is LOST, THE End_View SHALL draw the Shroud at scale 1.5 on the right side with its reaching hands over the ghosts.
5. WHILE the Host_View phase is `ended`, THE End_View SHALL show three Stat_Plates of 330 x 50 scene units in linen with corner radius 4, each with a number in Londrina Solid at 32 px in ink at the left and a label in Figtree 800 at 18 px in ink right-aligned.
6. WHILE the Host_View phase is `ended`, THE End_View SHALL show the first Stat_Plate with the rounded distance in metres and the label "run", the second with the clean wave count and the label "clean waves", and the third, in mustard, with the snag count and the label "snags".
7. WHILE the Host_View phase is `ended`, THE End_View SHALL show the Another_Run_Button in the style of the Start_Button, with the hint "Start for another run" below it.
8. WHEN the Another_Run_Button is pressed, THE Screen SHALL call `host.playAgain()`.
9. THE End_View SHALL NOT start any Snag_Flash, and each End_View element SHALL change brightness at most once per second.

### Requirement 8: Flash safety

**User Story:** As a player with photosensitivity, I want the screen to flash at most a little and never in a strobe, so that a snag does not cause a seizure risk.

#### Acceptance Criteria

1. WHEN a Snag_Flash starts, THE Screen SHALL raise the Flash_Level from 0 to a peak of 0.25 over 80 ms and lower it back to 0 over 420 ms, drawing the tint in linen-red over the whole play scene.
2. WHILE a Snag_Flash is active, THE Screen SHALL keep the Flash_Level at or below 0.25 at every frame.
3. WHEN a new snag is detected within 500 ms after a Snag_Flash started, THE Screen SHALL NOT start another Snag_Flash.
4. THE Screen SHALL keep the number of Snag_Flash rises through 0.05 in any 1 second window at 3 or fewer.
5. THE Screen SHALL change the brightness of any element at most 3 times per second.
6. THE Screen SHALL change the clock text at most once per second, and SHALL NOT shake the whole scene.
7. THE flash logic SHALL live in `games/ghost-run/look/flash.ts`, which SHALL import no DOM API, so that it can be tested in Node.
8. THE test file `games/ghost-run/look/flash.test.ts` SHALL feed `flashLevel` a worst case of one snag every 50 ms for 10 seconds, sample the level every 16 ms, count the rises through 0.05, and assert that the count is 3 or fewer in any 1 second window and that the peak is 0.25 or less.

## Optional

- A short "boing" sound on each snag, played by the Screen.
- A "WAVE x3" sticker in Londrina Solid at 32 px in mustard, rotated -7 degrees, shown when three waves in a row are clean.
- Tangled-thread art on the CAUGHT end screen, drawn with plain shapes if it stays short.

## Decisions

- The shell is passed to the screen as a new `shell` part in `GhostRunScreenParts`, typed as `Pick<ScreenShell, "drawQr" | "info" | "onInfo">`, so the stub contract and the host creation stay the same.
- Smoothing moves each Drawn_Value by `1 - 0.75^(frameMs / 16.67)` of the remaining difference, which is 25 % per 60 fps frame and stays the same at other frame rates.
- At the start of a round, each Drawn_Value is set to the first Round_State value, so the scene does not slide in from zero.
- The Snag_Visual is derived from `credits` and `time` as the brief says, not from `slowUntil`, so the screen does not need a new field from the host.
- A Snag_Flash starts when the Screen first detects a Snag_Visual for an (obstacle, ghost) pair. Repeated misses inside 500 ms share one flash through the cooldown.
- The flash cooldown is 500 ms, which gives at most 2 flash rises per second.
- The clock shows whole seconds rounded down, and the gap and distance texts show whole metres rounded to the nearest metre.
- The Stat_Plate distance is rounded to the nearest whole metre.
