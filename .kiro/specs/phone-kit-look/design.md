# Design Document: phone-kit-look

## Overview

This design follows `requirements.md` in this folder. It adds one new kit file, `kit/look/phone-kit.ts`, with the shared phone tokens and a CSS builder, and changes inline values in two shell files, `clients/phone/mute-toggle.ts` and `clients/phone/ready-steps.ts`. No game file changes.

## Architecture

```mermaid
flowchart LR
  PK["kit/look/phone-kit.ts (PHONE_KIT_COLOURS, phoneKitCss)"] -.later specs.-> GR["games/ghost-run/look/phone-style.ts"]
  PK -.later specs.-> SB["games/spirit-board/look/look.ts (PHONE_CSS)"]
  PK -.later specs.-> HC["games/haunted-canvas/look/phone-style.ts"]
  CSS["phoneKitCss text on :root"] --> MT["clients/phone/mute-toggle.ts (--mute-*)"]
  CSS --> AO["clients/phone/away-overlay.ts (--away-*)"]
```

Each game builds its `PhoneKitColours` from its own Theme_File and calls `phoneKitCss(colours, fontStack)`. Spirit Board passes `var(--c-…)` strings (its CSS has no colour literal); Ghost Run and Haunted Canvas pass their `PALETTE` values.

## The idea

- **One night.** Every phone page is the purple night of the front page: `nightHigh` at the top fading to `night`, with six small stars.
- **Pumpkin means "you act here".** One pumpkin thing per view: Touch to start, Join, Join again. Everything else is quiet.
- **Moon means "state".** A picked option, a room code, the upright note.
- **White card = type here.** Text fields are `ghostWhite` with `ink` text.
- **One font:** the Kit_Font. No capitals-only text, no letter-spacing (except the room code field).

## Tokens (`PHONE_KIT_COLOURS`)

Same values as the front page and `games/spirit-board/theme.ts`.

| Key | Value | Used for |
|---|---|---|
| `night` | `#1b1038` | page, bottom; the HTML body colour |
| `nightHigh` | `#2d1a5c` | page, top of the gradient |
| `tile` | `#2a1d4f` | cards, panels, bottom sheet (game parts) |
| `tileFoot` | `#221640` | quiet buttons, touch pads, clue cards |
| `tileLine` | `#ffffff14` | inner line of a panel (game parts) |
| `pillLine` | `#ffffff30` | border of a quiet button, Sound button line |
| `shadow` | `#00000066` | panel shadow (game parts) |
| `pumpkin` | `#ff8a2a` | the main action |
| `pumpkinDark` | `#d9621a` | bottom edge of a pumpkin button |
| `ink` | `#2a1300` | text on pumpkin, moon and white; outlines |
| `slime` | `#8cf06a` | focus ring only |
| `ghostWhite` | `#f4f0ff` | main text, text fields |
| `ghostDim` | `#c9bfe8` | second text, labels |
| `moon` | `#f3d98a` | state: picked, marked, room, upright note |
| `dangerText` | `#ff9d8f` | join error text |
| `awayBg` | `#1b1038e6` | Away_Overlay (`night` at 90 %) |
| `muteBg` | `#221640ee` | Sound button fill (`tileFoot` at 93 %) |
| `sheetDim` | `#0a0618b3` | dim behind a bottom sheet (game parts) |
| `star` | `#ffffff99` | the six star dots of the page |

```ts
export const PHONE_KIT_COLOURS = {
  night: "#1b1038", nightHigh: "#2d1a5c", tile: "#2a1d4f", tileFoot: "#221640",
  tileLine: "#ffffff14", pillLine: "#ffffff30", shadow: "#00000066",
  pumpkin: "#ff8a2a", pumpkinDark: "#d9621a", ink: "#2a1300", slime: "#8cf06a",
  ghostWhite: "#f4f0ff", ghostDim: "#c9bfe8", moon: "#f3d98a", dangerText: "#ff9d8f",
  awayBg: "#1b1038e6", muteBg: "#221640ee", sheetDim: "#0a0618b3", star: "#ffffff99",
} as const;
export type PhoneKitColours = { readonly [K in keyof typeof PHONE_KIT_COLOURS]: string };
export const PHONE_KIT_DISABLED_OPACITY = 0.45;
```

