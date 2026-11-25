# Design Document: ghost-run-kit-look

## Overview

This design follows `requirements.md` in this folder. It changes only the look of Ghost Run: the Theme values, the font, the page CSS, the canvas draw files, the inline styles of the lobby and end views, and the phone style and SVGs. All paths below are under `games/ghost-run/` unless said.

The mockup CSS is in `mockup-css.css` in this folder, for reference only (the game sets most of it as inline styles). Where this design and the mockup CSS differ, this design wins.

## Architecture

```mermaid
flowchart LR
  TH["theme.ts (PALETTE, SHROUD, FONTS)"] --> DR["screen/draw-*.ts (canvas)"]
  TH --> GF["look/ghost-face.ts (GHOST_FACE, ghostFaceSvg)"]
  GF --> DR
  GF --> LV["screen/lobby-view.ts"]
  GF --> EV["screen/end-view.ts"]
  GF --> PV["phone/views.ts"]
  TH --> LK["look/look.ts (page CSS)"]
  PK["kit/look/phone-kit.ts (phoneKitCss)"] --> PS["look/phone-style.ts"]
  TH --> PS
```

## The idea

- **One world: the graveyard of the lobby picture.** The play view becomes the lobby night: the smiling moon, a violet far hill, a green near hill with a slime-green fog line, grass. Every thing sits where the code draws it today:

| Today | New | Size |
|---|---|---|
| Pin cushion (Obstacle) | Tombstone | 72 x 88 (was about 104 x 96) |
| Spool (the Door) | Gate: stone arch with warm light | 88 x 108 (was about 102 x 100) |
| Pocket icon on the tape | Gate_Icon | same box |
| Button moon | Smiling_Moon | same centre and radius 46 |
| "x" stitch stars | Sparkle stars and dots | same 12 places |
| Linen thread | Moon_Rope | same path, width 4.5 |
| Mustard ruler tape | Moon bar with rounded ends | same box, same ticks |

- **The ghosts** are the kit ghost of the front page logo (round eyes, a smile, pink cheeks, ink outline) in the seat colours, on the TV, in the lobby, at the end and on the phone.
- **Pumpkin means "you act here":** Start, Another run, the flick arrow on the phone. **Moon means "state":** the clock, the room code, the rule numbers, the last stat plate.
- **The Shroud stays the dark scary thing**, darker than the night with a violet rim.

## Font

Kit_Font. `FONTS` in `theme.ts`:

```ts
export const FONTS = {
  titleFamily: "Fredoka",
  textFamily: "Fredoka",
  titleStack: '"Fredoka", "Trebuchet MS", sans-serif',
  textStack: '"Fredoka", "Trebuchet MS", sans-serif',
} as const;
```

`look/fonts.ts`: `FONT_FILES = { kit: "/fonts/Fredoka-Variable.ttf" } as const`; `ensureFonts(doc)` loads one face, `new FontFace("Fredoka", "url(/fonts/Fredoka-Variable.ttf)", { weight: "300 700" })`, adds it to `doc.fonts` after it loaded, and returns a promise that always resolves (same error handling as today).

Every canvas and inline `font` string carries a weight (Fredoka has no 800):

| Use | Old | New |
|---|---|---|
| Lobby title | `72px` title | `700 64px`, line height 72 |
| End title | `112px` title | `700 96px`, line height 112 |
| HUD title | `30px` title, letter-spacing 1px | `600 28px`, letter-spacing `0px` |
| Clock | `30px` title | `700 30px` |
| Start / Another run | `32px` title | `700 26px` |
| Room code | `30px` title, spacing 2px | `700 28px`, spacing `0.06em` |
| Rule number | `26px` title | `700 24px` |
| Stat value | `32px` title | `700 30px` |
| Stat label | `800 18px` text | `600 18px` |
| Rule text | `600 23px` | `500 23px` |
| Tagline, end line | `600` | `500` |
| Gap text | `600 14px` | `500 15px` |
| Name tag (canvas and lobby) | `800 13px` | `600 13px` |
| Notice | `600 18px` | `600 18px` |
| Hints | `600 14px` | `500 14px` |

## Tokens (`theme.ts`)

Token names stay, so the draw files keep their imports; values change. The header comment becomes: "The Theme of the Ghost Run Screen and Phone (kit look): palette, seat colours, Shroud colours, font stacks and the scene shape constants. Every colour is `#rrggbb` or `#rrggbbaa`. This file imports nothing, so tests can read it in Node."

### PALETTE, changed values

| Token | Old | New | Now paints |
|---|---|---|---|
| `denim` | `#2B3F73` | `#2d1a5c` | sky, screen page, end stage |
| `hill` | `#3A5391` | `#40287c` | far hill |
| `farHill` | `#1E2B55` | `#24553a` | near hill (dark green) |
| `plum` | `#2A2350` | `#2f6b3a` | ground (grass), end mound |
| `groundPad` | `#352C63` | `#3a7d44` | ground pads |
| `linen` | `#F3E7CF` | `#f4f0ff` | main text, Team_Marker, eye dot, QR card |
| `linenShade` | `#D9C9A8` | `#c9bfe8` | second text, empty seats |
| `ink` | `#1B1B33` | `#2a1300` | outlines, text on light |
| `mustard` | `#F6BC3A` | `#ffc93c` | seat 2 only |
| `red` | `#D63A45` | `#ff6b6b` | seat 1 only |
| `mint` | `#35B39A` | `#4fd8a8` | seat 3 |
| `skyWhite` | `#D3EAFF` | `#d3eaff` | seat 4 (same colour) |

