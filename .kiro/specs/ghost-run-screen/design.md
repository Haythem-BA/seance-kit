# Design Document: ghost-run-screen

## Overview

This design replaces the text stub of the Ghost Run big screen with the Stitchwork look: a canvas scene for play, DOM lobby and end screens, and a flash-safe snag tint. The rules, the Round_Host and the phone stub do not change. (Changed by the ghost-run-kit-look spec, 2026-11-26: the look is now the kit look (purple graveyard night, Fredoka, kit ghosts); see the ghost-run-kit-look spec.)

The screen reads `host.view` and `host.onChange` and draws them. It computes no game results. Pure maths (smoothing, clock text, positions, flash level) sits in files that import no DOM, so Vitest runs them in Node. Drawing code takes a `Ctx2D` type, like `games/spirit-board/screen/draw/draw-candle.ts`, so a recording fake can check the calls.

Requirement numbers refer to `requirements.md` in this folder.

## Architecture

```mermaid
flowchart TB
  PE["clients/screen/ghost-run.ts (page entry, passes shell)"] --> SC["games/ghost-run/screen.ts (DOM wiring, rAF loop)"]
  SC --> RH["host/round-host.ts (existing, read only)"]
  SC --> LV["screen/lobby-view.ts (DOM)"]
  SC --> EV["screen/end-view.ts (DOM)"]
  SC --> DS["screen/draw-*.ts (canvas, Ctx2D)"]
  SC --> FR["screen/frame.ts (pure)"]
  SC --> FL["look/flash.ts (pure)"]
  DS --> TH["theme.ts (pure)"]
  DS --> MO["look/motion.ts (pure)"]
  FR --> MO
  FR --> CO["constants.ts (existing, read only)"]
  SC --> FO["look/fonts.ts (DOM)"]
  SC --> LK["look/look.ts (DOM)"]
```

Import rules (Requirements 1.7, 1.8): every file in `games/ghost-run/` imports only `kit/lobby`, `kit/sync`, `kit/inputs`, `kit/outputs`, `kit/phantoms`, its own folder, and the existing `constants.ts`, `rules/` and `host/` files. No file imports `kit/look` or `clients/`.

## File list

| File | Kind | Contents |
|---|---|---|
| `games/ghost-run/theme.ts` | pure | Colours, `SEAT_COLOURS`, Shroud colours, font stacks, scene shape constants. Imports nothing. |
| `games/ghost-run/look/motion.ts` | pure | Numbers for smoothing, flash, scroll, lift, wobble, lean. |
| `games/ghost-run/look/flash.ts` | pure | `flashLevel`, `snagStartsFlash`. |
| `games/ghost-run/screen/frame.ts` | pure | Smoothing, frame delta, scroll, clock text, positions, jump and snag derivation, names, label text. |
| `games/ghost-run/screen/ctx2d.ts` | pure (type only) | The `Ctx2D` type, a `Pick` of `CanvasRenderingContext2D` as in `draw-candle.ts`. |
| `games/ghost-run/look/fonts.ts` | DOM | Loads the two fonts with `FontFace`, adds them to `document.fonts`. |
| `games/ghost-run/look/look.ts` | DOM | Injects the page `<style>` (body, fonts, colours). |
| `games/ghost-run/screen/draw-scene.ts` | canvas | Felt tile, sky, stars, moon, hills, ground, pads, shadows. | (Changed by the ghost-run-kit-look spec, 2026-11-26: no felt tile now; the sky is plain, with sparkle stars and a smiling moon.)
| `games/ghost-run/screen/draw-ghosts.ts` | canvas | Ghost body, stitch, patch, eyes, name tags, thread, knots. | (Changed by the ghost-run-kit-look spec, 2026-11-26: no stitch and no patch now; ghosts have the kit face, and the rope and knots are moon colour with an ink outline.)
| `games/ghost-run/screen/draw-shroud.ts` | canvas | Big Shroud, mini Shroud, reaching hands. |
| `games/ghost-run/screen/draw-hud.ts` | canvas | Title, gap tape, pocket, gap text, clock, door spool, obstacles, snag tint. | (Changed by the ghost-run-kit-look spec, 2026-11-26: the tape is a moon bar, the pocket icon is a gate icon, the door spool is a stone gate, the obstacles are tombstones.)
| `games/ghost-run/screen/lobby-view.ts` | DOM + inline SVG | Lobby: title, QR card, room code, rule lines, seat row, Start button. |
| `games/ghost-run/screen/end-view.ts` | DOM + inline SVG | End screens: title, pocket or Shroud art, three stat plates, Another run button. | (Changed by the ghost-run-kit-look spec, 2026-11-26: the ESCAPED art is the four ghosts in the light of a big gate, with no pocket.)
| `games/ghost-run/screen.ts` | DOM | `mountGhostRunScreen`, rAF loop, host listener, snag detection, flash starts. |