## Font

Kit_Font stack `"Fredoka", "Trebuchet MS", sans-serif`, passed in as `fontStack` (each game loads the font file itself).

| Use | Size / weight |
|---|---|
| Main button (Touch to start, Join) | 24 px / 700 |
| Titles (`h1`, `h2`, `h3`) | weight 700 (sizes set by each game) |
| Status line (Joining…, The game ended) | 22 px / 600 |
| Text field | 22 px / 600 |
| Quiet button | 19 px / 600 |
| Body | 18 px |
| Field label | 15 px / 600 |
| Error text | 16 px / 600 |
| Upright note | 15 px / 600 |
| Away_Overlay text | 20 px / 600 |

## Components and Interfaces

### 1. Phone_Kit_Css (Requirement 1)

`kit/look/phone-kit.ts` imports nothing. Its file header says: "The shared phone look of the kit: tokens and one CSS builder. Each game passes its own colours, so the game keeps its colour source. Imports nothing."

```ts
export function phoneKitCss(c: PhoneKitColours, fontStack: string): string
```

It returns exactly this text (a template literal; `${…}` are the arguments). It was copied from the mockup and changed for the game: `.ph` → `html, body` / `body`, `.ph .app` → `#app`, `844px` → `100svh`, `.grants` is `position: fixed`, the custom properties are on `:root`, and the page gradient and stars are on `body::before` (Decision 6).

```css
html, body { margin: 0; min-height: 100%; }
body, body * { box-sizing: border-box; }
body {
  background: ${c.night};
  color: ${c.ghostWhite};
  font-family: ${fontStack};
  font-size: 18px;
  line-height: 1.35;
}
body::before {
  content: "";
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background-image:
    radial-gradient(2px 2px at 12% 6%, ${c.star} 50%, transparent 51%),
    radial-gradient(1.5px 1.5px at 30% 3%, ${c.star} 50%, transparent 51%),
    radial-gradient(2px 2px at 55% 8%, ${c.star} 50%, transparent 51%),
    radial-gradient(1.5px 1.5px at 72% 14%, ${c.star} 50%, transparent 51%),
    radial-gradient(2px 2px at 90% 5%, ${c.star} 50%, transparent 51%),
    radial-gradient(1.5px 1.5px at 44% 17%, ${c.star} 50%, transparent 51%),
    linear-gradient(180deg, ${c.nightHigh} 0%, ${c.night} 62%);
}
[hidden] { display: none !important; }
h1, h2, h3 {
  margin: 0;
  font-family: ${fontStack};
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: 0;
  text-transform: none;
  color: ${c.ghostWhite};
}
p { margin: 0; }
#app {
  position: relative;
  min-height: 100svh;
  padding: max(16px, env(safe-area-inset-top)) 0 64px;
  overflow-wrap: anywhere;
}
#app > section {
  width: 100%;
  max-width: 390px;
  margin: 0 auto;
  padding: 24px 20px;
}
button {
  width: 100%;
  min-height: 56px;
  padding: 0 20px;
  border: 2px solid ${c.pillLine};
  border-radius: 18px;
  background: ${c.tileFoot};
  color: ${c.ghostWhite};
  font-family: ${fontStack};
  font-size: 19px;
  font-weight: 600;
  line-height: 1;
  letter-spacing: 0;
  text-transform: none;
  box-shadow: none;
  -webkit-appearance: none;
  appearance: none;
  cursor: pointer;
}
#app > section > button, .join-form button, button.pk-main {
  min-height: 64px;
  border: none;
  border-radius: 20px;
  background: ${c.pumpkin};
  color: ${c.ink};
  font-size: 24px;
  font-weight: 700;
  box-shadow: 0 6px 0 ${c.pumpkinDark};
}
button:disabled { opacity: ${PHONE_KIT_DISABLED_OPACITY}; }
button:focus-visible, input:focus-visible { outline: 3px solid ${c.slime}; outline-offset: 2px; }
#app > section.start-view, #app > section:has(> .ready-steps) {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  gap: 14px;
  min-height: calc(100svh - 80px);
}
.ready-steps { color: ${c.ghostWhite}; }
#app > section:has(> .ready-steps) > button { margin-top: 10px; }
.join-form { display: flex; flex-direction: column; gap: 0; width: 100%; text-align: left; }
.join-form label {
  display: block;
  margin: 0 0 14px;
  font-family: ${fontStack};
  font-size: 15px;
  font-weight: 600;
  line-height: 20px;
  letter-spacing: 0;
  text-transform: none;
  color: ${c.ghostDim};
}
.join-form input {
  display: block;
  width: 100%;
  height: 60px;
  min-height: 0;
  margin: 6px 0 0;
  padding: 0 18px;
  border: 3px solid ${c.ghostWhite};
  border-radius: 16px;
  background: ${c.ghostWhite};
  color: ${c.ink};
  font-family: ${fontStack};
  font-size: 22px;
  font-weight: 600;
  letter-spacing: 0;
  text-align: left;
  box-shadow: none;
  -webkit-appearance: none;
  appearance: none;
}
.join-form input[name="room"] { letter-spacing: 0.12em; text-transform: uppercase; }
.join-form button { margin-top: 6px; }
.join-message { min-height: 1.4em; margin-top: 14px; }
.join-message p { margin: 0 0 2px; font-size: 16px; font-weight: 600; line-height: 1.35; color: ${c.dangerText}; }
#app > section:has(> p:only-child), #app > section:has(> p:first-child + button:last-child) {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  justify-content: center;
  gap: 20px;
  min-height: calc(100svh - 80px);
  text-align: center;
}
#app > section:has(> p:only-child) > p, #app > section:has(> p:first-child + button:last-child) > p { font-size: 22px; font-weight: 600; color: ${c.ghostWhite}; }
.upright-note { margin: 0; padding: 8px 12px; font-size: 15px; font-weight: 600; color: ${c.moon}; text-align: center; }
.screen-away-overlay { font-family: ${fontStack}; font-size: 20px; font-weight: 600; line-height: 1.35; }
.grants { position: fixed; bottom: 4px; left: 0; right: 0; font-size: 11px; opacity: 0.5; text-align: center; }
:root {
  --away-bg: ${c.awayBg};
  --away-fg: ${c.ghostWhite};
  --mute-bg: ${c.muteBg};
  --mute-fg: ${c.ghostWhite};
  --mute-line: ${c.pillLine};
  --mute-radius: 999px;
}
```