### PALETTE, new tokens

| Token | Value | Used for |
|---|---|---|
| `snagTint` | `#d63a45` | Snag_Flash tint (the old `red`) |
| `moon` | `#f3d98a` | moon, rope, knots, gap bar, clock, room code, rule bubbles, last stat plate |
| `moonLight` | `#fff6d6` | moon highlight, stars |
| `moonShade` | `#e0b85a` | moon craters |
| `blush` | `#ff9ab0` | cheeks of the ghosts and the moon |
| `pumpkin` | `#ff8a2a` | Start, Another run, phone flick arrow |
| `pumpkinDark` | `#d9621a` | bottom edge of those buttons |
| `slime` | `#8cf06a` | focus ring only |
| `tile` | `#2a1d4f` | stat plates |
| `tilePanel` | `#2a1d4feb` | lobby pills and the rule panel over the picture |
| `tileFoot` | `#221640` | title shadow, QR card edge, disabled Start |
| `tileLine` | `#ffffff14` | panel inner line |
| `pillLine` | `#ffffff30` | disabled Start line |
| `shadow` | `#00000066` | panel shadow, disabled Start edge |
| `stone` | `#8fa3b0` | tombstone, gate |
| `stoneShade` | `#6b7f8c` | shaded side, tombstone cross |
| `grassLight` | `#7fce6a` | ground line, grass tufts |
| `fogGlow` | `#8cf0a0` | glow line on the near hill |
| `gateLight` | `#ffe9b8` | light in the gate |
| `white` | `#ffffff` | ghost highlight arc |
| `star` | `#ffffff99` | end stage star dots, phone page stars |
| `night` | `#1b1038` | phone page bottom |
| `dangerText` | `#ff9d8f` | phone join error text |
| `awayBg` | `#1b1038e6` | phone Away overlay |
| `muteBg` | `#221640ee` | phone Sound button |
| `sheetDim` | `#0a0618b3` | phone kit token (not used by Ghost Run) |

### SHROUD

| Token | Old | New |
|---|---|---|
| `body` | `#17132E` | `#110a24` |
| `dashedOutline` | `#6C5FB0` | `#8a6fd0` (now a solid rim) |
| `patch` | `#2E2559` | `#2E2559` (kept; no longer drawn) |
| `linen` | `#F3E7CF` | `#f4f0ff` |
| `mouth` | `#8A1E3C` | `#8A1E3C` (same) |

Not changed: `LOBBY_ART` (path and shade `#12082673`), `SEAT_NAMES`, `SCENE`, `GHOST_BODY_PATH`, every number in `look/motion.ts`, `look/flash.ts`, `phone/constants.ts` (one new constant is added there, section 7), `constants.ts`.

## Components and Interfaces

### 1. Page and Snag_Flash colour (Requirement 1)

- `look/look.ts` `pageStyleText()`:
  - `h1`: `font-weight: 700`, `color: ${PALETTE.linen}` (was normal, mustard).
  - `button`: `font-family: ${FONTS.titleStack}; font-weight: 700; color: ${PALETTE.ink}; background: ${PALETTE.pumpkin}; border: none;`
  - `button:disabled`: `background: ${PALETTE.tileFoot}; color: ${PALETTE.linenShade};`
  - new `button:focus-visible { outline: 3px solid ${PALETTE.slime}; outline-offset: 2px; }`
- `screen/draw-hud.ts` `drawSnagTint`: `PALETTE.red` → `PALETTE.snagTint`.
- `clients/ghost-run/index.html`: body `style="background:#2d1a5c"`; `clients/ghost-run/phone/index.html`: body `style="background:#1b1038"`.

### 2. Night_Scene (Requirement 2): `screen/draw-scene.ts`, `screen/stage.ts`

Order in `drawBackdrop` stays: sky, stars, moon, far hill, near hill, ground, shadows.

- Sky: `fillStyle = PALETTE.denim; fillRect(0, 0, W, GROUND_Y)`. No felt. Remove `feltFill` and its calls. `makeFeltTile` stays (the screen still passes the tile) but draws no dots (remove the two `dot` calls and `dot` itself). The `felt` parameter of `drawBackdrop` stays (rename to `_felt` only if tsc asks).
- Stars (`drawStars`), same `x` and `y` as today:
  - `i % 3 === 0`: sparkle of radius 6 at (x, y), `PALETTE.moonLight`, `globalAlpha` 0.8. Sparkle path of radius r: `moveTo(0, -r); quadraticCurveTo(0, 0, r, 0); quadraticCurveTo(0, 0, 0, r); quadraticCurveTo(0, 0, -r, 0); quadraticCurveTo(0, 0, 0, -r); closePath(); fill()` after `translate(x, y)`.
  - other stars: `arc(x, y, 1.7, 0, TAU)` fill, `PALETTE.moonLight`, `globalAlpha` 0.6.
  - `STAR_ARM` is removed.
