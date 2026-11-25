# Requirements Document

## Introduction

Haunted Canvas is a new game where everyone paints one picture together. The players first vote on their phones for an outline picture. Then the big screen shows a shared white canvas. Each player aims their phone at the screen like an air mouse (the kit Point_Input, spec `point-input`) and holds a pad on the phone to paint. Each player picks a colour, a brush size and a speed on the phone.

There is no winner, no round and no timer while painting. The screen has "New picture" (back to the vote) and "Clear all". Players can join at any time.

The game is a new folder `games/haunted-canvas/`, wired like `games/ghost-run/` and shown as a live game in the game picker. It uses the simple White_Theme (white pages, dark text, grey cards, orange accent, the Nunito font) from the mockups W_Pick, W_Paint, W_PhoneJoin, W_PhoneVote, W_PhonePaint and W_PhoneSettings. The White_Theme replaces look A for this game only (Requirement 9). (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the game now uses the purple kit night, with only the canvas as white paper with an ink outline, the Fredoka font, pumpkin for main actions and moon for state.)

## Glossary

- **Canvas_Screen**: The big screen of Haunted Canvas (`games/haunted-canvas/screen.ts`). It runs the Canvas_Host.
- **Canvas_Phone**: The phone part of Haunted Canvas (`games/haunted-canvas/phone.ts`).
- **Canvas_Host**: The screen-side state owner in `games/haunted-canvas/host/`. It holds the phase, the vote and the brushes, and sends the messages.
- **Phase**: `"vote"` or `"paint"`.
- **Picture**: One of the 7 entries of the Picture_List, in this order: Pumpkin, Ghost, Bat, Haunted House, Black Cat, Witch Hat, Blank. Each has a name and an outline (SVG path data in a 120 × 120 box). Blank has no outline on the canvas.
- **Picture_Vote**: A kit Open_Vote (`vote-open` command) whose 7 Choices are the Picture names in list order. Choice index = Picture index.
- **Vote_Time**: 10 seconds. It starts at the first counted vote of a Picture_Vote.
- **Brush**: What one player paints with: a colour, a size, a speed, a Point_Value and a down flag.
- **Brush_Colours**: The 6 colours, in this order: Orange `#f08a24`, Black `#1a120c`, Purple `#8a4fd8`, Green `#4fae5a`, Bone white `#f3ecd8`, Yellow `#f2c230`.
- **Brush_Sizes**: Small, Medium and Big.
- **Brush_Input**: The `input` array the Canvas_Phone sends at 30 Hz: `[x, y, down, colour, size]`.
- **Player_Dot**: The mark of one player on the canvas: a filled circle while painting, a hollow ring while only pointing, with the player's name under it.
- **Paint_Layer**: The pixels that the players have painted on the canvas. The outline is drawn above it.
- **Settings_Sheet**: The phone sheet "Your brush" with Speed and Size.
- **White_Theme**: The look of this game: the colours and the font in `games/haunted-canvas/theme.ts`, copied from the W_ mockups. Accent orange `#f08a24` with tint `#fff4e8`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the PALETTE now holds the kit look: page `#1b1038`, canvas paper `#ffffff`, text ghost-white `#f4f0ff`, pumpkin `#ff8a24`, moon `#f3d98a`, tile tint `#3b2c6e`, ink `#2a1300`.)
- **Join_Header**: The game's header above the shell's join form (logo, title, room line, heading, line, motion note). The page entry gives it to the Phone_Shell with the `joinHeader` option of `startPhoneShell`.

## Requirements

### Requirement 1: Game folder and registration

**User Story:** As a party host, I want Haunted Canvas in the game picker, so that I can start it like the other games.

#### Acceptance Criteria