Why `body::before` with `z-index: -1`: every game page sets an inline `background` on `body` for the first paint, and an inline style beats a CSS rule. With no background on `html`, the body colour fills the window, and the fixed `::before` layer (gradient and stars) is painted above it and under the content.

The `.ready-steps` text keeps its own inline styles; the colour rule only sets the inherited colour. The Mute_Toggle and the Away_Overlay read the `:root` custom properties through their inline `var(…)` values.

### 2. Mute_Toggle (Requirement 2)

`clients/phone/mute-toggle.ts`, `TOGGLE_CSS`:

- `padding:0 12px` → `padding:0 14px`.
- `background:rgba(7,6,10,0.85);color:#eadfc4;` → `background:var(--mute-bg, rgba(7,6,10,0.85));color:var(--mute-fg, #eadfc4);`
- `border:1px solid #a8833f;border-radius:6px;` → `border:1px solid var(--mute-line, #a8833f);border-radius:var(--mute-radius, 6px);`

Everything else in `TOGGLE_CSS` stays. A page that sets none of the four properties gets the old look (the fallbacks), like the Away_Overlay today.

### 3. Ready_Steps (Requirement 3)

`clients/phone/ready-steps.ts`, three inline strings:

- lead `p`: `margin: 0 0 10px; font-weight: 700; font-size: 1.15em; text-align: center` → `margin: 0 0 12px; font-weight: 700; font-size: 1.5em; text-align: center`.
- each `li`: `gap: 10px; padding: 8px 10px; border-radius: 12px;` → `gap: 12px; padding: 12px 14px; border-radius: 16px;` (the rest of the string stays).

## Checked numbers

Contrast (WCAG), kit values:

| Text | Colours | Ratio | Need |
|---|---|---|---|
| Main text on the page, top | `#f4f0ff` on `#2d1a5c` | 13.3 | 4.5 |
| Second text on the page, top | `#c9bfe8` on `#2d1a5c` | 8.6 | 4.5 |
| Moon text on the page, top | `#f3d98a` on `#2d1a5c` | 10.7 | 4.5 |
| Error text, page top / bottom | `#ff9d8f` on `#2d1a5c` / `#1b1038` | 7.4 / 8.9 | 4.5 |
| Ink on pumpkin | `#2a1300` on `#ff8a2a` | 7.5 | 4.5 |
| Ink in a text field | `#2a1300` on `#f4f0ff` | 15.7 | 4.5 |
| Ready step detail (80 %) on its row | `#d0cae2` on `#41306d` | 7.1 | 4.5 |
| Sound button text | `#f4f0ff` on `#22163f` | 14.9 | 4.5 |
| Away text, worst case (over a moon part) | `#f4f0ff` on `#302440` | 12.9 | 4.5 |

Flash limit: the shared parts have no animation at all. The page is dark (`night` 0.009, `nightHigh` 0.021 relative luminance). The only shared flash is the kit `signal-flash` layer (`kit/outputs/flash.ts`, not changed); each game spec sets its opacity.

## Correctness Properties

### Property 1: Only the passed colours
For any `PhoneKitColours` value `c`, every colour in `phoneKitCss(c, f)` is a value of `c` or `transparent`.
**Validates: Requirements 1.3, 1.5**

### Property 2: No motion, no outside files
`phoneKitCss` text holds no `url(`, `@import`, `@media`, `animation`, `transition` or `@keyframes`.
**Validates: Requirement 1.4**

### Property 3: Old look without the properties
With no `--mute-*` property set, the Mute_Toggle resolves to its old colours and radius.
**Validates: Requirement 2.3**

These are covered by fixed example tests (Testing Strategy). No property-based test is added.

## Error Handling

- If the Kit_Font fails to load, the page uses "Trebuchet MS", then sans-serif (the stack the game passes).

## Testing Strategy

- New `kit/look/phone-kit.test.ts`:
  - `PHONE_KIT_COLOURS` has the 19 values of "Tokens"; `PHONE_KIT_DISABLED_OPACITY` is 0.45.
  - Property 1: call `phoneKitCss` with a fake colours object where each key has its own value `#0000NN` (NN = 01, 02, …), and font `"F"`. Every match of `/#[0-9a-fA-F]{3,8}\b/g` in the text is one of the fake values, and every fake value except those of `tile`, `tileLine`, `shadow` and `sheetDim` appears; no `rgb(`, `rgba(`, `hsl(`.
  - Property 2: none of `url(`, `@import`, `@media`, `animation`, `transition`, `@keyframes`.
  - The text has `:root {` with the six custom properties and `--mute-radius: 999px`; `font-family: F` appears; `opacity: 0.45` appears.
  - With `var(--c-x)` strings as values, the text holds no colour literal (hex, rgb(, rgba(, hsl(); `#app` id selectors are allowed.
- `clients/phone/mute-toggle.test.ts`: `TOGGLE_CSS` contains `var(--mute-bg, rgba(7,6,10,0.85))`, `var(--mute-fg, #eadfc4)`, `var(--mute-line, #a8833f)`, `var(--mute-radius, 6px)` and `padding:0 14px` (check the source string, as for `env()`). Keep the position, size and click tests.
- `clients/phone/ready-steps.test.ts`: the lead has `font-size: 1.5em` and `margin: 0 0 12px`; each row has `gap: 12px`, `padding: 12px 14px`, `border-radius: 16px`. Keep the text and order tests.
- `.kiro/hooks/check.sh` check 2 (kit does not import from games) must pass.
- Chrome look check by Claude (not Kiro): the three phone start views at 390 px (bigger Ready_Steps, Sound button unchanged on every game because no game sets the properties yet).

## Decisions

- The Phone_Kit takes colours as strings, so Spirit Board can pass `var(--c-…)` and keep its "no colour literal in CSS" rule, and the other two games pass their `PALETTE` values.
- `star` is one token for the six dots (requirements Decision 5).
- The disabled opacity 0.45 is a kit constant; it equals Spirit Board's `DISABLED_OPACITY`.
