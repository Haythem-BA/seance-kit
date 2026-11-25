# Design Document: spirit-board-kit-look

## Overview

This design follows `requirements.md` in this folder. It changes only the look of the Spirit Board Game_Screen: Theme tokens, the screen font, `SCREEN_CSS`, a few inline styles in the two views, and the canvas draw files. The Game_Phone, the rules, the layout logic, the sounds and every motion value stay as they are, except `GHOST_OPACITY`.

The agreed lobby and round CSS is in `screen-css-v2.css` in this folder (copied from the mockup). All paths below are under `games/spirit-board/` unless said.

## Architecture

```mermaid
flowchart LR
  TH["theme.ts (tokens, fonts)"] --> LK["look/look.ts (themeVars, SCREEN_CSS, PHONE_CSS, screenFontStack)"]
  TH --> DR["screen/draw/*.ts (canvas)"]
  FN["look/fonts.ts (loadScreenFont)"] --> SC["screen.ts"]
  CSS["spec: screen-css-v2.css"] -.copied into.-> LK
  LK --> LV["screen/lobby-view.ts"]
  LK --> RV["screen/round-view.ts"]
  SF["screen/screen-frame.ts (parts, stars, nightShade)"] --> DR
```

## Font

Screen_Font: Fredoka variable, `clients/public/fonts/Fredoka-Variable.ttf` (already in the repo with `Fredoka-OFL.txt`).

| Use | Weight |
|---|---|
| Title, Start, Play again, room code, Cost_Text, "The candle died" | 700 |
| Board letters, Yes/No, names, buttons, corner texts, Won text | 600 |
| Body text, rule lines, Wait_Hint | 500 |

No italic (Fredoka has none), no uppercase, no wide letter-spacing. The phone keeps IM Fell. (Changed by the spirit-board-phone-look spec, 2026-11-26: the phone now uses Fredoka too; no page uses IM Fell.)

- `theme.ts` `fonts`: add `screen: "Fredoka"`, `screenFallback: ["Trebuchet MS"]`, `screenGeneric: "sans-serif"`. Keep `body`, `caps`, `fallback`, `generic`.
- `look/look.ts`: add `screenFontStack()` = `"Fredoka", "Trebuchet MS", sans-serif`, built from `THEME.fonts`. `themeVars()` adds `--f-screen` = `screenFontStack()`.
- `look/fonts.ts`: add `FONT_FILES.screen = "/fonts/Fredoka-Variable.ttf"`. `loadOne` takes an optional descriptor and passes `new FontFace(family, bytes, { weight: "300 700" })` for Fredoka. Add `loadScreenFont(doc, fetchBytes)`; `screen.ts` calls it instead of `loadThemeFonts`. The phone keeps `loadThemeFonts`.

## Tokens (theme.ts)

### New tokens

| Token | Value | Used for |
|---|---|---|
| `tile` | `#2a1d4f` | base of the panels |
| `tilePanel` | `#2a1d4feb` | lobby panel fill (over the picture) |
| `tileFoot` | `#221640` | option button fill, seat shelf, title shadow |
| `tileLine` | `#ffffff14` | panel inner line |
| `pillLine` | `#ffffff30` | option button border |
| `shadow` | `#00000066` | panel shadow, Board drop shadow |
| `pumpkin` | `#ff8a2a` | Start, Play again, hold mark, dish rim |
| `pumpkinDark` | `#d9621a` | button bottom edge, candle dish |
| `ink` | `#2a1300` | text on pumpkin/moon/wax, all cartoon outlines |
| `slime` | `#8cf06a` | focus ring only |
| `ghostWhite` | `#f4f0ff` | main text, QR card, Spelled_Letters, Won name |
| `ghostDim` | `#c9bfe8` | second text, empty seats, join URL, Wait_Hint |
| `moon` | `#f3d98a` | step bubbles, captions, pressed option, Corner_Room, lens ring, Room_Stars |
| `wax` | `#ffe9b8` | candle wax, seat candles |
| `waxShade` | `#f0b060` | shaded side of the wax, drip edge |
| `boardRim` | `#e8a94a` | Board rim line, divider, moon ornament, blank lines |
| `ghostBlush` | `#ff9ab0` | cheeks of the Ghost_Figure |
| `nightShade` | `#0a0618` | the Night_Shade fill |
| `phoneShadow` | `#07060a` | phone only: old `room` value for `.spirit-glass` (Changed by the spirit-board-phone-look spec, 2026-11-26: the token phoneShadow is removed.) |
| `phonePressed` | `#2a1a10` | phone only: old `wood` value for `button:active` (Changed by the spirit-board-phone-look spec, 2026-11-26: the token phonePressed is removed.) |

