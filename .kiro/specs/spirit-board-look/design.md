# Design Document: spirit-board-look

## Overview

This design covers the look-and-sound pass for Game 1, Spirit Board. The pass changes how the Game_Screen and the Game_Phone draw, style and sound. It adds two small Round_Host messages (the Wrong_Notice and the Intensity_Notice). It also adds real Phantom names. `rules.ts` and the field layout in `board.ts` do not change, apart from one fix: the Pointer is kept inside the Pointer_Range (see "Pointer_Range" below, Requirement 9.10).

This document replaces the sections of `.kiro/specs/spirit-board/design.md` that are marked "Changed by spirit-board-look". Each section below says which old section it replaces. Every old section without that mark still holds.

Main decisions:

- **Pure core, thin shell.** Each new rule lives in a small pure file that takes time, Drawn_Intensity and random values as arguments: Blend, Ease, Intensity, Flash_Guard, Scene_Layout, the motion paths, Seat_Rows, Phantom_Namer, Guide_Dial place, Grant_Dots. `screen-frame.ts` combines them into one pure `stepFrame` call per animation frame. `screen.ts` and `phone.ts` only do the DOM, canvas, timer and audio work. This keeps every criterion that Requirement 23.1 lists testable in Node.
- **One Theme, one Motion_File.** `theme.ts` holds every colour (as `#rrggbb` or `#rrggbbaa` strings) and every font family name. `motion.ts` holds every Motion_Value. CSS gets both through CSS custom properties that a script sets on `<html>`, so no CSS text in the Game_Folder holds a colour, a font name or a motion number.
- **One scene canvas behind the DOM.** The Game_Screen has one full-window canvas in every Phase. It draws the room, the Fog, the Dust_Motes and the Lobby_Candle in the Lobby, and the whole Round in the other Phases. The Lobby_Screen and the Round_Screen texts and controls are DOM elements above it. The jump scare keeps its own full-page canvas on top.
- **Fonts load through the FontFace API.** The page fetches the two font files from `/fonts/` on its own origin and adds them with `document.fonts.add` only once they have loaded. Until then the family name matches no face, so the browser draws the Fallback_Fonts with no invisible text. A failed load is never added, and the page keeps the Fallback_Fonts.
- **The Flash_Guard measures, then skips almost nothing.** Flash_Cycles are measured by Relative_Luminance over a Flash_Field, as the requirements define. A pure flash model gives each Counted_Effect a footprint: the area of pixels whose Relative_Luminance it can change by 0.1 or more. With the Theme colours, the dark effects (Red_Edge_Pulse, Crack glow, Wood_Face, Heart_Pulse glow, Heart_Button glow) change no pixel by 0.1 or more except the few Dust_Mote pixels under them, and the wrong Lock flash and the Candle_Flicker are too small to count. So the only Screen effects that make a counted Flash_Cycle are the Blackout and the jump scare, and on a phone the Flash, the Clue_Blink and the Fake_Tell flick. The Screen guard skips a Blackout only when it would break the limit, which never happens with the starting values. The phone guard keeps Fake_Tell flicks at least 1000 ms apart. Nothing else is skipped, delayed or held.
- **The red flash rule uses the same model, with a second count.** A pure red model computes Linear_RGB, the Saturated_Red test and the Red_Measure from the Theme colours, and gives each red effect a red footprint. On the Screen, the red footprints of any frame without a Blackout or the jump scare cover under 25 % of every Flash_Field (at most about 73 % of that limit), so only the Blackout and the jump scare make counted Red_Flash_Cycles. The red rule therefore never makes the guard skip a Blackout with the starting values. On a phone, the Heart_Button pulses start at least 500 ms apart, so a Keeper phone shows at most 3 Red_Flash_Cycles in a span, the Flash included. The warm colours of the Glow, the Board_Light, the flame and the hold mark stay below the Saturated_Red share, so they never count as red.
- **Kit additions stay small and keep the demo look.** `kit/outputs` gets a sound loop with a loudness ramp, a loudness argument for `play`, a noise wave, and an optional sound argument for the Tap_Sound and the Signal_Sound. Kit colours that the game must replace become CSS custom properties whose fallback is today's colour, so the demo pages look the same.

### Values chosen in design

Replaces these rows of the old "Values chosen in design" table: Page background, Phone heart pulse, Screen sounds and Jump scare image. The other rows still hold.

| Value | Choice | Why |
|---|---|---|
| Font_Folder | `clients/public/fonts/` | Vite's root is `clients`, so its default public folder is `clients/public/`. Vite serves it at `/fonts/…` in dev and copies it to `dist/fonts/` in a build, where the Node static file code already serves it. |
| Page background | Theme `room` = `#07060a` (relative luminance about 0.002) | The value of today's `BACKGROUND`, now in the Theme. (Changed by the spirit-board-phone-look spec, 2026-11-26: on the Game_Phone the page background is now phoneBg #1b1038.) |
| Phone heart pulse | The Heart_Pulse shape at its Calm_Values: scale 1 → 1.2 → 1 and glow up to 50 % above resting, within 300 ms | Requirement 18.14. It replaces the 250 ms, scale 1.25 pulse. |
| Screen sounds | Heart, "wrong" and scare sounds as today, plus the Ambience loop | The Ambience is described in "Screen sound" below. |
| Jump scare face | The Scare_Image file `clients/public/scare/scare-face.jpg` (1376 × 768, 205 KB), redrawn in every frame while it shows, with a simple dark code face as fallback (task 13.11) | Requirements 14.1, 23.8. |
| Planchette | 110 × 140 Board units, Glass_Window inner radius 40, centre 45 below the top | A 50-unit "W" (about 48 × 34) fits inside the ring with room to spare (Requirement 9.3). |
| Planchette box | The body (132 × 168 Board units, its top 54 units above the Glass_Window centre) plus a 15-unit shadow margin on every side: 162 × 198 units, reaching 69 units above the Glass_Window centre, 129 below and 81 to each side | The Planchette's shadow must stay inside the 15-unit margin (task 11.6 draws it; task 13.9 keeps the size and the shadow limit). Property 38 and the Red_Edge band reasoning in "scene-layout.ts (pure)" use this box (`planchetteBox`). |
| Planchette reach | Worked out per side from the Pointer_Range (Requirement 9.10): `PLANCHETTE_ABOVE`, `PLANCHETTE_BELOW`, `PLANCHETTE_SIDE` in `scene-layout.ts` (was 100 Board units) | The room Scene_Layout keeps round the Board on every side (Property 11; Requirements 5.5, 9.9). The Planchette box can reach past it below the Board (the body alone reaches 95 units below the Glass_Window centre); "scene-layout.ts (pure)" shows that the Red_Edge band still stays clear. |
| Letter font size | 50 Board units | At least 48 (Requirement 8.2), and the widest letter still fits in a 60-unit field. |
| Flame box | The flame, at every size, squash, sway and lean, lies inside a box 200 Board units wide and 130 high, centred on the wick and standing on it (26 000 units²) | The outer layer is 36 × 90 units at 100 %. Turned by 30° (26° lean plus 4° sway) at 122 % squash, it reaches about 93 units to one side and 117 up. The box bounds the Candle_Flicker footprint (see "flash-guard.ts (pure): flash model and Flash_Guard"). |
| Red_Edge band | Along each window edge, `min(16 Board units, 24 CSS pixels)` wide. The red is a soft vignette inside the band (task 13.12): full strength at the window edge, 0 at the band's inner edge, rounded at the corners, and nothing is drawn outside the four band boxes. Drawn above the Board and the Planchette, and below the Heart, the Candle, the Cost_Text and the end texts | The band never reaches the Board or the Planchette box in any window from 1280 × 720 to 3840 × 2160 (Property 38), so it only darkens room pixels. It is a Saturated_Red at its Frenzy peak, so its area is what keeps it from counting as a Red_Flash_Cycle: at this width it covers at most about 31 % of the area that a Red_Flash_Cycle needs inside one Flash_Field (see "flash-guard.ts (pure): flash model and Flash_Guard"). |
| Heart size | 110 × 100 Board units at scale 1, centred in its 150-unit box | At the Frenzy peak scale 1.35 it is about 149 × 135, so it stays in its box. The ring of pixels a pulse covers is at most `(1.35² − 1) × 11 000 ≈ 9 048` units², which bounds its red footprint. |
| Cost_Text size | At most 160 × 80 Board units (one line, a 60-unit font with a 10-unit glow; task 18.11, was 160 × 50) | Bounds its red footprint at 12 800 units² (Property 38 still passes, about 71 % of the limit at most). |
| Board_Light reach | A radial light centred on the flame, 0 beyond 900 Board units (`BOARD_LIGHT_REACH`) | It never reaches the Heart, so the Heart glow lies only over the room, the Fog and the Dust_Motes. |
| Crack glow peak | `CRACK_GLOW_FRENZY` = 0.2 opacity of `crackGlow` (an amber) over the wood | The amber's red share is about 0.70 alone and at most about 0.70 over the wood, so it stays below the Saturated_Red share at any opacity and the Crack glow makes no Red_Flash_Cycle (Property 41). The cap 0.2 also keeps its Relative_Luminance change over the wood at about 0.03, under 0.1 (Property 39). The slow pulse of task 13.12 only lowers the glow below the Beat-driven level, so it never passes this cap. |
| Heart_Button pulse time | `HEART_BUTTON_SHOWN_MS` = 500 ms; the shape runs in the first 300 ms | A Beat_Cue while a pulse shows re-arms it with no new dip, so pulses start at least 500 ms apart and a span holds at most 2. |
| Board_Light peak opacity | 0.35 | Keeps the Red_Edge_Pulse change over the lit room under 0.1 (about 0.02). |
| Heart glow levels | Resting glow opacity 0.25; peak = resting × (1 + peak glow %) | At the Frenzy peak (0.5) the glow changes Relative_Luminance by about 0.05 over the room, so it makes no Flash_Cycle. |
| Phantom_Name_List | Beatrice, Cornelius, Dorothea, Ezra, Florence, Gideon, Harriet, Ignatius, Josephine, Lavinia, Mortimer, Ophelia, Percival, Rosalind, Thaddeus, Winifred | 16 old-fashioned given names. None is on the Name_List, a Role name, "Phantom" or a name in `.kiro/trademarks.txt` (Requirement 16.1). |


The file names below are from before the folder move (spirit-board task 24); the old → new map is at the top of `.kiro/specs/spirit-board/tasks.md`. The colour maths is now `kit/look/colour.ts`.

## Architecture

### Runtime view

Gives the details of the spirit-board "Runtime view", which already shows `screen-frame.ts` and the `draw-*.ts` files (in place of the deleted `board-draw.ts`) and points here. The rest of that diagram still holds.

```mermaid
flowchart LR
  subgraph Screen["Game_Screen page"]
    SE["clients/screen/spirit-board.ts"] --> SS["Screen_Shell<br/>(info, drawQr, retry)"]
    SE --> GS["screen.ts<br/>DOM, canvas, audio"]
    GS --> SF["screen-frame.ts (pure)<br/>stepFrame()"]
    SF --> P1["intensity.ts, blend.ts,<br/>flash-guard.ts, scene-layout.ts,<br/>motion-paths.ts, screen-fx.ts"]
    GS --> DR["draw-*.ts<br/>canvas drawing"]
    GS --> LV["lobby-view.ts, round-view.ts<br/>DOM views"]
    GS --> RH["round-host.ts<br/>+ Wrong_Notice, Intensity_Notice,<br/>Phantom_Namer"]
    GS --> AO["kit/outputs AudioOut<br/>play + loop"]
  end
  subgraph Phone["Game_Phone page"]
    PE["clients/phone/spirit-board.ts"] --> PS["Phone_Shell<br/>(grant dots, join header, onFlash)"]
    PE --> GP["phone.ts"]
    GP --> PV["phone-view.ts (pure)"]
    GP --> PF["phone-fx.ts, guide-dial.ts,<br/>grant-dots.ts (pure)"]
    GP --> PP["phone-parts.ts<br/>role header, dial, cards, glass, heart"]
    GP --> PA["kit/outputs<br/>Thump, Chime, Whisper, Rumble, Sting"]
  end
  RH <-- "relay (unchanged)" --> GP
```

### Frame loop on the Game_Screen

Replaces the old "Round flow" only for the drawing side. The Round_Host tick does not change.

The Round_Host keeps its own 20 ms tick on `setInterval` (`HOST_TICK_MS`, Requirement 22.3). The Screen_Link handlers and the tick only update stored state: the Round_Host's Round_State, a queue of reports, and a "players changed" flag. Nothing in them draws, starts a sound of this spec or runs an effect (Requirement 22.2). The tick also calls the Intensity_Function and sends the two new notices.

One `requestAnimationFrame` loop does all drawing and all effect timing:

```text
frame(now):
  win    = { w: innerWidth, h: innerHeight }            # read, never in a resize handler
  input  = { now, win, view: host.view, reports: drained queue,
             shell: shell.info(), phantoms: host.phantoms(), humans }
  { state, scene, dom, sounds, levels } = stepFrame(state, input)   # pure
  if dom.layoutChanged: place the DOM corners, status line and button
  drawScene(ctx, scene)                                  # draw-*.ts
  updateLobbyDom(dom.lobby) / updateRoundDom(dom.round)  # only when changed
  play(sounds); ambience.setLevel(levels.ambience, SOUND_RAMP_MS)
```

**Frame time.** `stepFrame` computes the frame time once per frame as `dt = min(now − prev.at, MAX_FRAME_MS)` and passes this capped `dt` to `easeIntensity` and to every `advanceCycle` call (Requirement 3.15). Without the cap, a long gap between frames (a hidden tab, a laptop that slept) would make the Drawn_Intensity jump in one frame and make every looping motion skip ahead. With it, the Drawn_Intensity changes by at most `MAX_FRAME_MS / INTENSITY_EASE_MS` in that frame. A gap that is 0 or less, or not finite (including the first frame, where `prev.at` is `null`), still goes to `easeIntensity` and `advanceCycle`, which return their input unchanged as before. The cap does not touch the first frame of a new Round, which still sets the Drawn_Intensity to the target (Requirement 3.13). Effect timing that runs on Screen time (Beats, Blackout plans, the Flash_Guard spans, the Ghost rise) keeps using `now` itself.

`stepFrame` runs these steps in this order, each exactly once per frame:

1. **Layout.** If the window size differs from the last layout's size, run `sceneLayout(w, h)` (Requirement 5.6). There is no resize handler.
2. **Intensity.** `target = intensityOf(...)` from the view's Round_State, or 0 with no Round. On the first frame of a new Round, `drawnI = target` (Requirement 3.13). Otherwise `drawnI = easeIntensity(prev.drawnI, target, dt, INTENSITY_EASE_MS)` with the capped `dt` (Requirements 3.7, 3.12, 3.15).
3. **Cycles.** Every looping motion keeps a cycle position `p` from 0 up to but not including 1. Each one moves by `advanceCycle(p, dt, loopMs(drawnI))` with the capped `dt`, where the loop length is the Blend at this frame's `drawnI` (Requirement 2.8).
4. **Feedback.** `fxFrame` drains the reports. It sets the wrong Lock flash, the Candle_Flicker, the Cost_Text and the scare, and it notes newly reached Beats (as today). The wrong Lock flash, the Candle_Flicker, the scare and the Heart_Pulse start in this frame with no guard in between (Requirements 4.6, 10.6).
5. **Flash_Guard.** `screenFlashFrame` records this frame's counted start, if any, and decides whether a Blackout that comes due in this frame starts or is skipped. It is the only guard step on the Screen.
6. **Scene.** `buildScene` turns the state into a plain `SceneFrame`: what to draw, where, at which offsets, opacities and brightness levels. Every Blend in it uses this frame's one `drawnI` (Requirement 3.8).
7. **Sound levels.** The Ambience and heartbeat levels are Blends at the same `drawnI`. They are 0 for the Ambience while the scare shows (Requirement 19.9).

Requirement 22.4 holds because step 6 moves the drawn Pointer toward `view.state.pointer`, the Pointer of the latest finished tick, with today's `smoothToward` and nothing else. No effect changes the Rules' Pointer: the Board_Shake and the Pointer_Tremble are offsets in the `SceneFrame` only (Requirements 9.7, 12.9, 22.5).

```mermaid
sequenceDiagram
  participant T as Round_Host tick (20 ms)
  participant Q as stored state
  participant F as rAF frame
  participant G as stepFrame (pure)
  participant D as draw-*.ts / DOM / audio
  T->>Q: Round_State, reports, notices sent
  F->>Q: read latest Round_State and drain reports
  F->>G: stepFrame(prev, input)
  G-->>F: SceneFrame, DOM view, sounds, levels
  F->>D: draw, update DOM, play
```

### Module list

Replaces the old "File layout" for the files named here. `(pure)` marks a file that the banned-API check of spirit-board Requirement 13.2 scans.

New files in `games/spirit-board/`:

| File | Purpose |
|---|---|
| `theme.ts` | The Theme: one plain object of colours and font family names. Imports nothing. |
| `motion.ts` (pure) | The Motion_File: every Motion_Value as a named constant. |
| `blend.ts` (pure) | `blend`, `clamp01`, `easeIntensity`, `advanceCycle`, `wrap01` (x − floor(x)), and the constant `EASE_SNAP_TOLERANCE` (1e-9): the Ease returns the target exactly when the distance left is within the step plus this tolerance. |
| `intensity.ts` (pure) | `letterPart`, `candlePart`, `intensityOf`, `toTwentieths`. |
| `colour.ts` (pure) | `parseHex`, `over` (alpha mix of two colours), `relLum` (WCAG 2 Relative_Luminance), `contrast`, `linearRgb`, `redShare`, `isSaturatedRed` and `redMeasure`. Used by the flash model, the red model and the Theme checks in `tests/`. |
| `flash-guard.ts` (pure) | The flash model (footprints, `countsAsFlash`), the red model (red footprints, `fieldCover`, `countsAsRedFlash`), the Screen guard (Blackout check) and the phone flick gate. |
| `scene-layout.ts` (pure) | `sceneLayout(w, h)` and `lobbyCandlePlace(w, h)`. |
| `motion-paths.ts` (pure) | Position, offset and level functions: Fog, Dust_Motes, flame, Glow, Smoke_Wisps, Heart_Pulse, Board_Shake, Letter_Jitter, Pointer_Tremble, Cracks, Wood_Face, Blackouts, Candle_Flicker, Ghost_Figure, Wick_Ember. |
| `screen-frame.ts` (pure) | `FrameState`, `stepFrame`, `buildScene`, `scenePartsFor`. |
| `seat-rows.ts` (pure) | `seatRows`: the Seat_Row list with the Phantom_Mark. |
| `draw-room.ts` | Canvas: room background, Fog, Dust_Motes, Board_Light, Lobby_Candle. |
| `draw-board.ts` | Canvas: wood, grain, brass border, letters, YES and NO, moon, divider, blanks, Spelled_Letters, hold mark, wrong flash, Cracks, Wood_Face. |
| `draw-planchette.ts` | Canvas: the Planchette, its Glass_Window and its shadow. The shadow stays inside the Planchette box's 15-unit margin. |
| `draw-candle.ts` | Canvas: wax, drips, dish, flame layers, Glow, Smoke_Wisps, Stub, Wick_Ember, Cost_Text. |
| `draw-heart.ts` | Canvas: the Heart and its glow. |
| `draw-effects.ts` | Canvas: Red_Edge_Pulse and Blackout. |
| `draw-ends.ts` | Canvas: Ghost_Figure, Won text, the Lost look texts, and the jump scare face (moved from `board-draw.ts`). |
| `lobby-view.ts` | DOM of the Lobby_Screen: title, task, QR_Card, join URL, warnings, status, Seat_Rows, Reserved_Row, Option_Row, Start, messages. |
| `round-view.ts` | DOM of the Round_Screen: Corner_Title, Corner_Room, Round_Status_Line, "Play again". |
| `fonts.ts` | `loadThemeFonts(doc, fetch)`: fetch, FontFace, `document.fonts.add`. |
| `guide-dial.ts` (pure) | `dialPlace(tilt, dial)`. |
| `grant-dots.ts` | Pure `grantDotLook` and `grantDotName`, plus `createGrantDots(doc)` for the Phone_Shell. |
| `phone-fx.ts` (pure) | Fake_Tell flick plan, the call into the phone flick gate, Rumble level. |
| `phone-parts.ts` | DOM of the Role_Header, Guide_Dial canvas, Clue_Cards, Spirit_Glass and Heart_Button, and the join header (candle and title). |
| `phone-sounds.ts` | `SoundSpec` and `LoopSpec` data for the Thump, Chime, Whisper, Rumble and Sting. |

Changed files in `games/spirit-board/`:

| File | Change |
|---|---|
| `screen.ts` | New frame loop, scene canvas, Lobby and Round DOM views, Ambience. |
| `screen-fx.ts` | Keeps `costTextOf`, `endText`, `smoothToward`, `showSeatChoice`. `fxFrame` reports flicker triggers and Beats to the frame step instead of drawing them. |
| `screen-sounds.ts` | Adds the Ambience `LoopSpec`. The heart sound is played at a loudness level. |
| `look.ts` | Builds the CSS text of both pages from CSS custom properties. Holds no colour, font name or motion number. Adds the `[hidden]` fix. |
| `phone.ts` | Theme look for every view, Role parts, phone sounds, the phone flick gate, `installPhoneLook`. |
| `phone-view.ts` | Handles the Wrong_Notice and the Intensity_Notice, and reports `sting`, `whisper` and `intensity`. |
| `phantom-names.ts` | `PHANTOM_NAME_LIST` and `phantomNamer` replace `phantomNames`. |
| `round-host.ts` | Phantom_Namer, Wrong_Notice, Intensity_Notice, `i` in the Guide's reply, `phantoms()`. |
| `wire.ts` | `wrongMsg`, `intensityMsg`, `i` in `roles`; the parser accepts them. |
| `constants.ts` | Adds `INTENSITY_STEPS = 20`, `NOTICE_GAP_MS = 500`, `MAX_FRAME_MS = 100` (the frame time cap of Requirement 3.15) and the flash limit numbers: `FLASH_SPAN_MS = 1000`, `FLASH_MAX_CYCLES = 3`, `FLASH_MIN_CHANGE = 0.1`, `FLASH_DARK_BELOW = 0.8`, `FLASH_FIELD_SHARE = 0.25`, and the red flash numbers: `RED_SATURATED_SHARE = 0.8`, `RED_MEASURE_FACTOR = 320`, `RED_MIN_CHANGE = 20`. |
| `game.yaml` | `outputs` lists the new outputs (spirit-board Requirement 14.8, new wording). |
| `test-arbitraries.ts` | New generators (see Testing Strategy). |
| `board-draw.ts` | Deleted. Its parts move to the `draw-*.ts` files. `holdMark` and `candleFraction` move to `screen-frame.ts`. |

Changed files outside the Game_Folder:

| File | Change |
|---|---|
| `kit/outputs/sounds.ts` | `SoundSpec` gets more wave types (`"sawtooth"`, `"square"`, `"noise"`) and optional `endHz` and `filterHz`. New `LoopSpec`. |
| `kit/outputs/audio.ts` | `play(spec, level = 1)`, `loop(spec): SoundLoop`, `createBiquadFilter` in `AudioContextLike`. |
| `kit/outputs/tap-feedback.ts` | `controllerTap(withSound, sound = TAP_SOUND)`. |
| `kit/inputs/tap-input.ts` | Optional `sound` in `TapInputDeps`, passed to `controllerTap`. |
| `kit/outputs/signal-output.ts` | `signal(sound = SIGNAL_SOUND)`. |
| `kit/outputs/flash.ts` | Background is `var(--signal-flash-bg, #c8ffd8)`. |
| `clients/phone/away-overlay.ts` | Background and text are `var(--away-bg, rgba(0,0,0,0.85))` and `var(--away-fg, #fff)`. |
| `clients/screen/shell.ts` | Adds `info()`, `onInfo()`, `drawQr` and `retry()` to `ScreenShell` (Requirement 23.6). The demo keeps the elements. |
| `clients/screen/spirit-board.ts` | Installs the screen look first, then passes the new shell parts. |
| `clients/phone/shell.ts` | Options `grantDots` and `joinHeader`; parts `audio`, `onFlash`, `signal(sound?)` (Requirement 23.6). |
| `clients/phone/spirit-board.ts` | Calls `installPhoneLook(document)` before `startPhoneShell`. |
| `clients/spirit-board/index.html`, `phone/index.html` | Empty `#app` (no placeholder text). The body background stays as today. |
| `clients/public/fonts/` | New: the two font files and the Font_Licence_File. |
| `tests/spirit-board-look-files.test.ts` | New source-text and Theme checks (Requirements 23.2, 23.4, 23.5, 23.7, 23.8, 23.12, 23.13, 23.14, 23.15). |
| `tests/spirit-board-files.test.ts` | The background check reads the Theme instead of `look.ts` (Requirement 23.3). |
| `.kiro/specs/spirit-board-look/look-check.md` | New: the Look_Check checklist. |

### Dependency rules

The rules of the old "Dependency rules" table stay. `theme.ts` imports nothing at run time and has no type-only import at all, which is stricter than Requirement 1.12 (that allows type-only imports from `kit/`). `motion.ts` imports nothing. `colour.ts` imports only `RED_SATURATED_SHARE` and `RED_MEASURE_FACTOR` from `constants.ts`, which itself imports nothing. The `draw-*.ts` files import only from their own folder and type-only from `kit/`. `clients/screen/spirit-board.ts` and `clients/phone/spirit-board.ts` still import only `screen.ts` and `phone.ts` from `games/` (spirit-board Requirement 14.2). They get `installPhoneLook`, `createGrantDots` and `buildJoinHeader` as exports of `phone.ts`, and `installScreenLook` as an export of `screen.ts`.

## Components and Interfaces

All code follows `tech.md`: no enums, namespaces or parameter properties; string unions and plain objects; `import type` for types; relative imports end in `.ts`. `Ms`, `Cancel`, `Json` and `PlayerId` come from `kit/sync/messages.ts`.

### theme.ts

```ts
export const THEME = {
  colours: { room: "#07060a", wood: "#2a1a10", /* … full table in Data Models */ },
  fonts: {
    body: "IM Fell English",         // normal text
    caps: "IM Fell English SC",      // small capitals
    fallback: ["Palatino", "Georgia"],
    generic: "serif",
  },
} as const;
export type Theme = typeof THEME;
```

Rules:

- Every value in `colours` is `#rrggbb` or `#rrggbbaa`, so a test can compute red, green, blue and alpha (Requirement 1.3).
- `look.ts` builds the two font stacks from `THEME.fonts`: `"IM Fell English", Palatino, Georgia, serif` and the same with the SC family first. No other file names a font family (Requirements 1.1, 1.2). (Changed by the spirit-board-phone-look spec, 2026-11-26: the Game_Phone uses Fredoka, so no page uses IM Fell.)
- The object holds only strings, arrays and nested objects (Requirement 1.12).

### motion.ts (the Motion_File)

Every number of the Motion_Values section, with the starting values of the requirements. Percent values are kept as percent numbers (93 for 93 %). Values marked "design" are the ones the requirements leave to design.

```ts
// Fixed values
export const INTENSITY_EASE_MS = 600;
export const LOW_CANDLE_FRACTION = 0.25;
export const SOUND_RAMP_MS = 300;
export const PULSE_SHARE_OF_BEAT = 0.3;       // Heart_Pulse and Red_Edge_Pulse length
export const FLICKER_LOW_LEVEL = 0.3;         // the flame dims to 30 % or less
export const FLICKER_FALL_MS = 60;            // design: fall to the low level
export const FLICKER_RISE_MS = 120;           // design: rise back at the end
export const GHOST_RISE = 60;
export const GHOST_RISE_MS = 2400;
export const GHOST_OPACITY = 0.6; // Changed by the spirit-board-kit-look spec (Requirement 5.5): now 0.85.
export const GHOST_FLOAT = 7;                 // each way, 14 in total
export const GHOST_FLOAT_LOOP_MS = 5000;
export const LOST_SMOKE_EVERY_MS = 3000;
export const LOST_SMOKE_RISE = 150;
export const LOST_SMOKE_LIFE_MS = 6000;
export const EMBER_LOOP_MS = 1800;
export const FAKE_TELL_LOOP_MS = 2600;
export const FAKE_TELL_FLICKS = 2;
export const FAKE_TELL_FLICK_MS = 120;
export const QR_CARD_TURN_MIN_DEG = 1;
export const QR_CARD_TURN_MAX_DEG = 3;
export const QR_CARD_TURN_DEG = 2;            // design, inside the range
export const CLUE_CARD_TURN_MIN_DEG = 1;
export const CLUE_CARD_TURN_MAX_DEG = 2;
export const CLUE_CARD_TURN_DEG = 1.5;        // design, inside the range
export const CLUE_BLINK_FADE_MS = 150;        // design: rise and fall of the Clue_Blink
export const PLANCHETTE_LOST_OPACITY = 0.4;   // design: not used any more; the Planchette is hidden in Won and Lost (task 13.6)
export const HEART_RESTING_GLOW = 0.25;       // design: resting glow opacity (Screen Heart and Heart_Button)
export const BOARD_LIGHT_OPACITY = 0.35;      // design: Board_Light opacity at 100 % brightness
export const CLUE_BLINK_BRIGHTNESS = 1.25;    // design: CSS brightness() of the Clue list during a Clue_Blink
export const HEART_BUTTON_SHOWN_MS = 500;     // design: how long one Heart_Button pulse counts as shown (shape in the first 300 ms)
export const PHONE_SMOKE_RISE_PX = 40;        // design: rise of the phone End_View Smoke_Wisp, CSS px (task 20.19)
export const PHONE_SMOKE_OPACITY = 0.3;       // design: start opacity of that faint wisp; it rises over LOST_SMOKE_LIFE_MS

// Flame
export const FLAME_OUTER_LOOP_CALM_MS = 900;
export const FLAME_MIDDLE_LOOP_CALM_MS = 610;
export const FLAME_CORE_LOOP_CALM_MS = 470;
export const FLAME_OUTER_LOOP_FRENZY_MS = 330;
export const FLAME_MIDDLE_LOOP_FRENZY_MS = 260;
export const FLAME_CORE_LOOP_FRENZY_MS = 190;
export const FLAME_WIDTH_MIN_CALM_PCT = 93;
export const FLAME_WIDTH_MAX_CALM_PCT = 105;
export const FLAME_HEIGHT_MIN_CALM_PCT = 95;
export const FLAME_HEIGHT_MAX_CALM_PCT = 114;
export const FLAME_SQUASH_MIN_FRENZY_PCT = 78;  // width and height at Frenzy
export const FLAME_SQUASH_MAX_FRENZY_PCT = 122;
export const FLAME_SWAY_CALM_DEG = 4;
export const FLAME_SWAY_FRENZY_DEG = 4;       // design: the brief gives no Frenzy angle
export const FLAME_SWAY_LOOP_CALM_MS = 2700;
export const FLAME_SWAY_LOOP_FRENZY_MS = 500;
export const FLAME_BLUR_CALM = 2;
export const FLAME_BLUR_FRENZY = 2;           // design: unchanged
export const FLAME_SIZE_CALM_PCT = 100;
export const FLAME_SIZE_FRENZY_PCT = 80;
export const FLAME_LEAN_CALM_DEG = 0;
export const FLAME_LEAN_MIN_FRENZY_DEG = 6;
export const FLAME_LEAN_MAX_FRENZY_DEG = 26;
export const FLAME_LEAN_LOOP_MS = 1900;       // design: how fast the lean wanders in its range

// Glow and Board_Light
export const GLOW_MIN_CALM_PCT = 72;
export const GLOW_MAX_CALM_PCT = 100;
export const GLOW_LOOP_CALM_MS = 3100;
export const GLOW_CALM_STEPS = 8;
export const GLOW_CALM_LEVELS = [1, 0.84, 0.96, 0.72, 0.9, 0.78, 0.98, 0.86]; // design: share of the range per step
export const GLOW_MIN_FRENZY_PCT = 30;
export const GLOW_MAX_FRENZY_PCT = 100;
export const GLOW_LOOP_FRENZY_MS = 700;

// Smoke_Wisp, Fog, Dust_Motes
export const SMOKE_RISE_CALM = 80;
export const SMOKE_EVERY_CALM_MS = 5000;
export const SMOKE_LIFE_CALM_MS = 5000;       // design
export const SMOKE_WAVE = 6;                  // design: sideways wave of a wisp
export const FOG_DRIFT = 200;
export const FOG_LEG_CALM_MS = 28_000;
export const FOG_LEG_FRENZY_MIN_MS = 7000;
export const FOG_LEG_FRENZY_MAX_MS = 9000;
export const FOG_OPACITY_CALM = 0.06;         // design
export const FOG_OPACITY_FRENZY = 0.12;       // twice the Calm opacity
export const FOG_BANDS = 2;                   // two soft patches (task 13.12)
export const FOG_PATCH_OPACITY_SHARE = 0.5;   // each patch's share of the Fog opacity; 1 − (1 − 0.06)² = 0.1164 stays at or below FOG_OPACITY_FRENZY where they overlap
export const DUST_COUNT = 5;
export const DUST_RISE = 90;
export const DUST_LIFE_MS = 9000;
export const DUST_OPACITY = 0.5;              // design

// Heart and Red_Edge_Pulse
export const HEART_PEAK_SCALE_CALM = 1.2;
export const HEART_PEAK_SCALE_FRENZY = 1.35;
export const HEART_PEAK_GLOW_CALM_PCT = 50;
export const HEART_PEAK_GLOW_FRENZY_PCT = 100;
export const RED_EDGE_PEAK_FRENZY = 0.6;

// Effects with no Calm_Value (size 0 at Intensity 0)
export const BOARD_SHAKE_FRENZY = 4;
export const BOARD_SHAKE_FRENZY_DEG = 0.6;
export const BOARD_SHAKE_LOOP_MS = 160;
export const LETTER_JITTER_COUNT = 17;
export const LETTER_JITTER_FRENZY = 2;
export const LETTER_JITTER_FRENZY_DEG = 3;
export const LETTER_JITTER_LOOP_MIN_MS = 170;
export const LETTER_JITTER_LOOP_MAX_MS = 290;
export const POINTER_TREMBLE_FRENZY = 3;
export const POINTER_TREMBLE_LOOP_MS = 110;
export const CRACK_COUNT = 3;
export const CRACK_OPACITY_FRENZY = 0.7;      // design
export const CRACK_GLOW_FRENZY = 0.2;         // design: cap of the glow opacity (Heart_Pulse and slow pulse together); amber, below Saturated_Red (Property 41)
export const WOOD_FACE_LOOP_MS = 3400;
export const WOOD_FACE_KEYS_PCT = [0, 85, 25, 95, 0]; // at 0, 1/4, 1/2, 3/4 and the end of the loop
export const BLACKOUT_EVERY_MS = 4300;
export const BLACKOUT_JITTER_MS = 500;
export const BLACKOUT_DIP_MIN_MS = 80;        // one dip per Blackout (Requirement 12.7)
export const BLACKOUT_DIP_MAX_MS = 100;
export const BLACKOUT_DEPTH_MIN_PCT = 55;
export const BLACKOUT_DEPTH_MAX_PCT = 78;

// Look fixes, tasks 13.8 to 13.12 (design; the draw files only read these)
export const LOST_SMOKE_BLUR = 4;             // blur of a Stub Smoke_Wisp, Board units
export const LOST_SMOKE_CURL = 12;            // sideways curl of a Stub Smoke_Wisp, each way
export const LOST_SMOKE_CURL_TURNS = 1.5;     // curl waves over a wisp's life
export const EMBER_GLOW_MIN = 0.5;            // Wick_Ember glow opacity at the low point of its loop, share of its peak
export const EMBER_GLOW_R_MAX = 1.6;          // Wick_Ember glow radius at the peak of its loop, times its resting radius
export const LOST_TEXT_SHADOW_BLUR = 12;
export const LOST_TEXT_SHADOW_DY = 4;
export const GHOST_BLUR = 3;                  // soft edge of the Ghost_Figure sheet
export const GHOST_GLOW_BLUR = 28;
export const GHOST_EYE_SOFT = 5;              // soft edge of the dark eyes and mouth
export const GHOST_HALO_REACH = 90;           // how far the halo reaches past the sheet's box
export const GHOST_HALO_PEAK = 0.3;
export const GHOST_HALO_MIN_SHARE = 0.55;     // halo at the low point of its pulse, share of the peak
export const GHOST_HALO_LOOP_MS = 4000;
export const GHOST_HALO_NAME_GAP = 1.15; // the halo stops this many letter sizes above the Ghost_Name baseline
export const GHOST_EYE_STRETCH = 1.5; // eyes and mouth are tall ovals (look A)
export const GHOST_MOUTH_SHARE = 0.75; // mouth width, share of an eye
export const GHOST_EDGE_ALPHA = 0.5; // soft edge stroke of the sheet
export const EMBER_GLOW_REST = 1.8; // resting Wick_Ember glow radius in EMBER_R (peak 14.4 units, inside the 30 × 30 box)
export const LOST_SMOKE_W = 6; // width of a Stub Smoke_Wisp
export const LOST_SMOKE_STEPS = 12; // line pieces of a Stub Smoke_Wisp's curl
export const LOST_SMOKE_BLUR_BASE = 0.5; // a Stub Smoke_Wisp's blur at its start, share of LOST_SMOKE_BLUR
export const WON_TEXT_GLOW_BLUR = 14;
export const PLANCHETTE_OUTLINE_W = 3;
export const PLANCHETTE_RING_W = 5;           // brass lens ring, outside the window radius (48 + 5 stays inside the 54 above the centre)
export const PLANCHETTE_ENGRAVE_W = 2;
export const SCARE_SCALE_START = 0.85;
export const SCARE_SCALE_PEAK = 1.08;
export const SCARE_SCALE_END = 1.15;
export const SCARE_RISE_MS = 150;             // ease-out from start to peak
export const SCARE_SHAKE_PX = 2.5;
export const SCARE_SHAKE_LOOP_MS = 120;
export const SCARE_HEAD_RATIO = 1.5;          // fallback face: head height ÷ head width
export const SCARE_VIGNETTE_INNER = 0.6;      // the image's edge vignette is clear inside this share of the image's half-size, opaque at 1
export const SCARE_PIN_R = 1.25;              // CSS px: the fallback face's eye pinprick
export const CRACK_GLOW_BLUR = 14;
export const CRACK_GLOW_PULSE_LOOP_MS = 1600; // at least 500 ms
export const CRACK_GLOW_PULSE_MIN_SHARE = 0.55;

// Sound levels (gain, 0 to 1), all design
export const AMBIENCE_LEVEL_CALM = 0.12;
export const AMBIENCE_LEVEL_FRENZY = 0.3;
export const HEART_SOUND_LEVEL_CALM = 0.5;
export const HEART_SOUND_LEVEL_FRENZY = 0.9;
export const RUMBLE_LEVEL_CALM = 0.08;
export const RUMBLE_LEVEL_FRENZY = 0.4;
```

The outer-to-core order holds at both ends: 900 > 610 > 470 and 330 > 260 > 190 (Requirement 2.9). `INTENSITY_EASE_MS` (600) ≤ `JUMP_SCARE_MS` (2000) (Requirement 3.14). A test in `tests/` checks both.

### blend.ts (pure)

```ts
export function clamp01(t: number): number;     // NaN, −Infinity, t < 0 → 0; +Infinity, t > 1 → 1
export function blend(calm: number, frenzy: number, t: number): number;
// calm + (frenzy − calm) × clamp01(t); returns calm exactly at 0 and frenzy exactly at 1
export const EASE_SNAP_TOLERANCE = 1e-9;          // rounding tolerance of the Ease snap
export function easeIntensity(prev: number, target: number, dtMs: number, easeMs: number): number;
export function advanceCycle(p: number, dtMs: number, loopMs: number): number;
export function wrap01(x: number): number;      // x − floor(x)
```

- `blend` returns `frenzy` when `clamp01(t) === 1` and `calm` when it is 0. It does not use the formula at the ends, so the end values are exact (Requirements 2.5 to 2.7).
- `easeIntensity`: if `dtMs` is not finite or ≤ 0, it returns `prev`. Otherwise the step is `dtMs / easeMs`, and the result moves from `prev` toward `target` by at most that step and stops at `target` (Requirement 3.10). When the distance left is at most the step plus `EASE_SNAP_TOLERANCE` (1e-9), it returns `target` exactly. Without this snap, float rounding over many small steps can stop just short of the target (six 100 ms steps from 0 give 0.9999999999999999). `EASE_SNAP_TOLERANCE` is a rounding tolerance, not a Motion_Value, so it is an exported constant in `blend.ts`.
- `advanceCycle`: if `dtMs` is not finite or ≤ 0, or `loopMs` is not finite or ≤ 0, it returns `p`. Otherwise it returns `wrap01(p + dtMs / loopMs)`. A loop length that changes between frames never resets `p` (Requirement 2.8).

### intensity.ts (pure)

```ts
export type IntensityInput = {
  phase: Phase; spelled: number; nameLength: number; candle: number; candleStart: number;
};
export function letterPart(spelled: number, nameLength: number): number;   // min(1, spelled / (nameLength − 1))
export function candlePart(candle: number, candleStart: number): number;
export function intensityOf(a: IntensityInput): number;
export function toTwentieths(i: number): number;   // Math.round(clamp01(i) × INTENSITY_STEPS), 0..20
```

- `candlePart`: NaN gives 0. A value ≤ 0 (including −Infinity) gives 1. Otherwise `clamp01((LOW_CANDLE_FRACTION − candle / candleStart) / LOW_CANDLE_FRACTION)`, so +Infinity gives 0.
- `intensityOf`: 0 when the Phase is not `"playing"`. Otherwise `min(1, max(letterPart, candlePart))`. A NaN `candle` gives `letterPart` (Requirement 3.5).
- The Round_Host passes `s.spelled.length`, `s.name.length`, `s.candle` and `CANDLE_START_MS`. The Screen passes the same fields of the Round_State the frame draws (Requirement 3.7).

### flash-guard.ts (pure): flash model and Flash_Guard