1. THE game SHALL live in `games/haunted-canvas/` with the same entries as `games/ghost-run/`: `game.yaml`, `constants.ts`, `theme.ts`, `screen.ts`, `phone.ts`, and the folders `rules/`, `host/`, `screen/`, `phone/`, `look/`, so that `bash .kiro/hooks/new-game-check.sh haunted-canvas` passes.
2. THE game SHALL be registered at every Ghost Run registration point: the picker list (`clients/picker/games.ts`, status `"live"`, `href` `"/haunted-canvas/"`), the redirect list (`server/static-files.ts`: `/haunted-canvas` and `/haunted-canvas/phone`), the Vite build map, the two page entries (`clients/screen/haunted-canvas.ts`, `clients/phone/haunted-canvas.ts`) and the two HTML pages under `clients/haunted-canvas/`.
3. THE game SHALL NOT change any file under `games/ghost-run/`, `games/spirit-board/` or `kit/`, and SHALL NOT change the picker entries of the other games.
4. THE game SHALL use no name from `.kiro/trademarks.txt` and no franchise name. The outline pictures SHALL be the game's own simple SVG paths, copied from the mockup.

### Requirement 2: Picture vote on the screen

**User Story:** As a group, we want to vote for the picture we paint, so that everyone has a say.

#### Acceptance Criteria

1. WHEN the Canvas_Screen starts, THE Canvas_Host SHALL be in Phase `"vote"`, SHALL broadcast a Picture_Vote, and THE Canvas_Screen SHALL show the Pick view: the title "Haunted Canvas", the line "Vote on your phone. The picture with the most votes opens.", a grid of the 7 Picture cards, and a card with "Scan to join", the QR code and the Room_Code.
2. WHEN a player's `vote` event for the open Picture_Vote arrives, THE Canvas_Host SHALL count it as that player's vote, replacing any earlier vote of the same player, and THE Pick view SHALL show one dot in that player's Brush colour on the voted card.
3. THE Pick view SHALL mark the card or cards with the most votes with the orange border and the orange tint, and SHALL show "Voting ends in" and the whole seconds left once the Vote_Time runs. Before the first vote it SHALL show "Waiting for a vote" and no number. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the lead card has a moon ring and the lighter tile tint `#3b2c6e`.)
4. WHEN the Vote_Time ends, OR every connected player has a counted vote, THE Canvas_Host SHALL close the Picture_Vote, choose the Picture with the most votes, and go to Phase `"paint"`. IF two or more Pictures share the most votes, THEN THE Canvas_Host SHALL choose one of them with its random source.
5. WHILE the Vote_Time runs, THE Canvas_Host SHALL broadcast the whole seconds left once per second, so the phones can show it.
6. THE Canvas_Host SHALL ignore a `vote` event with a wrong vote id or a Choice index outside 0 to 6.

### Requirement 3: Phone vote view

**User Story:** As a player, I want to pick a picture on my phone, so that I can vote without looking for a button on the big screen.

#### Acceptance Criteria

1. WHEN the Canvas_Phone receives a Picture_Vote, THE Canvas_Phone SHALL show the Vote view: the label "<name> · vote", the title "Pick a picture", the line "You can change your vote until time runs out.", and a two-column grid of 7 cards, each with its outline picture and its name.
2. WHEN the player taps a card, THE Canvas_Phone SHALL send the kit `vote` event for it through the kit Vote_Input, and the card SHALL show as marked (orange border and tint, `aria-pressed="true"`) once the send was `"sent"`. A tap on another card SHALL move the mark. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the marked card has a moon ring and the lighter tile tint `#3b2c6e`.)
3. THE Vote view SHALL show "Your vote:" with the marked Picture name, and "Ends in" with the seconds left while the screen sends them.
4. THE Vote view cards SHALL be at least 44 × 44 CSS pixels, and the grid SHALL fit without a sideways scroll at page widths of 320 and 390 CSS pixels in portrait.

### Requirement 4: Shared canvas on the screen

**User Story:** As a group, we want to see everyone's brush and paint on one big canvas, so that we paint the picture together.

#### Acceptance Criteria

