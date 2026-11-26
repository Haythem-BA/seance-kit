# Design Document: ghost-run-art

## Overview

The Screen loads eight SVG files once, makes four seat-tinted ghosts, and passes the result (`GhostRunArt | null`) to the draw functions. Each draw function takes an extra `art` argument: when it is `null` it draws exactly what it draws today (the Fallback); when it is set it calls `drawImage` into the box below, inside the transforms it already uses. Motion code is not touched.

Main decisions:

- **Pictures in `clients/public/art/ghost-run/` (already added).** Vite root is `clients`, so they serve at `/art/ghost-run/*.svg`, like the lobby JPG. No SVG import, no new dependency.
- **Load like Spirit Board's Scare_Image** (`games/spirit-board/screen.ts` ~L110-145): `new ImageCtor()`, set `src`, `await img.decode()`. The loader takes `ImageCtor` and `fetchText` as arguments so tests run without a browser.
- **Seat tint by text swap.** The ghost SVG is fetched as text; `fill="#FFF8EC"` (3 times: body, left arm, right arm) is replaced by the seat colour; the result becomes a `data:image/svg+xml;charset=utf-8,` URL (`encodeURIComponent`). The source fill is a named constant `ART_GHOST_SOURCE_FILL = "#FFF8EC"` in `games/ghost-run/theme.ts`, exported on its own (not added to `PALETTE`, so key-list tests do not change).
- **Fallback stays.** The old code drawing is the `art === null` branch. Old shape tests run against it unchanged.
- **Rope hand to hand.** `GhostPose` drops `handX/handY` and gets `leftHandX/leftHandY/rightHandX/rightHandY`. These are used with and without art.

## Architecture

New files:
- `clients/public/art/ghost-run/` — the 8 SVGs. They are already in the repo (added with this spec). Do not edit them.
- `games/ghost-run/screen/art.ts` — `GhostRunArt` type, `ART_FILES`, `loadGhostRunArt(deps)`, `tintGhostSvg(text, colour)`.
- `games/ghost-run/screen/art.test.ts`.

Changed: `screen.ts` (load once, pass `art`), `draw-ghosts.ts`, `draw-scene.ts`, `draw-hud.ts`, `draw-shroud.ts`, their tests, `theme.ts` (one constant).

```ts
export interface GhostRunArt {
  ghosts: readonly CanvasImageSource[]; // index = seat, same order as SEAT_COLOURS
  moon: CanvasImageSource;
  tombstone: CanvasImageSource;
  gate: CanvasImageSource;
  gateIcon: CanvasImageSource;
  shroudBody: CanvasImageSource;
  shroudArmUpper: CanvasImageSource;
  shroudArmLower: CanvasImageSource;
}
export interface ArtDeps {
  ImageCtor: new () => HTMLImageElement;
  fetchText: (url: string) => Promise<string>;
}
export function loadGhostRunArt(deps: ArtDeps): Promise<GhostRunArt | null>; // null on any failure, never throws
```

`screen.ts` keeps `let art: GhostRunArt | null = null`, starts `loadGhostRunArt({ ImageCtor: Image, fetchText: (u) => fetch(u).then((r) => r.text()) })` once at mount, sets `art` when it resolves. `frame()` passes `art` to every draw call below.

## Components and Interfaces — boxes

All numbers are in the 960x540 scene units of today. `s` is the picture scale. Each box is chosen so the picture covers the same place as today's code shape.

