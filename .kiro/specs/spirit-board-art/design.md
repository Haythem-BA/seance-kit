# Design Document: spirit-board-art

## Overview

The Screen loads six SVG files once (same `new Image()` + `decode()` way as `loadPicture` in `games/spirit-board/screen.ts`) and passes the result (`SpiritBoardArt | null`) to the draw functions as a new last argument. When it is `null` a draw function draws exactly what it draws today (the Fallback); when it is set it calls `drawImage` into the box below, inside the transforms it already uses. Motion, layout, glows and the flash model are not touched.

Main decisions:

- **Pictures in `clients/public/art/spirit-board/` (already added with this spec; do not edit them).** Vite root is `clients`, so they serve at `/art/spirit-board/*.svg`.
- **Reuse `loadPicture`.** A small `loadSpiritBoardArt(ImageCtor)` in a new `games/spirit-board/screen/art.ts` loads the six pictures with it and resolves `null` if any fails. No tint (all pictures are used as they are).
- **Fallback stays.** The old code is the `art === null` branch, so old tests stay valid.
- **Same boxes.** Every picture goes into today's box, so `scene-layout.ts`, `flash-guard.ts` and their tests do not change.
- **Phone heart is CSS only.** The picture becomes the top background layer of `.heart-button`; the text glyph turns transparent.

## Architecture

New: `games/spirit-board/screen/art.ts`, `games/spirit-board/screen/art.test.ts`.
Changed: `screen.ts` (load once, pass `art`), `screen/draw/draw-board.ts`, `draw-planchette.ts`, `draw-heart.ts`, `draw-candle.ts`, `draw-ends.ts`, `draw-room.ts` (passes `art` to the lobby candle), `look/look.ts` (Heart_Button CSS), and tests.

```ts
export interface SpiritBoardArt {
  board: CanvasImageSource; planchette: CanvasImageSource; heart: CanvasImageSource;
  candleBody: CanvasImageSource; candleFlame: CanvasImageSource; ghost: CanvasImageSource;
}
export const ART_FILES = { board: "/art/spirit-board/board.svg", /* … one per key */ } as const;
export function loadSpiritBoardArt(ImageCtor: new () => HTMLImageElement): Promise<SpiritBoardArt | null>; // never throws
```

## Components and Interfaces — boxes

Units are Board units inside the existing `scale(k)` transforms unless said.

| Piece | Where (existing transform kept) | `drawImage` | Notes |
|---|---|---|---|
| Board | board box origin, Board units, inside Board_Shake | `(board, 0, 0, 1000, 600)` | Draw the panel drop shadow rect first as today, then the picture, then cracks, hold mark, wood face, letters, shade as today. No `paintWood`, brass border, `drawDivider`, `drawMoon`. |
| Planchette | translate(glass centre + tremble) → scale(k) | `(planchette, -66, -56.4, 132, 173.4)` | s = 0.6 (SVG 220x289, window centre (110,94) → (0,0)). The SVG window is an even-odd hole, so letters show through (window r 33 units). |
| Heart | translate(heart centre) → scale(k · pulse) | `(heart, -55, -49.4, 110, 98.8)` | After the code glow. Not in Lost: Lost keeps the Fallback (dull heart, no glow). |
| Candle_Body | CSS px, candle centre `cx` | 3 slices, see below | |
| Candle_Flame | translate(cx, wickY) → rotate(sway) → scale(k · size, with today's squash) | `(flame, -29.30, -77.34, 59.77, 86.72)` | `globalAlpha` × today's flame level (Candle_Flicker). Do not apply `CANDLE_FLAME_SCALE` on top. Only when lit. |
| Ghost_Figure | ghost box (150x340 units) | `(ghost, box.x, box.y + 86.67k, 150k, 166.67k)` | s = 150/162; centred in height. Halo, rise, float, opacity as today. |

### Candle_Body slices

`s = 150 / 256` (Board units per SVG px). Source rows of the 256x391 SVG: top `0..148`, middle `148..282`, bottom `282..391`. Wick top in the SVG is at (128, 2).

```
top    = wickY - 2·s·k                 // image top, CSS px
bottom = candle base (dish bottom of today), CSS px
H      = bottom - top
topH = 148·s·k ; botH = 109·s·k ; midH = H - topH - botH
if midH < 0: f = H / (topH + botH); topH *= f; botH *= f; midH = 0
x = cx - 75·k ; w = 150·k
drawImage(body, 0,   0, 256, 148, x, top,               w, topH)
drawImage(body, 0, 148, 256, 134, x, top + topH,        w, midH)   // skip if midH == 0
drawImage(body, 0, 282, 256, 109, x, bottom - botH,     w, botH)
```

`wickY` and the candle base come from `drawCandle`'s scene values of today (burn-down `waxUnits` is unchanged). Glow, smoke, ember and cost text are drawn as today, in the same order.

### Heart_Button CSS (`look/look.ts`)

```css
background:
  url("/art/spirit-board/heart.svg") center / 64% auto no-repeat,
  radial-gradient(circle at 50% 38%, var(--c-heart-glow), var(--c-heart) 70%, var(--c-heart-dull));
color: transparent;
```

Width, border, radius, box-shadow, keyframes and classes unchanged. Update the two strings that `look/look.test.ts` (~L249-256) pins, if they change.

## Testing

- `art.test.ts`: with a fake `ImageCtor` (decode resolves) the loader returns all six pictures and requests the six URLs once; with one decode rejecting it returns `null`.
- Old draw tests pass `null` and do not change. `flash-guard.test.ts`, `scene-layout.test.ts`, `motion.test.ts` do not change.
- New tests with fake art per piece: `drawImage` is called with that picture and the box above (to 2 decimals); the replaced code shape is not drawn; Lost heart still draws the Fallback.
- Candle: full wax gives 3 `drawImage` calls; the stub (`waxUnits` 30) gives 2 calls whose heights add up to `H`, and the image top stays at `wickY - 2·s·k`.
- Phone: `look.test.ts` checks the Heart_Button CSS has the heart URL and `color: transparent`.

## Correctness Properties

### Property 1: Fallback is today
**Validates: 1.3, 1.4, 6.3** — With `art = null`, every draw function records the same calls as before this spec.

### Property 2: Same boxes, same flash model
**Validates: 2.1, 2.3, 3.1, 4.1, 5.1, 6.1** — With art, each picture is drawn into the box in the table, and no layout or flash value changes.