1. WHILE the Phase is `"paint"`, THE Canvas_Screen SHALL show the Paint view: a white canvas card on the left with the chosen Picture's outline drawn above the Paint_Layer, and a side column with "Painting" and the Picture name, the player list, the hint "Point your phone like a TV remote. Hold your thumb down to paint.", the buttons "New picture" and "Clear all", and the QR code with "Join anytime" and the Room_Code. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the white canvas card now has a 5 px ink `#2a1300` outline and a flat shadow on the purple page.)
2. FOR EACH connected player with a valid Brush_Input, THE Canvas_Screen SHALL draw a Player_Dot at the Brush Point_Value mapped onto the canvas: filled in the Brush colour with a white ring and a thin dark edge while down, a white dot with a ring in the Brush colour while not down, sized by the Brush size, with the player's name in a dark pill under it. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the thin edge is ink `#2a1300`, and the name pill is white text on ink.)
3. WHILE a player's Brush is down in two following frames, THE Canvas_Screen SHALL paint a round line in the Brush colour and size on the Paint_Layer from the earlier drawn position to the new one.
4. THE Canvas_Screen SHALL move each drawn Player_Dot part of the way toward its latest Point_Value on each animation frame, and SHALL NOT jump straight to it (`realtime.md`, "Screen side").
5. THE player list SHALL show, for each connected player, a colour swatch sized by the Brush size, the name, and "painting" while down or "pointing" while not down.

### Requirement 5: Phone paint view

**User Story:** As a player, I want to choose my colour and paint by holding my thumb down, so that painting feels like a spray can.

#### Acceptance Criteria

1. WHEN the Canvas_Phone receives the paint message, THE Canvas_Phone SHALL show the Paint view: "Painting · " and the Picture name, the player's name, a gear button labelled "Brush settings", the 6 Brush_Colours as round buttons in a three-column grid, a large pad with the text "Hold to paint", and the button "Center my brush".
2. WHEN the Paint view opens, THE Canvas_Phone SHALL center the Point_Input, and SHALL start the Point_Input with the Orientation_Grant (`grants.tilt`) the first time (Aim pointing, point-input group 5).
3. WHILE the Paint view shows, THE Canvas_Phone SHALL call `link.setInput` with the Brush_Input each time the Point_Value, the down flag, the colour or the size changes.
4. WHILE a finger holds the pad, THE Canvas_Phone SHALL set down to 1 and show the pad text "Painting…", and SHALL set down to 0 when the finger lifts, is cancelled, or the view changes.
5. WHEN the player taps a colour, THE Canvas_Phone SHALL make it the Brush colour and mark it (`aria-pressed="true"`). The first colour SHALL be `slot mod 6` of the player's slot.
6. WHEN the player taps "Center my brush", THE Canvas_Phone SHALL call `center()` of the Point_Input.
7. WHILE the Point_Input mode is a fallback mode, THE pad SHALL say "Drag to paint", and a finger drag on the pad SHALL move the dot with the Point_Input `drag` call and paint while the finger is down.
8. Every button and the pad SHALL be at least 44 × 44 CSS pixels, and the view SHALL fit without a sideways scroll at 320 and 390 CSS pixels in portrait.

### Requirement 6: Brush settings sheet

**User Story:** As a player, I want to change my brush size and how fast my dot moves, so that I can paint fine lines or big areas.

#### Acceptance Criteria

1. WHEN the player taps the gear button, THE Canvas_Phone SHALL show the Settings_Sheet over the Paint view with the title "Your brush", a preview dot, the summary text (for example "Medium brush · Normal speed"), a Speed group (Slow, Normal, Fast) with the hint "How far your dot moves when you turn the phone.", a Size group (Small, Medium, Big), and a "Done" button.
2. WHEN the player taps a Speed option, THE Canvas_Phone SHALL call `setSpeed` of the Point_Input with it and mark it. The default SHALL be Normal. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the marked option is moon fill with ink text.)
3. WHEN the player taps a Size option, THE Canvas_Phone SHALL make it the Brush size, mark it and send it in the next Brush_Input. The default SHALL be Medium. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the marked option is moon fill with ink text.)
4. WHEN the player taps "Done", THE Canvas_Phone SHALL close the Settings_Sheet. While the sheet is open, the down flag SHALL be 0.
5. THE Settings_Sheet SHALL use `role="dialog"`, and each option SHALL expose its pressed state with `aria-pressed`.