Changed files outside `games/ghost-run/`: `clients/screen/ghost-run.ts` passes `shell` into `mountGhostRunScreen` (Requirement 1.10). The page HTML and CSS use only the Theme colours and the two fonts (Requirement 1.7).

### Pure files and the names of their exports

```ts
// theme.ts
export const SEAT_COLOURS: readonly string[]; // ["#D63A45", "#F6BC3A", "#35B39A", "#D3EAFF"] (Changed by the ghost-run-kit-look spec, 2026-11-26: seat colours are now red `#ff6b6b`, mustard `#ffc93c`, mint `#4fd8a8`, sky-white `#d3eaff`.)

// look/flash.ts
export function flashLevel(startsMs: readonly number[], nowMs: number): number;
export function snagStartsFlash(startsMs: readonly number[], nowMs: number): boolean;

// screen/frame.ts
export function frameDeltaMs(prevTs: number | null, ts: number): number;
export function smoothStep(drawn: number | null, target: number, frameMs: number): number;
export function scrollStep(scrollPx: number, distanceDeltaM: number, frontSnag: boolean): number;
export function clockText(time: number): string;
export function tapeMarkerX(gap: number): number;
export function obstacleX(t0: number, time: number): number;
export function obstacleVisible(x: number): boolean;
export function ghostX(k: number): number;
export function jumpOf(credits: readonly boolean[], k: number, t0: number, time: number): JumpState;
export function snagOf(credits: readonly boolean[], k: number, t0: number, time: number): boolean;
export function gapLabel(gap: number, distance: number, doorDistance: number | null): string;
export function ghostNames(connected: readonly { name: string; slot: number }[], humans: number): string[];
export function lobbyStatusText(view: HostView): { startLabel: string; startDisabled: boolean; notice: string | null };
export function endLabels(result: RoundResult): { title: string; line: string; plates: { value: string; label: string }[] };

export type JumpState = { kind: "none" } | { kind: "jump"; lift: number } | { kind: "snag" };
```

`jumpOf` and `snagOf` take the `credits` row of one obstacle (`credits[i]`) and the index of the ghost. `k` is the ghost index and `i` the obstacle index, as in `RoundState`.

## Components and Interfaces

### games/ghost-run/screen.ts

```ts
export type GhostRunScreenParts = {
  doc: Document;
  win: Window;
  app: HTMLElement;
  link: HostLink;
  wsUrl: string;
  shell: ShellPart;
};

// Structural copy of Pick<ScreenShell, "drawQr" | "info" | "onInfo">. See Decision 2.
export type ShellPart = {
  drawQr(canvas: HTMLCanvasElement, text: string): void;
  info(): { room: { code: string; url: string } | null };
  onInfo(fn: () => void): () => void;
};