| Piece | Where (existing transform kept) | `drawImage(img, x, y, w, h)` | Notes |
|---|---|---|---|
| Ghost | inside `drawBody`'s translate(pivot) → rotate → scale(1.15) → translate(-30,-72), path units 60x72 | `(-4.12, -1.67, 67.81, 75.35)` | s = 72/172 = 0.4186 (SVG body box x19 y4 125x172, feet at y176 → path y72, body centre x81.5 → path x30). No body path, face, highlight. |
| Moon | scene, no transform | `(823.6, 101.6, 96.7, 96.7)` | SVG disc r97 at (102,102) → r46 at (872,150); s = 0.4742. Halos (r 84/70/58) stay code, drawn first. |
| Tombstone | inside translate(x, 444) | `(-40.88, -88.00, 81.75, 96.66)` | s = 88/183 = 0.4809 (SVG ground y183 → 0). |
| Gate | inside translate(x, 444) | `(-43.86, -108.00, 87.72, 108.94)` | s = 108/229 = 0.4716 (SVG ground y229 → 0). Glow discs stay code, drawn first. No code opening, no moon arc, no base line. |
| Gate_Icon | scene | `(760.89, 20.61, 32.21, 38.77)` | s = 34/57 = 0.5965; arch bottom y61 → 57, centre x27 → 777. |
| Shroud_Body | scene | `(-56, 102.1, 372, 345.9)` | s = 372/413 = 0.9007, bottom at 448. |
| Shroud_Arm_Upper | scene | `(222.3, 123.7, tipX - 222.3, 112.6)` | SVG (309,24) on the body; h = 125s. |
| Shroud_Arm_Lower | scene | `(226.8, 254.3, tipX - 226.8, 118.0)` | SVG (314,169) on the body; h = 131s. |
| Mini_Shroud | scene | `(275, 24.05, 30, 27.9)` | contain in (275,20,30,36): s = 30/413. |

`tipX = handTipX(gap)` (draw-shroud.ts, unchanged). Draw order for the Big_Shroud: lower arm, upper arm, body (the body hides the arm roots).

### Hand_Points

In path units (60x72, before the ghost transform): left `(0.90, 30.98)`, right `(58.67, 29.72)` (SVG hands (12,78) and (150,75) through the Ghost box above). As offsets from the feet after scale 1.15:

```ts
const HAND_LEFT = { x: -33.5, y: -47.2 };
const HAND_RIGHT = { x: 33.0, y: -48.6 };
// leftHand = pivot + rotateVec(HAND_LEFT, pose.angle), same for right (rotateVec exists in draw-ghosts.ts)
```

These replace `HAND_DROP_PX` / `HAND_OFFSET_Y` and are the same with or without art.

### Rope

Ghost k is at `ghostX(k)`, so ghost k+1 is to its left. For each neighbour pair (a = poses[j-1], b = poses[j]), draw one sub-path: `moveTo(a.leftHand)` then, as today, `lineTo(b.rightHand)` if `a.snag || b.snag`, else `quadraticCurveTo(mid.x, mid.y + SLACK_CONTROL_DROP_PX, b.rightHand)`. Both stroke passes (ink 8, moon 4.5) use these sub-paths. Knots: `a.leftHand` and `b.rightHand` of each pair (a ghost alone has no Rope and no knot). Widths, colours, radii stay.

## Testing

- `art.test.ts`: `tintGhostSvg` replaces all three `#FFF8EC` fills and nothing else; `loadGhostRunArt` with a fake `ImageCtor` (decode resolves) returns 4 ghosts + 7 pictures and requests each of the 8 URLs once; with one decode rejecting it returns `null`.
- Each draw test file: existing tests pass `art: null` (no other change), except tests that read `handX/handY`, which move to the two Hand_Points.
- New tests per piece with a fake art (`{} as CanvasImageSource` objects): `drawImage` is called with that picture and the box from the table (to 2 decimals), and the replaced code shape is not drawn (e.g. no `quadraticCurveTo` fill in seat colour for the ghost; no arc r46 for the moon; no `stone` fill for tombstone/gate/icon; no rim-16 strokes for the shroud).
- Rope: 3 ghosts give 2 sub-paths (2 `moveTo` per stroke pass) and 4 knots; a snagged pair gives `lineTo`.
- The Snag_Tint test and `look/flash.test.ts` do not change.

## Correctness Properties

### Property 1: Fallback is today
**Validates: 1.4, 1.5, 5.3** — With `art = null`, every draw function records the same calls as before this spec (apart from the Rope, which now goes hand to hand).

### Property 2: Same box
**Validates: 2.1, 3.1-3.4, 4.1-4.3** — With art, each picture is drawn into the box in the table, inside the same transforms as today.