- Smiling_Moon (`drawMoon`), after `translate(MOON.x, MOON.y)`, all flat fills, no gradient:
  1. Halo discs, `PALETTE.moon`: radius 84 at alpha 0.06, radius 70 at 0.08, radius 58 at 0.1.
  2. Disc: radius 46 (`MOON.radius`), `PALETTE.moon`, alpha 1.
  3. Highlight: centre (-9, -9), radius 32, `PALETTE.moonLight` at 0.5.
  4. Craters, `PALETTE.moonShade` at 0.5: (-22, -24) r 6; (25, -20) r 4.5; (20, 27) r 6.5.
  5. Eyes and smile: `strokeStyle = PALETTE.ink`, `lineWidth = 3.2`, `lineCap = "round"`, one path: `moveTo(-19, -3); quadraticCurveTo(-12.5, -12, -6, -3); moveTo(6, -3); quadraticCurveTo(12.5, -12, 19, -3); moveTo(-9, 9); quadraticCurveTo(0, 19, 9, 9); stroke()`.
  6. Cheeks: radius 6 at (-25, 9) and (25, 9), `PALETTE.blush` at 0.6.
  - `MOON` keeps `x`, `y`, `radius`; remove `ringRadius`, `holeRadius`, `holeOffset`.
- Hills (`drawHill`): the far hill is `drawHill(ctx, FAR_HILL_FILL, null, PALETTE.hill, …)` (no dashed line; `FAR_HILL_DASH_DROP` is removed). The near hill is `drawHill(ctx, NEAR_HILL_FILL, NEAR_HILL_TOP, PALETTE.farHill, …)`. When `topPath` is not null, `drawHill` strokes it twice with no translate and no dash: `strokeStyle = PALETTE.fogGlow`, `lineWidth = 22`, `globalAlpha = 0.14`, `stroke(new Path2D(topPath))`; then `lineWidth = 7`, `globalAlpha = 0.3`, stroke again.
- Ground (`drawGround`): `PALETTE.plum` band (no felt); each pad `fillStyle = PALETTE.groundPad; beginPath(); roundRect(x, PAD.y, PAD.width, PAD.height, 14); fill()` with no dashed outline; ground line `strokeStyle = PALETTE.grassLight`, `globalAlpha = 0.5`, `lineWidth = 3`, dash `[12, 9]` (was linen at 0.6).
- Shadows: unchanged.
- `screen/stage.ts` `createStage` without `art` (the end view): `stage.style.background` = the six star dots over `denim`:

```ts
[
  `radial-gradient(2px 2px at 12% 18%, ${PALETTE.star} 50%, transparent 51%)`,
  `radial-gradient(1.5px 1.5px at 30% 8%, ${PALETTE.star} 50%, transparent 51%)`,
  `radial-gradient(2px 2px at 55% 14%, ${PALETTE.star} 50%, transparent 51%)`,
  `radial-gradient(1.5px 1.5px at 72% 26%, ${PALETTE.star} 50%, transparent 51%)`,
  `radial-gradient(2px 2px at 90% 10%, ${PALETTE.star} 50%, transparent 51%)`,
  `radial-gradient(1.5px 1.5px at 44% 30%, ${PALETTE.star} 50%, transparent 51%)`,
  PALETTE.denim,
].join(", ")
```

  With `art` it stays `"transparent"`. Update its doc comment.

### 3. Ghosts, Moon_Rope, Shroud (Requirement 3)

#### New file `look/ghost-face.ts`

Header: "The Kit_Ghost_Face in the 60 x 72 body path space: one set of numbers for the canvas ghosts (screen/draw-ghosts.ts) and the SVG ghosts (lobby, end, phone badge)." It imports only from `../theme.ts`.

```ts
export const GHOST_FACE = {
  eyeX: [21, 39], eyeY: 29, eyeRx: 4.4, eyeRy: 5.6,
  dotDx: 1.4, dotDy: -2, dotR: 1.4,
  smile: { fromX: 24.5, fromY: 39, cx: 30, cy: 44.5, toX: 35.5, toY: 39, width: 2.4 },
  cheeks: [[12.5, 37.5], [47.5, 37.5]], cheekR: 3.6, cheekAlpha: 0.7,
  highlight: { cx: 30, cy: 30, r: 21, from: 2.96, to: 4.44, width: 4, alpha: 0.45 },
} as const;
/** Body outline widths: run and end art 2.6, lobby seats 2.8, phone badge 3. */
export const GHOST_OUTLINE = { run: 2.6, seat: 2.8, end: 2.6, badge: 3 } as const;
export function ghostFaceSvg(doc: Document, fill: string, outline: number): SVGElement[];
```

`ghostFaceSvg` returns, in this order (SVG namespace, 60 x 72 units):
1. `path` `d=GHOST_BODY_PATH`, `fill`, `stroke=PALETTE.ink`, `stroke-width=outline`, `stroke-linejoin="round"`.
2. `path` `d="M9 34 A21 21 0 0 1 24 10"`, `fill="none"`, `stroke=PALETTE.white`, `stroke-opacity="0.45"`, `stroke-width="4"`, `stroke-linecap="round"`.
3. For each eye x: `ellipse` `cx=x cy=29 rx=4.4 ry=5.6 fill=PALETTE.ink`, then `circle` `cx=x+1.4 cy=27 r=1.4 fill=PALETTE.linen`.
4. `path` `d="M24.5 39 Q30 44.5 35.5 39"`, `fill="none"`, `stroke=PALETTE.ink`, `stroke-width="2.4"`, `stroke-linecap="round"`.
5. Two `circle` `r=3.6` at (12.5, 37.5) and (47.5, 37.5), `fill=PALETTE.blush`, `opacity="0.7"`.