export function mountGhostRunScreen(parts: GhostRunScreenParts): { dispose(): void };
```

`mountGhostRunScreen` keeps the stub's host creation (`createRoundHost` with `now`, `every`, `random`, `newPhantom`) and `dispose()`. It adds:

1. An `ensureFonts()` call from `look/fonts.ts` and an `injectPageStyle()` call from `look/look.ts`.
2. A `requestAnimationFrame` loop that runs only while `host.view.phase` is `playing`. It keeps `drawn` values (distance, gap, scroll), the snag start list, and the flash start list.
3. Phase switches: on entry to `playing`, it takes the ghost names (Decision 1); on entry to `lobby`, it clears them.
4. Snag detection per (obstacle, ghost) pair: on each frame, for each obstacle i and ghost k, if `snagOf(credits[i], k, t0, time)` is true and the key `i * 4 + k` is not in the set `flashedSnags`, and `snagStartsFlash(flashStarts, now)` is true, it pushes `now` onto `flashStarts` and adds the key to `flashedSnags`. `flashedSnags` is cleared at round start. The check is once per (obstacle, ghost) pair per round (Requirement 5.6).
5. A call to `lobby-view` or `end-view` render when the phase is `lobby` or `ended`.

### Lobby and end views

`lobby-view.ts` builds the DOM for Requirement 6. Its text and disabled state come from `lobbyStatusText(view)`. The QR canvas is drawn with `shell.drawQr(canvas, url)`, using `shell.info().room.url`. It redraws on `shell.onInfo`.

`end-view.ts` builds the DOM for Requirement 7 from `endLabels(result)`. It draws the ESCAPED pocket or the CAUGHT Shroud art with inline SVG using the paths in the constants table. (Changed by the ghost-run-kit-look spec, 2026-11-26: the ESCAPED art is a big gate with warm light, not a pocket.)

### Draw modules

Each draw function takes `(ctx: Ctx2D, frame: ScreenDrawState)` where `ScreenDrawState` holds the drawn values, `RoundState`, the ghost names, the scroll offsets and the flash level. Each draw function sets only the fill, stroke and transform it needs and calls `save`/`restore` around each group.

## Data Models

### Constants table (copied from the brief, final)

Scene is 960 x 540 CSS-scaled to the window.

| Name | Value | Use |
|---|---|---|
| `PX_PER_M` | 32 | scene px per metre |
| `FRONT_X` | 740 | x of ghost 0 (rightmost) |
| `GHOST_SPACING_PX` | 89.6 | `GHOST_SPACING_S * BASE_SPEED_MPS * PX_PER_M` |
| `GROUND_Y` | 440 | top of ground rect |
| `FEET_Y` | 430 | ghost feet |
| `GHOST_SCALE` | 1.15 | ghost scale on play |
| `OBSTACLE_Y` | 444 | obstacle base y |
| `STAR_FACTOR` | 0.05 | stars scroll at 0.05 of ground |
| `FAR_FACTOR` | 0.15 | far hill parallax |
| `NEAR_FACTOR` | 0.3 | near hill parallax |
| `SNAG_SCROLL_FACTOR` | 0.6 | scroll factor while front ghost is snagged |
| `GAP_TAPE` | x 290..770, y 28..52, rx 3 | gap tape |
| `GAP_PX_PER_M` | 24 | tape scale, 20 m fills it |
| `GAP_CAP_M` | 20 | tape maximum |
| `TEAM_Y` | 40, radius 9 | Team_Marker |
| `CLOCK` | (932, 50), right, Londrina 30 px | clock | (Changed by the ghost-run-kit-look spec, 2026-11-26: now Fredoka 700 30 px in moon colour.)
| `GAP_TEXT` | (545, 76), centre, Figtree 600 14 px | gap text | (Changed by the ghost-run-kit-look spec, 2026-11-26: now Fredoka 500 15 px at full opacity.)
| `TITLE` | (28, 50), Londrina 30 px, letter-spacing 1 | HUD title | (Changed by the ghost-run-kit-look spec, 2026-11-26: now "Ghost Run" in Fredoka 600 28 px, no letter-spacing.)
| `DOOR_Y` | 444, scale 1.7 | door spool | (Changed by the ghost-run-kit-look spec, 2026-11-26: now a stone gate 88 x 108, no scale 1.7.)
| `OBSTACLE_VISIBLE` | -80 .. 1040 | draw range |
| `JUMP_LIFT_PX` | 90 | jump height |
| `JUMP_WINDOW_S` | 0.3 (from constants.ts) | half window |
| `SNAG_SLOW_S` | 1 (from constants.ts) | snag duration |
| `LEAN_DEG` | 14 | snag lean |
| `WOBBLE_DEG` | 8, 2 Hz | snag wobble |
| `CLOCK_STEP_S` | 1 | clock text changes once per second |
| `ROUND_S` | 60 (from constants.ts) | clock |
| `SMOOTH_PER_FRAME` | 0.25 at 16.67 ms | smoothing |
| `FRAME_MS` | 16.67 | reference frame |
| `FRAME_MS_MAX` | 100 | frame delta cap |
| `FLASH_PEAK` | 0.25 | flash peak alpha |
| `FLASH_RISE_MS` | 80 | flash rise |
| `FLASH_FALL_MS` | 420 | flash fall |
| `FLASH_COOLDOWN_MS` | 500 | minimum gap between flash starts |
| `FLASH_COLOUR` | `#D63A45` | snag tint colour | (Changed by the ghost-run-kit-look spec, 2026-11-26: this is now the token snagTint; the value is unchanged.)
| `GHOST_BODY` | see below | ghost and Shroud body path |

