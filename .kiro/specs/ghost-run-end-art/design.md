# Design Document: ghost-run-end-art

## Overview

`createEndView(...).update(result, ghostCount, art)` gets the Art_Set. `escapedArt(doc, art)` and `lostArt(doc, art)` build the SVG parts; with `art === null` they build what they build today. The end view is created before the pictures finish loading, so the Art_Set is passed at each `update` call, not at creation.

### Picture node

```ts
function pictureNode(doc: Document, img: CanvasImageSource, x: number, y: number, w: number, h: number): SVGElement {
  return svgNode(doc, "image", { href: (img as HTMLImageElement).src, x: String(x), y: String(y), width: String(w), height: String(h) });
}
```

### Boxes (scene units; Claude tunes small offsets in Chrome)

| Piece | Where | Box |
|---|---|---|
| Ghost (both screens) | inside the existing `ghostGroup` transform (`translate(centreX - 30 * GS, top) scale(GS)`), instead of `ghostFaceSvg` | `(-4.12, -1.67, 67.81, 75.35)`, picture `art.ghosts[k]` |
| Shroud (Lost) | scene | `(627, 100, 186, 173)` = the play body box at scale 0.5, centred on x 720; picture `art.shroudBody` |
| Gate (Escaped) | scene, in place of the four gate paths | `(582.5, 160, 267, 332)`, picture `art.gate`, bottom at the ground line (y 492) |

### Order

- Lost: ghosts, then the Shroud picture. No hands.
- Escaped: mound, glow circles, Gate picture, ghost shadows, ghosts, ground line (same as today with the four gate paths replaced).

### Wiring

`screen.ts` line `end.update(v.state.result, v.state.ghostCount)` becomes `end.update(v.state.result, v.state.ghostCount, art)`. `update` keeps its "same result object does nothing" rule; if the pictures load after the end screen is shown, the next round shows them (no redraw needed).

## Testing

- `end-view.test.ts`: existing calls pass `null` and keep passing. New tests with a fake Art_Set (`{ src: "data:test" }` objects cast to `CanvasImageSource`): Lost has 4 ghost `image` elements and 1 shroud `image`, and no stroked hand paths (`stroke-width` 16) and no path with `GHOST_BODY_PATH` fill `SHROUD.body`; Escaped has 4 ghost images and 1 gate `image`, and no path with `fill` equal to `PALETTE.stone`.

## Correctness Properties

### Property 1: Fallback is today
**Validates: Requirements 1.3, 4.1** — With `art = null` the end view builds the same elements as before this spec.

### Property 2: Pictures replace code shapes
**Validates: Requirements 2.1, 2.2, 3.1, 3.2** — With art, each replaced code shape is absent and its picture element is present with the right `href`.