### Changed values (same token name)

| Token | Old | New |
|---|---|---|
| `room` | `#07060a` | `#1b1038` (luminance 0.009, limit 0.05) |
| `roomLost` | `#030204` | `#110a24` |
| `wood` | `#2a1a10` | `#6b3d1c` |
| `woodLost` | `#0d0b12` | `#221640` |
| `woodLight` | `#a8672e66` | `#f0a94a55` |
| `woodEdge` | `#0a0503b3` | `#2a130080` |
| `woodGrainLine` | `#6a4528` | `#8a5428` |
| `boardGold` | `#e8bd4a` | `#f3d98a` |
| `letterGlow` | `#ffcf5a99` | `#ffcf5a59` |
| `darkLetter` | `#7a6f66` | `#b79c88` |
| `wonLetter` | `#8a7d62` | `#9a7a5e` |
| `lostLetter` | `#201e28` | `#33265a` |
| `lostName` | `#9a948a` | `#c9bfe8` |
| `lostText` | `#eadfc4` | `#f4f0ff` |
| `lostShade` | `#04050a99` | `#1b103866` |
| `lostTextShadow` | `#000000cc` | `#110a24cc` |
| `wonText` | `#d8d0f0` | `#f4f0ff` |
| `fog` | `#8a8ca0` | `#8a6fd0` |
| `dust` | `#f0e0b0` | `#f3d98a` |
| `ember` | `#e8892c` | `#ff8a2a` |
| `planchetteWoodLight` | `#c2924f` | `#ffa64d` |
| `planchetteWoodDark` | `#6b4521` | `#d9621a` |
| `planchetteOutline` | `#2a1708` | `#2a1300` |
| `planchetteRing` | `#ffd98a` | `#f3d98a` |
| `planchetteArrow` | `#1e1009` | `#2a1300` |
| `goldCream` | `#ead7a0` | `#fff6d6` |

Not changed: `glow`, `flame*`, `heart`, `heartDull`, `heartGlow`, `danger`, `crack`, `crackGlow`, `woodFace`, `redEdge`, `frenzyTint`, `blackout`, `wickEmber`, `smoke`, `ghost`, `ghostEye`, `ghostGlow`, `ghostHalo`, `wonTextGlow`, `lobbyArtShade`, all `scare*`, all phone tokens.

`PHONE_CSS`: in `.spirit-glass` replace `var(--c-room)` with `var(--c-phone-shadow)`; in `button:active` replace `var(--c-wood)` with `var(--c-phone-pressed)`. No phone pixel changes. (Changed by the spirit-board-phone-look spec, 2026-11-26: the phone look is replaced by the spirit-board-phone-look spec; phoneShadow and phonePressed are removed.)