Ghost body path (60 x 72, feet at y 72 in path space; the body top is y 0):

```
M0,72 L0,30 A30,30 0 0 1 60,30 L60,72 q-7.5,-10 -15,0 q-7.5,-10 -15,0 q-7.5,-10 -15,0 q-7.5,-10 -15,0 Z
```

Ghost origin: the path is drawn with `translate(ghostX(k) - 30 * GHOST_SCALE, FEET_Y - 72 * GHOST_SCALE)` and `scale(GHOST_SCALE)`. `ghostX(k) = FRONT_X - k * GHOST_SPACING_PX` is the ghost centre.

Ghost parts (path space, before the scale):

| Part | Values |
|---|---|
| Stitch line | body path, no fill, ink 50 %, width 2.2, dash 5 3.5, round caps, `translate(4.8, 5) scale(.84)` | (Changed by the ghost-run-kit-look spec, 2026-11-26: removed: the ghost has no stitch line.)
| Patch | rect (33, 45, 14, 11), radius 1.5, ink 16 %, rotate -8 about (40, 50) | (Changed by the ghost-run-kit-look spec, 2026-11-26: removed: the ghost has no patch.)
| Eyes | circles (21, 29) and (39, 29), radius 5.6, ink; linen dots radius 1 at x offsets -1.7 and +1.7 | (Changed by the ghost-run-kit-look spec, 2026-11-26: replaced by the kit ghost face: oval ink eyes with one white dot, a smile and pink cheeks.)
| Name tag | rounded rect, radius 3, height 21, width `max(34, 12 + 5.5 * chars)`, Seat_Colour; text Figtree 800 13 px, ink, centred, placed at top = ghost top - 28 | (Changed by the ghost-run-kit-look spec, 2026-11-26: the tag is a pill with radius 10.5 and an ink outline, in Fredoka.)
| Hand point | (ghostX(k), 347.2 + 43) = (x, 390.2) |
| Knot | circle radius 5.5, linen, ink 2 px stroke | (Changed by the ghost-run-kit-look spec, 2026-11-26: the knot is moon colour with an ink outline.)
| Shadow | ellipse (ghostX(k), 446), rx 32, ry 5, black 32 % |

Shroud (big, `translate(-56, 1.6)`, scale 6.2, body uses GHOST_BODY):

| Part | Values |
|---|---|
| Body | GHOST_BODY filled `#17132E` | (Changed by the ghost-run-kit-look spec, 2026-11-26: body `#110a24`.)
| Dashed outline | GHOST_BODY, stroke `#6C5FB0`, width 1, dash 3 2.2, `translate(3, 3.4) scale(.9)` | (Changed by the ghost-run-kit-look spec, 2026-11-26: now a solid violet rim `#8a6fd0`, no dash.)
| Patch | rect (44, 34, 9, 8) fill `#2E2559`, rotate 9 | (Changed by the ghost-run-kit-look spec, 2026-11-26: removed: the Shroud has no patch.)
| Ears | ellipse (21, 25) rx 5.4 ry 8.4 rotate 10, and (41, 25) rx 5.4 ry 8.4 rotate -10; linen |
| Mouth | rect (19, 41, 24, 17) radius 7.5 fill `#8A1E3C` |
| Teeth | `M21.5,41.6 L24.5,47 L27.5,41.6 L31,47.6 L34.5,41.6 L37.5,47 L40.5,41.6Z` and `M22,57.4 L25,52.6 L28,57.4 L31,52 L34,57.4 L37,52.6 L40,57.4Z`; linen |

