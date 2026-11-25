# Requirements Document

## Introduction

This spec gives the Screen lobby of each game a full-screen picture in the same "Fun Halloween" style as the front page (front-page-look spec), so the step from the front page into a game feels like one product. It makes four changes:

1. Three Lobby_Art pictures are added to the repo, one per game.
2. Spirit Board: in the lobby only, the Lobby_Art replaces the dark room and the Lobby_Candle. The Fog and Dust stay on top. The left column sits on a soft dark panel.
3. Ghost Run: the Lobby_Art fills the whole window behind the lobby stage. The seats, QR card and text do not move.
4. Haunted Canvas: the Lobby_Art fills the window behind the Pick view. The cards stay light, and the title, subtitle and vote status sit on soft light panels. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the cards and the header panels are now dark kit glass, and the shade is dark.)

Only the lobby changes. The play views, end views and phones of all three games do not change. The look was agreed with the user from an in-browser test on 2026-11-24.

The checkpoint for this spec is that `npx tsc --noEmit` and `npx vitest --run` both pass from the workspace root.

## Glossary

- **Lobby_Art**: One 16:9 JPG picture per game, with an empty calm middle: `clients/public/lobby/spirit-board.jpg`, `clients/public/lobby/ghost-run.jpg`, `clients/public/lobby/haunted-canvas.jpg`. Made by the user with an AI image tool, with no text.
- **Cover**: Drawn or shown so the picture fills the whole area, keeps its aspect ratio and is cut at the edges where needed, centred.
- **Art_Shade**: A see-through colour laid over the Lobby_Art so text stays readable.
- **SB_Lobby**: The Spirit Board Lobby_Screen (`games/spirit-board/screen/lobby-view.ts`), shown while the Phase is Lobby.
- **SB_Room**: The Spirit Board room drawing, `drawRoom` in `games/spirit-board/screen/draw/draw-room.ts`.
- **Lobby_Candle**: The big decorative candle on the right of the SB_Lobby (spirit-board-look glossary).
- **GR_Lobby**: The Ghost Run Screen lobby view (`games/ghost-run/screen/lobby-view.ts`).
- **HC_Pick**: The Haunted Canvas Pick view (`games/haunted-canvas/screen/pick-view.ts`), shown while the phase is "vote".
- **Play_Views**: Every Screen view that is not a lobby: Spirit Board Round, Won and Lost; Ghost Run playing and ended; Haunted Canvas paint.

## Requirements

### Requirement 1: Lobby pictures

**User Story:** As a host, I want each game's lobby picture in the repo, so that the lobby looks the same on every machine.

#### Acceptance Criteria

1. THE repo SHALL hold the three Lobby_Art files, each a JPG of 1376 x 768 px and at most 250 KB.
2. THE Lobby_Art SHALL contain no text and no trademarked name from `.kiro/trademarks.txt`.
3. Each game SHALL load its Lobby_Art only by the root-relative path `/lobby/<game id>.jpg`, from one constant in the game folder.

### Requirement 2: Spirit Board lobby

**User Story:** As a player, I want the Spirit Board lobby to look like the front page, so that the game feels part of the kit.

#### Acceptance Criteria

1. WHILE the Phase is Lobby, THE SB_Room SHALL draw the Lobby_Art with Cover over the whole window after the room fill, then the Art_Shade token `lobbyArtShade` over the whole window, then the Fog and the Dust as before.
2. WHILE the Phase is Lobby, THE Game_Screen SHALL NOT draw the Lobby_Candle or the Board_Light round it. `scenePartsFor("lobby", ...)` SHALL return `["room", "fog", "dust", "lobby-art"]`.
3. IF the Lobby_Art has not loaded or fails to load, THEN THE SB_Room SHALL draw the lobby as before this spec minus the Lobby_Candle: room fill, Fog and Dust.
4. WHILE the Phase is Lobby, `.lobby-left` SHALL have the background `var(--c-overlay-bg)`, rounded corners and inner padding, so the title, rules, join URL and warnings stay readable at 4.5:1 (3:1 for large text). (Changed by the spirit-board-kit-look spec (Requirement 2.1): `.lobby-left` and `.lobby-middle` use `var(--c-tile-panel)`.)
5. THE page background colour, the HTML body background and every Theme rule of the spirit-board-look spec SHALL stay as they are; the new colour SHALL be the Theme token `lobbyArtShade`.
6. WHILE the Phase is not Lobby, THE Game_Screen SHALL draw exactly as before this spec.

### Requirement 3: Ghost Run lobby