**What counts.** A Flash_Cycle needs two opposing changes of Relative_Luminance of 0.1 or more each, a darker state below 0.80, and changed pixels that cover at least 25 % of some Flash_Field (one third of the display's width by one third of its height). So the changed pixels must cover at least 1/36 of the display. Starts in the same frame on the Screen, or in the same handler call on a phone, count as one. The jump scare counts as one (Glossary, Requirement 4.7).

**Counting rule.** A start at time `c` lies in a whole-millisecond span `[s, s + 1000)` when `s ≤ c < s + 1000`. A span that holds both a new start `t` and an older start `c` exists exactly when `t < floor(c) + 1000`.

**Footprints.** The flash model gives each Counted_Effect a footprint: an upper bound on the area of pixels whose Relative_Luminance the effect can change by `FLASH_MIN_CHANGE` (0.1) or more. It is computed with `colour.ts` from the Theme colours, the effect's level range in `motion.ts`, the colours that can lie under the effect, and the boxes of the Scene_Layout. The model ignores the 0.80 rule, which can only make fewer changes count, so it never counts too few. For a dark effect, the footprint function first computes the largest change over its under-colours. If that change is 0.1 or more (for example after someone tunes a colour), it returns the effect's whole box, so the effect starts to count instead of passing unseen.

Screen footprints, with the starting Theme colours and Motion_Values:

| Counted_Effect | Footprint | Why |
|---|---|---|
| Jump scare | whole display | Counted as one Flash_Cycle by definition. |
| Blackout dip | whole display | A 55–78 % dip darkens the Glow by about 0.43 to 0.50. The model counts the whole display, which is an upper bound. |
| Wrong Lock flash | one Letter_Field, 60 × 80 = 4800 units² | Danger red on wood is a change of about 0.15, so the whole field may count. |
| Candle_Flicker | the flame box, 26 000 units² | The flame dims to 30 % or less, so all of it may count. The Glow and the Board_Light do not change (Requirement 4.4). |
| Heart_Pulse glow | Dust_Mote area only (at most 150 units²) | Glow opacity from 0.25 to at most 0.5: a change of at most about 0.05 over the room, the Fog and the Board_Light. The Heart is drawn above its glow. |
| Red_Edge_Pulse | Dust_Mote area only | `redEdge` at up to 60 % over the room layers: a change of at most about 0.03 (about 0.02 over the room lit by the Board_Light at 0.35). The band reaches no Board and no Planchette. The Heart, the Candle, the Cost_Text, the end texts and every DOM text are drawn above it. |
| Crack lines and Crack glow | Dust_Mote area only | Dark lines on wood change it by under 0.013. The amber `crackGlow` at up to 0.2 opacity, wide and blurred, changes it by about 0.03 (Property 39). The letters are drawn above. |
| Wood_Face | Dust_Mote area only | `woodFace` at up to 95 % over wood: a change of about 0.01. The letters are drawn above. |

The Dust_Motes (5 motes, each at most 3 units in radius) are the only bright pixels that can lie under a dark effect. Their area is counted in full.

Phone footprints:

| Counted_Effect | Footprint | Why |
|---|---|---|
| Flash | whole page | A full-page pale layer. |
| Spirit_Glass light | joins the Flash | It starts in the same handler as the Flash, so it never adds a start. |
| Clue_Blink | the whole Clue list | `brightness(1.25)` on the paper cards is a change above 0.1, and the cards cover more than 1/36 of the page. |
| Fake_Tell flick | one Clue_Card | Paper (about 0.72) to violet (about 0.16). |
| Heart_Button glow | 0 | Opacity from 0.25 to 0.375 over the phone background: a change of about 0.02. |

**Area bound on the Screen.** The scale is at most `min(W / 1660, H / 800)`, so an area of A units² covers at most `A × W × H / 1 328 000` CSS pixels. Small footprints that add up to less than `1 328 000 / 36 ≈ 36 889` units² therefore never reach 1/36 of the window, at any window size. The wrong Lock flash, the Candle_Flicker and the Dust_Mote share of the four dark effects add up to at most `4800 + 26 000 + 4 × 150 = 31 400` units², even when all start in one frame (a wrong Lock starts the first two together). So none of them makes a counted Flash_Cycle.

```ts
export type ScreenFlashKind =
  | "scare" | "blackout" | "wrong-flash" | "candle-flicker"
  | "heart-glow" | "red-edge" | "crack-glow" | "wood-face";
export type PhoneFlashKind = "flash" | "clue-blink" | "fake-flick" | "heart-glow";
export function screenFootprint(k: ScreenFlashKind, layout: SceneLayout): number;      // CSS px²; Infinity = whole display
export function phoneFootprint(k: PhoneFlashKind, page: { w: number; h: number }): number;
export function countsAsFlash(area: number, display: { w: number; h: number }): boolean;
// area ≥ FLASH_FIELD_SHARE × (w / 3) × (h / 3)
export function startsInSpan(starts: readonly Ms[], t: Ms): number;   // count of c with t < floor(c) + FLASH_SPAN_MS
```

**Screen guard.**

```ts
export type ScreenFlash = {
  starts: readonly Ms[];      // counted Flash_Cycle starts, pruned to the last FLASH_SPAN_MS
  redStarts: readonly Ms[];   // counted Red_Flash_Cycle starts, pruned the same way
};
export type ScreenFlashInput = {
  kinds: readonly ScreenFlashKind[];   // Counted_Effects other than the Blackout that start in this frame
  red: readonly ScreenRedKind[];       // red Red_Checked_Effects that change in this frame (see "Red flash rule")
  blackoutDue: boolean;                // a planned Blackout dip comes due in this frame
  playing: boolean;
};
export function screenFlashFrame(g: ScreenFlash, now: Ms, f: ScreenFlashInput, layout: SceneLayout): { g: ScreenFlash; blackout: boolean };
```

In each frame:

1. The kinds of this frame always start. Nothing in this step is skipped or delayed (Requirement 4.6). If the sum of their footprints counts as a flash, the frame commits one start. If the red footprints of `red` count as a red flash (`countsAsRedFlash`), the frame commits one red start. The jump scare commits one of each.
2. If a Blackout dip comes due and the frame already committed both a start and a red start, the dip joins them at no cost. If the frame committed only one of the two starts, the Blackout dip counts as its own new start on both lists, in addition to the one already committed (the stricter reading, as `screenFlashFrame` does), and it still has to pass both span checks below, with the committed start counted in `startsInSpan`. If the frame committed neither start, the dip starts when both `startsInSpan(starts, now) + 1 + (playing ? 1 : 0) ≤ FLASH_MAX_CYCLES` and the same check on `redStarts` hold. A Blackout dip counts on both lists, because it darkens the red parts too (see "Red flash rule"). The extra 1 while Playing keeps room for a jump scare that may still come. If either check fails, that Blackout is skipped, and the next one keeps its own planned time (Requirement 4.8).
3. No Blackout dip comes due outside Playing (Requirement 12.10).

With the starting values, the only counted starts on the Screen are Blackout dips and the jump scare, on both lists. Blackouts are at least 3800 ms apart, so a span holds at most one. The jump scare comes once per Round, and no Blackout starts after it. Any 1000 ms span therefore holds at most 2 counted starts on each list, and step 2 never skips a Blackout, for the general rule or for the red rule. The checks stay so that a tuned Motion_File (for example a shorter Blackout gap) still keeps both limits, with the Blackout skipped first. A tuning that makes Beat frames count as red (for example a much wider Red_Edge band) is caught by Property 38 instead, because the guard may not hold back a Heart_Pulse's scale change.

The guard skips, delays and holds nothing else. The Red_Edge_Pulse, the Crack glow, the Wood_Face and the Heart_Pulse glow never go through a skip decision, because their footprints are too small to count. The same holds for the red rule: the red footprints of the Red_Edge_Pulse, the Heart, the wrong Lock flash, the Cost_Text and the Wick_Ember are too small to count, even together. If a Theme or Motion_File change makes one of them count, Property 38 or 39 fails and names it.

**Phone flick gate.**

```ts
export type FlickGate = { lastFlick: Ms | null; waiting: boolean };
export function flickGate(g: FlickGate, now: Ms, due: boolean): { g: FlickGate; flick: boolean };
```

A Fake_Tell flick that comes due starts when no flick started in the last `FLASH_SPAN_MS`. Otherwise it waits and starts at the first call where that holds. A flick that comes due while one waits merges with it, so at most one waits (Requirement 4.9). The plan puts flicks `FAKE_TELL_LOOP_MS / FAKE_TELL_FLICKS` = 1300 ms apart, so the gate only acts when timers were held back, for example while the phone tab was in the background.

This keeps every phone at 3 or fewer counted starts in any span. The deal gives one phone one Role, the Guide and the Seer, or the Medium and the Keeper, so no phone holds both the Seer and the Medium (spirit-board Requirements 3.4 and 3.5):

- The Medium's Flash, with the Spirit_Glass light, comes at most once per `SHAKE_WINDOW_MS` (3000 ms).
- The Seer gets at most 2 Clue_Blink starts in a span, because at most two different Clue_Sets come in any 2000 ms and a blink while one shows only extends it. The gate allows at most 1 flick in a span. That makes 3 at most.
- The Guide and the Keeper add no counted start. The Heart_Button glow has a footprint of 0, so it is never left out.

The Flash, the Spirit_Glass light and the Clue_Blink never wait (Requirement 4.9).

**Red flash rule.** Requirements 4.11 to 4.14 add the WCAG 2 red flash threshold as a second limit on each display. The red model runs next to the flash model, on the same pure inputs (Requirement 4.5), and the guard keeps a second start list for it.

*Red measure.* `colour.ts` computes everything from Theme colours and opacities, with no canvas:

```ts
export function linearRgb(c: Rgba): [number, number, number];   // WCAG 2: v ≤ 0.04045 → v / 12.92, else ((v + 0.055) / 1.055) ^ 2.4
export function redShare(c: Rgba): number;                       // R / (R + G + B) of linearRgb; 0 for black
export function isSaturatedRed(c: Rgba): boolean;                // redShare ≥ RED_SATURATED_SHARE (0.8)
export function redMeasure(c: Rgba): number;                     // max(0, (R − G − B) × RED_MEASURE_FACTOR (320))
```

A drawn pixel's colour is `over(colour, opacity, under)`: the sRGB alpha mix that canvas and CSS use, then `linearRgb`. Two states of one pixel make a red transition pair when the Red_Measure changes by more than `RED_MIN_CHANGE` (20) in each direction and at least one state is a Saturated_Red.

*Red footprints.* Each red Red_Checked_Effect gets a red footprint: a box in the Scene_Layout and an upper bound on the area inside that box whose pixels can make a red transition pair. As for the flash footprints, a footprint function first checks the colours. If no level pair in the effect's range, over any of its under-colours, gives a Saturated_Red at one end and a change above 20, the red footprint is 0. Otherwise it is the bound below.

Screen red footprints, with the starting Theme colours and Motion_Values:

| Effect | Red footprint | Why |
|---|---|---|
| Jump scare | whole display | Counted as one Red_Flash_Cycle, as for the general rule: the Heart's red pixels become the dark face. |
| Blackout dip | whole display | A 55–78 % dip moves the Heart's Red_Measure from about 125 to about 21 or less, and the Heart is a Saturated_Red. |
| Red_Edge_Pulse | the four edge bands, `redEdgeW` wide | `redEdge` (Saturated_Red, about 0.95) at 60 % over the room changes the Red_Measure by about 33, and by about 48 over the room lit by the Board_Light. So at Frenzy the band can count by colour. Its shape keeps it under the area limit. The vignette of task 13.12 is drawn inside the same four band boxes with at most the same area, so this footprint does not change. |
| Heart | the Heart's box, at most 9 048 units² | A pulse to scale 1.35 turns a ring of room pixels into `heart` red (Saturated_Red, Red_Measure about 125) and back. |
| Heart_Pulse glow | 0 | `heartGlow` at up to 0.5 opacity over the room under-colours stays below the Saturated_Red share (about 0.78 at most), and the Board_Light never reaches it. |
| Crack glow | 0 | The amber `crackGlow` at up to `CRACK_GLOW_FRENZY` (0.2) over the wood, over the Crack lines and over the wood lit by the Board_Light stays below the Saturated_Red share (about 0.70 at most), also with the wide blur and the slow pulse of task 13.12. |
| Wrong Lock flash | one Letter_Field grown by the Board_Shake reach: 80 × 100 = 8000 units² | `danger` on wood is a Saturated_Red (Red_Measure about 180). The shake moves its edges by up to about 10 units. |
| Cost_Text | its text box with its glow, at most `COST_W × COST_TEXT_H` = 160 × 80 = 12 800 units² (task 18.11; was 160 × 50), anywhere in the Cost_Text column | `danger` text and its steady glow appear and go together. |
| Wick_Ember | 30 × 30 = 900 units² on the wick | `wickEmber` is a Saturated_Red. |

The hold mark (`ember`), the flame, the Glow and the Board_Light are not red effects. Their colours stay below the Saturated_Red share over every under-colour (Property 41, Decisions), so they make no red transition. Where the hold mark lies over a Crack, the pixels it changes are Crack glow pixels, which are not a Saturated_Red either.

Phone red footprints:

| Effect | Red footprint | Why |
|---|---|---|
| Heart_Button pulse (size and glow) | the Heart_Button's box | `heart` red grows over the page, and `heartGlow` at 0.375 over `phoneGlow` reaches a Saturated_Red (about 0.80) with a change of about 21. The Heart_Button is a large part of the page, so the model counts every pulse without measuring it. |
| Flash | whole page | On a phone with the Medium and the Keeper, the pale Flash covers the red Heart_Button and then uncovers it. |
| Clue_Blink, Fake_Tell flick, Spirit_Glass light | 0 | Paper, violet and pale blue are never a Saturated_Red. |

*Area test.* A Red_Flash_Cycle needs its pixels to cover 25 % of one Flash_Field. The total-area test of the flash model (1/36 of the display) is too coarse for the Red_Edge band, whose total area is larger than 1/36 of the window but which is thin and spread along the edges. So the red model uses the exact test:

```ts
export type RedPart = { box: Box; area: number };   // CSS px; area ≤ box.w × box.h
export type ScreenRedKind = "scare" | "blackout" | "red-edge" | "heart" | "heart-glow" | "crack-glow" | "wrong-flash" | "cost-text" | "wick-ember";
export type PhoneRedKind = "heart-button" | "flash" | "clue-blink" | "fake-flick" | "spirit-glass";
export function screenRedParts(k: ScreenRedKind, layout: SceneLayout): readonly RedPart[] | "whole";
export function phoneRedParts(k: PhoneRedKind, page: { w: number; h: number }, heartButton: Box | null): readonly RedPart[] | "whole";
export function fieldCover(parts: readonly RedPart[], display: { w: number; h: number }): number;
// an upper bound on the largest Σ min(part.area, area of part.box inside F) over every Flash_Field F
export function countsAsRedFlash(parts: readonly RedPart[] | "whole", display: { w: number; h: number }): boolean;
// "whole", or fieldCover ≥ FLASH_FIELD_SHARE × (w / 3) × (h / 3)
```

`fieldCover` checks a grid of field places instead of every place. The candidate x values are the window edges and every x where the field's left or right edge lies on a box edge; the candidate y values are found the same way. Inside one cell of that grid, each part's overlap with the field is the product of two factors that each change linearly and in one direction, so it is largest at a corner of the cell. For each cell, the function adds, for every part, the smaller of its area and its largest overlap at the four corners, and returns the largest cell sum. That sum is never below the true value, so the model never counts too few. The Red_Edge band is four boxes. The band, Heart, Cost_Text column and Candle boxes come from the Scene_Layout. A part whose place can vary uses the box of every place it can take, with its own area as the cap: the Cost_Text uses its whole column, and the wrong Lock flash uses the box of the two letter rows, since any Letter_Field can flash.

*Results with the starting values.* `fieldCover` of all Screen red parts together, which no real frame reaches, is at most about 73 % of the limit for every window from 1280 × 720 to 3840 × 2160. The worst place is the right-hand corner, with the band, the Cost_Text column and the letter rows. At 1280 × 720 it is about 65 %, and at 1920 × 1080 about 70 %. The Red_Edge band alone covers about 30 % of the limit at 1280 × 720 and 32 % at 1920 × 1080, and about 47 % and 50 % together with a wrong Lock flash. These figures come from a sampled run of the model during design; Property 38 checks them on the real functions. With the layout of task 13.2 and the taller Cost_Text box of task 18.11 (`COST_TEXT_H` 80), a sampled run gives at most about 71 % of the limit (worst at 1600 × 720; about 59 % with the old box of 50). So on the Screen only Blackout and jump scare frames make counted Red_Flash_Cycles, the same frames that make counted Flash_Cycles. The red rule never makes the guard skip a Blackout. Task 13.10 makes the scale about 12 % bigger, so these percentages are for the scale before it; Property 38 is the check, and task 13.10 stops and asks if it fails.

*Red_Edge_Pulse alone (Requirement 4.14).* `redEdgeColour(t, beats, i)` returns the band's colour and opacity at Screen time `t`, timed from the Beat start times on the Screen clock, with no guard. Each pulse's transitions lie in `[b, b + 300 ms]`, so with Beats 1000 ms apart a span holds at most 1 pulse start, and wrong Locks (at least `LOCK_HOLD_MS` = 2000 ms apart) add at most 1 more. That is 2 at most even if every start counted. With the area test, none counts.

*Phone.* The only red start sources are the Heart_Button pulse and, on a Medium-and-Keeper phone, the Flash. A Beat_Cue while a pulse shows (for `HEART_BUTTON_SHOWN_MS` = 500 ms from the last start or re-arm) re-arms it with no new dip (Requirement 4.9). So pulses start at least 500 ms apart and a span holds at most 2. The Flash comes at most once per `SHAKE_WINDOW_MS`. So a phone has at most 3 counted Red_Flash_Cycles in any span, and the gate never needs to leave out the Heart_Button glow. Bunched Beat_Cues (for example after a network stall) are the only case where the re-arm matters. With cues 1000 ms apart, every cue starts its own pulse.

*Guard.* On both displays the red count only adds the checks above: the Screen's Blackout check of step 2 tests `redStarts` too, and the phone keeps the Heart_Button re-arm. No other effect is skipped, delayed or held for the red rule (Requirements 4.6, 4.8, 4.9).

**Brightness curves.** Every Brightness_Effect has a pure level function of time, Drawn_Intensity, trigger start times and random values (Requirement 4.5). They live in `motion-paths.ts`: `flameLevel`, `glowLevel`, `heartGlowLevel`, `redEdgeLevel`, `crackGlowLevel`, `crackGlowPulse` (task 13.12), `ghostHaloLevel` (task 13.8; a slow glow of the Ghost_Figure, not a Counted_Effect, see item 8), `woodFaceLevel`, `blackoutLevel`, `wrongFlashLevel`, and on the phone `fakeTellLevel`, `clueBlinkLevel`, `heartButtonGlowLevel`. The Glow and the Board_Light are not Counted_Effects. The flash model has no kind for them, so the guard never counts, skips, delays or holds them (Requirement 4.10). A Candle_Flicker changes only `flameLevel` and leaves `glowLevel` unchanged (Requirements 4.3, 4.4).

### scene-layout.ts (pure)

```ts
export type Box = { x: number; y: number; w: number; h: number };   // CSS pixels, from the window's top-left
export type SceneLayout = {
  win: { w: number; h: number };
  scale: number;                 // CSS pixels per Board unit (= per Scene_Unit)
  board: Box; heart: Box; candle: Box; costText: Box;
  cornerTitle: Box; cornerRoom: Box; status: Box; playAgain: Box;
  redEdgeW: number;              // width of the Red_Edge_Pulse band along each window edge, CSS pixels
  text: { corner: number; status: number; playAgain: number };   // font sizes in CSS pixels (task 18.8)
};
export function sceneLayout(w: number, h: number): SceneLayout;
export function lobbyCandlePlace(w: number, h: number): { base: { x: number; y: number }; scale: number; column: number };
// The Planchette box (body plus shadow margin), upright, for a Glass_Window centre (cx, cy) in CSS pixels.
export function planchetteBox(cx: number, cy: number, scale: number): Box;
```

Constants in Board units (layout sizes, not Motion_Values): `HEART_W = 150`, `REACH = 15` (the room kept free round the Board on every side, equal to the Planchette's shadow margin), `PLANCHETTE_W = 132`, `PLANCHETTE_H = 168`, `PLANCHETTE_WINDOW_TOP = 54` (the body's top above the Glass_Window centre), `PLANCHETTE_SHADOW = 15` (the shadow margin), `COST_W = 160`, `CANDLE_W = 150`, `CANDLE_H = 420`, `FLAME_BOX_W = 200`, `FLAME_BOX_H = 130`, `RED_EDGE_UNITS = 16`, `HEART_REST_W = 110`, `HEART_REST_H = 100`, `COST_TEXT_H = 80`, `BOARD_LIGHT_REACH = 900`. The Planchette's reach past the Board edge comes from the Pointer_Range (Requirement 9.10), with 14 units of room for the Board_Shake and the Pointer_Tremble: `PLANCHETTE_ABOVE = 13`, `PLANCHETTE_BELOW = 103`, `PLANCHETTE_SIDE = 55`. In CSS pixels: `MARGIN = 16`, `CORNER_TEXT_H = 22`, `PLAY_AGAIN_H = 52`, `PLAY_AGAIN_W = 220`, `RED_EDGE_MAX_PX = 24`.

Algorithm:

1. Inputs that are not finite or below 1 count as 1 (Requirement 5.11).
2. Top row: `cornerTitle` and `cornerRoom` sit at the top corners, `CORNER_TEXT_H` high. Bottom row: `playAgain` is centred at the bottom. `status` sits in the bottom-left corner, as wide as the space left of `playAgain` minus the margins.
3. The group, from left to right, is: Heart, reach, Board (1000), reach, Cost_Text column, Candle, flame room. The flame box (`FLAME_BOX_W = 200` units, centred on the wick) is 50 units wider than the Candle box (`CANDLE_W = 150`), so `FLAME_ROOM = 25` units are kept right of the Candle box and the group's right end is the flame box's right edge. On the left the flame box may overlap the Cost_Text column. The group is `LEFT_HALF_W + RIGHT_HALF_W = 665 + 850 = 1515` units wide, from the Heart's left edge to the flame box's right edge (`LEFT_HALF_W = BOARD_W / 2 + REACH + HEART_W`, `RIGHT_HALF_W = BOARD_W / 2 + REACH + COST_W + CANDLE_W + FLAME_ROOM`; task 13.10 replaces the one `HALF_GROUP_W` of 850 that the code used for both sides), and `GROUP_H = 600 + 2 × 15 = 630` units high (the Board with its reach above and below).
4. `scale = max(0, min(availW / 1515, availH / 630, …))`, where `availW` and `availH` are the space between the margins and between the two rows, and the `…` are the four Planchette limits, each so that the Board's edge, the Planchette's reach on that side and `RED_EDGE_UNITS` stay inside the window: above `cy / (300 + PLANCHETTE_ABOVE + RED_EDGE_UNITS)`, below `(H − cy) / (300 + PLANCHETTE_BELOW + RED_EDGE_UNITS)`, left `(W / 2) / (500 + PLANCHETTE_SIDE + RED_EDGE_UNITS + 92.5)` and right `(W / 2) / (500 + PLANCHETTE_SIDE + RED_EDGE_UNITS − 92.5)` (92.5 is the shift of the Board's centre in step 5). This is the largest scale at which the group fits in that space, so a 1 % larger scale would put a part past a margin or into a row (Requirement 5.4).
5. The whole group (Heart to flame box) is centred across the window and down in that space, so the Board's centre lies `(RIGHT_HALF_W − LEFT_HALF_W) / 2 = 92.5` units left of the window's centre (task 13.10; before it the Board's centre was the window's centre and the group was as wide on both sides as its wider right side, 850 units). The Board is 1000 × 600 units scaled. The Heart is centred vertically on the Board. The Candle's bottom is level with the Board's bottom. The Cost_Text box is a column left of the Candle, from the Stub's flame height to the full-wax flame height, so the text can follow the flame as the wax burns (Requirement 10.9).

At 1280 × 720 the scale is about 0.82 (a Board of about 824 × 494 CSS pixels). At 1920 × 1080 it is about 1.25 (about 1246 × 748). Both windows are width-limited: at 1280 × 720 the other limits are height 0.908, above 1.022, below 0.916, left 0.965 and right 1.338; at 1920 × 1080 they are 1.398, 1.544, 1.365, 1.447 and 2.006. Before task 13.10 the scales were 0.734 and 1.111.

The reach of 15 units is larger than the Board_Shake's worst case (4 units shift plus a 0.6° turn, which moves a corner by under 6 units). So the shaken Board also stays inside the window and clear of the other boxes (Requirement 5.5).

`redEdgeW = min(RED_EDGE_UNITS × scale, RED_EDGE_MAX_PX)`. The band is checked against the Planchette box (see the constants table). The Board_Shake and the Pointer_Tremble move the box by at most about 13 units (3 of Pointer_Tremble, 4 of Board_Shake shift and about 6 from the Board_Shake turn). The box reaches past the Board's edge by at most `PLANCHETTE_ABOVE` (13), `PLANCHETTE_BELOW` (103) and `PLANCHETTE_SIDE` (55) units, worked out from the Pointer_Range with those 13 units and one unit of room. Step 4 keeps each reach plus `RED_EDGE_UNITS` inside the window on its own side, so the band never meets the Planchette box or the Board. Property 38 checks this for every window from 1280 × 720 to 3840 × 2160. The band's width also sets its red footprint (see "Red flash rule"): at `min(16 units, 24 px)` it covers at most about a third of the red area limit inside any Flash_Field. Where the band is wider than `MARGIN`, the Heart and the Candle are drawn over its inner few pixels.

`lobbyCandlePlace` gives the Lobby_Candle's base point and the width of the right-hand Lobby column. Its scale is `sceneLayout(w, h).scale`, so Scene_Units match on both screens.

**Round_Screen text sizes (task 18.8).** Today the top row is `CORNER_TEXT_H` (22 px) and the bottom row `PLAY_AGAIN_H` (52 px), fixed, and the corner text draws at about 14 px. The rows now grow with the scale (Requirements 5.2, 5.8, 13.6). The scale depends on the rows, so `sceneLayout` works in two passes, with no loop:

1. First pass: the scale formula of today with the rows at their minimum sizes (`CORNER_TEXT_H`, `PLAY_AGAIN_H`). Call the result `k0`.
2. Sizes from `k0`, each in its own constant line in `scene-layout.ts`, in Board units with a floor in CSS pixels:
   - corner font `max(CORNER_FONT_MIN_PX, CORNER_FONT_UNITS × k0)`, with `CORNER_FONT_UNITS = 32` and `CORNER_FONT_MIN_PX = 22`; the top row height is the corner font × `TEXT_LINE_H` (1.3);
   - "Play again" height `max(PLAY_AGAIN_H, PLAY_AGAIN_H_UNITS × k0)` and width `max(PLAY_AGAIN_W, PLAY_AGAIN_W_UNITS × k0)`, with `PLAY_AGAIN_H_UNITS = 80` and `PLAY_AGAIN_W_UNITS = 360`; its font `max(PLAY_AGAIN_FONT_MIN_PX, PLAY_AGAIN_FONT_UNITS × k0)`, with `PLAY_AGAIN_FONT_UNITS = 30` and `PLAY_AGAIN_FONT_MIN_PX = 18`;
   - the status font `min(corner font, max(STATUS_FONT_MIN_PX, STATUS_FONT_UNITS × k0))`, with `STATUS_FONT_UNITS = 18` and `STATUS_FONT_MIN_PX = 12`.
3. Second pass: the same scale formula with these rows. The rows are at least the minimum rows, so the final scale is at most `k0` and every rule of Requirement 5.5 still holds. `text` holds the three font sizes.

The `status` box keeps its place (bottom-left, as wide as the space left of "Play again" minus the margins), and its height is now the "Play again" height, so the text can wrap (Requirement 5.8, task 18.10).

Values (after task 13.10): at 1280 × 720, `k0` = 0.824 (width-limited), so the corner font is 26.4 px (row 34.3 px), "Play again" is 296.6 × 65.9 px with a 24.7 px font, and the status font is 14.8 px in a box of 459.7 × 65.9 px: three lines of 19.3 px (57.8 px in all) fit, which holds both warnings and a status text. At 1920 × 1080, `k0` = 1.246: corner 39.9 px (row 51.8 px), "Play again" 448.6 × 99.7 px with a 37.4 px font. Both windows stay width-limited, so the second pass gives the same scale as the first, and only the Board's top edge depends on the rows (it is at y = 89.1 px at 1280 × 720 and 134.2 px at 1920 × 1080). The corner font (32 units) stays below the letters' 48 units, so Requirement 5.2 holds at every scale.

### motion-paths.ts (pure)

Each function takes cycle positions or times, the Drawn_Intensity and seeds, and returns plain numbers. All sizes come from `motion.ts` through `blend`.

```ts
export type Cycles = {
  flameOuter: number; flameMiddle: number; flameCore: number; sway: number; lean: number;
  glow: number; fog: number; fogLoop: number;         // fogLoop: count of finished Fog loops (picks the Frenzy leg length)
};
export function loopLengths(i: number, fogLoop: number): Record<keyof Omit<Cycles, "fogLoop">, number>;
export function fogOffset(c: Cycles): number;                         // −FOG_DRIFT/2 .. +FOG_DRIFT/2, smooth
export function fogOpacity(i: number): number;
export function dustMotes(t: Ms): readonly { x: number; y: number; alpha: number }[];   // DUST_COUNT motes
export function flameShape(c: Cycles, i: number, leanSide: 1 | -1): { layers: readonly { sx: number; sy: number }[]; sway: number; lean: number; size: number; blur: number };
export function glowLevel(c: Cycles, i: number): number;              // 0..1, Glow loop
export function smokeWisps(t: Ms, lost: boolean): readonly { rise: number; alpha: number; wave: number }[];
export function heartPulse(sinceBeat: Ms, peakScale: number, peakGlowPct: number): { scale: number; glow: number };
export function boardShake(t: Ms, i: number): { dx: number; dy: number; rot: number };
export function letterJitter(t: Ms, i: number, jit: JitterLetter): { dx: number; dy: number; rot: number };
export function pointerTremble(t: Ms, i: number): { dx: number; dy: number };
export function pickJitter(seed: number): readonly JitterLetter[];    // LETTER_JITTER_COUNT letters, each with its loop and phase
export function crackPaths(seed: number): readonly (readonly Vec[])[];   // CRACK_COUNT polylines from the Board edges
export function woodFaceLevel(p: number): number;                      // loop value 0..0.95 from WOOD_FACE_KEYS_PCT
export function blackoutPlan(seed: number, startedAt: Ms, k: number): { at: Ms; len: number; depth: number };   // Blackout k, one dip
export function flickerLevel(f: FlickerState, now: Ms): number;        // 1, or the dip shape
export function ghostRise(sinceWon: Ms): { offset: number; opacity: number };
export function emberLevel(t: Ms): number;
export type JitterLetter = { letter: string; loopMs: number; phase: number };
```

Notes:

- **Dust_Motes.** Mote `k` has life position `wrap01(t / DUST_LIFE_MS + k / DUST_COUNT)`. It rises `DUST_RISE × life` and fades in and out. Each mote is drawn at most 3 units in radius, which the flash model uses as their area bound. `dustMotes` returns x as a share in [0, 1) of the scene width (a hash of `k` and its life number), and the drawer multiplies it by the scene width (`layout.win.w`, the window width in CSS pixels). It returns y as the rise `DUST_RISE × life` in Scene_Units, so y is 0 at the start of a mote's life; `stepFrame` puts that start on the bottom edge of the window (`layout.win.h`) and draws the mote higher by the rise times the layout scale. At any time at least 4 of the 5 motes are mid-life and rise `DUST_RISE × 500 / DUST_LIFE_MS = 5` units in 500 ms. So the Game_Screen is never still (Requirement 7.4).
- **Fog.** One loop is two legs (out and back). The Calm leg is 28 s. The Frenzy leg is `FOG_LEG_FRENZY_MIN_MS + (MAX − MIN) × hash(fogLoop)`, so each loop gets a new length from 7 to 9 s with no random source. The offset is a cosine of the cycle position, so the Fog slows smoothly at its turning points instead of stopping in one frame.
- **Glow loop.** The Calm curve is a step curve over `GLOW_CALM_STEPS` steps with the levels `GLOW_CALM_LEVELS`, mapped onto 72–100 %. The Frenzy curve is `0.5 − 0.5 cos(2πp)`, mapped onto 30–100 %. The result is `blend(calmCurve(p), frenzyCurve(p), i)` with one shared cycle position whose loop length is `blend(3100, 700, i)` (Requirement 10.4).
- **Board_Shake, Letter_Jitter, Pointer_Tremble.** Each is `amplitude(i) × wave(t / loop)`, where `wave` is a fixed sum of two sines scaled so that its absolute value never exceeds 1, and `amplitude(i) = blend(0, FRENZY, i)`. The loop lengths stay at their Frenzy values at every Drawn_Intensity (Requirements 12.1, 12.11).
- **Seeds.** `pickJitter`, `crackPaths` and `blackoutPlan` use the mulberry32 generator of `random.ts`, seeded from the Round's `startedAt`. Equal inputs give equal picks, and the picks stay fixed for the Round (Requirement 12.3).
- **Blackouts.** Blackout `k` comes `BLACKOUT_EVERY_MS ± BLACKOUT_JITTER_MS` after Blackout `k − 1`, and the first comes no sooner than one such gap after the Round starts. Each Blackout is one dip with its own length (80–100 ms) and depth (55–78 %). The drawn depth is `depth × drawnI` of the dip's frame (Requirement 12.7). A Blackout that the Flash_Guard skips is not drawn, and Blackout `k + 1` keeps its planned time. A dip that is running when the Phase leaves Playing ends at its planned end (Requirement 12.10).
- **Candle_Flicker.** `FlickerState = { start: Ms; until: Ms; holdFrom: number | null }`. The level falls from 1 to `FLICKER_LOW_LEVEL` over `FLICKER_FALL_MS`, stays low, then rises back over the last `FLICKER_RISE_MS` before `until`. A restart during the fall or the low part only moves `until`. A restart during the rise holds the level where it is (`holdFrom`) until the new rise, so no new dip starts (Requirement 10.6).
- **Ghost.** For `t < GHOST_RISE_MS`, with `e = smoothstep(t / GHOST_RISE_MS)`: offset `GHOST_RISE × e`, opacity `GHOST_OPACITY × e`. After that: offset `GHOST_RISE + GHOST_FLOAT × sin(2π (t − GHOST_RISE_MS) / GHOST_FLOAT_LOOP_MS)`, opacity `GHOST_OPACITY`. The float starts at its middle point, so there is no jump (Requirements 13.1, 13.7, 13.8).

### screen-frame.ts (pure)

```ts
export type FrameInput = {
  now: Ms; win: { w: number; h: number };
  view: HostView; reports: readonly Report[];
  shell: ShellInfo; phantoms: PhantomView; humans: number;
};
export type FrameOut = {
  state: FrameState;
  scene: SceneFrame;                 // everything the draw-*.ts files draw
  dom: DomFrame;                     // Lobby or Round DOM view, layout boxes
  sounds: readonly ("heart" | "wrong" | "scare")[];
  levels: { ambience: number; heart: number };
};
export function initialFrameState(): FrameState;
export function stepFrame(prev: FrameState, input: FrameInput): FrameOut;
export function scenePartsFor(phase: Phase, scareOn: boolean): ReadonlySet<ScenePart>;
export function holdMark(s: RoundState, now: Ms): { letter: string; fill: number } | null;   // moved from board-draw.ts
export function candleFraction(candle: number): number;                                     // moved from board-draw.ts
export type ScenePart =
  | "room" | "fog" | "dust" | "lobby-candle" | "board" | "letters" | "planchette" | "heart"
  | "candle" | "cost-text" | "cracks" | "wood-face" | "red-edge" | "blackout" | "ghost"
  | "won-text" | "ghost-name" | "lost-text" | "wick-ember" | "lost-smoke" | "scare";
```

`scenePartsFor` is the one table of which parts show in each Phase (Requirements 5.1, 13.3, 14.1, 14.3 to 14.7, 15.1):

| Phase | Parts |
|---|---|
| Lobby | room, fog, dust, lobby-candle |
| Playing | room, fog, dust, board, letters, planchette, heart, candle, cost-text, cracks, wood-face, red-edge, blackout |
| Won | room, fog, dust, board, letters, heart, candle, cracks, wood-face (fading with the Drawn_Intensity), ghost, won-text, ghost-name (no planchette, task 13.6) |
| Lost, scare on | scare only |
| Lost, scare over | room (Lost colour), fog, dust, board (Lost wood, Intensity-0 state), letters (faded), heart (dull), candle (Stub), wick-ember, lost-smoke, ghost-name, lost-text |

The DOM parts follow the same Phase: the Lobby_Screen DOM shows only in Lobby. The Corner_Title and the Corner_Room show in Playing, Won and Lost. The Round_Status_Line shows only in Playing: `stepFrame` sets `round.status` to `""` in Won and Lost (task 18.10, Requirement 5.8). "Play again" shows in Won, and in Lost once the scare is over (spirit-board Requirement 9.10, new wording).

`stepFrame` also holds the per-Round picks (`RoundLook`: `startedAt`, jitter letters, crack paths, Blackout plan). They are made on the first frame of a new `startedAt` and dropped on the first Lobby frame. So no Ghost_Figure, end text, Wick_Ember, Lost Smoke_Wisp or faded letter survives into the Lobby or a later Round (Requirements 15.2, 15.4 to 15.6).

### Drawing modules (draw-*.ts)

Replaces the old canvas drawing (formerly `board-draw.ts`) described in the spirit-board section "screen.ts, draw-*.ts, look.ts, screen-sounds.ts".

Each module takes a `Ctx2D` (the canvas context subset, extended with `globalAlpha`, `createLinearGradient`, `createRadialGradient`, `shadowBlur`, `shadowColor`, `translate`, `rotate`, `scale`, `quadraticCurveTo`, `lineTo`, `measureText` and `drawImage`) and the part of the `SceneFrame` it needs. It reads colours from `THEME`. It reads no clock, no state of its own and no random source.

Draw order (back to front):

1. `draw-room.ts`: room colour, the Frenzy_Tint (item 5 of "Look check fixes (task 13)"), Fog, Dust_Motes (rising over the whole window height, item 7), Board_Light (Round: a radial light centred on the flame that falls to 0 at `BOARD_LIGHT_REACH`; Lobby: round the Lobby_Candle), the Lobby_Candle.
2. `draw-board.ts`, inside the Board_Shake transform: wood panel (a cached grain image, re-made only when the layout changes), Cracks, Wood_Face, hold mark, wrong flash, letters (each with its own Letter_Jitter), YES and NO, moon, divider, blanks, Spelled_Letters. In Won it also draws the Ghost_Name letters in the blanks. In Lost (scare over) it draws the Lost Ghost_Name letters.
3. `draw-planchette.ts`, inside the Board_Shake transform plus the Pointer_Tremble: shadow, wood teardrop body with a dark outline, brass lens ring, glass window with the letter under it, thin engraved arrow (items 4 and 9). It is not drawn in Won or Lost (item 6).
4. `draw-effects.ts`: the Red_Edge_Pulse, a soft vignette inside the band of width `redEdgeW` along the window edges (item 12), outside the Board_Shake.
5. `draw-heart.ts` and `draw-candle.ts`, outside the Board_Shake: Heart over its glow; Candle with its Glow, flame, Smoke_Wisps, Stub and Wick_Ember; Cost_Text.
6. `draw-ends.ts`: Ghost_Figure and Won text (Won), "The candle died" (Lost).
7. `draw-effects.ts`: the Blackout over everything.

This order keeps the Planchette below the Red_Edge_Pulse, the Ghost_Figure and the Blackout (Requirement 9.4). Drawing the Heart and the Candle above the Red_Edge_Pulse means the band only covers room pixels, which keeps its footprint in the flash model at the Dust_Mote area. The Dust_Motes now span the whole window height, but each mote is small and its brightness does not change over time, so the flash model still sees no Counted_Effect there.

**Bigger Cost_Text (task 18.11).** Today `drawCostText` draws at `COST_FONT_UNITS = 32` (about 23 px at 1280 × 720) with no glow. It becomes:

- `draw-candle.ts`: `COST_FONT_UNITS = 60` (44 px at 1280 × 720, 67 px at 1920 × 1080) and `COST_GLOW_UNITS = 10`. The glow is `shadowColor = THEME.colours.danger` with `shadowBlur = COST_GLOW_UNITS × k`, set once per call, with no function of time, so it shows and goes only with the text (no new flash, no new Red_Checked_Effect, Requirement 8.13 unchanged). The text is right-aligned at `box.x + box.w − COST_GLOW_UNITS × k`, and the fit test uses `box.w − 2 × COST_GLOW_UNITS × k`, so the text and its glow stay inside the box and clear of the Candle box. "−10 s" is about 2.2 em, 132 units at 60 units, which fits the 140 units left; a longer text shrinks as today, down to `COST_FONT_MIN_UNITS`.
- `scene-layout.ts`: `COST_TEXT_H` 50 → 80, so the 60-unit font plus 10 units of glow above and below fits the column's text height. `COST_W` stays 160, so the group width and the Board size do not change. The column grows by 15 units at its top and its bottom, and stays inside the Candle box's height, left of the Candle and clear of the Board.
- The red footprint of `cost-text` reads `COST_W × COST_TEXT_H`, so it grows with the box (see "Red flash rule"). Property 38 must still pass.

Letters are drawn at the centre of their `board.ts` field, times the scale, from the Board's top-left corner (Requirement 5.7). The text font is set from the Theme stack each frame and measured with `measureText` each frame, so a font that finishes loading is used and measured in the next frame (Requirement 1.6).

Performance (Requirement 22.6): the wood grain and each letter's glow are drawn once into offscreen canvases per layout and per font load, and then copied with `drawImage`. The flame's soft edge uses radial gradients rather than `ctx.filter` blur.

#### Look check fixes (task 13)

Fixes 1 to 7 come from the user's first Look_Check against the reference pictures. Fixes 8 to 12 (tasks 13.8 to 13.12) come from a second look at the running Game_Screen. They change only drawing, `scene-layout.ts` sizes and `THEME` colours. `rules.ts` and the fields of `board.ts` do not change. Where an item changes the draw order text above, that text is already adjusted.

1. **Dpr bug in `draw-effects.ts`.** On a Retina screen (`devicePixelRatio` 2) the Red_Edge_Pulse and the Blackout covered only the top-left quarter of the window, because `drawRedEdge` and `drawBlackout` called `setTransform(1, 0, 0, 1, 0, 0)`, which drops the dpr scale. Both functions get a `dpr` argument and call `setTransform(dpr, 0, 0, dpr, 0, 0)`, then fill the window in CSS pixels (`w × h`, not canvas pixels). `drawScare` is checked the same way: any `setTransform` that resets to the identity is replaced by the dpr transform, and its image is placed in CSS pixels. `screen.ts` passes the same `dpr` it used to size the canvas. One new test in `draw-effects.test.ts` uses a recording `Ctx2D` with `dpr` 2 and checks that the last `setTransform` before each fill is `(2, 0, 0, 2, 0, 0)` and that the filled rectangle is `w × h` in CSS pixels.
2. **Board: size, position and wood.** `sceneLayout(w, h)` makes the Board bigger and puts it at the centre of the window (centre of the Board = centre of the window, apart from the Corner_Title and Round_Status_Line strips; item 10 later centres the whole group of Heart, Board and Candle instead), so the bottom third is no longer empty. The Board is also kept inside the Planchette's 15-unit margin of the window. The cached wood image (`draw-board.ts`) is warm candle-lit wood: a soft lighter area on the side nearest the Candle (a radial gradient, centre at the Candle's side), darker edges (a vignette gradient) and visible grain lines. The letters are gold (`THEME` Board gold) with a soft glow made from the cached per-letter glow canvas, not flat cream. Gold and glow are fixed per layout and per font load, so they never change over time.
3. **Candle (`draw-candle.ts`, `draw-room.ts`).** The candle body is rounder (rounded top, a slight bulge), with wax drips at the top edge, a brass dish holder under it and a bigger flame. The Glow is a warm radial gradient that lights the room and the Board's right side (the Board_Light centre stays on the flame, and its reach covers the right side of the Board). The Glow is still drawn with `glowLevel`, which is not a Counted_Effect, and the flame still uses `flameLevel`. The sizes live in `motion.ts` or `THEME`, not in the draw code.
4. **Planchette (`draw-planchette.ts`).** A teardrop, bigger than before, with a brass rim (item 9 gives it its final look: a wood gradient, a dark outline and a brass lens ring). A clear glass window sits at its round end and shows the letter under it: the window is an empty (nearly transparent, with a thin highlight) shape, drawn after the Board letters so the letter stays visible through it. The shadow is drawn first and stays inside the 15-unit margin, so the shadow's blur plus its offset is at most 15 Scene_Units (Requirement 9.4 keeps the Planchette below the Red_Edge_Pulse). The Pointer_Tremble and the Board_Shake transforms are unchanged.
5. **Frenzy tint and Crack glow.** In Frenzy the room gets a dark red tint (Frenzy_Tint, `draw-room.ts`, drawn over the room colour and under the Board). Its alpha is `blend(0, FRENZY_TINT_MAX, drawnI)`, using the Drawn_Intensity, so it follows `intensity.ts` and moves only at the speed of the Intensity ease (`INTENSITY_EASE_MS`). The Cracks glow orange-red (an `THEME` colour, drawn with `crackGlowLevel`) rather than thin dark lines; a dark line stays under the glow for shape. **Flash rules:** the red room tint and the orange-red Crack glow must stay inside the flash rules. The Frenzy_Tint never pulses: it has no function of time, only of the Drawn_Intensity, so it never makes a Flash_Cycle. The Crack glow keeps its existing Beat-driven `crackGlowLevel`, with the existing `THEME` colours and the existing Flash_Guard limits (two opposing luminance changes of 0.1 or more, darker state below 0.80, 25 % of a Flash_Field), and the tint colour is chosen so that its Relative_Luminance step stays under 0.1 between Drawn_Intensity 0 and 1. A test in `flash-guard.test.ts` adds the tint and the glow colours to the existing checks. No new Counted_Effect kind is added.
6. **Won and Lost hide the Planchette.** In Won and in Lost, `draw-planchette.ts` is not called (the frame's `SceneFrame.planchette` is `null` in those phases), because it covered a letter of the Ghost_Name. In Won the Ghost_Name letters in the blanks stay visible. The Planchette comes back only in a later Round's Playing phase.
7. **Dust_Motes over the whole window height.** `dustMotePositions` (`motion-paths.ts`) now spreads the motes over the full window height, not a strip at the bottom. Each mote rises from the bottom edge and wraps to the bottom after it leaves the top edge, with a start phase spread over the whole cycle so the first frame already fills the window. Speed, size, count and brightness stay as they are. Because the motes keep a constant brightness, they are still not Counted_Effects.
8. **Lost and Won end looks (task 13.8).** Files: `theme.ts`, `motion.ts`, `draw-board.ts`, `draw-candle.ts`, `draw-ends.ts`, `screen-frame.ts`, `motion-paths.ts`.
   - *Lost colours.* `woodLost` `#140c08` → `#0d0b12` (colder and a little darker: L about 0.0037 against 0.0043). `roomLost` stays `#030204` (L about 0.0007), so it is still the darkest room colour, Requirement 14.3 holds and the Theme check "`roomLost` and `woodLost` darker than `room` and `wood`" (task 24.2) holds. `lostLetter` `#382e28` → `#201e28`: its contrast with `woodLost` is about 1.19:1 (about 1.23:1 against `woodLost` under `lostShade`), inside the 1:1 to 1.5:1 of Requirement 14.4. The draw code adds no alpha of its own. New `lostShade` (`#04050a99`, a dark cold colour): in Lost `draw-board.ts` fills it over the wood panel, after the wood and before the letters, so the Board looks colder and darker. No Board_Light is drawn in Lost, because the Candle is out (Requirement 10.7); if the code draws one in Lost, it is switched off. The keys that the existing tests read stay (`roomLost` for the room, `woodLost` for the board, `lostLetter` for the letters: `screen-frame.test.ts` and `screen.test.ts`).
   - *"The candle died".* It gets a dark shadow: `shadowColor = lostTextShadow` (`#000000cc`), `shadowBlur = LOST_TEXT_SHADOW_BLUR × k`, offset `LOST_TEXT_SHADOW_DY × k`, set once per call, with no function of time.
   - *Smoke_Wisps and Wick_Ember (`draw-candle.ts`).* The Stub's Smoke_Wisps (Requirements 10.8, 14.7) are blurred (`shadowBlur = LOST_SMOKE_BLUR × k`, growing with the wisp's progress) and curl sideways by `LOST_SMOKE_CURL × sin(2π × LOST_SMOKE_CURL_TURNS × p) × p` Board units, with `p` the wisp's progress from 0 to 1 that the `SceneFrame` already carries (or a `time` field of the frame if it carries none). The draw code reads no clock. The Wick_Ember glow breathes on the existing `EMBER_LOOP_MS` loop: its radius goes from its resting size up to `EMBER_GLOW_R_MAX` times that, and its opacity from `EMBER_GLOW_MIN` of the peak to the peak, both from the `emberLevel` it already gets. The glow stays inside the 30 × 30 unit box of its red footprint, so the red model does not change.
   - *Won: the Ghost_Figure (`draw-ends.ts`).* The eyes and the mouth are filled with `ghostEye` (`#0a0812e6`) and a soft edge (`GHOST_EYE_SOFT`), drawn as tall ovals (`GHOST_EYE_STRETCH`; the mouth `GHOST_MOUTH_SHARE` of an eye wide, as in look A), not cut out with the even-odd rule, so they are dark and not see-through (Requirement 13.2). The sheet gets a soft edge (`GHOST_BLUR`, a stroke with a shadow blur, since Ctx2D has no blur filter), a cold glow (`ghostGlow`, `#a8c0ff`, blur `GHOST_GLOW_BLUR`) and a big cold halo (`ghostHalo`, `#8fa8ff`): a radial gradient behind the sheet that reaches `GHOST_HALO_REACH` units past the sheet's box at the opacity `GHOST_HALO_PEAK × ghostHaloLevel(t)`. The halo is filled in a box that ends `GHOST_HALO_NAME_GAP` letter sizes above the Ghost_Name row (Ctx2D has no clip), with its centre moved up where needed so the gradient reaches 0 at that edge (no hard edge), so it covers neither that row nor the Won text nor the "Play again" box (Requirement 13.4, Property 25). The sheet's opacity cap `GHOST_OPACITY` (60 %, Requirement 13.2) does not change. The Won text gets a cold glow: `shadowColor = wonTextGlow` (`#b8c8ff`), `shadowBlur = WON_TEXT_GLOW_BLUR × k`.
   - *The halo pulse.* `ghostHaloLevel(sinceWon)` is a pure function in `motion-paths.ts`: `GHOST_HALO_MIN_SHARE + (1 − GHOST_HALO_MIN_SHARE) × (0.5 + 0.5 × sin(2π × sinceWon / GHOST_HALO_LOOP_MS))`, times the fade-in share of the rise (`ghostRise(sinceWon).opacity / GHOST_OPACITY`), so the halo grows with the sheet. `screen-frame.ts` puts the value in the `SceneFrame`. The pulse is part of the Ghost_Figure drawing, like its float. It adds no Counted_Effect kind and no part to the Flash_Guard: its loop is 4 s, and over any 1000 ms span its opacity moves by at most about 0.11 and its Relative_Luminance by under `FLASH_MIN_CHANGE` over every under-colour, so it makes no Flash_Cycle (one example test in `flash-guard.test.ts`).
   - *Planchette in Won and Lost.* It is hidden in both (item 6), so Requirements 9.8 and 14.7 now say "no Planchette", not "dimmed".
9. **Planchette redraw, look only (task 13.9).** Files: `draw-planchette.ts`, `theme.ts`, `motion.ts`. The body is a linear gradient from `planchetteWoodLight` (`#c2924f`) at the top left to `planchetteWoodDark` (`#6b4521`) at the point, with an outline `planchetteOutline` (`#2a1708`) of `PLANCHETTE_OUTLINE_W`, which replaces the brass rim line. The Glass_Window sits in a brass lens ring `planchetteRing` (`#ffd98a`) of `PLANCHETTE_RING_W`, drawn outside the window radius, so the ring's inner edge stays at radius 48 and Requirement 9.3 holds. The arrow is thin and dark (`planchetteArrow`, `#1e1009`, `PLANCHETTE_ENGRAVE_W`). The drop shadow uses `planchetteShadow` (`#000000`). Nothing else changes: the size 132 × 168, the window radius 48 and its centre 54 below the body's top, `POINTER_RANGE` and the Pointer clamp in `rules.ts` (Requirement 9.10), the Requirement 9.2 rule that the window centre is the Pointer, and the shadow rule that its offset plus its blur stay at most `PLANCHETTE_SHADOW` (15). No new test.
10. **Bigger Board at 16:9 (task 13.10).** `scene-layout.ts` replaces the one `HALF_GROUP_W` (850, used for both sides of the Board's centre) with `LEFT_HALF_W` (665) and `RIGHT_HALF_W` (850), and centres the whole group of Heart, Board and Candle in the window, not the Board's centre. The algorithm, the new limits and the numbers are in "scene-layout.ts (pure)", steps 3 to 5. The Board stays 1000 : 600 and the layout does not read the Phase (Requirements 5.10, 5.11). The Cost_Text stays left of the Candle and `COST_W` stays 160. Properties 11 and 38 still have to pass.
11. **Jump scare from one image (task 13.11).** Files: `draw-ends.ts` (`drawScare`), `screen.ts`, `constants.ts`, `theme.ts`, `motion.ts`.
   - *The file.* The Scare_Image is `clients/public/scare/scare-face.jpg`: JPEG, 1376 × 768 (16:9), 205 KB, a dark engraved-style screaming face in dull gold and grey-green lines on near-black, made with an AI image tool (the README says "Jump scare image made with an AI image tool"). Measured Relative_Luminance: mean 0.013, and 3.0 % of the pixels above 0.1. It is served like the fonts: Vite's root is `clients/`, so `clients/public/` is served at `/`. The path lives in `constants.ts` as `SCARE_IMAGE_PATH = "/scare/scare-face.jpg"` (it is not a colour, so not in `theme.ts`, and not a Motion_Value, so not in `motion.ts`); it is relative, so Requirements 1.8 and 23.8 (no absolute web address, no encoded image data, no reference-image link) still hold. The only image file the repository may hold is this one (Requirement 23.8).
   - *Load.* When the Game_Screen starts, `screen.ts` makes one `Image`, sets `src = SCARE_IMAGE_PATH` and calls `decode()`; on success it keeps the image, on failure it keeps `null` and the fallback is used. No other network fetch is made; the file is same-origin.
   - *Draw.* `drawScare(ctx, width, height, dpr, sinceMs, image)` gets the image (or `null`) and the time since the scare started as arguments and reads no clock or state. It fills the page with `scareBg`, then draws the image fitted (contain, 16:9 kept, black bars where the window is not 16:9) and centred, scaled by the lurch: `SCARE_SCALE_START` (0.85) to `SCARE_SCALE_PEAK` (1.08) in `SCARE_RISE_MS` (150 ms, ease-out), then a slow creep to `SCARE_SCALE_END` (1.15) by the end, with a `SCARE_SHAKE_PX` (2.5 px) shake on a smooth loop of `SCARE_SHAKE_LOOP_MS`. Over the image it draws a radial vignette squashed to the image's box: clear inside `SCARE_VIGNETTE_INNER` of the half-size, opaque `scareBg` at the box edge, so the image's frame edge never shows. `screen.ts` calls it in every frame while the scare shows (`JUMP_SCARE_MS` 2000), with `sinceMs = now − scareFrom`.
   - *Fallback.* With `null`, `drawScare` draws a simple dark code face with the same lurch and vignette: a long head (`SCARE_HEAD_RATIO` 1.5) in `scareFace` with a radial fade into `scareBg`, `scareHighlight` on the brow and nose, two dark `scareDark` sockets with an off-centre `scareEye` pinprick (`SCARE_PIN_R`) and a long dark mouth. `scareBg` and `scareFace` stay, so the `screen.test.ts` checks (a `scareBg` cover and a `scareFace` fill) still pass in a test with no image. The `ScareCtx` type adds `drawImage` and the gradient and path methods used.
   - *Flash.* The scare is still counted once, in the frame that starts it (kind `"scare"`, the whole display, a Flash_Cycle and a Red_Flash_Cycle, never skipped, Requirement 4.6). The later frames add no start. Brightness of the image is a Look_Check point (Requirement 23.10), because no image decoder is added (Requirement 23.5). Two example tests: the one in `flash-guard.test.ts` that checks the starts, and one in `draw-ends.test.ts` for the two draw paths.
12. **Frenzy you can see (task 13.12).** Files: `draw-board.ts` (Cracks), `draw-effects.ts` (Red_Edge_Pulse), `draw-room.ts` (Fog), `motion-paths.ts`, `theme.ts`, `motion.ts`.
   - *Cracks.* Each Crack is the dark line (shape), then a wide soft blurred glow (`shadowBlur = CRACK_GLOW_BLUR × k`), then the existing thin bright line on top. The glow colour `crackGlow` becomes an amber (`#e4501a` → `#ffa733`, red share about 0.70). The old colour was a Saturated_Red alone (about 0.90) and only its 0.2 opacity kept the mix under 0.8 (at 0.3 it would cross, see the decisions table). The amber stays below 0.8 at any opacity, and the cap `CRACK_GLOW_FRENZY` (0.2) stays, so the Relative_Luminance change over the wood is about 0.03. `crackGlowPulse(t)` (new, `motion-paths.ts`) is a slow loop `CRACK_GLOW_PULSE_MIN_SHARE + (1 − CRACK_GLOW_PULSE_MIN_SHARE) × (0.5 + 0.5 × sin(2π t / CRACK_GLOW_PULSE_LOOP_MS))` with a loop of `CRACK_GLOW_PULSE_LOOP_MS` (1600 ms, at least 500 ms). `screen-frame.ts` multiplies the existing `crackGlowLevel` by it, so the glow only gets lower than today's Beat-driven level and never passes the cap. This also fixes the mismatch of the old Theme table, which named `danger` for the Crack glow while the code uses `crackGlow`. The Cracks use `crackGlow` everywhere.
   - *Red_Edge_Pulse as a vignette.* Still one effect, still timed by the Beat at 1 Hz (`redEdgeLevel`, `redEdgeColour`), still `redEdge`, still at most `RED_EDGE_PEAK_FRENZY` (0.6) at the window edge. `drawRedEdge` stops filling four flat rectangles. Each side band gets a linear gradient from `redEdge` at the window edge to 0 at the band's inner edge, and each of the four corner squares gets a radial gradient centred on the square's inner corner, so the vignette rounds at the corners and the centre of the window stays clear. Everything lies inside the same four band boxes with at most the same area, so `screenRedParts("red-edge")`, `fieldCover`, Requirement 8.13 and Properties 38 and 40 do not change. A vignette that reaches inside the band would change the red footprint and would need a new Property 38 box; this task does not do that.
   - *Fog as two patches.* `FOG_BANDS` 1 → 2. `drawFog` draws two soft elliptic patches, smaller than the old single band, at different heights. The first drifts by `fogOffset`, the second by `−fogOffset` (the same cycle, so `Cycles` and Property 17 (the room is never still) do not change). Each patch has the opacity `fogOpacity(i) × FOG_PATCH_OPACITY_SHARE` (0.5), so where they overlap the combined opacity `1 − (1 − 0.5 × a)²` is at most `a` (0.1164 against 0.12 at Frenzy). The readability check of Requirement 7.5 (task 24.2) and the under-colours of Properties 39 and 41, which use `FOG_OPACITY_FRENZY`, therefore still hold.
   - *Unchanged.* The Letter_Jitter (17 of 26, Requirement 12.3), the Board_Shake (Requirement 12.1, linear, `BOARD_SHAKE_FRENZY`) and the Frenzy_Tint, which never pulses. One example test in `flash-guard.test.ts` checks the vignette.

### Pointer_Range (fix after the Look_Check)

In a Round with no tilt, the Drift moved the Pointer to the Board edge (the Rules clamped it to 0..`BOARD_W` and 0..`BOARD_H`), and the Planchette hung fully off the Board, under the Candle and the Heart. Every field lies inside x 40..960, y 70..560, so the edge strip has no use.

- `board.ts`: `export const POINTER_RANGE: Rect`, computed from `FIELDS` as the smallest rectangle that holds every field (today x 40 to 960, y 70 to 560). The fields do not change. `POINTER_START` (500, 300) lies inside it.
- `rules.ts`: the Pointer step clamps x to `POINTER_RANGE.x0..x1` and y to `POINTER_RANGE.y0..y1` in place of 0..`BOARD_W` and 0..`BOARD_H`. Nothing else in `rules.ts` changes. Every field is still reachable, because each field lies inside the range with its edges included.
- `scene-layout.ts`: `PLANCHETTE_ABOVE`, `PLANCHETTE_BELOW` and `PLANCHETTE_SIDE` are the reach of the Planchette box (with shadow, shake, tremble and 1 unit spare, as today) past the Board edge when the Glass_Window centre sits on the Pointer_Range edge: `max(0, reach from the window centre − distance from the range edge to the Board edge)`. The room kept free round the Board shrinks, so `sceneLayout` may give the Board a bigger scale. The comments state the computed values.
- Tests: the Rules property for spirit-board Requirement 4.4 checks the Pointer_Range in place of the Board bounds; the `flash-guard.test.ts` pointer arbitrary draws from the Pointer_Range; `scene-layout.test.ts` scale values follow; one new example checks that the Board grown by the three Planchette reaches per side lies inside the window less the Red_Edge band at 1280 × 720 and 1920 × 1080. The `rules.ts` hash check (task 24.5) uses the content after task 14.14.

### screen-fx.ts (pure)

Replaces the old "screen-fx.ts (pure)" section.

`costTextOf`, `endText`, `WON_TEXT_PREFIX`, `LOST_TEXT`, `smoothToward`, `showSeatChoice` and `playAgainShown` stay as they are. `Fx` loses `flickerUntil`: `fxFrame` now returns `flicker: boolean`, true when this frame's reports trigger a Candle_Flicker. `stepFrame` starts or restarts the `FlickerState` in the same frame, with no delay (Requirements 4.6, 10.6). It also returns `beat: number | null`, the latest Beat newly reached in this frame, in place of `heartPulse`. `stepFrame` uses `beat` to start the Heart_Pulse (scale and glow, never left out), the Red_Edge_Pulse and Crack glow of that Beat, and the "heart" sound. Beats are counted only while Playing. In the first Won or Lost frame a running Heart_Pulse stops at scale 1 (Requirements 11.2, 11.5, 11.6).

### Lobby_Screen: lobby-view.ts and seat-rows.ts

Replaces the lobby part of the spirit-board section "screen.ts, draw-*.ts, look.ts, screen-sounds.ts".

```ts
export type SeatRow = {
  slot: number;
  player: { name: string; status: "connected" | "dropped" | "unknown"; phantom: boolean } | null;
};
export type PhantomView = { live: ReadonlySet<PlayerId>; gone: ReadonlySet<PlayerId> };
export function seatRows(players: readonly PlayerEntry[], phantoms: PhantomView): SeatRow[];
```

`seatRows` leaves out every Player in `phantoms.gone` (kicked by this Round_Host, Requirement 15.8). It gives one row for each Slot 1 to 4, and one row for each Player in Slots 5 to 8, all in Slot order. `phantom` is true exactly for Players in `phantoms.live` (Requirement 6.16).

`lobby-view.ts` builds the Lobby DOM once and updates it from `DomFrame.lobby`, only when the data changed:

- A CSS grid with three columns. Left: the title (h1, caps font, gold, glow), the task text (italic cream), the QR_Card, the join URL (muted, `overflow-wrap: anywhere`, Requirement 6.4), the warnings and the status line with its "Try again" button. Middle: the Seat_Rows, the Reserved_Row, the Seat_Mode Option_Row, Start, the "server full" message and the Phantom join failure message. Right: an empty column of width `lobbyCandlePlace(...).column`, where the scene canvas draws the Lobby_Candle.
- The QR_Card is a `div` turned with `transform: rotate(var(--m-qr-turn))`. It holds "Scan to join", a `canvas` filled with `shell.drawQr(canvas, url)`, the label "Room code" and the code. With no Room_Code it keeps the texts and shows no canvas and no code (Requirement 6.13). Because the canvas is inside the card, the QR code turns with the card only (Requirement 6.3).
- Each Seat_Row is `li.seat-row` with a CSS-drawn Seat_Candle (`.seat-candle` with the class `lit`, `dim` or `out`), the Slot number, the name (`overflow-wrap: anywhere`, Requirement 6.15) or "Empty seat", the Phantom_Mark, and "reconnecting" or "away".
- The Option_Row is a `div role="group"` of `button`s with `aria-pressed`. Every button is in the Tab order, and Enter and Space press it, which is the native button behaviour (Requirement 6.8). The radios of today are removed. When the Option_Row must hide (spirit-board Requirement 2.10), it gets `visibility: hidden`. This keeps its space, takes it out of the Tab order and hides it from assistive technology (Requirements 6.17, 15.3).
- The Reserved_Row is an empty `div` with the height of one Option_Row (`--option-row-h`) (Requirement 6.12).

**Lobby style in SCREEN_CSS.** `lobby-view.ts` only sets classes and a few inline values (the grid, the QR_Card turn, the right column width, the Option_Row and Reserved_Row heights). The rest of the look is in `SCREEN_CSS`, with `var(--…)` for every colour, font, time and angle, like the rest of it:

- `.lobby` is the three-column grid (`1fr 1fr auto`, set inline) with a gap, the full window height and `box-sizing: border-box`. The right column gets its width from `lobbyCandlePlace(w, h).column` through the inline `right.style.width`, so the CSS gives `.lobby-right` no width of its own. The three columns are centred top to bottom (`align-items: center`, see "Lobby polish" below) and each column is a flex column with a gap, so every part of Requirement 6.1 fits inside 1280 × 720 with 8 Seat_Rows (Requirement 6.11).
- `.title` has the gold caps font and a soft glow (`text-shadow` from `--c-gold`). `.task` is cream italics. `.join-url` is muted (`--c-muted`) and small. `.warning` and `.server-full`, `.join-failed` are small (`0.85rem`) and muted (`--c-muted`), never red (task 18.12, Requirement 6.18).
- `.qr-card` is a light card: `--c-paper` background, `--c-paper-ink` text, padding, a radius and a shadow, `width: fit-content`, turned with `transform: rotate(var(--m-qr-turn))` (the inline style stays). `.qr-scan` is in the caps font, `.qr-code` is large capitals in the body font, `.qr-label` is small. `.qr-canvas` is a block with the size that the Screen_Shell gives it.
- `.seat-rows` has `list-style: none`, no margin and no padding. Each `.seat-row` is a flex row with `align-items: center`, a gap between Seat_Candle, Slot number, name and marks, and a thin bottom border in `--c-brass`. `.seat-slot` is gold. `.seat-name` is cream and may wrap (`min-width: 0`); `.seat-name.empty` is grey italics (`--c-grey-italic`). `.phantom-mark` is smaller and muted. `.seat-status` is small and muted.
- `.seat-candle` is a small wax stick drawn with CSS only (a box with a rounded top and a `::before` flame): `lit` has a warm flame (`--c-flame-middle`, `--c-glow`) and a glow; `dim` has the same shape with `opacity: var(--m-disabled)` and no glow; `out` has no flame and a grey wick. The Seat_Candle never overlaps the Slot number or the name (Requirement 6.15).
- `.option-row` is a flex row of `button.option` with a gap. `button.option[aria-pressed="true"]` has a brighter border (`--c-gold-bright`) and a warmer fill (`--c-wood`) than the others (Requirement 6.7).
- `.start` has a soft gold glow and letter-spaced caps font; `.start:disabled` has no glow (Requirement 6.9).
- **Lobby polish (task 18.7).** The Lobby must not look empty in a big window. The columns are centred top to bottom with a wider gap and side padding. `.lobby-middle` is a panel like the Board: `--c-wood` fill, a thin `--c-brass` border, a radius, an outer and inner shadow in `--c-wood-edge`, inner padding, centred in its column with a maximum width. The Seat_Rows are larger (bigger text, more padding), the Seat_Candle is centred on its row, and the last Seat_Row has no bottom border. Start is centred in the panel with a minimum width. `.title` grows with the window (`clamp`) and stays on one line (`white-space: nowrap`). Every part still fits inside 1280 × 720 (Requirement 6.11).
- `:root` sets `--option-row-h` (one Option_Row height, the same for the Reserved_Row and the Option_Row, Requirement 6.12). It is a size, not a Theme value, so it is set in `SCREEN_CSS` and not in `themeVars()`.

### Round_Screen DOM: round-view.ts

`round-view.ts` holds the Corner_Title, the Corner_Room, the Round_Status_Line and "Play again". Each is an absolutely placed element whose box comes from `SceneLayout`, set in the frame only when the layout changes. Its `textContent` holds the full text (the warnings and the status text joined with " · "), so assistive technology reads all of it (Requirement 5.8).

- **Bigger corners and "Play again" (task 18.9).** When the layout changes, `place` also sets `style.fontSize` from `layout.text`: `corner` px on the Corner_Title and the Corner_Room (with `line-height` equal to the box height and `white-space: nowrap`), `playAgain` px on "Play again". `SCREEN_CSS` gets a `.play-again` rule in the look of Requirement 13.6: `--c-control-fill` fill, a thin `--c-gold` border, `--c-gold` text in `--f-caps`, letter-spaced capitals, centred text; the size comes from the box and the inline font size only.
- **Round_Status_Line in full (task 18.10).** The line wraps: `white-space: normal`, `overflow-wrap: anywhere`, `overflow: hidden`, no `text-overflow`, the text at the bottom of its box (a flex column with `justify-content: flex-end`). Its font size is `layout.text.status`. After the text or the layout changes, while `scrollHeight > clientHeight` and the font size is above `STATUS_FONT_MIN_PX`, the font size steps down by 1 px (at most `STATUS_FIT_STEPS = 8` steps, a constant on its own line), so a long text still shows in full. A fake `Document` has no `scrollHeight`, so tests see no step.

"Play again" hides itself inside its click handler and sets `armed = false`. It ignores presses until the frame shows it again for a later Round's end (Requirement 15.7).

### screen.ts

Replaces the rest of the spirit-board section "screen.ts, draw-*.ts, look.ts, screen-sounds.ts" (everything not covered by "Drawing modules (draw-*.ts)", "Lobby_Screen: lobby-view.ts and seat-rows.ts" and "look.ts").

```ts
export type ScreenParts = {
  doc: Document; win: Window; app: HTMLElement;
  link: HostLink;
  shell: Pick<ScreenShell, "info" | "onInfo" | "drawQr" | "retry">;
  wsUrl: string;
  audio: AudioOut;
};
export function installScreenLook(doc: Document): void;   // CSS variables, page CSS, font load
export function mountSpiritBoardScreen(parts: ScreenParts): { dispose(): void };
```

- `installScreenLook` sets every CSS custom property from `themeVars()` on `doc.documentElement`, adds the one `<style>` element with `SCREEN_CSS`, and starts `loadThemeFonts`. The Page_Entry calls it before `startScreenShell`.
- The scene canvas is `position: fixed; inset: 0` under the DOM. It is resized to `innerWidth × devicePixelRatio` in the frame when the size changed.
- The Start handler runs `audio.unlock()` first, as today. Then, while no Ambience exists and the unlock did not throw, it calls `audio.loop(AMBIENCE)` inside a `try` with level 0. The frame then ramps the level up (Requirements 19.1, 19.6, 19.7). The Ambience object lives for the page, so a later press never makes a second one (Requirement 19.2).
- The Screen_Link and `onInfo` handlers only set a "dirty" flag (Requirement 22.2).

### Screen sound

The Ambience is a `LoopSpec` in `screen-sounds.ts`. It has two low detuned sine drones (55 Hz and 82.4 Hz) with a slow gain wobble, and a quiet noise layer through a low-pass filter. It uses no audio file and no music.

Each frame sets `ambience.setLevel(levels.ambience, SOUND_RAMP_MS)` when the level changed by at least 0.005:

- `levels.ambience = blend(AMBIENCE_LEVEL_CALM, AMBIENCE_LEVEL_FRENZY, drawnI)` in every Phase.
- It is 0 while the scare shows (Requirement 19.9).
- After the scare it is the Calm level, because the Drawn_Intensity is 0 by then.

The heart sound plays as `audio.play(HEART_SOUND, blend(HEART_SOUND_LEVEL_CALM, HEART_SOUND_LEVEL_FRENZY, drawnI))` in the frame that starts the Heart_Pulse (Requirement 19.4). The "wrong" and scare sounds are unchanged (Requirement 19.5).

### kit/outputs additions

```ts
// sounds.ts
export type Wave = "sine" | "triangle" | "sawtooth" | "square" | "noise";
export type SoundSpec = { wave: Wave; hz: number; peak: number; attackMs: number; releaseMs: number;
                          endHz?: number; filterHz?: number };   // endHz: pitch glide; filterHz: band-pass for noise
export type LoopLayer = { wave: Wave; hz: number; gain: number; wobbleHz?: number; wobble?: number; filterHz?: number };
export type LoopSpec = { layers: readonly LoopLayer[] };
// audio.ts
export type SoundLoop = { setLevel(level: number, rampMs: number): void; stop(rampMs: number): void };
export type AudioOut = { /* as today */ play(spec: SoundSpec, level?: number): void; loop(spec: LoopSpec): SoundLoop };
```

- `play(spec, level)` multiplies `peak` by `clamp(level, 0, 1)`.
- `loop` builds the layers into one gain node at level 0. `setLevel` uses `setTargetAtTime(level, now, rampMs / 3000)`, which reaches about 95 % of the new level within `rampMs` with no click. `stop` ramps to 0, then stops and disconnects the nodes.
- Noise uses one 1-second white-noise buffer per context, filled by a small fixed generator so tests are repeatable.
- `controllerTap(withSound, sound = TAP_SOUND)`, `TapInputDeps.sound?` and `signal(sound = SIGNAL_SOUND)` let the game choose its sounds while the kit plays them (Requirements 20.1, 20.2). The kit demo passes nothing and sounds as before.

### phantom-names.ts (pure)

Replaces the old "phantom-names.ts (pure)" section.

```ts
export const PHANTOM_NAME_LIST: readonly string[];   // the 16 names of "Values chosen in design"
export function phantomNamer(list: readonly { name: string }[], count: number, randoms: readonly number[]): string[];
```

For Phantom `j` (0-based), `free` is the list names that no Player in `list` and no earlier result uses, compared case-insensitively. If `free` is not empty, the result is `free[min(free.length − 1, floor(clamp01(randoms[j] ?? 0) × free.length))]`, so a value spread evenly over [0, 1) makes every free name equally likely (Requirement 16.3). Otherwise the result is "Phantom N" with the lowest free N, as the old `phantomNames` (Requirement 16.4). The Round_Host calls it with `link.players`, the count, and one `random()` per Phantom.

### wire.ts (pure)

Replaces the old "wire.ts (pure)" section.

```ts
export type HostMsg =
  | { k: "roles"; r: Role[]; c?: WireClue[]; n?: number; m?: number; i?: number }
  | { k: "watch" }
  | { k: "clues"; c: WireClue[]; n: number; m: number }
  | { k: "beat" }
  | { k: "signal" }
  | { k: "wrong" }                          // Wrong_Notice, broadcast
  | { k: "intensity"; i: number }           // Intensity_Notice, private to the Guide's holder
  | { k: "phase"; ph: "lobby" }
  | { k: "phase"; ph: "won" | "lost"; name: string };
export function rolesMsg(r: readonly Role[], seer?: { clues: readonly ShownClue[]; ln: LetterNumber }, intensity?: number): HostMsg;
export function wrongMsg(): HostMsg;
export function intensityMsg(i: number): HostMsg;
export function parseHostMsg(p: unknown): HostMsg | null;
```

- `i` is the Intensity in twentieths: a whole number from 0 to 20, so 0.05 steps travel as small numbers (`realtime.md`). The phone reads `i / INTENSITY_STEPS`.
- A `roles` message has exactly one of the key sets `{k, r}`, `{k, r, c, n, m}`, `{k, r, i}` or `{k, r, c, n, m, i}`. `c`, `n` and `m` are allowed only when `r` holds `"seer"`, and `i` only when `r` holds `"guide"`. An `i` that is not a whole number from 0 to 20 makes the message unreadable.
- `wrong` has exactly the key `k`. `intensity` has exactly `k` and `i`.
- No new message carries a Role name, Player_Id, Player_Name, letter or Clue (Requirement 20.8).
- The Phantom_Bot already ignores every message kind it does not know, so it ignores both new kinds with no change (Requirement 20.12).

### round-host.ts (pure)

Replaces the old "round-host.ts (pure)" section for the parts named here. Everything else stays.

```ts
export type RoundHost = { /* as today */ phantoms(): PhantomView };
export type NoticeState = { sent: number | null; at: Ms };      // last sent twentieths and its time
export function noticeStep(n: NoticeState, value: number, now: Ms): { n: NoticeState; send: number | null };
```

- **Phantom names.** `start()` uses `phantomNamer(link.players, need, [random(), …])`.
- **`phantoms()`.** `live` holds the ids of own Phantoms that have joined and were not yet kicked or closed. `gone` holds every id this page kicked (Requirement 16.10). Player_Ids are never reused, so `gone` can grow for the life of the page.
- **Wrong_Notice.** In `route`, when the merged report has `wrongLock !== null` and `ended === null`, the Round_Host broadcasts `wrongMsg()` once (Requirement 20.5). A tick whose sub-steps make a wrong Lock and then end the Round sends only the end broadcast, because the Phase is Lost by the time the Round_Host sends (Requirement 20.15).
- **Intensity_Notice.** In the deal, right after the Guide holder's Roles message, the Round_Host sends `intensityMsg(toTwentieths(intensityOf(state)))` and sets `notice = { sent, at: now }` (Requirement 20.7). At the end of every tick while Playing, it runs `noticeStep(notice, toTwentieths(intensityOf(state)), now)`. `noticeStep` sends when the value differs from `sent` and `now − at ≥ NOTICE_GAP_MS`. A change inside the 500 ms is sent by the first tick after the 500 ms end, with the value of that tick. It sends only to `holders.guide`, and never in Lobby, Won or Lost (Requirements 20.8, 20.15).
- **State_Request.** For a holder of the Guide Role while Playing, the reply is `rolesMsg(roles, seerPart?, toTwentieths(intensityOf(state)))` (Requirement 20.14, spirit-board Requirement 11.2 new wording).

### Phone: phone.ts, phone-view.ts, phone-parts.ts, phone-fx.ts, guide-dial.ts, grant-dots.ts

Replaces the old "phone-view.ts (pure) and phone.ts" section for the parts named here.

**phone-view.ts.** `PhoneStep` gets three fields:

```ts
export type PhoneStep = { view: PhoneView; rebuild: boolean; signal: boolean; pulse: boolean; blink: boolean;
                          sting: boolean; whisper: boolean; intensity: number | null; scareBuzz: boolean };
export function newFakeClue(shown: SeerSet | null, received: SeerSet): boolean;
```

| Input | Result |
|---|---|
| broadcast `wrong` while the view is a Role_View or the Watcher_View | view unchanged, `sting` (Requirement 20.6) |
| `wrong` in any other view, or private | unchanged, all flags false (Requirement 20.11) |
| private `intensity` (readable) | view unchanged, `intensity = i / 20` (kept even outside a Guide Role_View, Requirement 20.11) |
| private `roles` with `i` | as today, plus `intensity = i / 20` |
| a Clue_Set for a Seer view (in `roles` or `clues`) | as today, plus `whisper = newFakeClue(shown, received)` |
| `joined` | as today; `phone.ts` resets its kept Intensity to 0 (Requirement 20.4) |
| `phase` Lost while the view is a Role_View or the Watcher_View | End_View as today, plus `scareBuzz` (Requirement 21.7) |
| `phase` Won, or `phase` Lost while the view is the Waiting_View or the End_View | as today, `scareBuzz` false (Requirement 21.7) |

`newFakeClue` is true when `received` holds a Fake_Clue whose text differs from every Fake_Clue text in `shown` (`shown` is `null` after `joined` or a page reload). A repeat of the same Clue_Set gives false (Requirement 20.3).

**phone.ts.**

```ts
export type PhoneParts = { /* as today */ audio: AudioOut; soundStatus: SoundStatus;
  onFlash: (fn: (lit: boolean) => void) => Cancel; signal: (sound?: SoundSpec) => void };
export function installPhoneLook(doc: Document): void;              // CSS variables, CSS, font load
export function createGrantDots(doc: Document): GrantDotsView;      // for the Phone_Shell option
export function buildJoinHeader(doc: Document): HTMLElement;        // candle + "Spirit Board"
export function mountSpiritBoardPhone(parts: PhoneParts): { dispose(): void };
```

- The style is installed once by the Page_Entry, before the Phone_Shell builds its first view (Requirement 17.2). `render` no longer adds a `<style>` per view.
- Role_View: one `section.role` per held Role in `ROLES` order. Each holds the Role_Header (`p.role-label` "Your role", `h2.role-name`, `div.role-divider`, `p.role-instruction`), followed directly by the Role part (Requirement 18.1).
- Guide: the kit Tilt_Input is mounted with `setInput: (v) => { latestTilt = v; link.setInput(v); }`, so the Send_Loop and the values are unchanged (Requirement 18.5). The Guide_Dial is a `canvas.guide-dial`. A small phone frame loop redraws it at most once per animation frame, and only when `latestTilt` changed since the last drawing (Requirement 22.8). The Drag_Pad gets the Theme look through its class (Requirement 18.4).
- Seer: the Letter_Line (`p.letter-line`, caps), then `ul.clue-list` of `li.clue-card` cards turned by `±var(--m-clue-turn)`, the first anticlockwise and then alternating (Requirement 18.6). A Fake_Clue card has `data-fake`. The phone frame loop toggles `.flick` on it at the times the phone flick gate allows (Requirements 4.9, 18.7). A Real_Clue card never gets `.flick` (Requirement 18.8).
- Clue_Blink: the class `clue-blink` on the list sets `filter: brightness(var(--m-clue-blink-brightness))` with a CSS transition of `--m-clue-blink-fade`. It starts in the message handler and never waits (Requirement 4.9). A timer of `CLUE_BLINK_MS` removes it. A second blink while one shows only re-arms the timer, so the list stays bright with no new dip (Requirement 4.9).
- Medium: `div.spirit-glass`, unlit. `parts.onFlash(lit => glass.classList.toggle("lit", lit))` follows the kit Flash exactly. The Shake_Input keeps its kit element, styled (Requirements 18.10 to 18.12, 18.16).
- Keeper: the kit Tap_Input with `sound: THUMP`. The element gets the class `heart-button` and `aria-label="Heartbeat"`. A Beat_Cue adds the classes `pulse` and `pulse-glow` in the handler (CSS scale transition to `--m-heart-peak` and glow up to 50 % above `--m-heart-resting-glow`, within `--m-pulse-ms`). The glow is never left out: its footprint in the flash model is 0, and the red rule is kept by the pulse spacing below. A timer of `HEART_BUTTON_SHOWN_MS` (500 ms) removes both classes; the CSS shape runs in the first `--m-pulse-ms` (300 ms) of it. A Beat_Cue while the classes are on only re-arms the timer, with no new dip, so pulses start at least 500 ms apart and a 1000 ms span holds at most 2 of them (Requirements 4.9, 4.12, 18.13, 18.14, 21.1).
- Sounds, all only while `soundStatus.get() === "granted"` and `audio.isRunning()`, each in a `try` (Requirement 20.9):
  - `sting` → `audio.play(STING)`.
  - `whisper` → `audio.play(WHISPER)`.
  - Medium_Signal → `parts.signal(CHIME)`.
  - Rumble: when a rebuild shows a Role_View with the Guide Role, `rumble = audio.loop(RUMBLE)` and `setLevel(blend(RUMBLE_LEVEL_CALM, RUMBLE_LEVEL_FRENZY, intensity), SOUND_RAMP_MS)`. Each new `intensity` ramps the level. A rebuild to any other view calls `rumble.stop(SOUND_RAMP_MS)` in that handler (Requirement 20.13).
- Scare_Buzz: when a step has `scareBuzz`, the handler calls `parts.win.navigator.vibrate([...SCARE_BUZZ_PATTERN])` only if it is a function, in a `try`, with or without sound. No switch haptic in its place: the iOS trick does not work when the Screen triggers it (tech.md). `SCARE_BUZZ_PATTERN = [200, 100, 400]` lives in `motion.ts` (Requirements 21.7, 21.8).
- No path calls `navigator.vibrate` or a Tap_Haptic except the kit Tap_Input's own tap and the Scare_Buzz (Requirements 21.3, 21.7).

**phone-parts.ts.** DOM builders only: `roleHeader`, `guideDial` (canvas plus a `draw(place)`), `clueCards`, `spiritGlass`, `styleHeartButton`, `buildJoinHeader` (`div.join-candle` with CSS flame layers animated by `--m-flame-*` variables, then `h1` "Spirit Board"). They set text with `textContent` only.

**guide-dial.ts (pure).**

```ts
export function dialPlace(tilt: readonly [number, number] | null, dial: { inner: number; rim: number }): { x: number; y: number };
```

With `s = hypot(x, y)`: `null` or `s = 0` gives `{0, 0}`. For `s ≤ TILT_DEAD_ZONE` the distance is `inner × s / TILT_DEAD_ZONE`. Between the two angles it is `inner + (rim − inner) × (s − 4) / (30 − 4)`. At or above `TILT_FULL_SPEED` it is `rim`. The direction is `(x / s, y / s)`, with screen y down, so `y > 0` is below the centre (Requirements 18.2, 18.3).

**grant-dots.ts.**

```ts
export type GrantLabel = "Tilt" | "Shake" | "Wake lock" | "Sound";
export function grantDotLook(g: Grant): "filled" | "ring" | "cross";   // granted, denied, not supported
export function grantDotName(label: GrantLabel, g: Grant): string;     // "Wake lock: denied"
export type GrantDotsView = { element: HTMLElement; set(k: keyof StartGrants, g: Grant): void };
export function createGrantDots(doc: Document): GrantDotsView;
```

The three looks differ in shape and fill (a filled dot, an empty ring, a dot with a cross), so they are told apart in greyscale (Requirement 17.6). Each dot is `span.grant-dot[role="img"][aria-label]` followed by its label as visible text (Requirement 17.11).

**phone-fx.ts (pure).**

```ts
export function flickDue(shownAt: Ms, lastDue: Ms | null, now: Ms): Ms | null;   // latest due time in (lastDue, now], or null
```

Flick `k` (k = 1, 2, …) is due at `shownAt + k × FAKE_TELL_LOOP_MS / FAKE_TELL_FLICKS`, so 1300 ms apart, 2 in every 2.6 s. `shownAt` is the time a Fake_Clue card with this text first showed. It is kept while that text stays shown, and reset when a new Fake_Clue text shows. Several overdue flicks give one due time. `phone.ts` passes each due time to `flickGate` (see "flash-guard.ts (pure): flash model and Flash_Guard"), which starts it or lets it wait.

#### Phone shell polish (tasks 20.16 to 20.21)

From the UI review: phones are filmed in close-up, and today the start, waiting and end views are one line of text on a black page.

1. **Join form, error colour and safe area (task 20.16, Requirements 17.4, 17.13, 17.18).** In `PHONE_CSS`: `#app` padding is `max(16px, env(safe-area-inset-top))` on top and the same with `-right`, `-bottom` and `-left` (the page already has `viewport-fit=cover`). `html, body` lose `background-attachment: fixed` (iOS Safari ignores it). `.join-header` gets the warm light as its own background: `radial-gradient(circle at 50% 30%, var(--c-phone-glow), transparent 70%)`, behind the candle and the title only, so the labels stay on `phoneBg` (muted on `phoneGlow` is 4.8:1, on `phoneBg` 6.2:1). `.join-header h1` is centred, `font-size: 2rem`, with `text-shadow` from `--c-gold`. `label` is `0.85rem` muted small capitals (`--c-muted`); labels are not body text, so the 16 px body rule of 17.13 still holds for body text. The focus mark is one 2 px line: `outline: 2px solid var(--c-gold-bright); outline-offset: -1px`, so the outline lies over the 1 px border instead of beside it. `.join-message p` uses `--c-danger-text` (new Theme `dangerText`, see "Theme colours"). `danger` itself does not change. (Changed by the spirit-board-phone-look spec, 2026-11-26: the join form header is 34 px bold white with a flat shadow, labels are Fredoka with no small capitals, the focus ring is 3 px slime green, and error text is #ff9d8f.)
2. **"Touch to start" (task 20.17, Requirement 17.17).** `clients/phone/shell.ts`: when `joinHeader` is given, the shell also puts one more `joinHeader(doc)` before the start button, gives the start section the class `start-view`, and adds a `click` listener on that section that, for a click outside the button, calls the same start function as the button. The start function runs `startTap(audio)` before any `await`, as today, so a tap anywhere gives one Start_Tap inside the tap's handler; the `started` flag keeps it to one. Without `joinHeader` (the kit demo) the start view is unchanged. `clients/phone/spirit-board.ts` needs no change, because it already passes `joinHeader`. In `PHONE_CSS`: `.start-view` is a flex column, centred both ways, `min-height: calc(100svh - 32px)` (less the `#app` padding), with a gap; its button is big (`min-height: 64px`, `min-width: 70%`, `font-size: 1.4rem`). The style is in place before the first painted frame (Requirement 17.2), and the Upright_Note stays in the page flow above it (Requirement 17.15).
3. **Grant_Dots (task 20.18, Requirements 17.5, 17.7).** `grant-dots.ts`: `paint` also sets `row.hidden = g === "granted"` and toggles the class `all-granted` on the element when all four rows are hidden. The class is used, not `hidden`, because the shell sets `element.hidden = false` after the four `set` calls. `PHONE_CSS`: `.grant-dots.all-granted { display: none; }`. Looks and accessible names stay as they are (17.6, 17.11).
4. **Seat view part (task 20.19, Requirement 17.16).** `phone-parts.ts`: the candle of `buildJoinHeader` moves into `buildCandle(doc, look)` with `look` `"lit" | "out" | "cold"` (class `join-candle` plus `out` or `cold`); `buildJoinHeader` calls it with `"lit"`, so the join form does not change. `"out"` adds a `div.join-smoke` part. `buildSeatView(doc, { look, name, slot, message, messageClass })` returns `div.seat-view`: the candle, `p.seat-view-name` (name and "Seat N", left out when the name is `null`), `p.seat-view-hint` "Look at the screen" (`LOOK_HINT_TEXT`), and `p` with the class `messageClass` and the message. All text is set with `textContent`. `PHONE_CSS`: `.seat-view` is a flex column centred both ways with `min-height: calc(100svh - 32px)`; the name is gold caps, the hint muted italics, the message `1.6rem` caps and centred, wrapping (`overflow-wrap: anywhere`, Requirement 17.8). `.join-candle.out` hides the glow and the flame layers; `.join-smoke` is a thin wisp (2 px wide, `--c-smoke` fading to transparent) above the wick that rises by `--m-phone-smoke-rise` and fades from `--m-phone-smoke-opacity` to 0 over `--m-lost-smoke-life`, with `from`/`to` keyframes only. `.join-candle.cold .join-glow` uses `--c-ghost` with no animation (a steady glow, so no new Brightness_Effect). `themeVars()` gets `--m-phone-smoke-rise` (`PHONE_SMOKE_RISE_PX` px), `--m-phone-smoke-opacity` and `--m-lost-smoke-life` (`LOST_SMOKE_LIFE_MS` ms). (Changed by the spirit-board-phone-look spec, 2026-11-26: the seat name is moon #f3d98a, the hint is ghost-dim with no italic, the message is 28 px bold white, and the candle is the cartoon TV seat candle.)
5. **Waiting_View and End_View (task 20.20, Requirement 17.16).** `phone.ts` `render`: `waiting` gives `buildSeatView` with `"lit"`, the message `WAITING_TEXT` and the class `waiting-view`; `end` gives `"out"` for "lost" and `"cold"` for "won", the message `endText(v.res, v.name)` and the class `end-view`. The name and Slot come from `link.player` (`name`, `slot`), so no new message type is needed; `v.name` is the Ghost_Name and stays in the message. The message keeps the old classes, so the old view tests still find it.
6. **Join glow edge and the Flash over the Spirit_Glass (task 20.21, from the Look_Check on a real iPhone; Requirements 17.4, 18.11, 21.4).** `PHONE_CSS`: the `.join-header` light is `radial-gradient(ellipse closest-side at 50% 30%, var(--c-phone-glow), transparent)`, so it reaches 0 inside the header box and shows no straight edge on any side (it was a `circle` sized to the far corner, cut by the box on the left and right). The kit Flash layer (`.signal-flash`, full page, `--signal-flash-bg` = `glassLit`) gets `opacity: var(--m-phone-flash-opacity)` with `PHONE_FLASH_OPACITY = 0.35` in `motion.ts`: the page turns dim pale blue and the lit Spirit_Glass under it stays the bright spot, where the opaque layer hid it in the same colour. Only the game page's CSS changes; the kit Flash and the demo pages stay as they are (Requirement 1.11). The Flash still shows for every Medium_Signal, with the same timing and the same Flash_Guard rules. (Changed by the spirit-board-phone-look spec, 2026-11-26: PHONE_FLASH_OPACITY is now 0.29 (was 0.35).)

### look.ts

Replaces the `look.ts` part of the spirit-board section "screen.ts, draw-*.ts, look.ts, screen-sounds.ts".

```ts
export function themeVars(): Readonly<Record<string, string>>;   // "--c-gold" → THEME.colours.gold, "--f-body" → stack, "--m-qr-turn" → "2deg", …
export const SCREEN_CSS: string;
export const PHONE_CSS: string;
export function fontStack(primary: string): string;               // from THEME.fonts
```

- `themeVars` maps every Theme colour to `--c-<name>`, the two stacks to `--f-body` and `--f-caps`, and every Motion_Value that CSS needs to `--m-<name>`, with its unit (`ms`, `deg`, a scale factor or an opacity). It also sets the kit hooks `--signal-flash-bg` (Theme `glassLit`), `--away-bg` and `--away-fg`.
- The CSS text uses only `var(--…)` for colours, fonts, times, angles, scales and opacities. Layout sizes (padding, gaps, radii) stay as plain CSS numbers.
- Both CSS texts start with `[hidden] { display: none !important; }`. This fixes the old bug where `canvas.board { display: block }` beat the `hidden` attribute and left the old end text on the Lobby. Together with the one scene canvas, whose Lobby frame draws no Board part, a hidden element is never shown, focusable or exposed (Requirement 15.3).
- Every control on both pages gets a dark fill, a thin gold border, Theme text colour and the body stack. A focused control shows `outline: 2px solid var(--c-gold-bright)` (on the Game_Phone with `outline-offset: -1px`, so it reads as one line, task 20.16). A disabled one shows `opacity: var(--m-disabled)` and no glow (Requirements 6.9, 6.10, 17.12). (Changed by the spirit-board-phone-look spec, 2026-11-26: on the Game_Phone: main buttons pumpkin with ink text, quiet buttons tileFoot with a pillLine border, white text fields, 3 px slime green focus ring.)

### fonts.ts

```ts
export const FONT_FILES = { body: "/fonts/IMFeENrm28P.ttf", caps: "/fonts/IMFeENsc28P.ttf" } as const;
export function loadThemeFonts(doc: Document, fetchBytes: (path: string) => Promise<ArrayBuffer>): void;
```

For each face, `loadThemeFonts` fetches the bytes from the page's own origin and builds `new FontFace(THEME.fonts.x, bytes)`. It calls `face.load()` and, once that resolves, `doc.fonts.add(face)`. Any failure is caught and ignored, so the Fallback_Fonts stay and nothing is shown (Requirement 1.10). Loading bytes this way does not depend on the Content-Type the server sends for `.ttf`, so the Node static file code needs no change. A loaded font applies to the DOM at once and to the canvas from its next frame (Requirements 1.5, 1.6).

### Screen_Shell: clients/screen/shell.ts

Replaces the old "Screen_Shell: clients/screen/shell.ts" section for the parts named here.

```ts
export type ShellInfo = {
  status: string;                      // the status line text, "" when none
  retry: boolean;                      // "Try again" applies
  room: { code: string; url: string; warnings: readonly string[] } | null;
  serverFull: boolean;
};
export type ScreenShell = { /* as today */ info(): ShellInfo; onInfo(fn: () => void): Cancel;
  drawQr(canvas: HTMLCanvasElement, text: string): void; retry(): void };
```

The shell's `render()` already computes all of this. It now stores it in `info` and calls the `onInfo` listeners. `drawQr` is today's `drawQr` from `room-view.ts` (dark modules on white, quiet zone of 4). The demo keeps appending the shell elements, so its page does not change. The Spirit Board entry does not append them. The Game_Screen builds its own Lobby DOM from `info()` (Requirements 6.2 to 6.4, 6.13, 23.6).

### Phone_Shell: clients/phone/shell.ts

Replaces the old "Phone_Shell: clients/phone/shell.ts" section for the parts named here.

```ts
export function startPhoneShell(opts: {
  doc: Document; win: Window;
  createGame: (parts: PhoneShellParts) => { dispose(): void };
  grantDots?: (doc: Document) => GrantDotsView;   // in place of the four grant lines
  joinHeader?: (doc: Document) => HTMLElement;    // put before the join form
}): void;
```

- With `grantDots`, the shell puts the view's element where the grant lines are (after every section, so it sits at the bottom of every view after the Start_Tap). It calls `set` for the four Grants once the Start_Tap is done. It calls `set("wakeLock", g)` from `keepWakeLock` and `set("sound", g)` from `soundStatus.onChange` (Requirement 17.7). Without the option, the four text lines stay as today (Requirement 17.9).
- With `joinHeader`, the shell also puts a second header at the top of the "Touch to start" view, gives that section the class `start-view` and lets a tap anywhere on it start the Start_Tap (task 20.17, see "Phone shell polish"). Without the option, the start view is as today (Requirements 17.9, 17.17, 23.6).
- `PhoneShellParts` gets `audio`, `onFlash` and `signal(sound?)`, the parts that Requirement 23.6 names. `onFlash` wraps the Flash view, so listeners hear `true` when the Flash layer shows and `false` when it hides.
- The Away overlay keeps `position: fixed; inset: 0; z-index: 1000` over the whole page, which covers the Grant_Dots too (Requirement 17.14).
- The Upright_Note stays one in-flow line inside the view, as the controller spec builds it. It is not fixed or absolutely placed, so it covers no part of the view and the Grant_Dots below it stay visible (Requirement 17.15).

### Pages, fonts, Vite and the Server

Replaces the old "Pages, Vite and the Server" section for the parts named here.

- `clients/spirit-board/index.html` and `phone/index.html`: `#app` is empty. A placeholder text would paint in the browser's default look. The `<body style="background:#07060a">` stays, so the first painted frame, before any script runs, is dark (Requirement 1.13). It is the only colour in those files. `tests/spirit-board-look-files.test.ts` requires it to equal `THEME.colours.room` and finds no other colour in either file (Requirement 23.15). (Changed by the spirit-board-phone-look spec, 2026-11-26: the phone HTML body background is now #1b1038.)
- `clients/public/fonts/` holds `IMFeENrm28P.ttf`, `IMFeENsc28P.ttf` and `OFL.txt` (see "Font files and the font download task"). The demo pages never reference these files (Requirement 1.11).
- Vite serves `clients/public/` at `/` in dev and copies it to `dist/` in a build. `vite.config.ts` does not change. The Node static file code serves `dist/fonts/…` through its existing rule.

### Font files and the font download task

The source is the Google Fonts repository: the family folder for IM Fell English (`ofl/imfellenglish/`) and the family folder for IM Fell English SC (`ofl/imfellenglishsc/`). This spec names the source in words only, with no web address. The files are used as released: TTF only, no woff2, no subsetting, no italic file (Requirement 1.7).

| File in the Font_Folder | Taken from |
|---|---|
| `IMFeENrm28P.ttf` | the IM Fell English folder (the regular face only; its italic file is not taken) |
| `IMFeENsc28P.ttf` | the IM Fell English SC folder |
| `OFL.txt` | the `OFL.txt` of both folders. If the two are byte-equal, one copy. If they differ, both texts in full, one after the other, the IM Fell English text first (Glossary, Font_Licence_File). |

A later task downloads the files once, by hand, with no npm package:

1. Fetch the four files (two TTF, two `OFL.txt`) from the repository's raw file paths of a fixed commit, with `curl -fL` or a short `node -e` script using the built-in `fetch`. Note the commit id in the task's git commit message.
2. Check each TTF:
   - Its first four bytes are `00 01 00 00`, the TrueType sfnt version.
   - Its `name` table, read by a short Node script with `node:fs` only, gives the family name of that face (IM FELL English, and IM FELL English SC), compared case-insensitively.
   - `git hash-object` of the file equals the blob hash that the repository lists for that path at the noted commit. This shows the file is unchanged.
3. Check each `OFL.txt` with the same blob hash test, then build the Font_Licence_File as the table says. It contains "SIL Open Font License" and a line that starts with "Copyright" (Requirement 23.12).
4. Commit the files. `tests/spirit-board-look-files.test.ts` then checks the folder on every run (Requirement 23.12).

### game.yaml

Replaces the old "game.yaml" section. `outputs` becomes:

```yaml
outputs:
  medium: signal, chime
  keeper: heart pulse, thump
  seer: clue text, whisper
  guide: rumble
  everyone: wrong notice, sting
  game-screen: ambience
```

The other keys stay as they are (spirit-board Requirement 14.8, new wording).

## Data Models

### Theme colours

Starting values. Luminance means WCAG 2 relative luminance. The checks named in the last column are the ones `tests/spirit-board-look-files.test.ts` runs.

| Entry | Value | Used for | Check |
|---|---|---|---|
| `room` | `#07060a` | Room background, both pages (L ≈ 0.002) | L ≤ 0.05 (Changed by the spirit-board-phone-look spec, 2026-11-26: the phone HTML body is #1b1038, not room.) |
| `roomLost` | `#030204` | Lost room | L < L(`room`) |
| `phoneBg` | `#0d0907` | Phone page background | L ≤ 0.05 (Changed by the spirit-board-phone-look spec, 2026-11-26: now #1b1038.) |
| `phoneGlow` | `#3a1e0c` | The faint warm glow on the phone | (Changed by the spirit-board-phone-look spec, 2026-11-26: now #2d1a5c, the top of the page gradient.) |
| `wood` | `#2a1a10` | Board panel (L ≈ 0.013) | |
| `woodLost` | `#0d0b12` | Lost Board, colder and darker (L ≈ 0.0037) | L < L(`wood`) |
| `woodGrain` | `#3a2416` | Grain lines | |
| `brass` | `#a8833f` | Border, divider, moon, ring, dish | |
| `gold` | `#d9b86a` | Titles, YES, NO, corners, Slot numbers, Option_Row | |
| `goldBright` | `#f2d58a` | Focus mark, selected border | |
| `goldCream` | `#ead7a0` | Letters A–Z | |
| `letterGlow` | `#f5d78a66` | Glow round the letters | |
| `darkLetter` | `#7a6f66` | Unlit Dark_Letter, dull brown-grey (L ≈ 0.165) | contrast with `wood` ≥ 3:1 (about 3.5) (Changed by the spirit-board-kit-look spec (Requirement 4.2): now `#b79c88`.) |
| `wonLetter` | `#8a7d62` | Dimmed letters in Won | |
| `cream` | `#eadfc4` | Body text, Player_Names (L ≈ 0.74) | contrast with `phoneBg` ≥ 4.5:1 |
| `creamBright` | `#fff4d6` | Spelled_Letters, Won Ghost_Name | |
| `muted` | `#9a8f7c` | Join URL, Phantom_Mark | contrast with `room` ≥ 4.5:1 |
| `greyItalic` | `#8c857a` | "Empty seat" | contrast with `room` ≥ 4.5:1 |
| `danger` | `#d0352b` | Cost_Text, wrong Lock flash | Saturated_Red (red share about 0.91) |
| `dangerText` | `#f06a5a` | Join form error lines on the Game_Phone (task 20.16); lighter than `danger`, which is 3.99:1 on `phoneBg` | contrast with `phoneBg` ≥ 4.5:1 (about 6.5; 5.0 on `phoneGlow`), checked by the example test of task 20.16 in `colour.test.ts` (Changed by the spirit-board-phone-look spec, 2026-11-26: now #ff9d8f.) |
| `heart` | `#b01a34` | Heart | Saturated_Red (about 0.91); red footprint limited by area (Property 38) |
| `heartDull` | `#4a1a20` | Lost Heart | |
| `heartGlow` | `#ff4a6a` | Heart glow, Heart_Button glow | glow change < 0.1 over its under-colours (Property 39); on the Screen, red share < 0.8 at up to its Frenzy peak over the room under-colours (Property 41) |
| `ember` | `#e8892c` | Hold mark (orange, not one of the reds) | red share about 0.75, < 0.8 alone and over every under-colour (Property 41) |
| `wickEmber` | `#ff3a1a` | Wick_Ember | |
| `flameOuter`, `flameMiddle`, `flameCore`, `flameBase` | `#ff9030`, `#ffd25a`, `#fffbe8`, `#4a7aff` | Flame layers and blue base | red share about 0.76, 0.57, 0.36 and 0.05, each < 0.8 alone and over every under-colour (Property 41) |
| `glow` | `#ffb04a` | Glow and Board_Light | red share about 0.67, < 0.8 alone and over every under-colour (Property 41) |
| `smoke` | `#b8b0a8` | Smoke_Wisps | |
| `fog` | `#8a8ca0` | Fog | text over Fog at `FOG_OPACITY_FRENZY` keeps 4.5:1 |
| `dust` | `#f0e0b0` | Dust_Motes | |
| `crack` | `#0c0604` | Crack lines | change < 0.1 over `wood` (Property 39); the Crack glow uses `crackGlow` with the same check |
| `crackGlow` | `#ffa733` | Crack glow (amber, task 13.12) | red share about 0.70, < 0.8 alone and at any opacity over `wood`, the Crack lines and the lit wood (Property 41); change < 0.1 at up to `CRACK_GLOW_FRENZY` (Property 39) |
| `woodFace` | `#0a0503` | Wood_Face | change < 0.1 over `wood` (Property 39) |
| `redEdge` | `#9a0f1e` | Red_Edge_Pulse | change < 0.1 over the room layers (Property 39); Saturated_Red (about 0.95), red footprint limited by the band's area (Properties 38, 40) |
| `blackout` | `#000000` | Blackout | |
| `ghost` | `#e8ecff` | Ghost_Figure (drawn at ≤ 60 % opacity) | |
| `ghostEye` | `#0a0812e6` | Dark eyes and mouth of the Ghost_Figure (task 13.8) | |
| `ghostGlow`, `ghostHalo` | `#a8c0ff`, `#8fa8ff` | Cold glow of the sheet; cold halo behind it (task 13.8) | halo change over 1000 ms < 0.1 (flash example test) |
| `wonTextGlow` | `#b8c8ff` | Cold glow of the Won text (task 13.8) | |
| `wonText` | `#d8d0f0` | "You found the spirit: NAME" (pale white-violet) | |
| `lostLetter` | `#201e28` | Lost letters, YES, NO, moon, divider | contrast with `woodLost` > 1:1 and ≤ 1.5:1 (about 1.19), and also against `woodLost` under `lostShade` (about 1.23) |
| `lostName` | `#9a948a` | Lost Ghost_Name (muted grey-cream) | contrast with `woodLost` ≥ 3:1 |
| `lostText` | `#eadfc4` | "The candle died" | |
| `lostShade` | `#04050a99` | Dark cold overlay on the Lost Board wood (task 13.8) | |
| `lostTextShadow` | `#000000cc` | Dark shadow of "The candle died" (task 13.8) | |
| `paper`, `paperInk` | `#e9dcbc`, `#2a1e14` | QR_Card and Clue_Card paper and ink | |
| `violet` | `#7a5cc8` | Fake_Tell flick card (the text keeps `paperInk`) | contrast of `paperInk` with `violet` ≥ 3:1 (about 3.2) (Changed by the spirit-board-phone-look spec, 2026-11-26: the Fake_Tell flick violet on the phone is now #7355c2.) |
| `glassDark`, `glassLit` | `#2a3240`, `#e4f0ff` | Spirit_Glass; the Flash (`--signal-flash-bg`) | |
| `controlFill`, `controlBorder` | `#1a120d`, `#a8833f` | Buttons and inputs | |
| `overlayBg`, `overlayText` | `#07060ad9`, `#eadfc4` | Away overlay | (Changed by the spirit-board-phone-look spec, 2026-11-26: now #1b1038e6 and #f4f0ff.) |
| `scareBg`, `scareFace`, `scareDark` | `#000000`, `#5e6458`, `#000000` | Jump scare: the black cover and the vignette; the fallback face and its dark parts (task 13.11) | no white: in `scareFace`, `scareHighlight` and `scareEye` the colour is never white (one channel at or below `#cc`) |
| `scareHighlight`, `scareEye` | `#9aa092`, `#ffcc88` | Fallback face only: brow and nose; the eye pinprick (task 13.11) | |
| `planchetteWoodLight`, `planchetteWoodDark`, `planchetteOutline` | `#c2924f`, `#6b4521`, `#2a1708` | Planchette body gradient and outline (task 13.9) | |
| `planchetteRing`, `planchetteArrow`, `planchetteShadow` | `#ffd98a`, `#1e1009`, `#000000` | Brass lens ring, engraved arrow, drop shadow of the Planchette (task 13.9) | |

### Frame state

```ts
export type FrameState = {
  at: Ms | null;                       // previous frame time
  layout: SceneLayout | null;
  drawnI: number;                      // Drawn_Intensity
  cycles: Cycles;
  pointer: Vec;                        // drawn Pointer
  fx: Fx;                              // screen-fx.ts
  flicker: FlickerState | null;        // the Candle_Flicker that shows
  flash: ScreenFlash;                  // counted Flash_Cycle and Red_Flash_Cycle starts (flash-guard.ts)
  heart: { beatAt: Ms; peakScale: number; peakGlowPct: number } | null;
  round: RoundLook | null;             // per-Round picks
  ends: { wonAt: Ms | null; scareFrom: Ms | null };
  lobbyDirty: boolean;
};
export type RoundLook = {
  startedAt: Ms; seed: number; jitter: readonly JitterLetter[];
  cracks: readonly (readonly Vec[])[];
  blackoutK: number;                                     // index of the next planned Blackout
  nextBlackout: { at: Ms; len: number; depth: number };  // one dip
  blackout: { start: Ms; len: number; depth: number } | null;   // the dip that shows
};
```

`SceneFrame` is a plain object with one field per `ScenePart` that shows in this frame. Each field holds only numbers, strings and arrays (positions in Board units, offsets, opacities, levels, texts). A test can therefore check what a frame draws without a canvas.

### Payloads

Replaces the old "Payloads" table for these rows. Every other row stays.

| Direction | Payload | When |
|---|---|---|
| Screen → Guide's holder | `{ k: "roles", r: ["guide"] }`, then `{ k: "intensity", i: 0 }` | deal |
| Screen → Guide's holder | `{ k: "roles", r: ["guide","seer"], c: [...], n: 1, m: 5, i: 7 }` | State_Request while Playing |
| Screen → Guide's holder | `{ k: "intensity", i: 12 }` (Intensity 0.6) | rounded Intensity changed, at least 500 ms after the last notice |
| Screen → all phones | `{ k: "wrong" }` | a wrong Lock that did not end the Round |

The largest payload, a Guide-and-Seer `roles` message with two clues, is under 160 bytes.

### Round_Host state additions

| Field | Type | Start |
|---|---|---|
| `notice` | `NoticeState` | set in the deal |
| `kicked` | `Set<PlayerId>` (whole page) | empty |

### Phone state additions

The kept Intensity (0 after each `joined`), the Rumble loop or `null`, `latestTilt` and the last drawn tilt, the `FlickGate`, the Fake_Tell shown-at time and last due time, and the heart pulse (`HEART_BUTTON_SHOWN_MS`, re-armed by a Beat_Cue while it shows) and Clue_Blink timers.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

These properties are new for this spec. Property 32 replaces Property 17 of the spirit-board design, and Properties 27 and 28 replace its Property 20. Property 36 extends its Property 19. Every other spirit-board property still holds.

Several criteria are merged into one property where one check covers them all. "A frame sequence" means a list of frames with generated times (gaps from 0 to 1500 ms, including repeats and long gaps), window sizes, and Round_States built by `startRound` and stepped by the Rules.

### Property 1: Blend hits both ends and stays between them

*For any* finite Calm_Value and Frenzy_Value with an absolute value of at most 1,000,000, `blend(calm, frenzy, 0)` is the Calm_Value, `blend(calm, frenzy, 1)` is the Frenzy_Value, and *for any* t in [0, 1] the result lies between the two (both included), within 1e-9 × max(1, |calm|, |frenzy|). *For any* t that is NaN, −Infinity or below 0, the result is the Calm_Value. *For any* t that is +Infinity or above 1, it is the Frenzy_Value. No call throws, and equal arguments give equal results.

**Validates: Requirements 2.4, 2.5, 2.6, 2.7**

### Property 2: Cycle positions stay continuous

*For any* start position in [0, 1), any sequence of frame times from 0 to 10000 ms and any sequence of loop lengths (one per frame, from 1 to 60000 ms), the position after each `advanceCycle` call equals `wrap01(previous + dt / loop)` for that frame's loop length, lies in [0, 1), and is never reset to 0 because the loop length changed. A frame time of 0 or less, or one that is not finite, leaves the position unchanged.

**Validates: Requirements 2.8, 7.8**

### Property 3: Intensity matches its definition and never falls the wrong way

*For any* Phase, Ghost_Name length from 4 to 6, Spelled_Letters count from 0 to length − 1, and Candle_Time (including negative values, 0, values above Candle_Start, ±Infinity and NaN), `intensityOf` returns a finite number in [0, 1] without throwing and without changing its frozen argument. It equals 0 outside Playing, and `min(1, max(letterPart, candlePart))` while Playing, with `letterPart` alone for a NaN Candle_Time. *For any* such arguments with a Candle_Time that is not NaN, a larger Spelled_Letters count never gives a smaller result, and a smaller Candle_Time never gives a smaller result. The examples 45000 → 0, 22500 → 0.5 and 0 → 1 (with 0 letters) hold.

**Validates: Requirements 3.1, 3.2, 3.4, 3.5, 3.6, 3.9**

### Property 4: Ease moves toward the target at a bounded speed

*For any* previous Drawn_Intensity and target in [0, 1] and any sequence of frame times from 0 to 10000 ms (with the target fixed during the sequence), each `easeIntensity` result lies between the previous value and the target (both included), differs from the previous value by at most `dt / INTENSITY_EASE_MS + EASE_SNAP_TOLERANCE` (1e-9), and never passes the target. Once the frame times add up to `INTENSITY_EASE_MS` or more, the result equals the target exactly. A frame time of 0 or less, or not finite, returns the previous value.

**Validates: Requirements 3.10, 3.11**

### Property 5: One Drawn_Intensity per frame drives every Blend

*For any* frame sequence over every Phase, each `stepFrame` output has one `drawnI`. That value equals `easeIntensity(prev.drawnI, intensityOf(view state), min(dt, MAX_FRAME_MS), INTENSITY_EASE_MS)`, or the target itself on the first frame of a new Round. In that output:

- every effect size in the `SceneFrame` (Board_Shake, Letter_Jitter and Pointer_Tremble amplitudes, flame size, lean, sway and squash ranges, Glow range, Crack opacity, Red_Edge_Pulse peak, Blackout depth factor, Fog opacity) equals the Blend of its Motion_Values at that `drawnI`;
- the Wood_Face opacity equals `woodFaceLevel(p) × drawnI`;
- the Ambience level and the heart sound level equal their Blends at that `drawnI` (the Ambience is 0 while the scare shows);
- the drawn Pointer equals `smoothToward(prev.pointer, state.pointer)`, or the Pointer start position on the first frame of a Round.

**Validates: Requirements 3.7, 3.8, 3.12, 7.2, 10.3, 12.1, 12.6, 19.3, 19.4, 19.9, 22.4**

### Property 6: Frames never change the Round_State

*For any* frame sequence, `stepFrame` leaves its deeply frozen `view.state` unchanged (no throw in strict mode), and the Rules' Pointer read by the next Round_Host tick is the one the Rules produced, whatever the Board_Shake, Letter_Jitter and Pointer_Tremble offsets were.

**Validates: Requirements 9.7, 12.9, 22.5**

### Property 7: The Game_Screen never shows more than 3 Flash_Cycles or 3 Red_Flash_Cycles in 1000 ms

*For any* realizable Screen run, the frames whose Counted_Effects count as a Flash_Cycle never number more than 3 in any span `[s, s + 1000)` with a whole-millisecond `s ≥ 0`, and the frames whose red Red_Checked_Effects count as a Red_Flash_Cycle never number more than 3 in any such span either. A frame counts as a Flash_Cycle when it starts the jump scare or a Blackout dip, or when the footprints (`screenFootprint`, measured by Relative_Luminance with `colour.ts`) of the Counted_Effects that start in it add up to at least `FLASH_FIELD_SHARE` of a Flash_Field (`countsAsFlash`). A frame counts as a Red_Flash_Cycle when it starts the jump scare or a Blackout dip, or when the red parts (`screenRedParts`, measured by Linear_RGB and the Red_Measure with `colour.ts`) of the red effects that change in it make `countsAsRedFlash` true. Starts in one frame count once on each list.

A realizable run is made only of what the game can produce: 1 to 3 Rounds, each started by Start and ended by Won or Lost then "Play again"; frame gaps from 0 to 1500 ms; Drawn_Intensity paths from the Rules' states; random seeds; a window of 1280 × 720 or 1920 × 1080; wrong Locks at least `LOCK_HOLD_MS` apart; at most one change to Lost per Round, with no trigger after it in that Round; Beats exactly `BEAT_INTERVAL_MS` apart on the Screen clock, reached by frames at any times; at most one Missed_Beat per Beat; and Off_Beat_Taps at any times. In the same runs:

- every wrong Lock flash, Candle_Flicker and jump scare starts in the first frame after the report that brings it, and every Heart_Pulse (scale and glow) starts in its Beat frame;
- a Candle_Flicker trigger while one shows restarts it with no new start;
- no Blackout dip starts outside Playing;
- a Blackout is skipped only in a frame where starting it would make the counted starts in a span on either list, plus 1 kept for the jump scare while Playing, exceed 3; and no other Counted_Effect or Red_Checked_Effect is ever skipped, delayed or held;
- with the starting Theme colours and Motion_Values, no Blackout is skipped, and every counted red start is a Blackout or jump scare frame.

**Validates: Requirements 4.1, 4.6, 4.7, 4.8, 4.11, 4.13, 10.6, 12.10**

### Property 8: A Game_Phone never shows more than 3 Flash_Cycles or 3 Red_Flash_Cycles in 1000 ms

*For any* realizable phone run, the handler calls whose Counted_Effects count as a Flash_Cycle (`phoneFootprint` and `countsAsFlash`, on a page of 360 × 640 or 430 × 932) never number more than 3 in any whole-millisecond span of 1000 ms, and the handler calls whose red Red_Checked_Effects count as a Red_Flash_Cycle (`phoneRedParts` and `countsAsRedFlash`; every Heart_Button pulse and, on a Medium-and-Keeper phone, every Flash) never number more than 3 in any such span either. A realizable run has one Role combination that the deal can give one Player (Guide, Seer, Medium, Keeper, Guide and Seer, or Medium and Keeper) and only messages the Round_Host can send it: Medium_Signals at least `SHAKE_WINDOW_MS` apart; Clue_Sets with at most two different ones in any 2000 ms; at most one Beat_Cue per Beat, each arriving at any time; and any Wrong_Notices, Intensity_Notices and repeats of the shown Clue_Set. In the same runs:

- every Flash, Spirit_Glass light and Clue_Blink starts in the handler call that brings it;
- every Heart_Button pulse, size and glow, starts in its Beat_Cue call when no pulse shows, and pulse starts are at least `HEART_BUTTON_SHOWN_MS` apart;
- Fake_Tell flicks start only on Fake_Clue cards, never on a Real_Clue card, and at least `FLASH_SPAN_MS` apart;
- a trigger that comes while the same effect is shown makes no new start.

**Validates: Requirements 4.2, 4.9, 4.12, 4.13, 18.7, 18.8**

### Property 9: A Candle_Flicker changes only the flame

*For any* frame input, the `SceneFrame` built with a running Candle_Flicker and the one built with none differ only in the flame brightness level. The Glow and Board_Light levels, the wax height and the flame shape are equal. The Glow and Board_Light levels are also the same for every state of the Flash_Guard, including a frame where it skips a Blackout.

**Validates: Requirements 4.3, 4.4, 4.10**

### Property 10: A Candle_Flicker dips once and comes back

*For any* sequence of Candle_Flicker triggers and frame times, the flame level from `flickerLevel` reaches `FLICKER_LOW_LEVEL` or less at least once within `CANDLE_FLICKER_MS` of the first trigger, returns to 1 at the last trigger + `CANDLE_FLICKER_MS`, and, between the first trigger and that end, never falls again after it has started to rise (so a restart adds no new dip).

**Validates: Requirements 10.6, 4.6**

### Property 11: Scene_Layout fits every part

*For any* window width from 1280 to 3840 and height from 720 to 2160 CSS pixels:

Here "inside the margins" means inside the window less `MARGIN` on each side. For the Board, the Heart, the Candle, the Cost_Text, the shaken Board, the grown Board and the flame box it also means between the top row (below `MARGIN + CORNER_TEXT_H`) and the bottom row (above `MARGIN + PLAY_AGAIN_H + MARGIN` from the bottom), the space of design step 4. Inside the margins is inside the window, so Requirement 5.3 and 5.5 follow.

- `sceneLayout` returns boxes for the Board, Heart, Candle, Cost_Text, Corner_Title, Corner_Room, Round_Status_Line and "Play again" that all lie inside the margins and do not overlap;
- the Board's height is its width × 0.6 within 1 CSS pixel;
- the Board's box, shifted by `BOARD_SHAKE_FRENZY` units and turned by `BOARD_SHAKE_FRENZY_DEG` in any direction, stays inside the margins;
- the Board's box grown by the Planchette reach on every side stays inside the margins and overlaps no other box;
- the flame box (`FLAME_BOX_W` × `FLAME_BOX_H` units, centred on the wick and standing on it) stays inside the margins at every wax height from the Stub to full wax; it may overlap the Candle and the Cost_Text column;
- a layout whose scale is 1.01 times larger, centred the same way, breaks at least one of these rules.

*For any* width and height from 1 to 1279 and 1 to 719 (and non-finite inputs), every box is finite with a size of 0 or more, and the Board keeps the 1000 : 600 ratio.

**Validates: Requirements 5.3, 5.4, 5.5, 5.11, 9.9**

### Property 12: Letters sit on their fields

*For any* layout and any frame with Drawn_Intensity 0, each letter A–Z, YES and NO in the `SceneFrame` is centred on its `board.ts` field centre × `scale` + the Board's top-left corner, at a letter font size of at least 48 Board units. *For any* Drawn_Intensity, only the 17 letters picked for the Round have a Letter_Jitter offset. No Spelled_Letter, YES, NO, hold mark or wrong flash has one.

**Validates: Requirements 5.7, 8.2, 12.12**

### Property 13: The blanks row shows exactly the Spelled_Letters

*For any* Round_State while Playing, the `SceneFrame` has exactly `name.length` underlines, and letter `n` of the Spelled_Letters above underline `n` and above no other underline. A wrong Lock adds no letter.

**Validates: Requirements 8.7, 8.8**

### Property 14: Dark_Letters are dull only when unlit

*For any* Round_State while Playing and any Screen time, each Dark_Letter has the Theme's `darkLetter` colour and no glow when the time is at or after Lit_Until. Otherwise it has the same colour, glow and size as the other letters.

**Validates: Requirements 8.9, 8.10**

### Property 15: The hold mark fills from the bottom

*For any* Round_State and Screen time, the hold mark is drawn only when `holdMark` returns a letter. Its fill height is the field height × `min(1, hold.ms / LOCK_HOLD_MS)`, measured from the field's bottom edge. It has height 0 at a hold of 0.

**Validates: Requirements 8.11**

### Property 16: Red shows only where allowed

*For any* `SceneFrame`, the Theme colours `danger`, `heart`, `heartDull`, `wickEmber` and `redEdge` are used only by the wrong Lock flash, the Cost_Text, the Heart, the Red_Edge_Pulse and the Wick_Ember. The letters, YES, NO, moon, divider, blanks, Spelled_Letters and hold mark never use them.

**Validates: Requirements 8.13**

### Property 17: The room is never still

*For any* Screen time t ≥ 0 and any Drawn_Intensity in [0, 1], the Fog offset or at least one Dust_Mote position at t + 500 ms differs from its position at t by at least 1 Scene_Unit.

**Validates: Requirements 7.4**

### Property 18: Shake, jitter and tremble stay within their Blends

*For any* time and any Drawn_Intensity in [0, 1], the Board_Shake shift is at most `blend(0, BOARD_SHAKE_FRENZY, i)` and its turn at most `blend(0, BOARD_SHAKE_FRENZY_DEG, i)`. Each jittering letter's shift and turn are at most `blend(0, LETTER_JITTER_FRENZY, i)` and `blend(0, LETTER_JITTER_FRENZY_DEG, i)`, and its loop length lies in [170, 290] ms. The Pointer_Tremble shift is at most `blend(0, POINTER_TREMBLE_FRENZY, i)`. At Drawn_Intensity 0, all of them are 0.

**Validates: Requirements 9.6, 12.2, 12.11**

### Property 19: Per-Round picks depend only on the seed

*For any* seed, `pickJitter` returns 17 distinct letters A–Z and `crackPaths` returns 3 paths, each starting on a Board edge. Calling them again with the same seed gives deep-equal results.

**Validates: Requirements 12.3, 12.5**

### Property 20: Blackouts follow their plan

*For any* seed and Round start time, the Blackouts of `blackoutPlan` are 3800 to 4800 ms apart, the first is at least 3800 ms after the Round start, each is one dip that lasts 80 to 100 ms, and each dip's depth lies in 55–78 %. Equal arguments give equal plans.

**Validates: Requirements 12.7**

### Property 21: The wax shows the Candle_Time

*For any* Candle_Time (including negative, NaN and ±Infinity), the drawn wax height is the Stub height + (full height − Stub height) × `clamp01(candle / CANDLE_START_MS)`, with NaN counted as 0. The flame, Glow and Board_Light are drawn exactly when the Candle_Time is above 0.

**Validates: Requirements 10.2, 10.7**

### Property 22: The Glow stays in its range

*For any* cycle position and Drawn_Intensity, `glowLevel` lies between `blend(72, 30, i)` and 100 percent. At Drawn_Intensity 0 it takes only the `GLOW_CALM_STEPS` step levels. At Drawn_Intensity 1 it is the smooth curve.

**Validates: Requirements 10.4**

### Property 23: The Heart pulses once per Beat

*For any* frame sequence while Playing:

- exactly one Heart_Pulse starts in each frame that reaches one or more new Beats, and none in any other frame;
- each Heart_Pulse has both its scale change and its glow change (the glow is never left out);
- during a pulse, the scale stays between 1 and the peak scale, and the glow between resting and the peak glow, with both peaks being the Blends at the starting frame's `drawnI`;
- both are back to rest once `PULSE_SHARE_OF_BEAT × BEAT_INTERVAL_MS` has passed since the Beat;
- with no pulse running, the scale is 1 and the glow is resting.

**Validates: Requirements 11.1, 11.2, 11.3**

### Property 24: The Ghost_Figure rises, then floats

*For any* time since the Won Phase started, `ghostRise` gives an offset and an opacity. During the first 2400 ms both grow from 0 (to 60 Scene_Units and to `GHOST_OPACITY`) and never fall. From 2400 ms on, the opacity is `GHOST_OPACITY` and the offset stays within 60 ± 7 with no jump at 2400 ms.

**Validates: Requirements 13.1, 13.7, 13.8**

### Property 25: The Ghost_Figure covers no text it must not cover

*For any* time since the Won Phase started and any layout, the Ghost_Figure's bounding box (its faded lower edge included; its halo ends above the Ghost_Name row, task 13.8) does not overlap the Ghost_Name row, the Won text or the "Play again" box, and lies inside the window.

**Validates: Requirements 13.4**

### Property 26: Seat_Rows list the seats as specified

*For any* Player list of 0 to 8 Players with distinct Slots from 1 to 8 and any statuses, and any `live` and `gone` sets of ids:

- `seatRows` gives one row per Slot 1–4 and one row per Player in Slots 5–8 (Players in `gone` left out), in ascending Slot order;
- a row holds its Player's name and status, or `null` for an empty Slot 1–4;
- the Phantom_Mark flag is true exactly for Players in `live`.

**Validates: Requirements 6.5, 6.6, 6.14, 6.16, 15.8**

### Property 27: Phantom_Namer gives valid, distinct names

*For any* Player list of 0 to 8 accepted Player_Names (including names from the Phantom_Name_List and "Phantom N" names in any letter case), a Phantom count from 0 to 2 and any random values:

- `phantomNamer` returns exactly that many names;
- every name is accepted unchanged by `checkName`;
- every name differs from the others and from every listed name, compared case-insensitively;
- when the free list names run out, the rest are "Phantom N" with the lowest free N.

**Validates: Requirements 16.4, 16.5**

### Property 28: Phantom_Namer matches its model

*For any* arguments as in Property 27, `phantomNamer` returns the same names in the same order as a reference model that, for each Phantom, takes the free names in list order and picks index `floor(r × free.length)`. So equal arguments give equal results, and each free name has an equal share of [0, 1).

**Validates: Requirements 16.3, 16.7**

### Property 29: Every listed name can be picked

*For any* name in `PHANTOM_NAME_LIST`, there is a random value r in [0, 1) for which `phantomNamer([], 1, [r])` returns that name.

**Validates: Requirements 16.6**

### Property 30: The Guide_Dial shows the tilt

*For any* Tilt_Value with each axis from −90 to 90, `dialPlace` returns a point inside the rim (rim included). It is the centre for `[0, 0]`. It lies in the direction of `(x, y)` (right for x > 0, below for y > 0). It is at the inner circle's radius when the tilt size equals `TILT_DEAD_ZONE`, and at the rim for every tilt size at or above `TILT_FULL_SPEED`. Its distance from the centre never falls when the tilt size grows.

**Validates: Requirements 18.2, 18.3**

### Property 31: The Guide's tilt passes through unchanged

*For any* sequence of Tilt_Values that the kit Tilt_Input hands to the Game_Phone, the values passed to `link.setInput` are the same values in the same order. The Guide_Dial adds no `setInput` or `sendEvent` call.

**Validates: Requirements 18.5, 22.7**

### Property 32: Host payloads round-trip and the parser is exact

Replaces Property 17 of the spirit-board design.

*For any* valid `HostMsg`, including `roles` with and without `i`, `wrong` and `intensity` with `i` from 0 to 20, `parseHostMsg(JSON.parse(JSON.stringify(msg)))` deep-equals `msg`. *For any* JSON value and any valid payload with one change, `parseHostMsg` does not throw and returns `null` exactly when a reference predicate rejects it. The changes cover a field added, removed or retyped; `i` fractional, negative, above 20 or present without `"guide"` in `r`; and `c`, `n` or `m` present without `"seer"`. No valid `wrong` or `intensity` message has a field other than `k` and `i`.

**Validates: Requirements 20.8, 20.11, 20.14**

### Property 33: Intensity_Notices are spaced and carry the latest value

*For any* sequence of rounded Intensity values (0 to 20) at increasing tick times, folding `noticeStep` from the deal's notice:

- two sends are at least `NOTICE_GAP_MS` apart;
- each send carries the value of its own tick, and that value differs from the last sent one;
- a value that differs from the last sent one is sent no later than the first tick at or after the last send + `NOTICE_GAP_MS`, unless the value has gone back to the sent one by then.

**Validates: Requirements 20.7**

### Property 34: The phone answers the notices only where it should

*For any* sequence of phone events (`joined`, and private or broadcast payloads from a pool with `wrong`, `intensity`, `roles` with and without `i`, broken payloads and all older kinds):

- `nextPhoneView` sets `sting` exactly for a broadcast `wrong` while the view is a Role_View or the Watcher_View;
- it reports `intensity` exactly for a readable private `intensity` or a `roles` message with `i`, with the value `i / 20`;
- a notice never changes the view.

The Intensity that `phone.ts` keeps is the latest reported value since the latest `joined`, or 0 before the first one.

**Validates: Requirements 20.4, 20.6, 20.11**

### Property 35: A Whisper plays only for a new Fake_Clue

*For any* shown Clue_Set (or none) and any received Clue_Set, `newFakeClue` is true exactly when the received set holds a Fake_Clue whose text is not the text of any Fake_Clue in the shown set. The same set received again always gives false.

**Validates: Requirements 20.3**

### Property 36: Phantom_Bots ignore the new notices

Extends Property 19 of the spirit-board design.

*For any* sequence of payloads as in that property with `wrong` and `intensity` messages mixed in, the acts of `botReceive` and `botDue` are the same as for the sequence with those messages removed.

**Validates: Requirements 20.12**

### Property 37: The Planchette sits on the drawn Pointer

*For any* frame while Playing, the Glass_Window centre in the `SceneFrame` equals the drawn Pointer plus the Pointer_Tremble offset, inside the Board_Shake transform. The Planchette is upright, with no turn other than the Board_Shake's.

**Validates: Requirements 9.2**

### Property 38: Small bright and red effects stay under the counted area

*For any* window width from 1280 to 3840 and height from 720 to 2160 CSS pixels:

- the sum of the Screen footprints of the wrong Lock flash, the Candle_Flicker and the four dark effects (`screenFootprint` for `wrong-flash`, `candle-flicker`, `heart-glow`, `red-edge`, `crack-glow` and `wood-face`) is below `FLASH_FIELD_SHARE × (W / 3) × (H / 3)`, so `countsAsFlash` is false for any frame that starts only these effects;
- `fieldCover` of the red parts of all Screen red effects other than the Blackout and the jump scare together (`screenRedParts` for `red-edge`, `heart`, `heart-glow`, `crack-glow`, `wrong-flash`, `cost-text` and `wick-ember`) is below `FLASH_FIELD_SHARE × (W / 3) × (H / 3)`, so `countsAsRedFlash` is false for any frame without a Blackout or the jump scare;
- `fieldCover` is never below the true largest cover, checked against a brute-force scan of field places on a 1-pixel grid for generated small sets of boxes;
- the Red_Edge band of width `redEdgeW` along each window edge overlaps neither the Board's box nor the Planchette box (`planchetteBox`: the 132 × 168-unit body, its top 54 units above the Glass_Window centre, plus the 15-unit shadow margin on every side) at any Pointer position on the Board, moved by any Pointer_Tremble offset and any Board_Shake shift and turn up to their Frenzy_Values.

**Validates: Requirements 4.1, 4.7, 4.11, 4.13**

### Property 39: Dark effects stay under the counted change

*For any* level pair `a1`, `a2` within an effect's level range at any Drawn_Intensity, and *for any* under-colour that the effect can cover, the Relative_Luminance change `|relLum(over(c, a2, u)) − relLum(over(c, a1, u))|` is below `FLASH_MIN_CHANGE` (0.1). The effects, colours, ranges and under-colours are:

- Red_Edge_Pulse: `redEdge`, opacity 0 to `RED_EDGE_PEAK_FRENZY`, over `room`, `room` with `fog` at up to `FOG_OPACITY_FRENZY`, and both of those lit by `glow` at up to `BOARD_LIGHT_OPACITY`;
- Heart_Pulse glow: `heartGlow`, opacity from `HEART_RESTING_GLOW` to its Frenzy peak, over the same room under-colours;
- Crack lines and Crack glow: `crack` at up to `CRACK_OPACITY_FRENZY` and `crackGlow` at up to `CRACK_GLOW_FRENZY`, over `wood`;
- Wood_Face: `woodFace` at up to the loop peak (95 %), over `wood`;
- Heart_Button glow: `heartGlow`, opacity from `HEART_RESTING_GLOW` to its Calm peak, over `phoneBg` and `phoneGlow`.

In the same runs, `screenFootprint` and `phoneFootprint` give these effects no more than the Dust_Mote area (0 on the phone).

**Validates: Requirements 4.7, 4.1, 4.2**

### Property 40: The Red_Edge_Pulse alone keeps the red flash limit

*For any* Drawn_Intensity path from 0 to 1 (held steady or changing inside the span), any Beat start times on the Screen clock 1000 ms apart, any sequence of wrong Locks at least `LOCK_HOLD_MS` apart, a window of 1280 × 720 or 1920 × 1080, and any whole-millisecond span `[s, s + 1000)` with `s ≥ 0`, drawing one Red_Edge_Pulse per Beat with `redEdgeColour` and no skip, delay or hold, the frames that count as a Red_Flash_Cycle (`countsAsRedFlash` of the `red-edge` parts, with the `wrong-flash` parts added in a frame that starts a wrong Lock flash) number at most 3 within the span. This holds for the Red_Edge_Pulse alone and together with the wrong Lock flashes. With the starting values the count is 0, and the band's colour at the Frenzy peak is a Saturated_Red with a Red_Measure change above 20, so the test shows that the area rule, not the colour, keeps it from counting.

**Validates: Requirements 4.14, 4.13**

### Property 41: Warm light and the uncounted red glows never reach Saturated_Red

*For any* opacity `a` from 0 up to that colour's opacity cap (1 when the list below names no cap) and *for any* under-colour `u` in the effect's list, `redShare(over(c, a, u)) < RED_SATURATED_SHARE` (0.8), and `redShare(c) < 0.8` for the colour alone. The colours and under-colours, read from the Theme, are:

- the Glow and the Board_Light: `glow`, over `room`, `room` with `fog` at up to `FOG_OPACITY_FRENZY`, `wood`, `phoneBg` and `phoneGlow`;
- the flame of the Candle, the Lobby_Candle, the Seat_Candles and the join form candle: `flameOuter`, `flameMiddle`, `flameCore` and `flameBase`, over the same list and over `glow` at up to `BOARD_LIGHT_OPACITY` on each of them;
- the hold mark: `ember`, over `wood` and over the Crack glow (`crackGlow` at up to `CRACK_GLOW_FRENZY` over `wood`);
- the Crack glow: `crackGlow` at opacity up to `CRACK_GLOW_FRENZY` only, over `wood`, `crack` over `wood` at up to `CRACK_OPACITY_FRENZY`, and `wood` lit by `glow` at up to `BOARD_LIGHT_OPACITY`;
- the Screen Heart glow: `heartGlow` at opacity up to `HEART_RESTING_GLOW × (1 + HEART_PEAK_GLOW_FRENZY_PCT / 100)` only, over `room` and `room` with `fog` at up to `FOG_OPACITY_FRENZY`.

On failure the test names the Theme entry, the under-colour, the opacity and the red share. Because these mixes are never a Saturated_Red, no change of these effects can make a Red_Flash_Cycle, so the red model gives the Heart glow and the Crack glow a red footprint of 0 and gives the Glow, the Board_Light, the flame and the hold mark none at all.

**Validates: Requirements 4.10, 4.13**

### Property 42: A long frame gap never makes the Drawn_Intensity jump

*For any* frame sequence with gaps from 0 to 60000 ms, and *for any* frame in it that is not the first frame of a new Round, the frame's `drawnI` differs from the previous frame's `drawnI` by at most `MAX_FRAME_MS / INTENSITY_EASE_MS + EASE_SNAP_TOLERANCE`, and every cycle position equals `wrap01(previous + min(gap, MAX_FRAME_MS) / loop)` for that frame's loop length (unchanged for a gap of 0). Tested in `games/spirit-board/screen-frame.test.ts`.

**Validates: Requirements 3.15, 3.7, 2.8**

### Checks that are not properties

These run once per `vitest --run` as plain tests, because their input does not vary:

- source text of the Game_Folder: no colour literal or font family name outside `theme.ts` (Requirement 1.2);
- source text of the files of Requirement 2.3: no banned number literal (Requirement 23.14, rule in "Decisions");
- the Theme: luminance and contrast checks of the Data Models table (Requirements 1.3, 7.5, 8.9, 14.3 to 14.5, 17.13);
- `theme.ts` imports and contents (Requirements 1.12, 23.13);
- Font_Folder contents and no other origin (Requirements 1.7, 1.8, 23.12);
- `rules.ts` unchanged and `board.ts` fields unchanged (Requirement 23.4);
- `package.json` and the lockfile with no new package (Requirement 23.5);
- no image or audio file other than exactly `clients/public/scare/scare-face.jpg`, and no encoded image or audio data (Requirement 23.8);
- no trademark name (Requirement 23.7);
- Motion_File orders and limits (Requirements 2.1, 2.9, 3.14);
- the two game HTML pages: inline `<body>` background equal to `THEME.colours.room` and no other colour (Requirements 1.13, 23.15).

## Error Handling

| Situation | Handling | Requirement |
|---|---|---|
| A font fetch fails, the bytes are not a font, or `FontFace` is missing | Caught in `loadThemeFonts`. The face is never added, so the text stays in the Fallback_Fonts. No message shows. | 1.10 |
| A font finishes loading mid-Round | DOM text changes at once. The canvas sets the font and measures again in the next frame. The cached letter images are re-made. | 1.6 |
| No Web Audio on the Screen, or the unlock throws | No Ambience is made and the frame skips every sound. The Start press goes on, and the jump scare still shows for `JUMP_SCARE_MS`. | 14.2, 19.6 |
| `audio.loop` throws for the Ambience | Caught. The Ambience stays `null`. Heart, "wrong" and scare sounds still play. | 19.7 |
| `audio.play` throws | Caught for each sound. The drawing goes on. | 19.5 |
| The phone's Sound_Status is not "granted" or its context is not running | No Thump, Chime, Whisper, Rumble or Sting. Nothing is queued for later. Views, inputs and the Short_Buzz work as usual. | 20.9, 21.5 |
| No `navigator.vibrate` and the switch trick fails | The kit Tap_Haptic already swallows errors. The Heart_Button, the Thump and the Tap_Event go on. | 21.6 |
| No `navigator.vibrate`, or it throws, on the Lost Phase | No Scare_Buzz, no switch haptic, no error. The End_View shows as usual. | 21.8 |
| `wrong` or `intensity` message that does not parse, or in the wrong view | `nextPhoneView` keeps the view and plays nothing. A readable `intensity` is still kept for later. | 20.11 |
| Wrong Lock and Lost in the same tick (different sub-steps) | Only the end broadcast. No Wrong_Notice, because the Phase is Lost when the Round_Host sends. | 20.5, 20.15 |
| Window smaller than 1280 × 720 | The layout still gives finite boxes. Parts may overlap. The Round goes on. | 5.11 |
| Window size changes during a Round | The next frame lays out again. The Round_State, Candle_Time, Pointer, cycle positions and the Ghost_Figure's point in its rise all stay. | 5.6, 13.9 |
| Very long gap between frames (tab in the background, laptop sleep) | `dt` is capped at `MAX_FRAME_MS` (100 ms) for the Ease and for every cycle, so the Drawn_Intensity moves by at most 100 / 600 in that frame and no cycle skips ahead (Property 42). The Flash_Guard counts by real time, so a long gap only frees span room. Several Blackouts that came due during the gap give one dip at most. On a phone, overdue Fake_Tell flicks merge into one, and the flick gate keeps it at least 1000 ms after the last flick. | 3.11, 3.15, 4.1, 4.2, 4.9 |
| Screen_Shell has no Room_Code or the server is full | The QR_Card shows its texts with no QR code and no code. The "server full" message shows in the Lobby. | 6.13 |
| A Phantom is kicked but the Player list still holds it | `seatRows` leaves it out from the next frame through `phantoms().gone`. | 15.8 |
| "Play again" pressed twice | The first press hides the button and disarms it. The second press does nothing. | 15.7 |
| Room lost during a Round | While Playing, the Round_Status_Line shows the status text; in Won and Lost it is hidden. "Try again" is offered in the Lobby only. | 5.8 |

## Testing Strategy

### Approach

- **Property tests** cover Properties 1–42 with fast-check, which the project already pins (`"fast-check": "4.10.2"` in `devDependencies`). No package is added (Requirement 23.5). Each property is one `it(...)` running `fc.assert(fc.property(...), { numRuns: 100 })` or more. Each has the comment tag `Feature: spirit-board-look, Property N: <title>`, and its title holds the criterion numbers it validates (Requirement 23.1).
- **Unit tests** cover the examples and edge cases of the prework: the Motion_File values, the Phase table of `scenePartsFor`, the first frames after Won → Lobby → Playing, the font loader with fakes, the Lobby and Round DOM with the fake `Document` of `games/spirit-board/screen.test.ts`, the phone parts with the fake `Document` of `phone.test.ts`, the Round_Host notices, and the kit loop with a fake `AudioContextLike`.
- **Source-text checks** in `tests/` read files with `node:fs` and reuse `maskSource` and `withoutComments` from the existing test files.
- **The Look_Check** covers drawing, sound and frame rate (Requirements 23.9, 23.10).
- `tsc --noEmit` and `vitest --run` from the repository root, exit code 0, nothing skipped or marked todo (Requirement 23.3).

PBT fits the pure core well: Blend, Ease, Intensity, the guards, the layout, the motion paths, Seat_Rows, Phantom_Namer, Guide_Dial, the wire parser and the notice timing are pure functions over large input spaces. The DOM, canvas output and audio get example tests and the Look_Check instead.

### Generators (games/spirit-board/test-arbitraries.ts)

New generators: `calmFrenzyArb`, `intensityArgArb` (with NaN and ±Infinity), `frameSeqArb` (frame gaps, window sizes, Phase path), `drawnIPathArb`, `screenRunArb`, `phoneRunArb`, `levelPairArb` and `underColourArb` (per dark effect, from the lists of Property 39, and per warm colour and uncounted red glow, from the lists of Property 41), `beatTimesArb` (Beat start times 1000 ms apart from any first time) and `wrongLockTimesArb` (at least `LOCK_HOLD_MS` apart) for Property 40, `boxSetArb` (1 to 6 small boxes in a small display) for the `fieldCover` check of Property 38, `windowArb` and `smallWindowArb`, `playerListArb` with `live` and `gone` sets, `acceptedNameArb`, `tiltArb`, `hostMsgArb` with one-change mutations, `noticeSeqArb`.

The two run generators produce only what the game can produce (Requirements 4.1 and 4.2), and nothing else:

- `screenRunArb` drives the real Rules. It builds 1 to 3 Rounds with `startRound`, each ended by Won or Lost and then "Play again". Between frames it feeds Rules inputs (tilt paths, taps, shakes), so wrong Locks, Off_Beat_Taps, Missed_Beats, Beats and the change to Lost come from the Rules themselves. That makes wrong Locks at least `LOCK_HOLD_MS` apart, Beats exactly `BEAT_INTERVAL_MS` apart on the Screen clock, at most one Missed_Beat per Beat, and at most one change to Lost per Round with no trigger after it. Frame gaps are 0 to 1500 ms, chosen apart from the Rules' 20 ms ticks, so frames reach Beats at any times. The window is 1280 × 720 or 1920 × 1080. Seeds come from fast-check.
- `phoneRunArb` picks one Role combination the deal can give (Guide, Seer, Medium, Keeper, Guide and Seer, Medium and Keeper) and a page of 360 × 640 or 430 × 932. It then builds the messages for that phone: Medium_Signals with gaps of at least `SHAKE_WINDOW_MS`; Clue_Sets where any 2000 ms holds at most two different ones (repeats of the shown set allowed at any time); one Beat_Cue per Beat, each with its own arrival delay from 0 to 2000 ms; and Wrong_Notices and Intensity_Notices at any times.

### Test files

Replaces the old "Test files" table for the files named here. Every other row stays.

| File | What it covers |
|---|---|
| `games/spirit-board/blend.test.ts` | Properties 1, 2, 4 |
| `games/spirit-board/intensity.test.ts` | Property 3; examples for 3.3, 3.4 and 3.9 |
| `games/spirit-board/motion.test.ts` | Motion_File values (2.1), loop orders (2.9), `INTENSITY_EASE_MS ≤ JUMP_SCARE_MS` (3.14), turn values inside their ranges, Frenzy sound levels above Calm (12.8) |
| `games/spirit-board/colour.test.ts` | Property 41 (reads the Theme); `relLum` and `contrast` on known WCAG values (black, white, mid grey); `over` at alpha 0 and 1; `linearRgb` at the 0.04045 break; `redShare` and `redMeasure` of pure red (1 and 320), white (1/3 and 0) and black (0 and 0); `isSaturatedRed` true for `redEdge`, `danger` and `heart`, false for `glow`, `ember` and every flame colour (4.13) |
| `games/spirit-board/flash-guard.test.ts` | Properties 7, 8, 38, 39, 40; red examples: a frame with a Beat and a wrong Lock flash counts as no Red_Flash_Cycle at 1280 × 720 and 1920 × 1080 (4.11); with a Red_Edge band made 4 times wider, Beat frames count as red, and with two of them in a span a due Blackout is skipped while every Beat pulse still starts (4.8, 4.11); Beat_Cues at 0, 520 and 900 ms give Heart_Button pulse starts at 0 and 520 only (4.12); the Red_Edge colour at the Frenzy peak is a Saturated_Red (4.14); other examples: a wrong Lock frame (wrong flash plus Candle_Flicker) counts as no Flash_Cycle at 1280 × 720 and 1920 × 1080 (4.7); a Blackout due in a span that already holds 2 counted starts is skipped and the next one keeps its time (4.8); a dark effect whose colour is changed to white gets its whole box as footprint (4.7); a flick due 500 ms after the last one waits until 1000 ms (4.9) |
| `games/spirit-board/scene-layout.test.ts` | Property 11; examples at 1280 × 720 and 1920 × 1080; 5.10 (no Phase input) |
| `games/spirit-board/motion-paths.test.ts` | Properties 10, 17, 18, 19, 20, 22, 24; Smoke_Wisp timing examples (10.5, 10.8) |
| `games/spirit-board/screen-frame.test.ts` | Properties 5, 6, 9, 12, 13, 14, 15, 16, 21, 23, 25, 37, 42; examples: `scenePartsFor` for each Phase (5.1, 13.3, 14.3–14.7, 15.1); first Round frame (3.13, 15.4, 15.5); Won → Lobby clean frame (15.2, 15.6); resize (5.6, 13.9); wrong flash timing (8.12); Lost after the scare with "Play again" in the same frame (14.8) |
| `games/spirit-board/seat-rows.test.ts` | Property 26 |
| `games/spirit-board/lobby-view.test.ts` | 6.1–6.4, 6.8, 6.12, 6.13, 6.17: QR_Card parts, `drawQr` called with the URL, Option_Row buttons with `aria-pressed`, Reserved_Row empty, hidden Option_Row keeps its space |
| `games/spirit-board/round-view.test.ts` | 5.2, 5.8, 13.6, 15.7: corners, status text joined in full, "Play again" hides in its handler and ignores a second press |
| `games/spirit-board/screen.test.ts` | Changed: the Start handler unlocks, then starts one Ambience (19.1, 19.2); no Web Audio and a throwing loop (19.6, 19.7, 14.2); link events draw nothing until a frame (22.1, 22.2). Radio cases become Option_Row button cases. |
| `games/spirit-board/phantom-names.test.ts` | Properties 27, 28, 29; the list rules (16.1) |
| `games/spirit-board/wire.test.ts` | Property 32; examples for `wrong`, `intensity` and `roles` with `i` |
| `games/spirit-board/round-host.test.ts` | Property 33 (`noticeStep`); examples: Phantom names come from the namer (16.2); `phantoms()` live and gone (16.10); one Wrong_Notice per wrong Lock and none for an ended report (20.5); the Intensity_Notice after the Guide's Roles message, to the Guide only (20.7, 20.8); the Guide's State_Request reply has `i` (20.14); no notices in Lobby, Won or Lost (20.15) |
| `games/spirit-board/phantom-bot.test.ts` | Property 36 |
| `games/spirit-board/phone-view.test.ts` | Properties 34, 35 |
| `games/spirit-board/guide-dial.test.ts` | Property 30 |
| `games/spirit-board/grant-dots.test.ts` | 17.6, 17.11: three distinct looks; all 12 accessible names; 17.5, 17.7: a granted dot is hidden, the row is gone when all four are granted (task 20.18) |
| `games/spirit-board/phone.test.ts` | Property 31; examples: Role_Headers per held Role in order (18.1); Clue_Cards and turns (18.6); Clue_Blink on the list, restart with no new dip (18.9, 4.9); Spirit_Glass follows `onFlash` and ignores shakes (18.10, 18.11, 18.16); Heart_Button pulse on Beat_Cue with no sound or haptic (18.14); Thump, Chime, Whisper, Sting and Rumble calls, and none without sound (20.1, 20.2, 20.9, 20.10, 20.13); no `vibrate` for any message except the Scare_Buzz on Lost from a Role_View or the Watcher_View (21.3, 21.7, 21.8); dial redrawn at most once per frame (22.8) |
| `games/spirit-board/fonts.test.ts` | 1.5, 1.10: no `fonts.add` before `load()` resolves; a failed fetch or load adds nothing and throws nothing |
| `games/spirit-board/look.test.ts` | Changed: the CSS starts with the `[hidden]` rule (15.3); every `var(--…)` that the CSS uses has an entry in `themeVars()`; both stacks come from `THEME.fonts` (1.1, 1.4) |
| `kit/outputs/audio.test.ts` | `play` with a level; `loop` builds nodes, ramps with `setTargetAtTime`, stops and disconnects (19.8) |
| `kit/outputs/tap-feedback.test.ts`, `signal-output.test.ts`, `kit/inputs/tap-input.test.ts` | A chosen sound is played. With none, `TAP_SOUND` and `SIGNAL_SOUND` play as before. |
| `kit/outputs/flash.test.ts`, `clients/phone/away-overlay.test.ts` | The inline style uses the CSS variable with today's colour as fallback (1.11) |
| `clients/phone/shell` tests (new, `clients/phone/shell.test.ts`) | With `grantDots`: four dots after the Start_Tap, none before, updates on wake-lock and sound changes (17.5, 17.7, 17.10). Without it: the four grant lines as today (17.9). The join header comes before the form (17.4). |
| `tests/spirit-board-look-files.test.ts` | The "Checks that are not properties" list, including the HTML body background check (23.15) |
| `tests/spirit-board-files.test.ts` | Changed: the background check reads `THEME.colours.room` and checks that each page's body background equals it |

### Existing tests that change

Requirement 23.3 lets these tests change or be replaced, because this spec replaces what they check. Each changed or new `describe` or `it` title names the criterion in the right-hand column.

| Existing test | What happens to it | Title names |
|---|---|---|
| The "Phantom N" name cases in `phantom-names.test.ts` and `round-host.test.ts` | Replaced by Properties 27 to 29 and the Round_Host naming example | 16.2, 16.3, 16.4 |
| The cases that show the player list in Won and Lost (`screen.test.ts`) | Now check that the Round_Screen hides the player list | 5.1 |
| The grant text line cases of the Game_Phone (`clients/phone` shell and `phone.test.ts`) | Now check the Grant_Dots on the Game_Phone; the demo cases keep the lines | 17.5, 17.9 |
| `games/spirit-board/board-draw.test.ts`, "hold mark (5.7)" | Moved to `screen-frame.test.ts`, Property 15 | 8.11 |
| `board-draw.test.ts`, "blanks (5.8)" | Moved to `screen-frame.test.ts`, Property 13 | 8.7, 8.8 |
| `board-draw.test.ts`, "Candle (8.8)" | Moved to `screen-frame.test.ts`, Property 21 | 10.2, 10.7 |
| `board-draw.test.ts`, "what the screen shows" (Ghost_Name in Won and Lost, text only letters, Dark_Letters, scaling, heart enlarges) | Moved to `screen-frame.test.ts`: the Phase table, Property 14, Property 11 and Property 23 | 5.1, 13.3, 14.5, 8.9, 8.10, 5.4, 11.3 |
| `board-draw.test.ts`, "wrong flash (5.13)" | Moved to `screen-frame.test.ts`, the wrong flash timing example | 8.12 |
| `board-draw.test.ts`, "Candle_Flicker (8.15)" | Moved to `screen-frame.test.ts` and `motion-paths.test.ts`, Properties 9 and 10 | 10.6, 4.3 |
| `board-draw.test.ts`, "Cost_Text (8.17, 8.18)" | Moved to `screen-frame.test.ts`; the place check uses the Cost_Text box | 10.9 |
| `board-draw.test.ts`, "ghost reveal on Won (9.4)" | Moved to `screen-frame.test.ts` and `motion-paths.test.ts`, Properties 24 and 25, and the Lost text example | 13.1, 13.3, 14.6 |
| `look.test.ts`, "uses the dark page background" | Reads `THEME.colours.room`; the luminance check moves to `tests/spirit-board-look-files.test.ts` | 1.3 |
| `look.test.ts`, "has the Fake_Tell flicker class and the heart pulse class" (250 ms, scale 1.25) | Checks the classes use `--m-heart-peak`, `--m-pulse-ms` and the Fake_Tell variables | 18.14, 18.7 |
| The radio button cases of `screen.test.ts` | Become Option_Row button cases | 6.8 |
| The `role-block` markup cases of `phone.test.ts` | Become Role_Header cases | 18.1 |
| The heart-pulse timer cases of `phone.test.ts` | Check the `pulse` and `pulse-glow` classes and their timer | 18.14 |
| The background colour check in `tests/spirit-board-files.test.ts` | Compares each HTML body background to `THEME.colours.room` | 1.13, 23.15 |

The case "loads no other stylesheet" in `look.test.ts` keeps holding unchanged (Requirement 1.9).

### Look_Check

The checklist file is `.kiro/specs/spirit-board-look/look-check.md`. It has one line per criterion number of Requirements 5 to 14, 17 to 20 and 22.6, with a pass or fail field and the setup of Requirement 23.10:

- Game_Screen at 1280 × 720 and 1920 × 1080: Lobby; Playing with 0 letters; Playing with one letter left; Won; Lost.
- Game_Phone on a real iPhone and a real Android phone in portrait, in every view of Requirement 17.1 and every Role_View combination of Requirement 18.15.
- Game_Phone at 360 × 640 in portrait.
- The frame rate check of Requirement 22.6: 1920 × 1080 in the latest Chrome on the user's laptop, 4 Role_Holders, one letter left, frames counted per second for 10 s.

## Decisions

Things the requirements left to design, with the reason for each choice.

- **Font_Folder is `clients/public/fonts/`.** It is Vite's default public folder for the `clients` root, so dev and build serve it at `/fonts/` on the page's own origin with no config change.
- **Fonts load as bytes through `fetch` and `FontFace`.** This gives no invisible-text period, since a family is unknown to the page until it is added. It also does not depend on the MIME type the server sends for `.ttf`, so `server/static-files.ts` needs no change.
- **Font files are TTF from the Google Fonts repository.** The two family folders are the fonts' official release (Requirement 1.7). They ship TTF files and no woff2, so the files are used as released. `OFL.txt` holds the two folders' licence texts: one copy if they are byte-equal, both in full if they differ (see "Font files and the font download task").
- **Colours are hex strings.** `#rrggbb` and `#rrggbbaa` work in canvas and CSS, and a test can parse them. An `rgba(` built in code would itself be a colour literal under Requirement 1.2.
- **CSS gets Theme and Motion values through custom properties.** One `themeVars()` call per page sets them on `<html>`. The CSS text holds only `var(--…)`, so it carries no literal, and Game 2 can swap the palette by swapping the values.
- **Kit colours become CSS variables with today's value as fallback** (`--signal-flash-bg`, `--away-bg`, `--away-fg`). The demo pages never set them, so they look as before (Requirement 1.11).
- **The Screen knows its Phantoms from the Round_Host.** The Round_Host already keeps the ids of the Phantoms it creates. `phantoms()` exposes `live` and `gone`, and the Phantoms send nothing new (Requirement 16.10).
- **The flash model uses footprints, an upper bound.** Measuring every drawn pixel would need a canvas in Node. Instead each Counted_Effect gets the largest area it can change by 0.1 or more in Relative_Luminance, computed from the Theme colours, its level range and the layout. The model can count too much but never too little, so a pass in Node is a pass on the real display.
- **Dark effects are kept dark by design values, not by the guard.** The Heart glow's resting opacity (0.25), the Board_Light opacity (0.35), the Red_Edge band and the draw order were chosen so that every dark effect stays under a change of 0.1 (Property 39). The guard then has nothing to skip but a Blackout, and the Keeper's rhythm on the Heart is never cut.
- **The Screen guard checks only Blackouts.** Requirement 4.8 says the Blackout goes first. With the other optional effects at a footprint of 0, it is also the only one that needs a check. It checks the general list and the red list, and keeps 1 of the 3 span places on each free for the jump scare while Playing. With the starting values, no Blackout is ever skipped, for either rule.
- **The phone gate spaces Fake_Tell flicks by 1000 ms.** With at most 2 Clue_Blinks in a span, 1 flick fills the third place. The Flash comes at most every 3000 ms, and no phone holds both the Medium and the Seer, so no reserve logic is needed.
- **Warm light colours stay below the Saturated_Red share.** Every Theme colour that the Glow, the Board_Light, the flame layers and blue base, and the hold mark use (`glow`, `flameOuter`, `flameMiddle`, `flameCore`, `flameBase`, `ember`) has a red share R ÷ (R + G + B) in Linear_RGB below 0.8, alone and mixed at any opacity over every colour that can lie under it. The Glow and the Board_Light move on a smooth loop all Round, and the flame and the hold mark change every frame. They are the room's light, not danger signals, so they must never count as red flashes, and Requirement 4.10 keeps the Glow and the Board_Light out of the count. With the starting values the largest share is about 0.77 (the outer flame). To keep that margin, `flameOuter` is `#ff9030` instead of `#ff8a2a`, whose share of about 0.78 was close to the limit. The look stays warm orange. Property 41 reads the Theme and checks it.
- **The red rule is met by area, not by dulling the reds.** The Red_Edge_Pulse, the Heart, the wrong Lock flash, the Cost_Text and the Wick_Ember stay Saturated_Reds, because red means danger in this look. Their boxes are kept small enough that together they never cover 25 % of a Flash_Field. That needs a narrower Red_Edge band, `min(16 units, 24 px)` instead of `min(30 units, 48 px)`, a set Heart size and a one-line Cost_Text box. The Crack glow and the Screen Heart glow are kept below the Saturated_Red share instead (`CRACK_GLOW_FRENZY` 0.2), since they cover larger or less predictable areas.
- **The red area test uses `fieldCover`, not the 1/36 total-area test.** The Red_Edge band's total area is larger than 1/36 of the window, but it is thin and spread along four edges, so it never fills a quarter of one Flash_Field. Only a test that places the Flash_Field can show this. The grid-corner bound in `fieldCover` is never below the true value, so the model never counts too few.
- **Heart_Button pulses count as red, and are spaced instead of dimmed.** The Heart_Button is large and red, so each pulse may be a Red_Flash_Cycle. A pulse counts as shown for 500 ms, and a Beat_Cue while it shows re-arms it with no new dip (Requirement 4.9). That gives at most 2 pulse starts per span, plus at most 1 Flash on a Medium-and-Keeper phone. With Beat_Cues 1000 ms apart nothing changes; only bunched cues merge.
- **A Flash_Cycle counts in a span when it starts in that span.** This matches "start in the same drawn frame", and it gives the guard a simple, exact test (`t < floor(c) + 1000`).
- **The Red_Edge_Pulse is drawn above the Planchette and below the Heart and the Candle.** Requirement 9.4 wants the Planchette below it. Drawing the Heart and the Candle on top keeps the band off every bright pixel, so its change stays at about 0.03.
- **The Planchette's size for Requirement 5.5 is measured from the Glass_Window centre.** The window sits near the top, so the body reaches 95 units below the Pointer and only 45 above. The reach of 100 units round the Board is half of the Planchette's box when that box is centred on the Pointer, so Requirement 9.9 holds at every edge.
- **The Cost_Text box is a column.** Requirement 10.9 ties the text's height to the flame, which moves down as the wax burns. The column covers that whole range, and the text is drawn inside it at the current flame height.
- **Number-literal rule for Requirement 23.14.** The test scans the files of Requirement 2.3 with comments and strings masked, except CSS template text, which it scans separately. It flags a TypeScript number literal when it is not 0, 1, 2 (as `2 * Math.PI` or a divisor of 2 for a half), 100, 1000, 180 or 360, and the same statement contains one of these words (case-insensitive): `ms`, `loop`, `period`, `fade`, `alpha`, `opacity`, `angle`, `deg`, `rot`, `turn`, `scale`, `sway`, `jitter`, `tremble`, `shake`, `drift`, `rise`, `float`, `pulse`, `flicker`, `blink`, `count`, `speed`, `duration`, `level`, `gain`. In CSS text it flags any number with the unit `ms`, `s`, `deg`, `turn` or `rad`, any number in an `opacity`, `scale(`, `rotate(`, `translate`, `brightness(`, `animation` or `transition` value, and any `@keyframes` step other than `0%` and `100%`. Layout and shape numbers in drawing code (Board positions, control sizes, bezier points) are not flagged. A false hit is fixed by moving the number to the Motion_File, which keeps the rule strict.
- **"Try again" stays in the Lobby.** The Round_Status_Line is text only (Requirement 5.8). A lost room during a Round shows there as text, and the host can retry after "Play again".
- **The Rumble checks sound when the Guide Role_View is built.** If sound is not available then, no Rumble plays until the next Guide Role_View (Requirement 20.9, "not later").
- **The Seat_Mode choice uses buttons with `aria-pressed`.** Radios are reached by Tab only once per group, and Requirement 6.8 asks that Tab reach each option.

## Risks

Replaces the old "Risks" bullet about placeholder art and sound. The other old bullets stay.

- **Frame rate.** Glows, gradients and 26 jittering letters at 60 fps are the heaviest part. Cached grain and letter images and gradient flames keep the frame cheap. The Look_Check of Requirement 22.6 is the gate. If it fails, cut the Letter_Jitter glow first.
- **Flash model values sit close to their limits.** The small Screen footprints add up to about 31 400 of the 36 889 units² allowed, and the Heart glow is at about half of the 0.1 change. A tuning of the flame size, the Heart glow or the Board_Light can push one over. Properties 38 and 39 then fail and name the effect. The fix is to tune it back, or, for the effects that Requirement 4.8 lets the guard skip, to add a skip check like the Blackout's.
- **Red values sit close to the Saturated_Red share.** The outer flame (about 0.77 at most) and the Screen Heart glow (about 0.78 at its Frenzy peak) are below 0.8 by small margins (the Crack glow, an amber of about 0.70, has a wide margin). Making the flame redder or raising the Heart glow peak makes Property 41 fail. All Screen red parts together use about 73 % of the red area limit, so widening the Red_Edge band past about 24 CSS pixels, or enlarging the Heart or the Cost_Text, can make Property 38 fail. The fix is to tune it back. A wider band would make Beat frames count as red, and since the guard may not hold back a Heart_Pulse's scale change, skipping Blackouts alone may then not keep the limit (Property 7 would fail).
- **Font licence lines.** The test of Requirement 23.12 wants a line that starts with "Copyright". The download task checks this before it commits the files. If the release's licence text does not have such a line, the test or the file needs a decision then.