Mini Shroud: the same shape at scale 0.5, `translate(275, 20)`.

Reaching hands (Decision 5): two strokes of width 12, round caps, `#17132E`, from (150, 330) to the tip (tipX, 410), control (tipX * 0.6, 300), where `tipX = FRONT_X - 40 - 6 * clamp(gap, 0, 20)`. (Changed by the ghost-run-kit-look spec, 2026-11-26: the hands are stroked rim 16 then body 11.)

Pin cushion (drawn at `translate(obstacleX, OBSTACLE_Y)`): (Changed by the ghost-run-kit-look spec, 2026-11-26: now a tombstone, 72 x 88, at the same x and y; the pin cushion drawing is replaced.)

| Part | Values |
|---|---|
| Body | `M-48,0 Q-54,-58 0,-60 Q54,-58 48,0Z` fill `#E6D5B2` |
| Stitches | `M0,-58 V-10 M-22,-52 Q-30,-30 -30,-10 M22,-52 Q30,-30 30,-10`, ink 45 %, width 2.4, dash 6 5 |
| Base | rect (-52, -10, 104, 12), radius 3, `#B7A47C` |
| Pins | 5 lines from (0, -10), colour `#DCE1EE`, width 5, round caps; angles -50, -25, 0, 25, 50 degrees from vertical; lengths 62, 74, 86, 74, 62 (Decision 6) |
| Pin heads | white circle radius 10 at each pin end, ink 2 px stroke |

Thread: linen rope width 4.5, round caps and joins, quadratic curve through the hand points. Slack sag between neighbours is 12 px at the midpoint, so the control point is 24 px below the chord midpoint. A snagged ghost makes the segments on both sides straight (Decision 7). (Changed by the ghost-run-kit-look spec, 2026-11-26: the rope is moon colour with an 8 wide ink outline under it.)

Gap tape (`GAP_TAPE`): mustard rounded rect, ruler ticks at x = 290 + 20 * i for i = 0..24. Every 5th tick is 14 px tall, the others 8 px, ink, width 1.5. Dark fill `#17132E` from x 290 to the Team_Marker. Team_Marker: linen circle radius 9 at (tapeMarkerX(gap), 40), ink 2 px stroke. Pocket icon: path `M762,24 h30 v20 q0,12 -15,13 q-15,-1 -15,-13z` fill `#3A5391`, dashed linen stroke width 2, dash 4 3. (Changed by the ghost-run-kit-look spec, 2026-11-26: now a moon bar with rounded ends (radius 12), ink outline 3 and ink ticks at 40 %; the Team_Marker has an ink outline of 3; the pocket icon is a small gate icon.)

Door spool (at `translate(doorX, 444) scale(1.7)`, doorX = `FRONT_X + (doorDistance - distance) * PX_PER_M`, drawn x = min(doorX, 960) to slide in from the right edge): body rect (-22, -50, 44, 42) fill `#A995E0` with lines `#6F5BB5`; flanges (-30, -59, 60, 10) and (-30, -10, 60, 10), radius 2, linen. (Changed by the ghost-run-kit-look spec, 2026-11-26: now a stone gate with warm light, 88 x 108, at the same x and y and without scale 1.7.)

Moon (fixed, play scene): linen circle radius 46 at (872, 150); ring radius 34, stroke `#D9C9A8`, width 4; four holes radius 3.9 fill `#2B3F73` at (872 +- 9.2, 150 +- 9.2). (Changed by the ghost-run-kit-look spec, 2026-11-26: now a smiling moon at the same centre with radius 46, without the ring and holes.)

