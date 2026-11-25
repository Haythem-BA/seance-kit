# Design Document: lobby-art

## Overview

This design follows `requirements.md` in this folder. It adds three Lobby_Art JPGs and shows each one behind its game's Screen lobby. Spirit Board draws it on the room canvas (like the Scare_Image). Ghost Run and Haunted Canvas show it as a CSS background on the lobby stage and on the page. Play views, end views, phones and the picker do not change. No new dependency.

## Architecture

```mermaid
flowchart LR
  PUB["clients/public/lobby/*.jpg"]
  SBC["games/spirit-board/constants.ts LOBBY_ART_PATH"] --> SBS["spirit-board/screen.ts (loads image)"] --> SBR["screen/draw/draw-room.ts (drawRoom, art arg)"]
  SBF["screen/screen-frame.ts (LOBBY_PARTS: lobby-art)"] --> SBR
  GRT["ghost-run/theme.ts LOBBY_ART"] --> GRL["screen/lobby-view.ts + screen/stage.ts (lobby option)"]
  GRT --> GRP["look/look.ts pageStyleText (html.gr-lobby)"]
  HCT["haunted-canvas/theme.ts PALETTE + LOBBY_ART_PATH"] --> HCS["look/screen-style.ts (.hc-stage-lobby)"]
  HCP["screen/pick-view.ts (adds class)"] --> HCS
```

Every game imports only from its own folder and the allowed kit folders (ghost-run-screen Req 1.8). Nothing in `clients/` changes.

## Files

| File | Kind | Change |
|---|---|---|
| `clients/public/lobby/spirit-board.jpg`, `ghost-run.jpg`, `haunted-canvas.jpg` | asset | New. 1376 x 768 JPG, quality 80, at most 250 KB. |
| `games/spirit-board/theme.ts` | theme | New colour `lobbyArtShade: "#12082659"` (deep purple, about 35 %). |
| `games/spirit-board/constants.ts` | data | New `LOBBY_ART_PATH = "/lobby/spirit-board.jpg"`. |
| `games/spirit-board/screen/screen-frame.ts` | logic | `LOBBY_PARTS` = `["room","fog","dust","lobby-art"]`; SceneFrame gets `lobbyArt?: true`, set when the part is present. `lobbyCandle` is no longer set in the lobby (its part is gone). |
| `games/spirit-board/screen/draw/draw-room.ts` | draw | `drawRoom(ctx, scene, art?)`: after the room fill, when `scene.lobbyArt` and `art` is given, draw `art` with Cover and fill `THEME.colours.lobbyArtShade`; then Fog and Dust as before. |
| `games/spirit-board/screen.ts` | DOM | Load `LOBBY_ART_PATH` once with `new win.Image()` + `decode()` (same pattern as the Scare_Image); pass the image to `drawRoom` only after it decoded. |
| `games/spirit-board/look/look.ts` | style | `.lobby-left` gets the `overlayBg` Theme variable as background (section 1), rounded corners 18px, padding 16px 18px. |
| `games/ghost-run/theme.ts` | theme | New `LOBBY_ART = { path: "/lobby/ghost-run.jpg", shade: "#12082673" }` (about 45 %). |
| `games/ghost-run/screen/stage.ts` | DOM | `createStage(doc, opts?: { art?: { path: string; shade: string } })`. With `art`, the background is the shade over the picture with Cover; without it, the denim dots as today. |
| `games/ghost-run/screen/lobby-view.ts` | DOM | Calls `createStage(doc, { art: LOBBY_ART })`. Nothing else moves. |
| `games/ghost-run/look/look.ts` + `games/ghost-run/screen.ts` | style | `pageStyleText()` adds `html.gr-lobby { background: <shade over picture, Cover, fixed> }`; `screen.ts` adds the class `gr-lobby` to `document.documentElement` while the phase is lobby and removes it otherwise. |
| `games/haunted-canvas/theme.ts` | theme | `PALETTE.lobbyShade: "rgba(255, 255, 255, 0.2)"`, `PALETTE.cardGlass: "rgba(255, 255, 255, 0.88)"`, `PALETTE.headGlass: "rgba(255, 255, 255, 0.8)"`; new export `LOBBY_ART_PATH = "/lobby/haunted-canvas.jpg"`. | (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the values are now `lobbyShade` `rgba(18, 8, 38, 0.35)`, `cardGlass` and `headGlass` `rgba(42, 29, 79, 0.92)`.)
| `games/haunted-canvas/screen/pick-view.ts` | DOM | The Pick stage element gets the extra class `hc-stage-lobby`. |
| `games/haunted-canvas/look/screen-style.ts` | style | Rules for `.hc-stage-lobby`, `html:has(.hc-stage-lobby)`, and the glass cards and header panels (section 3). |
| tests | test | See Testing Strategy. |