`clients/spirit-board/index.html`: inline body background `#07060a` → `#1b1038`. `clients/spirit-board/phone/index.html` keeps `#07060a` (it equals `phoneShadow`; the inline style wins over `PHONE_CSS`, so changing it would change the phone). (Changed by the spirit-board-phone-look spec, 2026-11-26: the phone HTML body colour is now #1b1038.)

The Fog contrast test (`tests/spirit-board-look-files.test.ts`, text over the Fog at Frenzy) checks the new screen texts `ghostWhite`, `ghostDim` and `moon` instead of `greyItalic`: the new lobby draws empty seats in `ghostDim` (task 2), and `greyItalic` over the violet Fog is 4.26:1.

## Components and Interfaces

### 1. Lobby and round CSS (Requirements 2, 3)

Copy `screen-css-v2.css` into `SCREEN_CSS`, with these changes:

- Drop the `.frame` prefix (`.frame button` → `button`). `720px` in the mockup → `100vh`.
- Keep the old rules `[hidden]`, `html, body` (font → `var(--f-screen)`, colour → `var(--c-ghost-white)`), `#app`, `canvas.board`, `canvas.scare`. `input, select` get the same look as `button`.
- `.corner-title`, `.corner-room`, `.play-again` have fixed positions in the mockup; in the game the layout places them. Take only colour, weight, radius and shadow.
- `.lobby-left` and `.lobby-middle` use `var(--c-tile-panel)` (replaces `--c-overlay-bg` of lobby-art).
- Add `.wait-hint { color: var(--c-ghost-dim); font-weight: 500; }`.
- No `url()`, no `@import`, no colour literal. Every colour is `var(--c-…)`.

Inline styles (they win over CSS, so they change too):

- `screen/lobby-view.ts`
  - `RULE_LINE_TEXTS` lines 2 and 3: "Another listens and moves the pointer." / "Together, spell the ghost's name."
  - Rule lines: remove inline `color`, `fontFamily`, `fontSize`; keep `margin`.
  - `caption()`: remove inline `fontFamily` and `fontSize`; pass `var(--c-moon)` for the two labels and `var(--c-ghost-dim)` for the hint.
  - Wait_Hint: new `WAIT_HINT_TEXT = "Waiting for players…"`; one `p.wait-hint` in the middle panel, in the place of the two choice rows. On every update: `hidden` = (human Player count > 0).
- `screen/round-view.ts`: Corner_Title font `var(--f-screen)`, colour `var(--c-ghost-white)`; Corner_Room font `var(--f-screen)`, colour `var(--c-moon)`; status line colour `var(--c-ghost-dim)`.

### 2. Board (Requirement 4.1, 4.2)

- `screen/screen-frame.ts`: YES/NO colour `gold` → `boardGold`; `board.ornament` `brass` → `boardRim` (Lost stays `lostLetter`); Won name `creamBright` → `ghostWhite`.
- `screen/draw/draw-board.ts`:
  - Every `fontStack(...)` → `screenFontStack()`, font string `` `600 ${size}px ${stack}` `` (glow image and glyph, Yes/No too).
  - `PANEL_RADIUS` 14 → 32, `BORDER_OUTER_INSET` 6 → 16, `BORDER_OUTER_W` 3 → 6, `BORDER_GLOW_ALPHA` 0.5 → 0, `ORNAMENT_LINE_W` 1.2 → 3, `BLANK_W` 3 → 5, `GRAIN_PITCH` 9 → 110, `GRAIN_WANDER` 2 → 14, `GRAIN_MIN_W` 0.8 → 3, `GRAIN_MIN_ALPHA` 0.45 → 0.3, `GRAIN_ALPHA_SPAN` 0.45 → 0.25.
  - `drawPanel`: before the wood, fill one rounded rect of the panel size moved 12 units down in `shadow`. After the wood, stroke the panel edge 5 units in `ink` (Lost: `roomLost`). Remove the thin inner border line.
  - Blank underlines `muted` → `boardRim`; Spelled_Letters `creamBright` → `ghostWhite`.
  - Round line caps for underline, divider and moon lines if `lineCap` is added to `Ctx2D` (optional).

### 3. Planchette (Requirement 4.3)

`screen/draw/draw-planchette.ts`. Units: origin = Glass_Window centre, box x −66…66, y −54…114 (unchanged `PLANCHETTE_W`/`PLANCHETTE_H`).

Planchette_Shape (one closed path, mirror-symmetric):

```
moveTo(0, -54)
bezierCurveTo(30, -54, 66, -50, 66, -20)      // top right corner
bezierCurveTo(66, 30, 30, 80, 8, 106)         // right side to the tip
quadraticCurveTo(0, 118, -8, 106)             // round tip (lowest point y ≈ 112)
bezierCurveTo(-30, 80, -66, 30, -66, -20)     // left side
bezierCurveTo(-66, -50, -30, -54, 0, -54)     // top left corner
closePath()
```

- `WINDOW_R` 48 → 40 (draw-only constant; ring centre 43, outer edge 46, so the ring stays 8 units inside the top edge). If `WINDOW_R` is used outside this file (layout, flash footprint, tests), stop and ask.
- Body: wood gradient `planchetteWoodLight` → `planchetteWoodDark`, window hole cut with even-odd as today. Outline 5 units `planchetteOutline`.
- Lens ring: 6 units `planchetteRing` at radius `WINDOW_R + 3`. Glass tint and highlight arc as today (`goldCream`).
- Arrow: one filled arrow in `planchetteArrow`: stem half-width 5 from y 64 to 84, head half-width 14 from y 84 to the point at y 100.
- Shadow: the same path, filled `ink` at 40 %, moved 4 right and 10 down, no blur.
- Lost opacity, tremble, shake and placement: unchanged.

### 4. Room_Stars and Night_Shade (Requirements 4.4 to 4.7)

- `look/motion-paths.ts`: export `hash01` (no change to its code).
- `look/motion.ts`: `STAR_COUNT = 24`, `STAR_R_MIN = 1.2`, `STAR_R_SPAN = 1.8` (Scene_Units), `STAR_ALPHA_MIN = 0.35`, `STAR_ALPHA_SPAN = 0.35`, `NIGHT_SHADE_MAX = 0.5`, `NIGHT_STAR_FADE = 0.7`.
- `screen/screen-frame.ts`:
  - New ScenePart `"stars"` in `PLAYING_PARTS` and `WON_PARTS` (not Lobby, not Lost, not scare).
  - `SceneFrame` gets `stars?: { opacity: number }` = `1 − NIGHT_STAR_FADE × drawnI` when the part is present, and `nightShade?: number` = `NIGHT_SHADE_MAX × drawnI` in Playing and Won (left out when 0).
- `screen/draw/draw-room.ts`, order: room fill → (Lobby) art + Art_Shade → Room_Stars → Night_Shade → Frenzy_Tint → Fog → Dust → Board_Light (all others unchanged).
  - Star `i` (0 … `STAR_COUNT − 1`): `x = hash01(i, 1) × win.w`, `y = hash01(i, 2) × win.h`, radius `(STAR_R_MIN + hash01(i, 3) × STAR_R_SPAN) × layout.scale`, alpha `(STAR_ALPHA_MIN + hash01(i, 4) × STAR_ALPHA_SPAN) × stars.opacity`, fill `dust`. Same places every frame; no clock.
  - Night_Shade: `fillRect` of the whole window in `withAlpha(nightShade, scene.nightShade)`.
- Both are under the Board, Heart, Candle and every DOM text, because the room is drawn first.

## Constants

| Name | Value | File |
|---|---|---|
| `WINDOW_R` | 40 (was 48) | screen/draw/draw-planchette.ts |
| `GHOST_OPACITY` | 0.85 (was 0.6) | look/motion.ts |
| `STAR_COUNT`, `STAR_R_MIN`, `STAR_R_SPAN` | 24, 1.2, 1.8 | look/motion.ts |
| `STAR_ALPHA_MIN`, `STAR_ALPHA_SPAN` | 0.35, 0.35 | look/motion.ts |
| `NIGHT_SHADE_MAX`, `NIGHT_STAR_FADE` | 0.5, 0.7 | look/motion.ts |
| `WAIT_HINT_TEXT` | "Waiting for players…" | screen/lobby-view.ts |

### 5. Candle, Heart and ends (Requirement 5)

- `screen/draw/draw-candle.ts` (burn-down, flicker, stub, smoke, ember, glow unchanged): wax fill and drips `cream` → `wax`; shade and drip edge `woodGrain` → `waxShade` (shade alpha 0.4 → 1, drip edge alpha 0.3 → 1); after the wax fill stroke `bodyPath()` 4 units `ink`; dish fill `brass` → `pumpkinDark`, stroke 4 units `ink`, rim line `cream` 50 % → `pumpkin` 100 %; Cost_Text font `` `700 ${size}px ${screenFontStack()}` ``, fill `danger`, steady shadow `danger` → `room`.
- `screen/draw/draw-heart.ts`: after the fill stroke the heart 5 units `ink` (Lost: `roomLost`); when not Lost, one ellipse at (27 %, 26 %) of the box, `ghostWhite` at 45 %. Fixed, no pulse.
- `screen/draw/draw-ends.ts`:
  - Won text: no `"italic "`, weight 600, `screenFontStack()`. Lost text: weight 700, `screenFontStack()`.
  - Ghost_Figure, in its 150 x 340 box (same rise, float, halo, fade): body path `M0 150 C0 30 30 0 75 0 C120 0 150 30 150 150 C150 215 138 262 112 300 C100 318 92 330 96 340 C70 318 44 286 22 240 C8 210 0 182 0 150 Z` (smooth tail, no torn edge). Eyes: ellipses at (51, 68) and (99, 68), rx 12, ry 14, `ghostEye` (`GHOST_EYE_STRETCH` 1.5 → 1.15), each with a `ghostWhite` dot r 4 at (+4, −5). Mouth: smile `M58 98 Q75 118 92 98`, stroke 6, `ghostEye`, round cap. Cheeks: circles r 11 at (28, 94) and (122, 94), `ghostBlush` at 55 %.
  - `GHOST_OPACITY` 0.6 → 0.85 in `look/motion.ts`.
  - Jump scare unchanged. `draw-effects.ts` unchanged.

## Checked numbers

Contrast (WCAG, `kit/look/colour.ts`):

| Text | Background | Ratio | Need |
|---|---|---|---|
| ghostWhite | lobby panel (worst picture pixel) | 11.8 | 4.5 |
| ghostDim | lobby panel (worst case) | 7.6 | 4.5 |
| moon captions | lobby panel (worst case) | 9.5 | 4.5 |
| ink on pumpkin | `#ff8a2a` | 7.5 | 4.5 |
| ink on moon | `#f3d98a` | 12.7 | 4.5 |
| ghostWhite on option button | `#221640` | 14.9 | 4.5 |
| ink on QR card | `#f4f0ff` | 15.7 | 4.5 |
| ink slot number on wax | `#ffe9b8` | 14.8 | 4.5 |
| ghostWhite corner title | room + fog at Frenzy | 13.9 | 4.5 |
| moon Corner_Room | room + fog at Frenzy | 11.2 | 4.5 |
| lit letter (moon) | wood | 6.5 | 3 |
| Dark_Letter | wood | 3.5 | 3 |
| Spelled_Letter | wood | 8.1 | 3 |
| Lost letter | Lost wood | 1.25 | above 1, at most 1.5 |
| Lost name | Lost wood | 9.6 | 3 |
| "The candle died" | Lost wood | 14.9 | 3 |
| Cost_Text (danger) | room | 3.6 | 3 (large bold) |

Flash_Guard dark effects with the new colours (limit 0.1): red-edge 0.026, heart glow 0.050, crack glow 0.055, wood face 0.063. Red effects stay on the same side of 20 (red-edge 51 → 58, wrong flash 182 → 180). Night_Shade: `room` L 0.009 → at most 0.009 darker, far under 0.1, and it moves only with the eased Drawn_Intensity.

## Correctness Properties

### Property 1: The phone does not change
Every Game_Phone style string (`PHONE_CSS` and the phone HTML) resolves to the same colours and fonts as before this spec. (Changed by the spirit-board-phone-look spec, 2026-11-26: the phone look now changes; see the spirit-board-phone-look spec.)
**Validates: Requirements 1.3, 6.1**

### Property 2: Night_Shade stays under the flash limit
For every Drawn_Intensity in [0, 1], the luminance change between `room` and `room` under `nightShade` at `NIGHT_SHADE_MAX × i` is below `FLASH_MIN_CHANGE`.
**Validates: Requirements 4.6, 6.3**

### Property 3: Stars are fixed
For the same window size, the Room_Star places and sizes are the same on every frame.
**Validates: Requirement 4.4**

These are covered by fixed example tests (Testing Strategy). No property-based test is added.

## Error Handling

- If Fredoka fails to load, the Screen uses "Trebuchet MS", then sans-serif.
- If the Lobby_Art fails, the lobby draws room fill, Fog and Dust (lobby-art Requirement 2.3), with the Kit_Panels on top.

## Testing Strategy

- `look/look.test.ts`: `SCREEN_CSS` has no `url(`, `@import` or colour literal; every `var(--c-…)` exists in `themeVars()`; `--f-screen` equals `screenFontStack()`; `PHONE_CSS` uses `--c-phone-shadow` and `--c-phone-pressed` and no longer `--c-room` / `--c-wood`. (Changed by the spirit-board-phone-look spec, 2026-11-26: PHONE_CSS no longer uses the phone-shadow and phone-pressed variables.)
- `look/fonts.test.ts`: `FONT_FILES.screen`; `loadScreenFont` loads Fredoka with weight `"300 700"`.
- `tests/spirit-board-look-files.test.ts` and `tests/spirit-board-files.test.ts`: page background luminance ≤ 0.05 with the new `room`; screen HTML body background equals `room`, phone HTML equals `phoneShadow`; Fog contrast with the new texts; `darkLetter` on `wood` ≥ 3:1; `roomLost` darker than `room`. Update the pinned old values. (Changed by the spirit-board-phone-look spec, 2026-11-26: the phone HTML body now equals phoneBg #1b1038.)
- `look/flash-guard.test.ts`: all existing tests pass with the new colours; new test for Property 2 at i = 0, 0.5, 1.
- `screen/screen-frame.test.ts`: `"stars"` in Playing and Won parts, not in Lobby, Lost or scare; `nightShade` = `NIGHT_SHADE_MAX × drawnI`; `stars.opacity` as designed.
- `screen/draw/draw-room.test.ts`: with `stars`, 24 `arc` fills in `dust` at the same places on two calls (Property 3); with `nightShade`, one full-window fill after the stars and before the Fog.
- `screen/lobby-view.test.ts`: new rule texts; Wait_Hint shown with 0 humans, hidden with 1 or more.
- `screen/round-view.test.ts`: corner font and colours.
- `look/motion.test.ts`, `look/motion-paths.test.ts`: `GHOST_OPACITY` 0.85 and the new constants.
- Chrome look check by Claude (not Kiro) after each task at 1280 x 720: Lobby with 0 and 3 players, Round calm, Round at high Drawn_Intensity (cracks, red edge, darker room), Won, Lost.

## Decisions

- The Board stays caramel so crack glow and Wood_Face stay under the flash limit.
- Room_Stars instead of a dim room picture in the round: no new image draw, nothing behind the Board to fight the letters.
- The Night_Shade uses the existing Drawn_Intensity, so no new timer or motion is added and the flash limits hold.
- The Planchette keeps its box and window centre, so the layout and the pointer math do not change.
- `screen-css-v2.css` is kept in the spec folder as the source of `SCREEN_CSS`; it is not loaded by the game.