#### `screen/draw-ghosts.ts`

- `drawBody`: after the body fill, stroke `bodyPath` in `PALETTE.ink`, `lineWidth = GHOST_OUTLINE.run`, `lineJoin = "round"`. Remove `drawStitch` and `drawPatch` (and their calls). Then the highlight: `beginPath(); arc(30, 30, 21, 2.96, 4.44, false)`, `strokeStyle = PALETTE.white`, `globalAlpha = 0.45`, `lineWidth = 4`, `lineCap = "round"`, stroke. Then the face.
- `drawEyes` → `drawFace` with the `GHOST_FACE` numbers: per eye `ellipse(x, 29, 4.4, 5.6, 0, 0, TAU)` fill ink, dot `arc(x + 1.4, 27, 1.4, 0, TAU)` fill linen; smile `moveTo(24.5, 39); quadraticCurveTo(30, 44.5, 35.5, 39)`, ink, width 2.4, round cap; cheeks `arc(x, y, 3.6, 0, TAU)` fill `PALETTE.blush` at alpha 0.7.
- Name tag: `TAG.radius` 3 → 10.5; the drawn width is `nameTagWidth(name) + 6` (the function itself stays); after the fill, stroke the same rounded rect in `PALETTE.ink`, width 2; font `600 13px ${FONTS.textStack}`.
- Moon_Rope (`drawThread`): build the same path twice: first `strokeStyle = PALETTE.ink`, `lineWidth = ROPE_OUTLINE_WIDTH` (new constant 8), then `strokeStyle = PALETTE.moon`, `lineWidth = THREAD_WIDTH` (4.5). Round caps and joins as today. Knots: fill `PALETTE.moon` (was linen), outline ink width 2 as today.

#### `screen/draw-shroud.ts`

- `drawFace`: after the body fill, stroke `bodyPath` itself in `SHROUD.dashedOutline`, `lineWidth = 1`, no `setLineDash`, no inner `translate`/`scale`. Remove the patch block. Eyes, mouth and teeth: unchanged.
- `drawBigShroud` hands: the loop draws pass 0 with `strokeStyle = SHROUD.dashedOutline`, `lineWidth = HAND_RIM_WIDTH` (new constant 16), and pass 1 with `strokeStyle = SHROUD.body`, `lineWidth = HAND.width` (12 → 11). Same path, round caps.

### 4. HUD, Tombstone, Gate (Requirement 4): `screen/draw-hud.ts`, `screen/frame.ts`

- Gap_Tape (`drawGapTape`), same `TAPE` box, `TAPE.radius` 3 → 12:
  1. `fillStyle = PALETTE.moon`; rounded rect; fill.
  2. `save()`; rounded rect path; `clip()`; ticks as today with `strokeStyle = PALETTE.ink`, `globalAlpha = 0.4`; then `globalAlpha = 1`, the dark part `fillStyle = SHROUD.body; fillRect(TAPE.x, TAPE.y, markerX - TAPE.x, TAPE.height)`; `restore()`.
  3. Rounded rect path; `strokeStyle = PALETTE.ink`; `lineWidth = 3`; stroke.
  4. Mini Shroud (as today), Team_Marker: fill `PALETTE.linen`, outline `PALETTE.ink`, `TEAM.outline` 2 → 3.
  5. Gate_Icon instead of the Pocket icon (remove `pocketPath`): arch `moveTo(762, 57); lineTo(762, 38); arc(777, 38, 15, Math.PI, 0, false); lineTo(792, 57); closePath()`, fill `PALETTE.stone`, stroke `PALETTE.ink` width 2.5, `lineJoin = "round"`; light `moveTo(769, 57); lineTo(769, 40); arc(777, 40, 8, Math.PI, 0, false); lineTo(785, 57); closePath()`, fill `PALETTE.gateLight`, stroke ink width 2.
- Title: text `"Ghost Run"`, font `600 28px ${FONTS.titleStack}`, `TITLE.letterSpacing` `"1px"` → `"0px"`, colour linen.
- Clock: font `700 30px ${FONTS.titleStack}`, `fillStyle = PALETTE.moon`.
- Gap text: font `500 15px ${FONTS.textStack}`, `GAP_TEXT.alpha` 0.9 → 1, colour linen.
- Gate (`drawDoor`), same `x` (`Math.min(doorX, SCENE_W)`) and `DOOR.y`; `translate(x, DOOR.y)` and **no** `scale` (remove `DOOR.scale` and the spool fields `bodyTop`, `bodyWidth`, `bodyHeight`). Origin = centre x, ground y:
  1. Halo, `PALETTE.gateLight`: `arc(0, -52, 92)` at alpha 0.08, `arc(0, -52, 72)` at alpha 0.1.
  2. Arch: `moveTo(-44, 0); lineTo(-44, -64); arc(0, -64, 44, Math.PI, 0, false); lineTo(44, 0); closePath()`; fill `PALETTE.stone`; stroke `PALETTE.ink` width 3, round join.
  3. Opening: `moveTo(-29, 0); lineTo(-29, -62); arc(0, -62, 29, Math.PI, 0, false); lineTo(29, 0); closePath()`; fill `PALETTE.gateLight`; stroke ink width 3, round join.
  4. Moon arc: `beginPath(); arc(0, -62, 29, Math.PI, 0, false)`; stroke `PALETTE.moon` width 5.
  5. Ground line: `moveTo(-50, 0); lineTo(50, 0)`; stroke ink width 3, round cap.