## Components and Interfaces

### 1. Spirit Board (requirement 2)

- Cover math (one helper in `draw-room.ts`): `s = max(w / iw, h / ih)`; draw size `iw*s x ih*s` at `((w - iw*s) / 2, (h - ih*s) / 2)`; `iw`, `ih` from the image's `naturalWidth`/`naturalHeight` (or `width`/`height`).
- Order in `drawRoom`: room fill → (lobby) art + Art_Shade → Frenzy_Tint (never in the lobby, unchanged code) → Fog → Dust → Board_Light round the lit play Candle (unchanged) → Lobby_Candle block (no longer reached in the lobby because `lobbyCandle` is unset).
- `.lobby-left` panel colour: use the existing Theme token `overlayBg` (`#07060ad9`) through `var(--c-overlay-bg)` — no new panel token. (`themeVars()` already emits `--c-<kebab>` for every colour key; check the exact variable name it emits for `overlayBg` and use that.) The panel rule must not add `url(`, `@import` or any colour literal to `SCREEN_CSS`.
- The page background stays `var(--c-room)`; `canvas.board` stays the fixed full-window canvas. If the image is not decoded, `drawRoom` gets no `art` and draws room fill, Fog and Dust.

### 2. Ghost Run (requirement 3)

- `createStage` with `art`: `stage.style.background = "transparent"`; the page draws the picture (next line). The `art` option stays, so the call in `lobby-view.ts` does not change. (Changed 2026-11-25, task 6: the old stage copy of the picture made a seam.)
- `html.gr-lobby` in `pageStyleText()`: same layers plus `background-attachment: fixed`.
- `end-view.ts` and the play canvas keep `createStage(doc)` with no option: denim as today.

### 3. Haunted Canvas (requirement 4)

```css
html:has(.hc-stage-lobby) { background: linear-gradient(${PALETTE.lobbyShade}, ${PALETTE.lobbyShade}), url("${LOBBY_ART_PATH}") center / cover no-repeat fixed; }
.hc-stage.hc-stage-lobby  { background: transparent; } /* changed 2026-11-25, task 6: the page draws the picture once */
.hc-stage-lobby .hc-card, .hc-stage-lobby .hc-join { background: ${PALETTE.cardGlass}; }
.hc-stage-lobby .hc-card.lead { /* keep the existing lead tint and accent rule winning: same or higher specificity */ }
.hc-stage-lobby .hc-title, .hc-stage-lobby .hc-line, .hc-stage-lobby .hc-count { background: ${PALETTE.headGlass}; border-radius: 12px; padding: 4px 12px; }
```

The panel padding must not move the text: offset each of the three by its padding (for example `margin-left: -12px` on left-anchored ones, `margin-right: -12px` on `.hc-count`), so their text stays at the old positions. The paint stage never has `hc-stage-lobby`, so it is unchanged.

## Data Models

- Spirit Board `SceneFrame`: new optional field `lobbyArt?: true`.
- Ghost Run `createStage` option: `{ art?: { path: string; shade: string } }`.

## Constants

| Name | Value | File |
|---|---|---|
| `LOBBY_ART_PATH` | "/lobby/spirit-board.jpg" | games/spirit-board/constants.ts |
| `THEME.colours.lobbyArtShade` | "#12082659" | games/spirit-board/theme.ts |
| `LOBBY_ART` | { path: "/lobby/ghost-run.jpg", shade: "#12082673" } | games/ghost-run/theme.ts |
| `LOBBY_ART_PATH` | "/lobby/haunted-canvas.jpg" | games/haunted-canvas/theme.ts |
| `PALETTE.lobbyShade` / `cardGlass` / `headGlass` | rgba(255, 255, 255, 0.2) / 0.88 / 0.8 | games/haunted-canvas/theme.ts | (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the values are now `rgba(18, 8, 38, 0.35)` / `rgba(42, 29, 79, 0.92)` / `rgba(42, 29, 79, 0.92)`.)

## Asset preparation (requirement 1)

```sh
mkdir -p clients/public/lobby
sips -s format jpeg -s formatOptions 80 "$HOME/Downloads/Seanc kir/Spirit Board lobby.jpg"   --out clients/public/lobby/spirit-board.jpg
sips -s format jpeg -s formatOptions 80 "$HOME/Downloads/Seanc kir/Ghost Run lobby.jpg"      --out clients/public/lobby/ghost-run.jpg
sips -s format jpeg -s formatOptions 80 "$HOME/Downloads/Seanc kir/Haunted Canvas lobby.jpg" --out clients/public/lobby/haunted-canvas.jpg
```

