# Design Document: ghost-run-fullbleed

## Overview

The canvas becomes as big as the window. The frame transform scales and moves the Scene to its centred place, so every existing draw call keeps working in scene units. Only `drawBackdrop` (and `drawSnagTint`, which stays as it is) knows about the extra area, through one new optional argument.

### View_Rect (`screen/stage.ts`)

```ts
export type ViewRect = { x0: number; y0: number; x1: number; y1: number };
export function viewRect(innerWidth: number, innerHeight: number): ViewRect {
  const f = fitScene(innerWidth, innerHeight);
  return { x0: -f.left / f.scale, y0: -f.top / f.scale,
           x1: (innerWidth - f.left) / f.scale, y1: (innerHeight - f.top) / f.scale };
}
```

For 16:9 it is `{0, 0, 960, 540}`. Otherwise one pair (x or y) grows on both sides.

### Canvas and transform (`screen.ts`)

- `fitCanvas`: `canvas.style.left = "0px"`, `top = "0px"`, `width = innerWidth px`, `height = innerHeight px`; pixel size `round(innerWidth * dpr) x round(innerHeight * dpr)` (same guard as today). Keep the current `fit = fitScene(...)` and `view = viewRect(...)` in variables.
- `frame`: `const kx = canvas.width / win.innerWidth; const ky = canvas.height / win.innerHeight; ctx.setTransform(kx * fit.scale, 0, 0, ky * fit.scale, kx * fit.left, ky * fit.top)`. Everything after it is drawn in scene units as today. Pass `view` as the last argument of `drawBackdrop`.
- `drawSnagTint` is not changed (Scene rectangle only).

### Backdrop (`screen/draw-scene.ts`)

`drawBackdrop(ctx, felt, scene, art, view?: ViewRect)`. `const v = view ?? { x0: 0, y0: 0, x1: W, y1: H }`. With `v` equal to the Scene every call is the same as today.

| Piece | Change |
|---|---|
| Sky | `fillRect(v.x0, v.y0, v.x1 - v.x0, GROUND_Y - v.y0)` |
| Stars | draw the star set once per tile `n` from `floor(v.x0 / W)` to `ceil(v.x1 / W) - 1`, with `translate(n * W, 0)` |
| Hills | `drawHill` takes `v`; copies at `x = offset + n * W` for every `n` with `x < v.x1` and `x + W > v.x0` |
| Ground | `fillRect(v.x0, GROUND_Y, v.x1 - v.x0, v.y1 - GROUND_Y)` |
| Pads | `k` from `floor((v.x0 + shift) / PAD.period) - 1` to `ceil((v.x1 + shift) / PAD.period)` |
| Ground line | `moveTo(v.x0, GROUND_LINE_Y)` to `lineTo(v.x1, GROUND_LINE_Y)` |
| Moon, shadows | unchanged |

Existing call sites and tests pass no `view`, so they are unchanged.

## Testing

- `stage.test.ts`: `viewRect(1920, 1080)` is the Scene; `viewRect(2560, 1080)` has `x0 < 0`, `x1 > 960`, `y0 = 0`, `y1 = 540`, centred (`x0 = 960 - x1`); `viewRect(1000, 1000)` grows in y only; the Scene is always inside.
- `draw-scene.test.ts`: with a wide View_Rect (`x0 -200`, `x1 1160`) the sky and ground `fillRect` calls span `x0` to `x1`; with a tall View_Rect (`y0 -100`, `y1 640`) the sky starts at `y0` and the ground ends at `y1`; without `view` the recorded calls equal today's.
- `screen.test.ts`: after mount in the `playing` phase the canvas style width and height equal the window size and `left`/`top` are `0px`.
- `look/flash.test.ts` does not change.

## Correctness Properties

### Property 1: View_Rect contains the Scene
**Validates: Requirements 1.2, 1.3** — For any window size, the View_Rect holds `0..960` and `0..540`, and the Scene stays centred in it.

### Property 2: Same Scene when no View_Rect
**Validates: Requirements 2.3, 3.2** — Without `view`, `drawBackdrop` records the same calls as before this spec.

### Property 3: Background covers the View_Rect
**Validates: Requirements 2.1, 2.2** — With a View_Rect, sky and ground fills span its full width, and sky reaches its top and ground its bottom.