- Tombstone (`drawPin` → `drawTombstone`), same `x` and `OBSTACLE_Y`; `translate(x, OBSTACLE_Y)`. The five fixed colours of the pin cushion are removed. Origin = centre x, ground y:
  1. Body path `tombPath`: `moveTo(-36, 0); lineTo(-36, -52); arc(0, -52, 36, Math.PI, 0, false); lineTo(36, 0); closePath()`; fill `PALETTE.stone`.
  2. Shade: `beginPath(); arc(0, -52, 36, -1.169, 0, false); lineTo(36, 0); lineTo(20, 0); lineTo(20, -52); arc(-18.73, -62, 40, 0.253, -0.613, true); closePath()`; fill `PALETTE.stoneShade`.
  3. Outline: `tombPath` again; stroke `PALETTE.ink` width 3, round join.
  4. Cross: `moveTo(-12, -56); lineTo(12, -56); moveTo(0, -68); lineTo(0, -34)`; stroke `PALETTE.stoneShade` width 5, round cap.
  5. Ground line: `moveTo(-46, 0); lineTo(46, 0)`; stroke ink width 3, round cap.
  6. Three grass tufts, each a closed triangle filled `PALETTE.grassLight` and stroked ink width 2, round join: (-44, 0) (-39, -9) (-35, 0); (-30, 0) (-26, -7) (-22, 0); (30, 0) (34, -8) (39, 0).
- `screen/frame.ts` `gapLabel`: `" m to the pocket"` → `" m to the gate"` (rename the local `toPocket` to `toGate`; update the doc comment).

### 5. Lobby (Requirement 5): `screen/lobby-view.ts`

Positions are scene units in the 960 x 540 stage. "Pill" = `borderRadius "14px"`, `background PALETTE.tilePanel`, `boxShadow "inset 0 0 0 2px " + PALETTE.tileLine`.

| Element | New inline style |
|---|---|
| title | text `"Ghost Run"`; place (42, 20); pill; `padding "0 14px 6px"`; font `700 64px titleStack`; lineHeight 72px; colour linen; `textShadow "0 4px 0 " + tileFoot` |
| tagline | place (42, 104); pill; `padding "2px 14px"`; font `500 22px textStack`; lineHeight 28px; colour `linenShade`; no opacity |
| QR card | place (56, 164, 236, 236); background linen; `borderRadius "16px"`; `boxShadow "0 5px 0 " + tileFoot`; **remove** `cardBorder` |
| room code | place (56, 410, 236) (no height); `borderRadius "12px"`; background tilePanel; font `700 28px titleStack`; lineHeight 40px; `letterSpacing "0.06em"`; colour moon; centred |
| rule panel (new `div`, appended before the rule lines) | place (326, 158, 578, 184); `borderRadius "20px"`; background tilePanel; `boxShadow "0 10px 30px " + shadow + ", inset 0 0 0 2px " + tileLine` |
| rule bubble | background moon; colour ink; font `700 24px titleStack`; lineHeight 38px |
| rule line | font `500 23px textStack`; colour linen |
| thread svg | two paths with the same `d`: first `stroke ink`, `stroke-width "7.5"`, `stroke-linecap "round"`; then `stroke moon`, `stroke-width "4"`, round cap |
| notice | place (388, 480) (no width, no height); pill; `padding "4px 12px"`; font `600 18px`; lineHeight 22px; colour linen; in `update`: `notice.hidden = (status.notice ?? "") === ""` |
| hint | `position absolute`, `right "44px"`, `top "510px"` (no left, no width); pill; `padding "3px 12px"`; font `500 14px textStack`; lineHeight 18px; colour linen; no opacity; no textAlign |
| player tag | width `nameTagWidth(label) + 8`, centred on the seat; `borderRadius "10.5px"`; font `600 13px textStack`; background seat colour; colour ink; `boxShadow "0 0 0 2px " + ink` |
| Phantom tag | same place and size; `borderRadius "10.5px"`; background tilePanel; colour linen; `border "1.5px dashed " + linenShade`; `boxSizing "border-box"`; lineHeight 18px |
| seat ghost | `ghostIcon` with a colour: the svg gets `overflow="visible"` and its children are `ghostFaceSvg(doc, colour, GHOST_OUTLINE.seat)` |
| empty seat | the dashed outline as today, with `stroke PALETTE.linenShade` and `stroke-opacity "0.8"` |

`makeStartButton(doc)` (also used by the end view): `height 52px`, `minWidth 300px`, `padding "0 18px"`, `border "none"`, `borderRadius "999px"`, font `700 26px titleStack`, `whiteSpace nowrap`, `boxSizing "border-box"`; **no** inner `span`. Enabled: background pumpkin, colour ink, `boxShadow "0 5px 0 " + pumpkinDark`. Disabled (lobby `update`): background tileFoot, colour linenShade, `boxShadow "0 5px 0 " + shadow + ", inset 0 0 0 2px " + pillLine`. Update its doc comment.