Hills and ground: far hill `M0,372 Q160,292 330,352 T640,342 T960,322 L960,540 L0,540Z` fill `#3A5391`, with a dashed linen line 12 px below its top edge (width 2, dash 8 7, 35 %). Near hill `M0,428 Q200,378 420,418 T960,396 L960,540 L0,540Z` fill `#1E2B55`. Ground rect from y 440 to 540 fill `#2A2350`. Pads: `#352C63`, y 462 to 540, width 140, pad k at x = k * 240 - (groundPx mod 240), dashed linen outline at 30 %. Ground line at y 452, linen, width 3, dash 12 9, 60 %. Each hill tiles over 960 px: draw at offset and offset - 960. (Changed by the ghost-run-kit-look spec, 2026-11-26: far hill is violet `#40287c` without the dashed line; near hill is `#24553a` with a slime-green fog glow line; ground `#2f6b3a`; pads `#3a7d44`, rounded, no dashed outline; the ground line is grass-light dashed.)

Felt tile: 7 x 7 offscreen canvas, white circle at (1.5, 1.5) radius 0.8 alpha 0.06, black circle at (5, 5) radius 0.8 alpha 0.08, applied with `createPattern` over the sky and the ground. (Changed by the ghost-run-kit-look spec, 2026-11-26: removed: there is no felt tile.)

Stars: 12 linen "x" stitches, 2 px, alpha 0.45. Star i at x = (i * 131 + 40) mod 960 and y = (i * 67 + 30) mod 260, shifted by `-(STAR_FACTOR * groundPx) mod 960`. (Changed by the ghost-run-kit-look spec, 2026-11-26: now 12 sparkle stars and dots in the same places.)

Sky: `#2B3F73`. Titles: Londrina Solid. Text: Figtree. (Changed by the ghost-run-kit-look spec, 2026-11-26: sky is now `#2d1a5c`; all text is Fredoka.)

Lobby: title "GHOST RUN" at left 56, top 24, Londrina 72 px. Tagline at 22 px Figtree 600, 80 % linen. QR card 236 px, radius 8, linen, dashed red inner border 2 px, dash 7 5, QR canvas 196 px. Room code text "Room " + code, Londrina 30 px mustard, letter-spacing 2. Rule lines at x 346, y 192, 250, 308: circle radius 19 with the number (Londrina 26 px, ink), text Figtree 600 23 px linen. Seat row path `M400,452 Q470,476 540,452 Q610,476 680,452 Q750,476 820,452`, width 4, linen. Start button mustard, Londrina 32 px ink, radius 6, dashed inner outline. Hint at bottom right: Figtree 600 14 px, linen 70 %. (Changed by the ghost-run-kit-look spec, 2026-11-26: the lobby is now on kit pills with a pumpkin Start button, a flat-edge QR card without the dashed border and moon rule bubbles; all text is Fredoka.)

End: "ESCAPED!" or "CAUGHT!" Londrina 112 px linen at left 56, baseline near y 150. Line Figtree 600 24 px. Pocket path `M540,262 H900 V410 Q900,486 720,496 Q540,486 540,410Z` fill `#3A5391`, top band rect (540, 262, 360, 26) `#1E2B55`, dashed linen stitch line. Stat plates: 330 x 50, radius 4, linen; number Londrina 32 px ink, left; label Figtree 800 18 px ink, right-aligned. Third plate mustard. (Changed by the ghost-run-kit-look spec, 2026-11-26: the end titles are "Escaped!" and "Caught!"; the plates are dark tiles `#2a1d4f` radius 16; the art is a big gate, not a pocket.)

### Types from the existing code

- `HostView` and `RoundState` come from `host/round-host.ts` and `rules/step.ts`.
- `RoundState.time`, `gap`, `distance`, `ghostCount`, `course[i].t0`, `credits[i][k]`, `resolved`, `doorDistance`, `doorVisible`, `snags`, `cleanWaves`, `result`.
- `constants.ts`: `ROUND_S`, `GHOST_SPACING_S`, `JUMP_WINDOW_S`, `SNAG_SLOW_S`, `BASE_SPEED_MPS`, `MAX_GHOSTS`.
- `link.players`: `PlayerEntry` with `id`, `name`, `slot`, `st`, from `kit/sync/screen-link.ts`.

## Correctness Properties

### Property 1: The game stays out of kit/look

