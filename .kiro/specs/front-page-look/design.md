# Design Document: front-page-look

## Overview

This design follows `requirements.md` in this folder. It changes the Picker look (CSS, DOM and data), adds three Tile_Images and the Kit_Font, and adds the Ready_Steps to the Phone_Shell Start_View. The look comes from the agreed mockup `ui-review/front-page-mockup/index.html` in the planning folder. No game file changes. No new dependency.

## Architecture

```mermaid
flowchart LR
  GT["clients/picker/games.ts (image paths)"] --> PK["clients/picker/picker.ts (logo row, Tiles, Fun_Tip)"]
  CSS["clients/picker/picker.css (Kit_Colours, Kit_Font)"]
  PUB["clients/public/tiles/*.jpg, clients/public/fonts/Fredoka-*"]
  RS["clients/phone/ready-steps.ts (new)"] --> SH["clients/phone/shell.ts (Start_View)"]
```

`clients/` stays the shell only (structure.md). The Picker imports nothing from `games/` or `kit/lobby/`.

## Files

| File | Kind | Change |
|---|---|---|
| `clients/public/tiles/spirit-board.jpg`, `ghost-run.jpg`, `haunted-canvas.jpg` | asset | New. 600 x 600 JPG, at most 200 KB each, made from the user's images in `~/Downloads/Seanc kir/`. |
| `clients/public/fonts/Fredoka-Variable.ttf`, `Fredoka-OFL.txt` | asset | New. From `google/fonts`, folder `ofl/fredoka/` (`Fredoka[wdth,wght].ttf` renamed, and `OFL.txt` renamed). Unchanged bytes. |
| `clients/picker/games.ts` | data | `picture` (SVG) becomes `image` (path). Names, lines, status, href and order stay. |
| `clients/picker/picker.ts` | DOM | New logo row, tag line, shelf title, Tile DOM, Fun_Tip. Exports `TITLE`, `TAG_TEXT`, `SHELF_TEXT`, `PLAYERS_TEXT`, `PLAY_TEXT`, `COMING_SOON`, `FUN_TIP_LEAD`, `FUN_TIP_TEXT`. |
| `clients/picker/picker.css` | style | New Kit_Colours, Kit_Font, layout. IM Fell `@font-face` rules removed from this file (the font files stay). |
| `clients/picker/picker.test.ts`, `games.test.ts` | test | Updated to the new DOM and data. |
| `tests/picker-look.test.ts` | test | Colour copy check replaced by a Kit_Colours check; image and import checks kept. Adds the `PLAYERS_TEXT` vs `MAX_PLAYERS` check and the asset checks. |
| `clients/phone/ready-steps.ts` (+ `.test.ts`) | DOM | New. `renderReadySteps(doc)` returns the Ready_Steps `div`. |
| `clients/phone/shell.ts` | DOM | Appends Ready_Steps to the Start_View before `startBtn`. No other change. |
| `clients/phone/shell.test.ts` | test | Start_View children tests updated (header, steps, button / steps, button). |

## Components and Interfaces

### 1. Picker DOM (requirements 1, 2, 4)

`renderPicker(doc, root, games)` keeps its signature. It replaces the children of `root` with, in order:

```html
<header class="logo">
  <svg aria-hidden="true" ...ghost...></svg>
  <div>
    <h1>Séance <span class="kit">Kit</span></h1>   <!-- textContent "Séance Kit" -->
    <p class="tag">Apps powered by motion and feedback, built with Kiro.</p>
  </div>
</header>
<p class="shelf-title">Pick a game</p>
<div class="shelf">
  <!-- one Tile per entry -->
  <a class="card card-live" href="/spirit-board/">
    <img class="picture" src="/tiles/spirit-board.jpg" alt="" width="600" height="600" loading="lazy">
    <div class="body"><h2>Spirit Board</h2><p class="line">Spell the word together</p></div>
    <div class="foot"><span class="players">Up to 8 players</span><span class="play">Play</span></div>
  </a>
  <!-- Coming_Soon_Tile: <div class="card card-soon" aria-disabled="true"> ... foot has <span class="status">Coming soon</span> -->
</div>
<p class="fun-tip"><b>For the most fun:</b> silent mode off, volume up, allow motion.</p>
```