**User Story:** As a player, I want the Ghost Run lobby to show the graveyard picture, so that it matches the front page.

#### Acceptance Criteria

1. WHILE the GR_Lobby is shown, THE lobby stage SHALL have a transparent background, so the page Art_Shade `LOBBY_ART.shade` and Lobby_Art (criterion 2) show through it instead of the denim dot background. (Changed 2026-11-25: a second copy of the picture on the scaled stage had a different Cover size and made a seam at the stage edges.)
2. WHILE the GR_Lobby is shown, THE page (`html`) SHALL show the same Art_Shade and Lobby_Art with Cover, so no denim band shows round the stage.
3. THE positions, sizes, texts and elements of the GR_Lobby children (title, tagline, QR card, room code, rule lines, thread, seats, notice, Start, hint) SHALL NOT change.
4. THE Ghost Run end view and play view SHALL keep the denim background (the shared `createStage` default does not change). (Changed by the ghost-run-kit-look spec, 2026-11-26: the end and play background is now the night `#2d1a5c` with stars (six star dots on the end stage), not denim with felt dots.)
5. THE Lobby_Art SHALL be drawn once, by the page, so the picture has no seam or break at the stage edges at any window size.

### Requirement 4: Haunted Canvas lobby

**User Story:** As a player, I want the Haunted Canvas vote screen to show the art room picture, so that it matches the front page.

#### Acceptance Criteria

1. WHILE the HC_Pick is shown, THE stage SHALL have the extra class `hc-stage-lobby` and a transparent background, so the page Art_Shade `PALETTE.lobbyShade` and Lobby_Art (criterion 2) show through it. (Changed 2026-11-25: same seam fix as Requirement 3.1.)
2. WHILE the HC_Pick is shown, THE page (`html`) SHALL show the same Art_Shade and Lobby_Art with Cover, so no plain band shows round the stage.
3. WHILE the HC_Pick is shown, every `.hc-card` and the `.hc-join` card SHALL have the background `PALETTE.cardGlass`; the lead card keeps its tint and accent. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: `cardGlass` is now dark `rgba(42, 29, 79, 0.92)`; the lead card has a moon ring and tint `#3b2c6e`.)
4. WHILE the HC_Pick is shown, `.hc-title`, `.hc-line` and `.hc-count` SHALL each sit on a `PALETTE.headGlass` panel with rounded corners and inner padding, and keep their positions. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: `headGlass` is now dark `rgba(42, 29, 79, 0.92)`.)
5. THE paint view SHALL look exactly as before this spec.
6. THE Lobby_Art SHALL be drawn once, by the page, so the picture has no seam or break at the stage edges at any window size.

### Requirement 5: Kept behaviour

**User Story:** As a developer, I want the change to stay inside the lobbies, so that nothing else breaks.

#### Acceptance Criteria

1. THE Play_Views SHALL draw and look exactly as before this spec.
2. THE game rules, messages, phones and the picker SHALL NOT change.
3. THE change SHALL add no new dependency.
4. THE tests that lock the old lobby (the Spirit Board `LOBBY_PARTS` test, the lobby candle draw tests, the Haunted Canvas `PALETTE` key list) SHALL be updated in the same task that changes the code.

## Decisions

- User, 2026-11-24: Spirit Board lobby uses the picture with no Lobby_Candle; the play view keeps look A. This replaces, for the lobby only, spirit-board-look Req 6.1 (Lobby_Candle on the right), 7.1 (room fill in the lobby), 7.6 and 7.7 (Lobby_Candle and its Board_Light) and 23.8 (no image file other than the Scare_Image). Notes were added at those lines.
- User, 2026-11-24: the Ghost Run Lobby_Art has no ghosts, so the empty seats are the only ghosts on screen and players "become" them. No seat moves.
- The Lobby_Art for Spirit Board is drawn on the canvas (like the Scare_Image) so the page background, the HTML files and the CSS `url()` ban of `SCREEN_CSS` stay as they are.
- `drawLobbyCandle` and `lobbyCandlePlace` stay in the code: the candle column width still comes from the layout. Removing unused candle code is out of scope.
- No property-based tests; every criterion is a fixed example test or a Chrome look check by Claude.
- User, 2026-11-25: the Ghost Run and Haunted Canvas lobby pictures showed a seam at the stage edges (page copy and stage copy had different Cover sizes). The stage is now transparent in the lobby and the page draws the picture once. `background-attachment: fixed` on the stage was not used: the stage has a `transform`, and fixed backgrounds do not work on transformed elements.