**Validates: Requirements 1.4, 1.8**

The Theme imports nothing, so Node tests can read it. Files in `games/ghost-run/` import only from the allowed `kit/` folders and never from `kit/look`.
### Property 2: A failed font does not stop the round

**Validates: Requirements 1.6**

If a font fails to load, the Screen keeps the fallback font stacks and the round keeps running.
### Property 3: Jumps and snags come from the Round_State

**Validates: Requirements 5.3, 5.4, 5.5**

Every jump arc and Snag_Visual is worked out from the Round_State values and their times. The Screen never draws a jump or a snag that the Round_State does not support.
### Property 4: The flash is limited

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.7, 8.8**

The Flash_Level never goes above 0.25. A new snag within 500 ms of a flash starts no new flash. There are at most 3 rises through 0.05 in any 1 s window, even with a snag every 50 ms. The flash code uses no DOM.
### Property 5: Brightness and clock change slowly

**Validates: Requirements 4.11, 8.5, 8.6**

No element changes brightness more than 3 times a second. The clock text changes at most once a second. The whole scene never shakes.
### Property 6: Smoothing depends on frame time

**Validates: Requirements 2.6, 2.7**

A Drawn_Value moves 25 % of the remaining difference per 16.67 ms of frame time. It jumps straight to a new value only at the start of a round.
### Property 7: Start waits for a phone

**Validates: Requirements 6.10, 6.13**

With 0 humans, the Start_Button is disabled and reads "Waiting for a phone...". An enabled Start_Button calls `host.start()` when pressed.
### Property 8: The End_View never flashes

**Validates: Requirements 7.9**

The End_View starts no Snag_Flash. Each End_View element changes brightness at most once a second.

## Error Handling

- Font load failure: `fonts.ts` catches the rejection and leaves the fallback stacks from Requirement 1.6. The round keeps running.
- `drawQr` or `info()` returning no room: the lobby shows no QR canvas content and no room code. It does not throw.
- Zero or negative canvas size, or `scale <= 0`: the draw functions return early, as `drawCandle` does.
- A `credits` row shorter than the ghost count: `jumpOf` and `snagOf` treat the missing entry as `false` (snag) only when `time` has passed its window. A missing `course` entry is skipped.
- Frame delta over `FRAME_MS_MAX`: `frameDeltaMs` caps it, so a tab switch does not make the drawn values jump.
- `dispose()` cancels the rAF loop, the host listener, the shell listener and clears the DOM.

## Testing Strategy

Example tests only. No property-based tests and no fast-check dependency. Each test file sits next to the code.

| Test file | Covers |
|---|---|
| `games/ghost-run/theme.test.ts` | Palette values (Requirement 1.1), `SEAT_COLOURS` order red, mustard, mint, sky-white (1.2), Shroud colours (1.3). |
| `games/ghost-run/look/flash.test.ts` | `flashLevel` at 0, 80, 500 ms; `snagStartsFlash` on empty list and at 499 and 500 ms. Requirement 8.8 worst case: snag every 50 ms for 10 s, gated by `snagStartsFlash`, sampled every 16 ms, count rises through 0.05 per 1 s window (at most 3), peak at most 0.25. |
| `games/ghost-run/screen/frame.test.ts` | `smoothStep` moves 25 % at 16.67 ms and is unchanged from null; `frameDeltaMs` cap; `scrollStep` with and without snag (0.6); `clockText(0)` is `1:00`, `clockText(59.5)` is `0:00`, `clockText(30)` is `0:30`; `tapeMarkerX(0)` is 290, `tapeMarkerX(20)` and `tapeMarkerX(25)` are 770; `obstacleX` at t0 = time gives 740; `obstacleVisible` edge values -80 and 1040; `jumpOf` lift at window centre is 90; `snagOf` true at `t0 + k * 0.35 + 0.3`; `gapLabel` with and without door; `ghostNames` with 2 humans gives 2 names then Phantom; `lobbyStatusText` for 0 humans, waiting, joinFailed; `endLabels` for ESCAPED and LOST. |
| `games/ghost-run/screen/draw-ghosts.test.ts` | Fake `Ctx2D` records calls: ghost fill uses the seat colour; name tag width minimum 34. |
| `games/ghost-run/screen/draw-hud.test.ts` | Fake `Ctx2D`: gap tape fill mustard at 290..770; clock text is `m:ss`. |
| `games/ghost-run/screen/lobby-view.test.ts` | DOM, using the same DOM test setup as `clients/screen/room-view.test.ts`: the Start button is disabled with text "Waiting for a phone..." when humans is 0. |
| `games/ghost-run/imports.test.ts` (existing) | Requirement 1.8 import rules. |