The ghost SVG is a constant string in `picker.ts` (viewBox 0 0 64 64): white body `#f4f0ff` with a wavy bottom, two dark eyes `#2a1d4f`, a smile, two pink cheeks `#ff9bb5` at opacity 0.7. Same shape as the mockup.

### 2. Picker CSS (requirements 1, 2, 4)

Custom properties on `:root`, each declared once: `--night`, `--night-high`, `--tile`, `--tile-foot`, `--pumpkin`, `--pumpkin-dark`, `--slime`, `--ghost`, `--ghost-dim`, `--moon` (values in the Kit_Colours glossary entry). `--font: "Fredoka", "Trebuchet MS", system-ui, sans-serif`.

- `body`: `background` = `radial-gradient(ellipse at 85% -10%, color-mix(in srgb, var(--moon) 35%, transparent), transparent 45%), linear-gradient(180deg, var(--night-high), var(--night))`, `background-attachment: fixed`, `min-height: 100vh`, `color: var(--ghost)`, `font-family: var(--font)`.
- `#app`: column flex, `gap: 20px`, `max-width: 1040px`, `margin: 0 auto`, `padding: clamp(16px, 4vw, 48px)`.
- `.logo`: row flex, `gap: 14px`, `align-items: center`. Ghost SVG `width/height: clamp(48px, 7vw, 84px)`, `filter: drop-shadow(0 0 12px #fff6)`.
- `h1`: `font-size: clamp(34px, 5.5vw, 64px)`, weight 700, line-height 1. `.kit`: pumpkin.
- `.tag`: ghost-dim, weight 500, `font-size: clamp(16px, 2vw, 24px)`.
- `.shelf-title`: ghost-dim, uppercase, letter-spacing 0.08em, weight 600, `font-size: clamp(14px, 1.8vw, 22px)`.
- `.shelf`: `display: flex; flex-wrap: wrap; justify-content: center; gap: clamp(12px, 2.5vw, 32px)`.
- `.card`: column flex, `flex: 1 1 140px; max-width: 300px; min-width: 0`, background tile, `border-radius: 16px`, `overflow: hidden`, `box-shadow: 0 10px 30px #0006, inset 0 0 0 2px #ffffff14`, color ghost, no text decoration, `transition: transform .15s ease, box-shadow .15s ease`.
- `.card-live:hover, .card-live:focus-visible`: `transform: translateY(-6px) scale(1.02)`, `box-shadow: 0 16px 40px #0008, 0 0 0 4px var(--pumpkin), 0 0 30px color-mix(in srgb, var(--pumpkin) 40%, transparent)`, `outline: none`.
- No reduced-motion rule is needed: the lift is a short hover/focus change, not a loop.
- `.picture`: `display: block; width: 100%; height: auto; aspect-ratio: 1; object-fit: cover`.
- `.body`: `padding: 12px 14px 8px; flex: 1`. `h2`: weight 600, `font-size: clamp(18px, 2.2vw, 28px)`. `.line`: ghost-dim, `font-size: clamp(13px, 1.4vw, 18px)`.
- `.foot`: row flex, space-between, `padding: 8px 14px`, background tile-foot, ghost-dim, weight 500, `font-size: clamp(12px, 1.3vw, 16px)`, `gap: 8px`.
- `.play`: pumpkin background, text `#2a1300`, weight 700, `border-radius: 999px`, `padding: 4px 14px`, `box-shadow: 0 3px 0 var(--pumpkin-dark)`. `.status`: ghost-dim, uppercase.
- `.fun-tip`: `margin: 8px 0 0`, `padding: 10px 14px`, `border: 2px dashed #ffffff30`, `border-radius: 16px`, background `#ffffff12`, `text-align: center`, `overflow-wrap: anywhere`. `b`: slime, weight 600.
- `@font-face { font-family: "Fredoka"; src: url("/fonts/Fredoka-Variable.ttf") format("truetype"); font-weight: 300 700; font-display: swap; }`.
- No `@media` rule. No `url()` to an image file.