The lobby texts (tagline, rules, notice, hint, start labels) and the element order stay.

### 6. End view (Requirement 6): `screen/end-view.ts`, `screen/frame.ts`

- Title: font `700 96px titleStack` (new constant `TITLE_FONT_PX = 96`; `TITLE_PX` 112 stays the line height), colour linen, `textShadow "0 6px 0 " + tileFoot`.
- Line: font `500 24px textStack`, colour linenShade.
- Stat_Plates: background tile (third: moon), `borderRadius "16px"`, `boxShadow "inset 0 0 0 2px " + tileLine` (third: `"none"`). Value: font `700 30px titleStack`, colour moon (third: ink). Label: font `600 18px textStack`, colour linenShade (third: ink).
- "Another run": `makeStartButton` with the enabled look.
- Hint: font `500 14px textStack`, colour linenShade, no opacity.
- `ghostGroup(doc, centreX, top, colour)`: keeps its transform; its children are `ghostFaceSvg(doc, colour, GHOST_OUTLINE.end)`.
- `shroudGroup`: the outline path gets no `stroke-dasharray` and no `transform` (a solid rim, width 1); remove the patch `rect`.
- Escaped art (`escapedArt`), in this order (scene units). Remove `POCKET_PATH` and `POCKET_GHOST_TOP`; add `GATE_GHOST_TOP = 486 - 72 * SCENE.ghostScale` (403.2); `POCKET_GHOST_X` → `GATE_GHOST_X` (same values).
  1. `ellipse cx 716 cy 512 rx 250 ry 40`, fill plum, stroke ink, width 3.
  2. `circle cx 716 cy 330 r 250` fill gateLight opacity 0.05; `circle … r 212` opacity 0.07.
  3. `path d="M536 492 V340 A180 180 0 0 1 896 340 V492 Z"` fill stone, stroke ink width 4, round join.
  4. `path d="M820 192 A180 180 0 0 1 896 340 V492 H872 V340 A156 156 0 0 0 800 208 Z"` fill stoneShade.
  5. `path d="M562 492 V340 A154 154 0 0 1 870 340 V492 Z"` fill gateLight, stroke ink width 4, round join.
  6. `path d="M562 340 A154 154 0 0 1 870 340"` fill none, stroke moon width 8.
  7. Four `ellipse cx (842, 758, 674, 590) cy 489 rx 30 ry 5` fill ink opacity 0.25.
  8. The four ghosts: `ghostGroup(doc, x, GATE_GHOST_TOP, seat colour)`.
  9. `path d="M524 492 H908"` stroke ink width 4, round cap.
- Caught art (`lostArt`): ghosts and Shroud at the same places; each hand path twice: `stroke SHROUD.dashedOutline`, width 16, round cap; then `stroke SHROUD.body`, width 11, round cap.
- `screen/frame.ts`: `endLabels` titles `"Escaped!"` / `"Caught!"`; `escapedLine`: "The ghost is through the gate. Still tied.", "Both are through the gate. Still tied.", "All three through the gate. Still tied.", "All four through the gate. Still tied.". The outcome values `"ESCAPED"` / `"LOST"` do not change.

### 7. Phone (Requirement 7): `look/phone-style.ts`, `phone/views.ts`, `phone/text.ts`, `phone/constants.ts`

- `phone/constants.ts`: add `export const SNAG_FLASH_OPACITY = 0.29; // opacity of the kit flash layer on the phone`.
- `look/phone-style.ts`: `phoneStyleText = phoneKitCss(KIT_COLOURS, FONTS.textStack) + GAME_CSS`, with

```ts
const KIT_COLOURS: PhoneKitColours = {
  night: PALETTE.night, nightHigh: PALETTE.denim, tile: PALETTE.tile, tileFoot: PALETTE.tileFoot,
  tileLine: PALETTE.tileLine, pillLine: PALETTE.pillLine, shadow: PALETTE.shadow,
  pumpkin: PALETTE.pumpkin, pumpkinDark: PALETTE.pumpkinDark, ink: PALETTE.ink, slime: PALETTE.slime,
  ghostWhite: PALETTE.linen, ghostDim: PALETTE.linenShade, moon: PALETTE.moon, dangerText: PALETTE.dangerText,
  awayBg: PALETTE.awayBg, muteBg: PALETTE.muteBg, sheetDim: PALETTE.sheetDim, star: PALETTE.star,
};
```

  and `GAME_CSS` (from the mockup "GHOST RUN PHONE CSS" block; `.ph.gr` dropped, `844px` → `100svh`):