Check each is 1376 x 768 and at most 250 KB. If one is larger, rerun that file with `formatOptions 72`.

## Correctness Properties

### Property 1: Only the lobby changes
For every phase other than the lobby, each game's Screen draws the same parts and uses the same stage background and classes as before this spec.
**Validates: Requirements 2.6, 3.4, 4.5, 5.1**

### Property 2: One picture, no seam
In the Ghost Run and Haunted Canvas lobbies the Lobby_Art is drawn only by the page (`html`), and the stage background is transparent.
**Validates: Requirements 3.1, 3.5, 4.1, 4.6**

These properties are covered by the fixed example tests in tasks 2-4 and 6 (scene parts per phase, the default `createStage`, the paint stage class). No property-based test is added.

## Error Handling

- Spirit Board: if the image fails to load or decode, no art is passed and the lobby draws room fill, Fog and Dust.
- Ghost Run and Haunted Canvas: if the image fails, the CSS layers show the shade over the colour below it (page colour); text stays readable because cards and panels have their own backgrounds. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the Haunted Canvas page colour is now purple `#1b1038`, and cards and panels are dark glass.)

## Testing Strategy

- `tests/lobby-art-files.test.ts` (new, task 1 adds it): each of the three files exists, is at most 250 KB, and starts with the JPEG bytes `FF D8 FF`.
- Spirit Board:
  - `screen/screen-frame.test.ts`: `scenePartsFor("lobby", false)` equals `["room","fog","dust","lobby-art"]`; the lobby frame has `lobbyArt: true` and no `lobbyCandle`; Round, Won and Lost parts unchanged.
  - draw-room test (the existing file for `drawRoom`, or a new `draw-room.test.ts` with the fake 2D context used by the other draw tests): with `lobbyArt` and an art object, `drawImage` is called once with Cover size, then a full-window `fillRect` with `lobbyArtShade`; without `art`, no `drawImage`. Update or remove the tests that expected the Lobby_Candle in the lobby.
  - `look/look.test.ts`: `SCREEN_CSS` still has no `url(`, `@import` or colour literal; `.lobby-left` rule uses a `var(--c-...)` background that exists in `themeVars()`.
  - `tests/spirit-board-look-files.test.ts` and `tests/spirit-board-files.test.ts` keep passing (no edits expected).
- Ghost Run:
  - `screen/lobby-view.test.ts`: the lobby stage background is `transparent` (task 6; before: the picture path and shade); all other existing tests stay.
  - `screen/stage.test.ts`: `createStage(doc, { art: LOBBY_ART })` gives `transparent` and no `url(` (task 6).
  - `screen/stage.test.ts` (new or existing): `createStage(doc)` keeps the denim background (contains `PALETTE.denim`, no `url(`).
  - `look/look.test.ts` or a new test: `pageStyleText()` has an `html.gr-lobby` rule with the picture path.
  - `screen.test.ts` (if it exists for the screen): `gr-lobby` is on `documentElement` in the lobby phase and gone in playing.
- Haunted Canvas:
  - `theme.test.ts`: the exact PALETTE key list gets `lobbyShade`, `cardGlass`, `headGlass`; values match the allowed forms.
  - `screen/pick-view.test.ts`: the Pick stage has class `hc-stage-lobby`; existing tests stay.
  - A test on `screenStyleText()`: it contains `.hc-stage-lobby` and the picture path; the paint view element has no `hc-stage-lobby`. Task 6: the picture path appears only in the `html:has(.hc-stage-lobby)` rule, and the `.hc-stage.hc-stage-lobby` rule has `background: transparent`.
- Chrome look check by Claude (not Kiro): each lobby at 1280 x 720 and one wider window, against the in-browser test of 2026-11-24; each play view once, unchanged.

## Decisions

- Spirit Board draws the art on the canvas, so `SCREEN_CSS` keeps its no-`url()` rule and the page background rules stay true.
- The `.lobby-left` panel reuses `overlayBg`; one new token (`lobbyArtShade`) is enough.
- Ghost Run and Haunted Canvas use CSS backgrounds (their look rules allow theme values in style strings).
- Sizes: the Lobby_Art is 1376 x 768 (the tool's size); on a big TV it is a little soft, which the cartoon style hides.
- 2026-11-25 (task 6): the lobby picture is drawn once, by the page, with `fixed` Cover; the stage is transparent. A second copy on the stage had a different Cover size and showed a seam. `background-attachment: fixed` on the stage would not help, because the stage has a `transform`.