At Phone_Width (360) the content width is 328 px: two cards of 140+ px fit on row 1, the third wraps and grows to 300 px on row 2. At 1280 px three 300 px cards fit on one row.

### 3. Ready_Steps (requirement 5)

```ts
// clients/phone/ready-steps.ts
export const READY_LEAD = "Get ready to haunt!";
export const READY_STEPS: readonly { icon: string; title: string; detail: string }[] = [
  { icon: "🔔", title: "Silent mode off", detail: "Silent mode mutes sounds and buzzes." },
  { icon: "🔊", title: "Volume up", detail: "The spirits talk through your phone." },
  { icon: "📱", title: "Allow motion", detail: "Tap Allow when your phone asks." },
];
export function renderReadySteps(doc: Document): HTMLElement;
```

DOM and inline styles (set with `element.style.cssText`):

- `div.ready-steps`: `width: 100%; max-width: 360px; margin: 0 auto 16px; font: inherit; color: inherit; text-align: left; box-sizing: border-box`.
- `p` (lead): text READY_LEAD, `margin: 0 0 10px; font-weight: 700; font-size: 1.15em; text-align: center`. (Changed by the phone-kit-look spec, 2026-11-26: `margin: 0 0 12px`, `font-size: 1.5em`.)
- `ul`: `list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px`.
- `li`: `display: flex; align-items: center; gap: 10px; padding: 8px 10px; border-radius: 12px; background: color-mix(in srgb, currentColor 10%, transparent); overflow-wrap: anywhere; min-width: 0`. (Changed by the phone-kit-look spec, 2026-11-26: `gap: 12px; padding: 12px 14px; border-radius: 16px`.)
- icon `span[aria-hidden=true]`: `flex: none; font-size: 1.5em; line-height: 1`.
- text wrapper `span`: `display: flex; flex-direction: column; min-width: 0`; inside `b` (title) and `span` (detail, `opacity: 0.8; font-size: 0.85em`).

`shell.ts` change, inside the Start view block, between the `joinHeader` append and `sections.start.append(startBtn)`:

```ts
sections.start.append(renderReadySteps(doc));
```

The click handler, the `joinHeader` whole-view tap rule and the `startTap()` call do not change. A tap on the Ready_Steps with a `joinHeader` starts through the existing section listener; without a `joinHeader` it does nothing (as before for the section).

## Data Models

```ts
export type GameEntry = {
  id: string;
  name: string;
  line: string;
  image: string; // "/tiles/<id>.jpg", a file in clients/public/tiles/
  status: GameStatus;
  href?: string; // only for "live"
};
```

## Constants

| Name | Value | File |
|---|---|---|
| `TITLE` | "Séance Kit" | picker.ts |
| `TAG_TEXT` | "Apps powered by motion and feedback, built with Kiro." | picker.ts |
| `SHELF_TEXT` | "Pick a game" | picker.ts |
| `PLAYERS_TEXT` | "Up to 8 players" | picker.ts |
| `PLAY_TEXT` | "Play" | picker.ts |
| `COMING_SOON` | "Coming soon" | picker.ts |
| `FUN_TIP_LEAD` | "For the most fun:" | picker.ts |
| `FUN_TIP_TEXT` | " silent mode off, volume up, allow motion." | picker.ts |
| `READY_LEAD`, `READY_STEPS` | see section 3 | ready-steps.ts |

## Asset preparation (requirement 3)

Images (macOS `sips`, already on the machine):

```sh
mkdir -p clients/public/tiles
sips -Z 600 -s format jpeg -s formatOptions 78 "$HOME/Downloads/Seanc kir/spirit board.jpg"   --out clients/public/tiles/spirit-board.jpg
sips -Z 600 -s format jpeg -s formatOptions 78 "$HOME/Downloads/Seanc kir/ghost run.jpg"      --out clients/public/tiles/ghost-run.jpg
sips -Z 600 -s format jpeg -s formatOptions 78 "$HOME/Downloads/Seanc kir/Haunted Canvas.jpg" --out clients/public/tiles/haunted-canvas.jpg
```

Font:

```sh
curl -fL -o clients/public/fonts/Fredoka-Variable.ttf "https://github.com/google/fonts/raw/main/ofl/fredoka/Fredoka%5Bwdth,wght%5D.ttf"
curl -fL -o clients/public/fonts/Fredoka-OFL.txt     "https://github.com/google/fonts/raw/main/ofl/fredoka/OFL.txt"
```

The font file is about 159 KB; the licence starts with "Copyright" and contains "SIL Open Font License".

## Correctness Properties

### Property 1: One Tile per entry, live only with a link
For any list of Game_Entries, the Picker renders one Tile per entry in list order, and a Tile is a link exactly when its entry has status "live" and an `href`.
**Validates: Requirements 2.1, 2.3, 2.4**

This property is covered by the fixed example tests in task 2 (a live entry, a coming-soon entry, a live entry with no href, and the real list). No property-based test is added.

## Error Handling

- If a Tile_Image fails to load, the Tile keeps its square space (`width`/`height` attributes and `aspect-ratio`) and the name and line still show.
- If the Kit_Font fails to load, `font-display: swap` shows the fallback font.

## Testing Strategy

- `clients/picker/picker.test.ts` (happy-dom): first child is `header.logo` with an `h1` whose `textContent` is "Séance Kit" and a `span.kit` "Kit"; `.tag` text; `.shelf-title` text; one `.card` per entry in order; Live_Tile is an `<a class="card card-live">` with the entry href; `img.picture` with the entry `image`, `alt=""`, width/height 600, `loading="lazy"`; `h2` name, `.line` line; `.players` = PLAYERS_TEXT; `.play` = "Play" on a Live_Tile; Coming_Soon_Tile is a `DIV` with `aria-disabled="true"`, no `<a>`, no href, no tabindex, `.status` "Coming soon" and no `.play`; a live entry with no href renders as Coming_Soon_Tile; last child is `p.fun-tip` with `b` FUN_TIP_LEAD.
- `clients/picker/games.test.ts`: the three entries keep id, name, line, status, href and order; each `image` is `/tiles/<id>.jpg`.
- `tests/picker-look.test.ts`: each Kit_Colours property is declared exactly once in `picker.css` with the glossary value; `picker.css` has an `@font-face` for "Fredoka" with `/fonts/Fredoka-Variable.ttf` and `font-display: swap`; no `@media` in `picker.css`; no `http:`/`https:` URL in `picker.css`, `picker.ts` or `index.html`; no CSS `url()` to an image file (kept); no picker `.ts` imports from `games/` (kept) or `kit/lobby/`; `PLAYERS_TEXT === \`Up to ${MAX_PLAYERS} players\``; for each Game_Entry the file `clients/public/tiles/<id>.jpg` exists and is at most 200 KB; `Fredoka-Variable.ttf` exists and `Fredoka-OFL.txt` contains "SIL Open Font License".
- `clients/phone/ready-steps.test.ts` (fake DOM like shell.test.ts, or happy-dom): class `ready-steps`; lead text; three `li` in order with icon, title, detail; icons `aria-hidden="true"`; `li` style contains `currentColor`.
- `clients/phone/shell.test.ts`: with `joinHeader`, Start_View children are `[HEADER, div.ready-steps, startBtn]`; without, `[div.ready-steps, startBtn]`; the button is still a direct child; a click on the section with `joinHeader` starts once; without `joinHeader` a section click does nothing (kept).
- Chrome look check by Claude (not Kiro): Picker at 1280 x 720 and at 360 and 390 px vs the mockup; Spirit Board, Ghost Run and Haunted Canvas phone start views at 320 and 390 px (Ready_Steps readable in each game's colours, one "Touch to start" button, no overflow).

## Decisions

- Ready_Steps use inline styles so no game look file changes and no shared stylesheet is added to `clients/phone/`.
- The Picker layout uses flex-wrap and `clamp()` instead of `@media`, to keep the "no `@media` in `clients/`" fact true.
- The IM Fell font files stay in `clients/public/fonts/`; removing them is out of scope (an open Low from the white theme review).
- Emoji icons, not SVG: every phone has them and they need no file.