```css
#app > section:not([hidden]) {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 18px;
  min-height: calc(100svh - 80px);
  text-align: center;
}
.ghost-run-view { width: 100%; max-width: 390px; margin: 0 auto; }
h2 { font-size: 36px; }
.ghost-run-view svg { max-width: 60%; height: auto; overflow: visible; }
.ghost-run-view > p { font-size: 20px; font-weight: 500; color: ${PALETTE.linenShade}; }
.ghost-run-view .jump-text { font-size: 30px; font-weight: 700; color: ${PALETTE.linen}; }
.ghost-run-view .ready-badge {
  padding: 10px 24px;
  border-radius: 999px;
  background: ${PALETTE.moon};
  color: ${PALETTE.ink};
  font-size: 24px;
  font-weight: 700;
}
.ghost-run-view .end-distance, .ghost-run-view .end-snags {
  width: 100%;
  padding: 14px 18px;
  border-radius: 16px;
  background: ${PALETTE.tile};
  box-shadow: inset 0 0 0 2px ${PALETTE.tileLine};
  font-size: 30px;
  font-weight: 700;
  color: ${PALETTE.moon};
}
.signal-flash { opacity: ${SNAG_FLASH_OPACITY}; }
```

  The old rules go (the kit covers the page, sections, join form, buttons, upright note and grants). `injectPhoneStyle` stays.
- `phone/views.ts`:
  - `ghostBadge`: `viewBox "-2 -2 64 76"`, children `ghostFaceSvg(doc, fill, GHOST_OUTLINE.badge)` (replaces the body path and `badgeEyes`; remove `badgeEyes` and its constants).
  - `upArrow`: `fill PALETTE.pumpkin`, `stroke PALETTE.ink`, `stroke-width "5"`, `stroke-linejoin "round"`.
  - `knot`: outline `stroke-width "12"` (ink), thread `stroke PALETTE.moon`, `stroke-width "6"`.
  - Update the doc comments that quote the old capital texts.
- `phone/text.ts`: `ready: "You are a ghost"`, `readyBadge: "I'm ready"`, `flickJump: "Flick up to jump"`, `tapJump: "Tap to jump"`, `snagged: "Snagged!"`, `escaped: "Escaped!"`, `caught: "Caught!"`. The other texts stay.

## Constants

| Name | Value | File |
|---|---|---|
| `TAPE.radius` | 12 (was 3) | screen/draw-hud.ts |
| `TEAM.outline` | 3 (was 2) | screen/draw-hud.ts |
| `GAP_TEXT.alpha` | 1 (was 0.9) | screen/draw-hud.ts |
| `TITLE.letterSpacing` | `"0px"` (was `"1px"`) | screen/draw-hud.ts |
| `TAG.radius` | 10.5 (was 3) | screen/draw-ghosts.ts |
| `ROPE_OUTLINE_WIDTH` | 8 (new) | screen/draw-ghosts.ts |
| `HAND.width` | 11 (was 12) | screen/draw-shroud.ts |
| `HAND_RIM_WIDTH` | 16 (new) | screen/draw-shroud.ts |
| `TITLE_FONT_PX` | 96 (new) | screen/end-view.ts |
| `GATE_GHOST_TOP` | `486 - 72 * SCENE.ghostScale` (new) | screen/end-view.ts |
| `SNAG_FLASH_OPACITY` | 0.29 (new) | phone/constants.ts |

## Checked numbers

Contrast (WCAG). Text over the lobby picture uses the lightest picture pixel behind it, after the 45 % shade.

| Text | Colours | Ratio | Need |
|---|---|---|---|
| HUD title, gap text on the sky | `#f4f0ff` on `#2d1a5c` | 13.3 | 4.5 |
| Gap text on the sky at the flash peak | `#f4f0ff` on `#572256` | 10.6 | 4.5 |
| Clock (moon) on the sky | `#f3d98a` on `#2d1a5c` | 10.7 | 4.5 |
| Name tag: ink on red / mustard / mint / sky-white | | 6.4 / 11.5 / 9.8 / 14.3 | 4.5 |
| Ink on pumpkin (Start, Another run) | `#2a1300` on `#ff8a2a` | 7.5 | 4.5 |
| Ink on moon (rule bubble, last stat plate) | `#2a1300` on `#f3d98a` | 12.7 | 4.5 |
| Ink on the QR card | `#2a1300` on `#f4f0ff` | 15.7 | 4.5 |
| Lobby title, tagline, hint, notice on their pills (worst pixel) | `#f4f0ff` / `#c9bfe8` on about `#322652` | 12.2 / 8.1 | 4.5 |
| Rule text on the rule panel (worst pixel) | `#f4f0ff` on `#322652` | 12.2 | 4.5 |
| Room code (moon) on its pill (worst pixel) | `#f3d98a` on `#322650` | 9.9 | 4.5 |
| Disabled Start text | `#c9bfe8` on `#221640` | 9.6 | 4.5 |
| End title | `#f4f0ff` on `#2d1a5c` | 13.3 | 3 |
| End line, hint | `#c9bfe8` on `#2d1a5c` | 8.6 | 4.5 |
| Stat value (moon) / label on tile | `#f3d98a` / `#c9bfe8` on `#2a1d4f` | 10.9 / 8.7 | 4.5 |
| Shapes: red ghost on far hill, mint ghost on near hill | | 4.2 / 4.8 | 3 |
| Shapes: Shroud rim on the sky, Shroud eyes on its body | | 3.7 / 17.2 | 3 |
| Phone texts | phone-kit-look spec | 7.1 to 15.7 | 4.5 |

Without the pills the lobby texts sit on the picture and reach only 2.7 to 3.5 at the lightest pixel.