### Requirement 7: New picture, Clear all and joining

**User Story:** As a party host, I want to clear the canvas or pick a new picture, and let late friends join, so that the game keeps going all evening.

#### Acceptance Criteria

1. WHEN "Clear all" is pressed on the screen, THE Canvas_Screen SHALL empty the Paint_Layer and keep the Phase, the Picture and the Brushes.
2. WHEN "New picture" is pressed on the screen, THE Canvas_Host SHALL empty the Paint_Layer, go to Phase `"vote"` and broadcast a new Picture_Vote with a new vote id.
3. WHEN a player joins or rejoins, THE Canvas_Host SHALL send that player privately the current Phase: the open Picture_Vote (and the seconds left, when the Vote_Time runs) or the paint message with the Picture index.
4. WHEN a player leaves or drops, THE Canvas_Screen SHALL remove that player's Player_Dot, list row and vote, and SHALL keep the paint the player made.
5. THE phones SHALL have no "New picture" or "Clear all" control.

### Requirement 8: Messages and safety

**User Story:** As a developer, I want the game to use the kit messages and ignore bad data, so that a broken phone cannot break the screen.

#### Acceptance Criteria

1. THE game SHALL use only the existing protocol types (`input`, `event`, `broadcast`, `private`), the kit vote commands and events, and the game messages of the design. It SHALL add no type to `MESSAGES` in `kit/sync/messages.ts`.
2. IF a Brush_Input does not have exactly 5 finite numbers, OR x or y is outside 0 to 1, OR down is not 0 or 1, OR colour is not a whole number from 0 to 5, OR size is not a whole number from 0 to 2, THEN THE Canvas_Host SHALL ignore it and keep that player's last Brush.
3. THE Canvas_Phone SHALL ignore a game message it cannot parse, and SHALL show every name and label with `textContent`, never `innerHTML`.
4. THE game SHALL add no screen flash, no sound and no vibration.

### Requirement 9: White theme

**User Story:** As a party host, I want Haunted Canvas in a simple white look, so that the picture and the colours are easy to see. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the look is now the purple kit night with a white paper canvas.)

#### Acceptance Criteria

1. THE Canvas_Screen and THE Canvas_Phone SHALL use the White_Theme of the mockups W_Pick, W_Paint, W_PhoneJoin, W_PhoneVote, W_PhonePaint and W_PhoneSettings. THE game SHALL NOT use look A, the IM Fell English fonts or the vignettes any more. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the pages now use the kit look (purple night, only the canvas is white paper).)
2. Every colour and font name in the game's look SHALL come from `games/haunted-canvas/theme.ts` (`PALETTE`, `FONTS`) or from the Brush_Colours. The 6 Brush_Colours SHALL stay the same.
3. THE game SHALL load the font Nunito (weights 400, 600, 700, 800) from Google Fonts. While it loads, or when it fails, THE pages SHALL use `system-ui, sans-serif`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the game loads Fredoka from the repo (`clients/public/fonts/Fredoka-Variable.ttf`, with FontFace); Nunito is no longer loaded and no request goes to another site; weights 800 become 700 and 700 become 600.)
4. THE lead vote card, the marked vote card, the marked Speed and Size options, and the primary buttons ("Touch to start", "Join", "New picture", "Done") SHALL use the accent orange `#f08a24`; marked cards and options SHALL also use the tint `#fff4e8`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the lead and marked vote cards use a moon ring and tile tint `#3b2c6e`; marked Speed and Size options are moon fill with ink text; pumpkin `#ff8a2a` is only for the main actions (New picture, Touch to start, Join, Done) and the dashed pad edge.)
5. THE name tag under a Player_Dot SHALL be a dark pill (`#1d1d1f`) with white text. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the name tag is white text on ink `#2a1300`.)
6. THE White_Theme SHALL NOT change the look of Spirit Board or Ghost Run, and THE game SHALL NOT change `clients/phone/shell.ts` or `clients/phone/join-form.ts`.