Requirement 2.8 and the one-frame-per-rAF rule are checked by reading the code in review, not by a test.

## Decisions

1. **Ghost names (replaces Requirement 3.7 wording "Host_View players").** `HostView` has no players list, so the screen uses `link.players`. When `host.view.phase` becomes `playing`, the screen takes the connected players sorted by slot and keeps the first `host.view.humans` of them as the human names. Ghost indexes at or above `humans` show "Phantom". Phantoms join after the humans, so they have the higher slots. The snapshot is cleared when the phase returns to `lobby`. The requirement text is not changed.

2. **Shell part type.** Requirement 1.10 names `Pick<ScreenShell, "drawQr" | "info" | "onInfo">`. Games must not import from `clients/` (structure rule), so `ShellPart` repeats the same members structurally. `ScreenShell` satisfies it with no import. `info()` is typed to the fields the lobby uses.

3. **Flash signature.** `flashLevel(startsMs, nowMs)` takes the list of flash start times and computes the level from scratch each frame. A start rises from 0 to 0.25 over 80 ms, falls to 0 over 420 ms, and contributes 0 after 500 ms. The level is the maximum over starts. The screen keeps the list, so the flash needs no mutable state inside `flash.ts`. `snagStartsFlash(startsMs, nowMs)` gates new starts with the 500 ms cooldown, so at most 2 flashes start per second.

4. **Smoothing.** Each frame, `drawn += (target - drawn) * (1 - 0.75 ** (frameMs / 16.67))`. At 60 fps this is 25 % per frame and stays the same at other rates. The first value of a round is set directly (`drawn` is null, so `smoothStep` returns the target). Smoothed values are distance and gap. Scroll is integrated from the drawn distance change, so it follows the smoothing. Ghost lift and snag are computed from `time` and `credits` on each frame, not smoothed, because they already depend only on round time.

5. **Scroll and hands.** Ground scroll is `scrollStep(scrollPx, distanceDeltaM, frontSnag)`, which adds `delta * PX_PER_M * (frontSnag ? 0.6 : 1)`. That keeps Requirement 2.5 in the form the brief describes. The brief gives no path for the reaching hands, so the design sets one (see the constants table). The Shroud body reuses GHOST_BODY, because the brief names no other path.

6. **Pins and heads.** The brief gives pin lengths but no angles. The design uses -50, -25, 0, 25, 50 degrees with lengths 62, 74, 86, 74, 62.

7. **Thread sag and snag.** The sag is 12 px at the midpoint, so the quadratic control point is 24 px below the chord midpoint. A snagged ghost's two neighbouring thread segments are straight.

8. **Gap clamp.** Requirement 4.6 gives `x = 290 + min(gap, 20) * 24`. `SNAG_GAP_M` is -3 in `constants.ts`, so the gap can go negative. `tapeMarkerX` clamps to 0 as well, so the marker stays on the tape: `290 + clamp(gap, 0, 20) * 24`. This changes the output only for negative gaps.

9. **Flash colour.** "Linen-red" is `#D63A45`, the palette red, drawn as a full-scene rect with alpha `flashLevel`.

10. **Timing sampling.** Sampling steps (16 ms, 50 ms snag cadence, 10 s) appear only in `flash.test.ts`. Game code takes all times as arguments or from the rAF timestamp.

11. **No new dependency.** The fonts use the browser `FontFace` API. Tests use Vitest and the existing DOM test setup. The YAML spec file is not read by this spec.

12. **Lobby and end text.** All strings come from `lobbyStatusText` and `endLabels` in `frame.ts`, so the text tests do not need the DOM.