Flash limits (ghost-run-screen Requirement 8, steering `look-and-motion.md`): no motion number changes, so every limit holds: the tint still rises 80 ms, falls 420 ms, peaks at 0.25, and a new one waits 500 ms. Light change of one Snag_Flash (relative luminance, tint at 25 %):

| Area | Old | New |
|---|---|---|
| Sky | 0.053 → 0.064 (+0.011) | 0.021 → 0.038 (+0.018) |
| Ground | 0.023 → 0.041 (+0.018) | 0.114 → 0.107 (-0.008) |
| Moon (under 1 % of the screen) | 0.807 → 0.568 (-0.239) | 0.705 → 0.507 (-0.199) |

All large areas change by less than 0.02. The tint keeps the old red in `snagTint`. Moon halo, gate light and fog line are fixed fills, no pulse. Phone snag flash: the kit layer `#c8ffd8` for 300 ms; at 100 % on the new page it would be 0.009 → 0.888; at 29 % it is 0.009 → 0.090 (a change of 0.08). The flick feedback (`brightness(1.6)` for 120 ms, at most 3 per second through the Flash_Limiter) does not change.

## Correctness Properties

### Property 1: The flash does not change
The Snag_Flash timing and peak are the same as before, and its colour is `snagTint` = `#d63a45`.
**Validates: Requirements 1.4, 8.1, 8.2**

### Property 2: One ghost face
The canvas ghosts and the SVG ghosts (lobby, end, phone) take their face numbers from `look/ghost-face.ts`.
**Validates: Requirements 3.1, 3.2**

### Property 3: Things stay in place
The Obstacle and Door x and y, the star places, the moon centre and radius, the tape box and the rope path are the same as before for the same Round_State.
**Validates: Requirements 2.2, 2.3, 4.1, 4.6, 4.7, 8.1**

### Property 4: No new colour literals
`screen/draw-hud.ts` and `screen/draw-scene.ts` hold none of the old fixed colours (`#A995E0`, `#6F5BB5`, `#E6D5B2`, `#B7A47C`, `#DCE1EE`, `#FFFFFF`, `#ffffff`, `#000000`), and every new colour of this spec comes from `theme.ts`. The ghost shadow `rgba(0, 0, 0, 0.32)` stays as it is.
**Validates: Requirement 8.4**

These are covered by fixed example tests (Testing Strategy). No property-based test is added.

## Error Handling

- If Fredoka fails to load, every text uses "Trebuchet MS", then sans-serif (the round keeps running, as today).
- If the Lobby_Art fails, the lobby shows the `denim` page, with the pills on top.

## Testing Strategy

- `theme.test.ts`: the new values and tokens; the colour pattern accepts `#rrggbb` and `#rrggbbaa`.
- `look/look.test.ts`: page CSS with pumpkin buttons, the disabled look and the focus ring.
- New `look/fonts.test.ts`: one Fredoka face with weight `"300 700"`; a failed load still resolves.
- `look/flash.test.ts`: unchanged, must pass.
- New `screen/draw-scene.test.ts`: no pattern fill; 12 stars at the old places (4 sparkles, 8 dots); the moon at (872, 150) with radius 46; the near hill top stroked twice in `fogGlow`; pads are rounded rects with no dash.
- `screen/stage.test.ts`: the end stage background holds `PALETTE.star` and `PALETTE.denim` and no felt dot; with `art` it is `transparent`.
- New `look/ghost-face.test.ts`: `ghostFaceSvg` returns the 8 elements in order with the given fill and outline.
- `screen/draw-ghosts.test.ts` and a new `screen/draw-shroud.test.ts`: outline stroke, no dashed stitch, no patch, tag radius 10.5, rope stroked ink 8 then moon 4.5, hands rim 16 then body 11.
- `screen/draw-hud.test.ts`: tape radius 12 and outline; gate icon; title "Ghost Run" with weight 600; clock in moon; tombstone and gate at the old x and y; `drawSnagTint` uses `snagTint`.
- `screen/frame.test.ts`: "to the gate", the four escaped lines, "Escaped!" / "Caught!".
- `screen/lobby-view.test.ts`, `screen/end-view.test.ts`, `screen.test.ts`: the new texts and inline values of sections 5 and 6; the notice is hidden when empty; the rule panel exists; no dashed QR border; no inner span on the button.
- `look/phone-style.test.ts`, `phone/views.test.ts`, `phone/text.test.ts`, `phone.test.ts`: the kit CSS is first, `.signal-flash` opacity 0.29, max width 390 px for `.ghost-run-view`, the sentence-case texts, the badge viewBox and face, the arrow and knot colours.
- `phone/flash-limiter.test.ts`: unchanged, must pass.
- Chrome look check by Claude (not Kiro) at 1280 x 720: lobby with 0 and 3 players, playing, a snag, the gate near the end, both ends; phone: ready, play, snag, end.

## Decisions

- One face source (`look/ghost-face.ts`) because the face is drawn in four places in two techniques (canvas and SVG).
- The gate and tombstone keep the old anchor points (centre x, ground y), so the course and the door maths do not change.
- `SHROUD.patch` stays in the Theme (not drawn) so the Theme tests and the key list change less.
- `mockup-css.css` is kept in the spec folder as the source of the inline values; it is not loaded by the game.