### Requirement 10: Phone join view

**User Story:** As a player, I want a clear join page on my phone, so that I only type my name and know the phone will ask for motion.

#### Acceptance Criteria

1. WHEN the Phone_Shell shows the join view, THE Canvas_Phone page SHALL show the Join_Header above the join form: a small pumpkin logo, "Haunted Canvas", the line "Room <CODE>" when the page address has `?room=`, the heading "What is your name?" and the line "It shows next to your brush on the big screen." (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the logo box and text use the kit colours (text ghost-white `#f4f0ff`, second text `#c9bfe8`) on the purple phone page.)
2. THE join view SHALL show, at the bottom of the page under the Join button, a note card with the text "You point your brush by moving the phone. Allow motion when the phone asks."
3. WHILE the page address has a room code AND the join form shows no message, THE page SHALL hide the room code field. WHEN the address has no room code, OR the form shows a rejection message, THE page SHALL show the room code field.
4. THE start view ("Touch to start") SHALL show the logo row and the motion note, but not the heading "What is your name?" or its line.
5. THE name field label "Your name" SHALL stay in the page for screen readers, and SHALL be hidden on screen, because the heading says it.
6. THE Join_Header SHALL be built with `textContent` and `createElementNS` only, and SHALL be given to the shell with the existing `joinHeader` option, with no change to the shell.

## Decisions

- **Aim grip text (user, 2026-11-23).** The Point_Input now aims like a TV remote (point-input group 5), so the pad line says "Point the phone like a TV remote" and the game passes `grants.tilt`.

- **No lobby and no Start button.** The vote opens when the screen starts. Players join at any time, also while painting, so a Start step adds nothing.
- **Vote_Time starts at the first vote.** With no players, the vote waits. 10 seconds, or less when every connected player has voted.
- **Ties are random.** The Canvas_Host takes `random` as an argument, so tests stay fixed.
- **No Phantoms.** Painting needs real hands. Solo play works with one phone.
- **Colour, size and down travel in `input`.** One 30 Hz array keeps the screen in sync with no extra events.
- **Default colour by slot.** `slot mod 6`, so the first players get different colours. The vote dots use the same colour.
- **Settings live in memory.** Speed and size reset on reload. Brush type is not in this version.
- **White theme (user, 2026-11-23).** The user chose the simple white theme (mockups W_Pick, W_Paint, W_PhoneJoin, W_PhoneVote, W_PhonePaint, W_PhoneSettings) for Haunted Canvas on 2026-11-23. It replaces look A for this game only. Spirit Board and Ghost Run keep their looks. The texts that the white mockups changed (vote line, vote label, screen hint) are taken from the mockups. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the look is now the kit look, see the haunted-canvas-kit-look spec.)
- **Screen smoothing kept (user, 2026-11-23).** A test without the screen smoothing felt only a little smoother, so the user chose to keep it simple and follow `realtime.md` "Screen side". Task 8.1 (remove the smoothing) was built, then reverted (commit 103b8f8), and is taken out of the plan.
- **Fonts.** Nunito comes from Google Fonts, the font in the white mockups. The IM Fell English files stay in `clients/public/fonts/` for Spirit Board. The `/new-game` rule about a new font applies only to the `/new-game` command, not to this hand-written game. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the font is now Fredoka from the repo; Nunito is no longer loaded.)
- **The vote footer stays.** The W_PhoneVote mockup shows no "Your vote:" and "Ends in" footer, but Requirement 3.3 keeps it, styled in the White_Theme.
