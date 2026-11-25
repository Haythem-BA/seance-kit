# Design Document: haunted-canvas-kit-look

## Overview

This design follows `requirements.md` in this folder. It changes only the look of Haunted Canvas: the `PALETTE` values and new tokens, the font, the two HTML page colours, `look/screen-style.ts` and `look/phone-style.ts`. No view file changes: `screen/pick-view.ts` and `screen/paint-view.ts` read `PALETTE.faint` and the brush colours only, `phone/join-header.ts` reads `PALETTE.text` and `PALETTE.muted` for its two icons (the logo colour is set by CSS on top), and `phone/vote-view.ts` reads `PALETTE.faint`. All paths are under `games/haunted-canvas/` unless said.

The CSS blocks below were copied from the mockup and changed for the game: `var(--h-…)` → `${PALETTE.…}` (same names in camelCase), the phone kit names (`--c-…`) → this game's `PALETTE` names, `var(--f-kit)` → `${ui}`, `.ph.hc ` dropped, `844px` → `100svh`, and `.hc-sheet-dim` is `position: fixed`.

## Architecture

```mermaid
flowchart LR
  TH["theme.ts (PALETTE, FONTS)"] --> SS["look/screen-style.ts (screenStyleText)"]
  TH --> PS["look/phone-style.ts (phoneStyleText)"]
  PK["kit/look/phone-kit.ts (phoneKitCss)"] --> PS
  FN["look/fonts.ts (ensureFonts: Fredoka FontFace)"] --> SC["screen.ts / phone.ts"]
```

## The idea

- **A white canvas in a purple night.** The room is the purple night and only the canvas is white paper, with a thick ink outline, like a picture on an easel. The paint colours read exactly as today, and the canvas is the brightest thing on the TV.
- **Coloured picture icons** on the Vote_Cards (TV and phone): pumpkin orange, ghost white, bat violet, house moon, cat sky blue, hat green. Blank stays a dashed box.
- **Pumpkin means "you act here":** New picture, Touch to start, Join, Done, and the dashed edge of the Paint_Pad. **Moon means "state":** the Lead_Card, a marked vote, the picked speed and size, "painting", the countdown.
- **Kit panels:** Vote_Cards are kit tiles; the three header texts of the Pick_View sit in dark kit pills over the Lobby_Art; the Join_Card is the white QR card.

## Font

Kit_Font. `FONTS.ui = "Fredoka"`. Both style files build the stack as below (was `system-ui` in the middle):

```ts
const ui = `'${FONTS.ui}', 'Trebuchet MS', sans-serif`;
```

 Fredoka has no 800: 800 → 700 (titles, numbers, main buttons), 700 → 600 (names, labels, quiet buttons), 600 → 600, 400 → 400 to 500 (body). Sizes stay, except: main button 22 → 24 px (TV and phone), TV "Scan to join" 15 → 16 px. Letter-spacing -1px / -0.5px of the two titles → 0.

`look/fonts.ts` (same shape as `games/ghost-run/look/fonts.ts`):

```ts
// Loads the Fredoka font of Haunted Canvas from the repo with FontFace. The face is added to
// document.fonts only after it has loaded. If it cannot load, the fallback stack stays in use.
import { FONTS } from "../theme.ts";

export const FONT_FILE = "/fonts/Fredoka-Variable.ttf";

/** Starts loading Fredoka. It returns a promise that always resolves, even when the load fails. */
export async function ensureFonts(doc: Document): Promise<void> {
  try {
    const face = new FontFace(FONTS.ui, `url(${FONT_FILE})`, { weight: "300 700" });
    await face.load();
    doc.fonts.add(face);
  } catch {
    // The fallback stack stays in use.
  }
}
```

`FONT_CSS_URL` and `FONT_LINK_ID` are removed; nothing adds a `<link>` any more.

## Tokens (`theme.ts`)

The names stay, so the style files and the view files keep their imports. Colours with alpha are written as `rgba()` (the Theme test allows `#rrggbb` or `rgba()`). Header comment: "The Theme of Haunted Canvas: the kit look (purple night, white canvas paper, dark kit tiles, pumpkin for the main action, moon for state, Fredoka). Every colour is `#rrggbb` or an rgba() string. This file imports nothing, so tests can read it in Node."

### PALETTE, changed values

| Token | Old | New | Now paints |
|---|---|---|---|
| `page` | `#ffffff` | `#1b1038` | page behind the stage, phone page bottom |
| `paintBg` | `#f2f2f5` | `#1b1038` | Paint stage and its page |
| `text` | `#1d1d1f` | `#f4f0ff` | main text |
| `muted` | `#6e6e78` | `#c9bfe8` | second text |
| `quiet` | `#9a9aa3` | `#c9bfe8` | "pointing" |
| `faint` | `#b9b9c2` | `#c9bfe8` | dashed Blank icon |
| `card` | `#f6f6f8` | `#2a1d4f` | Vote_Cards, sheet, logo box |
| `border` | `#e3e3e8` | `rgba(255, 255, 255, 0.19)` | quiet button border |
| `line` | `#ececf0` | `rgba(255, 255, 255, 0.08)` | list lines, panel inner line |
| `edge` | `#d5d5dc` | `rgba(255, 255, 255, 0.19)` | sheet handle |
| `accent` | `#f08a24` | `#ff8a2a` | main actions only (pumpkin) |
| `tint` | `#fff4e8` | `#3b2c6e` | Lead_Card, marked card, pad while the thumb is down |
| `padDash` | `#f0b778` | `#ff8a2a` | dashed edge of the pad |
| `dim` | `rgba(29, 29, 31, 0.35)` | `rgba(10, 6, 24, 0.7)` | behind the sheet |
| `shadowNear` | `rgba(0, 0, 0, 0.06)` | `rgba(0, 0, 0, 0.4)` | canvas drop shadow |
| `shadowFar` | `rgba(0, 0, 0, 0.08)` | `rgba(0, 0, 0, 0.4)` | card and canvas shadow |
| `sheetShadow` | `rgba(0, 0, 0, 0.12)` | `rgba(0, 0, 0, 0.4)` | sheet shadow |
| `lobbyShade` | `rgba(255, 255, 255, 0.2)` | `rgba(18, 8, 38, 0.35)` | shade over the Lobby_Art |
| `cardGlass` | `rgba(255, 255, 255, 0.88)` | `rgba(42, 29, 79, 0.92)` | Pick cards over the picture |
| `headGlass` | `rgba(255, 255, 255, 0.8)` | `rgba(42, 29, 79, 0.92)` | title, line and count pills |

Not changed: `white` `#ffffff` (the canvas paper, the inside of a pointing dot, tag text).

### PALETTE, new tokens

| Token | Value | Used for |
|---|---|---|
| `pageHigh` | `#2d1a5c` | top of the phone page gradient |
| `ink` | `#2a1300` | canvas outline, picture outline, name tags, text on pumpkin / moon / paper |
| `accentDark` | `#d9621a` | bottom edge of the pumpkin buttons |
| `moon` | `#f3d98a` | lead ring, marked ring, picked options, countdown, "painting", room line |
| `cardFoot` | `#221640` | quiet buttons, pad, QR card edge |
| `paper` | `#f4f0ff` | Join_Card and QR backgrounds |
| `slime` | `#8cf06a` | focus ring only |
| `stepFill` | `rgba(255, 255, 255, 0.1)` | motion note box on the phone |
| `dangerText` | `#ff9d8f` | join error text |
| `awayBg` | `rgba(27, 16, 56, 0.9)` | phone Away overlay (phone kit `awayBg`) |
| `muteBg` | `rgba(34, 22, 64, 0.93)` | phone Sound button (phone kit `muteBg`) |
| `star` | `rgba(255, 255, 255, 0.6)` | phone page stars (phone kit `star`) |
| `picPumpkin` | `#ffa64d` | Pumpkin icon |
| `picGhost` | `#f4f0ff` | Ghost icon |
| `picBat` | `#b79cff` | Bat icon |
| `picHouse` | `#f3d98a` | Haunted House icon |
| `picCat` | `#9fd4ff` | Black Cat icon |
| `picHat` | `#9be37a` | Witch Hat icon |

Not changed: `COLOURS` and `SIZES` in `rules/brush.ts`, `PICTURES`, `LOBBY_ART_PATH`, every number in `constants.ts`.

`clients/haunted-canvas/index.html` and `clients/haunted-canvas/phone/index.html`: inline body background `#ffffff` → `#1b1038`.

## Components and Interfaces

### 3. Screen CSS (Requirement 3): `look/screen-style.ts`

`screenStyleText()` keeps, in this order and unchanged (their colours follow the changed tokens; only `ui` changes, section "Font"): `html, body`, `html`, `html:has(.hc-stage-paint)`, `body`, `[hidden]`, `.hc-stage` (with `position: fixed`), then the comment and the two Lobby_Art rules `html:has(.hc-stage-lobby)` and `.hc-stage.hc-stage-lobby`. Every other old rule (from `.hc-title` to the end, including the old `.hc-stage-lobby .hc-card…` glass and header rules) is removed. After the kept rules comes this block:

```css
.hc-stage { overflow: hidden; color: ${PALETTE.text}; font-family: ${ui}; }
.hc-title {
  position: absolute; left: 90px; top: 50px;
  font-family: ${ui}; font-weight: 700; font-size: 60px; line-height: 1; letter-spacing: 0; white-space: nowrap;
  color: ${PALETTE.text};
}
.hc-line { position: absolute; left: 92px; top: 124px; font-family: ${ui}; font-weight: 500; font-size: 24px; white-space: nowrap; color: ${PALETTE.muted}; }
.hc-count { position: absolute; right: 90px; top: 46px; text-align: right; }
.hc-count-label { font-family: ${ui}; font-weight: 600; font-size: 15px; color: ${PALETTE.muted}; }
.hc-count-num { font-family: ${ui}; font-weight: 700; font-size: 64px; line-height: 1; color: ${PALETTE.moon}; }
.hc-grid { position: absolute; left: 90px; top: 190px; width: 1100px; display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 28px; }
.hc-card {
  box-sizing: border-box; height: 250px; padding: 20px 16px 16px;
  border-radius: 20px; border: 3px solid transparent;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  background: ${PALETTE.card};
  box-shadow: 0 10px 30px ${PALETTE.shadowFar}, inset 0 0 0 2px ${PALETTE.line};
}
.hc-card.lead { background: ${PALETTE.tint}; border-color: ${PALETTE.moon}; box-shadow: 0 10px 30px ${PALETTE.shadowFar}; }
.hc-card svg { width: 130px; height: 130px; fill: none; stroke: ${PALETTE.text}; stroke-linejoin: round; stroke-linecap: round; }
.hc-card path { stroke-width: 4px; vector-effect: non-scaling-stroke; }
.hc-card:nth-child(1) svg { stroke: ${PALETTE.picPumpkin}; }
.hc-card:nth-child(2) svg { stroke: ${PALETTE.picGhost}; }
.hc-card:nth-child(3) svg { stroke: ${PALETTE.picBat}; }
.hc-card:nth-child(4) svg { stroke: ${PALETTE.picHouse}; }
.hc-card:nth-child(5) svg { stroke: ${PALETTE.picCat}; }
.hc-card:nth-child(6) svg { stroke: ${PALETTE.picHat}; }
.hc-card-name { font-family: ${ui}; font-weight: 600; font-size: 22px; white-space: nowrap; color: ${PALETTE.text}; }
.hc-dots { display: flex; gap: 8px; height: 18px; align-items: center; }
.hc-dot { box-sizing: border-box; width: 18px; height: 18px; border-radius: 50%; box-shadow: 0 0 0 2px ${PALETTE.text}; }
.hc-join {
  box-sizing: border-box; height: 250px; padding: 20px 16px 16px;
  border-radius: 20px; border: none;
  background: ${PALETTE.paper}; color: ${PALETTE.ink};
  box-shadow: 0 6px 0 ${PALETTE.cardFoot};
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
}
.hc-join-label { font-family: ${ui}; font-weight: 600; font-size: 16px; color: ${PALETTE.ink}; }
.hc-qr { width: 120px; height: 120px; border: 0; border-radius: 0; background: ${PALETTE.paper}; box-shadow: none; }
.hc-code { font-family: ${ui}; font-weight: 700; font-size: 30px; letter-spacing: 6px; color: ${PALETTE.ink}; }
.hc-stage-paint { background: ${PALETTE.paintBg}; }
.hc-canvas-area {
  position: absolute; left: 48px; top: 48px; width: 880px; height: 704px;
  border-radius: 20px; overflow: hidden;
  background: ${PALETTE.white};
  box-shadow: 0 0 0 5px ${PALETTE.ink}, 0 14px 0 5px ${PALETTE.shadowFar};
}
.hc-paint-layer { position: absolute; left: 0; top: 0; width: 880px; height: 704px; }
.hc-outline { position: absolute; left: 115px; top: 27px; width: 650px; height: 650px; fill: none; stroke: ${PALETTE.ink}; stroke-width: 1.6; stroke-linejoin: round; stroke-linecap: round; }
.hc-dots-layer { position: absolute; inset: 0; pointer-events: none; }
.hc-player-dot { position: absolute; box-sizing: border-box; border-radius: 50%; transform: translate(-50%, -50%); border: 4px solid var(--c); background: ${PALETTE.white}; box-shadow: 0 0 0 2px ${PALETTE.ink}; }
.hc-player-dot.down { border: 3px solid ${PALETTE.white}; background: var(--c); box-shadow: 0 0 0 2px ${PALETTE.ink}; }
.hc-player-dot.down.small { border-width: 2px; }
.hc-tag {
  position: absolute; left: 50%; top: calc(100% + 9px); transform: translateX(-50%);
  padding: 3px 10px; border-radius: 999px;
  background: ${PALETTE.ink};
  font-family: ${ui}; font-weight: 600; font-size: 14px; line-height: 1.2; white-space: nowrap;
  color: ${PALETTE.white};
}
.hc-side { position: absolute; left: 968px; top: 56px; width: 264px; display: flex; flex-direction: column; gap: 18px; }
.hc-side-label { font-family: ${ui}; font-weight: 600; font-size: 15px; color: ${PALETTE.muted}; }
.hc-side-pic { margin-top: 4px; font-family: ${ui}; font-weight: 700; font-size: 44px; line-height: 1.05; color: ${PALETTE.text}; }
.hc-list { display: flex; flex-direction: column; border-top: 2px solid ${PALETTE.line}; max-height: 448px; overflow: hidden; }
.hc-row { display: flex; align-items: center; gap: 12px; height: 56px; border-bottom: 2px solid ${PALETTE.line}; }
.hc-swatch { flex: none; box-sizing: border-box; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; }
.hc-swatch-dot { display: block; box-sizing: border-box; border-radius: 50%; box-shadow: 0 0 0 2px ${PALETTE.text}; }
.hc-row-name { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; font-family: ${ui}; font-weight: 600; font-size: 24px; color: ${PALETTE.text}; }
.hc-row-state { margin-left: auto; flex: none; font-family: ${ui}; font-size: 17px; color: ${PALETTE.quiet}; }
.hc-row-state.down { font-weight: 600; color: ${PALETTE.moon}; }
.hc-hint { font-family: ${ui}; font-size: 17px; line-height: 1.4; color: ${PALETTE.muted}; }
.hc-btn-new, .hc-btn-clear { box-sizing: border-box; width: 264px; font-family: ${ui}; cursor: pointer; border-radius: 999px; }
.hc-btn-new {
  height: 56px; margin-top: 6px; border: none;
  background: ${PALETTE.accent}; color: ${PALETTE.ink};
  font-weight: 700; font-size: 24px; line-height: 1;
  box-shadow: 0 5px 0 ${PALETTE.accentDark};
}
.hc-btn-clear {
  height: 48px; border: 2px solid ${PALETTE.border};
  background: ${PALETTE.cardFoot}; color: ${PALETTE.text};
  font-weight: 600; font-size: 18px; line-height: 1;
}
.hc-btn-new:focus-visible, .hc-btn-clear:focus-visible { outline: 3px solid ${PALETTE.slime}; outline-offset: 2px; }
.hc-join-paint { position: absolute; left: 968px; top: 640px; width: 264px; display: flex; align-items: center; gap: 14px; }
.hc-qr-paint { flex: none; box-sizing: border-box; width: 84px; height: 84px; border: 8px solid ${PALETTE.paper}; border-radius: 12px; background: ${PALETTE.paper}; box-shadow: 0 4px 0 ${PALETTE.cardFoot}; }
.hc-join-paint-label { font-family: ${ui}; font-weight: 600; font-size: 14px; color: ${PALETTE.muted}; }
.hc-code-paint { font-family: ${ui}; font-weight: 700; font-size: 30px; line-height: 1.2; letter-spacing: 6px; color: ${PALETTE.text}; }
/* The Pick stage with the Lobby_Art: the three header texts sit in kit panels (same offsets as today). */
.hc-stage-lobby .hc-card:not(.lead) { background: ${PALETTE.cardGlass}; }
.hc-stage-lobby .hc-title, .hc-stage-lobby .hc-line, .hc-stage-lobby .hc-count {
  padding: 6px 14px; border-radius: 14px; background: ${PALETTE.headGlass};
  box-shadow: inset 0 0 0 2px ${PALETTE.line};
}
.hc-stage-lobby .hc-title, .hc-stage-lobby .hc-line { margin-top: -6px; margin-left: -14px; }
.hc-stage-lobby .hc-count { margin-top: -6px; margin-right: -14px; }
```

`screen/pick-view.ts` and `screen/paint-view.ts` do not change. The new rules have no colour literal (`transparent` is a keyword) and no `animation`, `transition` or `@keyframes`.

### 4. Phone CSS (Requirement 4): `look/phone-style.ts`

```ts
import { phoneKitCss, type PhoneKitColours } from "../../../kit/look/phone-kit.ts";
import { FONTS, PALETTE } from "../theme.ts";

/** The phone kit colours from this game's PALETTE. */
const KIT_COLOURS: PhoneKitColours = {
  night: PALETTE.page, nightHigh: PALETTE.pageHigh, tile: PALETTE.card, tileFoot: PALETTE.cardFoot,
  tileLine: PALETTE.line, pillLine: PALETTE.border, shadow: PALETTE.sheetShadow,
  pumpkin: PALETTE.accent, pumpkinDark: PALETTE.accentDark, ink: PALETTE.ink, slime: PALETTE.slime,
  ghostWhite: PALETTE.text, ghostDim: PALETTE.muted, moon: PALETTE.moon, dangerText: PALETTE.dangerText,
  awayBg: PALETTE.awayBg, muteBg: PALETTE.muteBg, sheetDim: PALETTE.dim, star: PALETTE.star,
};

export function phoneStyleText(): string {
  const ui = `'${FONTS.ui}', 'Trebuchet MS', sans-serif`;
  return `${phoneKitCss(KIT_COLOURS, ui)}
<the block below>`;
}
```

Every old rule of `phoneStyleText()` is removed (the Phone_Kit_Css covers the page, sections, buttons, the join form, the upright note and the away overlay). `injectPhoneStyle` and `STYLE_ID` stay. The block:

```css
#app > section.hc-phone-view {
  min-height: calc(100svh - 64px);
  padding: 28px 20px 16px;
  display: flex; flex-direction: column; gap: 14px;
  text-align: left;
}
.hc-wait { margin: auto 0; font-size: 22px; font-weight: 600; line-height: 1.3; color: ${PALETTE.text}; text-align: center; }
.hc-vote, .hc-paint { display: flex; flex-direction: column; width: 100%; flex: 1; }
.hc-p-name, .hc-paint-head { margin: 0; font-size: 15px; font-weight: 600; line-height: 20px; color: ${PALETTE.muted}; overflow-wrap: anywhere; }
.hc-p-title, .hc-paint-name { margin: 2px 0 0; font-size: 32px; overflow-wrap: anywhere; }
.hc-p-line { margin: 6px 0 16px; font-size: 16px; line-height: 1.4; color: ${PALETTE.muted}; }
.hc-vote-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
button.hc-vote-card {
  box-sizing: border-box; width: 100%; height: 132px; min-height: 0; margin: 0; padding: 10px 6px 8px;
  border: 3px solid transparent; border-radius: 18px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px;
  cursor: pointer; touch-action: manipulation;
  background: ${PALETTE.card}; color: ${PALETTE.text};
  box-shadow: inset 0 0 0 2px ${PALETTE.line};
  font: inherit;
}
button.hc-vote-card.marked { background: ${PALETTE.tint}; border-color: ${PALETTE.moon}; box-shadow: none; }
.hc-vote-card svg { width: 70px; height: 70px; fill: none; stroke: ${PALETTE.text}; stroke-linejoin: round; stroke-linecap: round; }
.hc-vote-card path { stroke-width: 5; }
.hc-vote-card:nth-child(1) svg { stroke: ${PALETTE.picPumpkin}; }
.hc-vote-card:nth-child(2) svg { stroke: ${PALETTE.picGhost}; }
.hc-vote-card:nth-child(3) svg { stroke: ${PALETTE.picBat}; }
.hc-vote-card:nth-child(4) svg { stroke: ${PALETTE.picHouse}; }
.hc-vote-card:nth-child(5) svg { stroke: ${PALETTE.picCat}; }
.hc-vote-card:nth-child(6) svg { stroke: ${PALETTE.picHat}; }
.hc-vote-card-name { font-weight: 600; font-size: 15px; line-height: 18px; text-align: center; overflow-wrap: anywhere; }
.hc-vote-foot { display: flex; flex-direction: row; justify-content: space-between; align-items: baseline; margin-top: auto; padding-top: 14px; font-size: 15px; font-weight: 600; color: ${PALETTE.muted}; }
.hc-foot-row { display: flex; flex-wrap: wrap; gap: 4px; }
.hc-foot-value { color: ${PALETTE.moon}; overflow-wrap: anywhere; }
/* Paint view */
.hc-paint-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.hc-paint-text { min-width: 0; }
button.hc-gear { width: 52px; height: 52px; min-height: 52px; flex: 0 0 52px; padding: 0; display: flex; align-items: center; justify-content: center; border-radius: 50%; }
button.hc-gear svg { width: 26px; height: 26px; fill: none; stroke: ${PALETTE.text}; stroke-linecap: round; stroke-linejoin: round; }
.hc-colours { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px 0; justify-items: center; margin-top: 20px; }
button.hc-colour, button.hc-colour.hc-colour-bone {
  width: min(72px, 22vw); height: min(72px, 22vw); min-height: 0; padding: 0;
  border-radius: 50%; border: 3px solid ${PALETTE.muted};
  background: var(--swatch);
}
button.hc-colour[aria-pressed="true"] { border-color: ${PALETTE.ink}; box-shadow: 0 0 0 5px ${PALETTE.text}; }
.hc-pad {
  position: relative; flex: 1; margin-top: 20px;
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px;
  overflow: hidden; border-radius: 22px;
  background: ${PALETTE.cardFoot}; border: 3px dashed ${PALETTE.accent};
  touch-action: none; user-select: none; -webkit-user-select: none; text-align: center;
}
.hc-pad.down { border: 3px solid ${PALETTE.accent}; background: ${PALETTE.tint}; }
.hc-pad-dot { position: absolute; border-radius: 50%; transform: translate(-50%, -50%); box-sizing: border-box; border: 3px solid ${PALETTE.white}; box-shadow: 0 0 0 2px ${PALETTE.ink}; pointer-events: none; }
.hc-pad-text, .hc-pad-line { position: relative; pointer-events: none; margin: 0; }
.hc-pad-text { font-weight: 700; font-size: 28px; color: ${PALETTE.text}; }
.hc-pad-line { font-size: 16px; color: ${PALETTE.muted}; }
button.hc-center { margin-top: 14px; }
/* Settings sheet */
.hc-sheet-dim { position: fixed; inset: 0; z-index: 10; display: flex; align-items: flex-end; justify-content: center; background: ${PALETTE.dim}; }
.hc-sheet {
  width: 100%; max-width: 390px; max-height: 100svh; overflow-y: auto;
  display: flex; flex-direction: column; gap: 20px;
  padding: 12px 20px 72px; border-radius: 24px 24px 0 0;
  background: ${PALETTE.card};
  box-shadow: 0 -10px 30px ${PALETTE.sheetShadow}, inset 0 2px 0 ${PALETTE.border};
}
.hc-sheet-handle { align-self: center; width: 44px; height: 5px; border-radius: 3px; background: ${PALETTE.border}; }
.hc-sheet-head { display: flex; align-items: center; gap: 16px; }
.hc-sheet-preview { flex: 0 0 84px; width: 84px; height: 84px; display: flex; align-items: center; justify-content: center; border-radius: 16px; background: ${PALETTE.white}; box-shadow: 0 0 0 3px ${PALETTE.ink}; }
.hc-sheet-dot, .hc-sheet-option-dot { display: block; border-radius: 50%; }
.hc-sheet-option-dot { box-shadow: 0 0 0 2px ${PALETTE.text}; }
.hc-sheet-head-text { min-width: 0; }
.hc-sheet-title { font-size: 30px; }
.hc-sheet-summary { margin: 4px 0 0; font-size: 16px; line-height: 1.4; color: ${PALETTE.muted}; overflow-wrap: anywhere; }
.hc-sheet-group { display: flex; flex-direction: column; gap: 10px; }
.hc-sheet-label { font-weight: 600; font-size: 15px; line-height: 20px; color: ${PALETTE.muted}; }
.hc-sheet-options { display: flex; flex-direction: row; gap: 8px; }
button.hc-sheet-option { flex: 1 1 0; min-width: 0; min-height: 60px; padding: 0 6px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; font-size: 18px; border-radius: 16px; }
button.hc-sheet-option.hc-sheet-option-size { min-height: 96px; }
button.hc-sheet-option[aria-pressed="true"] { border-color: ${PALETTE.moon}; background: ${PALETTE.moon}; color: ${PALETTE.ink}; }
button.hc-sheet-option[aria-pressed="true"] .hc-sheet-option-dot { box-shadow: 0 0 0 2px ${PALETTE.ink}; }
.hc-sheet-hint { font-size: 15px; line-height: 1.4; color: ${PALETTE.muted}; }
button.hc-sheet-done { min-height: 64px; border: none; border-radius: 20px; background: ${PALETTE.accent}; color: ${PALETTE.ink}; font-size: 24px; font-weight: 700; box-shadow: 0 6px 0 ${PALETTE.accentDark}; }
/* Start and join views */
#app > section.start-view, #app > section:has(> .join-form) {
  min-height: calc(100svh - 64px);
  padding: 40px 20px 16px;
  display: flex; flex-direction: column; align-items: stretch; justify-content: flex-start; gap: 0;
}
.hc-join-head { display: contents; }
.hc-join-brand { display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 12px; }
.hc-join-logo { flex: 0 0 52px; width: 52px; height: 52px; display: flex; align-items: center; justify-content: center; border-radius: 14px; background: ${PALETTE.card}; box-shadow: inset 0 0 0 2px ${PALETTE.line}; }
.hc-join-logo svg { stroke: ${PALETTE.picPumpkin}; }
.hc-join-brand-text { min-width: 0; }
.hc-join-brand-name { font-weight: 700; font-size: 26px; line-height: 1.1; color: ${PALETTE.text}; }
.hc-join-room { font-size: 15px; font-weight: 600; line-height: 20px; color: ${PALETTE.moon}; overflow-wrap: anywhere; }
.hc-join-title { margin: 44px 0 0; font-size: 34px; }
.hc-join-line { margin: 10px 0 0; font-size: 17px; line-height: 1.4; color: ${PALETTE.muted}; }
.hc-join-note { order: 1; margin-top: auto; display: flex; flex-direction: row; align-items: center; gap: 10px; padding: 14px 16px; border-radius: 16px; background: ${PALETTE.stepFill}; }
.hc-join-note svg { flex: 0 0 22px; width: 22px; height: 22px; fill: none; stroke: ${PALETTE.muted}; }
.hc-join-note p { font-size: 15px; line-height: 1.4; color: ${PALETTE.muted}; }
.join-form label:has(input[name="name"]) { margin-top: 22px; font-size: 0; color: transparent; }
.hc-join-head.has-room ~ .join-form:not(:has(.join-message p)) label:has(input[name="room"]) { display: none; }
.hc-join-head:not(.has-room) ~ .join-form label:has(input[name="room"]), .join-form:has(.join-message p) label:has(input[name="room"]) { margin-top: 22px; }
.join-form:has(.join-message p) label:has(input[name="name"]), .hc-join-head:not(.has-room) ~ .join-form label:has(input[name="name"]) { margin-top: 0; }
.join-form button { margin-top: 2px; }
.join-message { margin-bottom: 14px; }
.start-view .hc-join-title, .start-view .hc-join-line { display: none; }
.start-view .ready-steps { margin-top: 28px !important; }
.start-view > button { margin-top: 6px; margin-bottom: 16px; }
```

The two small size changes are in this block: `button.hc-vote-card` height 132 px (icon `svg` 70 px) and `.hc-sheet` bottom padding 72 px. The phone view files do not change.

## Checked numbers

Contrast (WCAG). Text over the Lobby_Art: the lightest picture pixel after the shade is `#aca9b3`; a panel over it is `#342857`.

| Text | Colours | Ratio | Need |
|---|---|---|---|
| Pick: title and card names on a panel over the picture (worst pixel) | `#f4f0ff` on `#342857` | 11.8 | 4.5 |
| Pick: line, count label on a panel (worst pixel) | `#c9bfe8` on `#342857` | 7.6 | 4.5 |
| Pick: countdown number (moon) on a panel (worst pixel) | `#f3d98a` on `#342857` | 9.5 | 3 |
| Pick: card name on the Lead_Card | `#f4f0ff` on `#3b2c6e` | 10.6 | 4.5 |
| Pick: Join_Card, ink on paper | `#2a1300` on `#f4f0ff` | 15.7 | 4.5 |
| Icons on a card: pumpkin / ghost / bat / house / cat / hat / blank | | 7.8 / 13.5 / 6.6 / 10.9 / 9.6 / 9.8 / 8.7 | 3 |
| Lowest icon on the Lead_Card (bat) | `#b79cff` on `#3b2c6e` | 5.2 | 3 |
| Lead ring (moon) on the Lead_Card | `#f3d98a` on `#3b2c6e` | 8.5 | 3 |
| Paint: picture name, player names | `#f4f0ff` on `#1b1038` | 15.9 | 4.5 |
| Paint: "Painting", hint, "pointing" | `#c9bfe8` on `#1b1038` | 10.3 | 4.5 |
| Paint: "painting" (moon) | `#f3d98a` on `#1b1038` | 12.8 | 4.5 |
| Ink on pumpkin (New picture, Done, Join, Touch to start) | `#2a1300` on `#ff8a2a` | 7.5 | 4.5 |
| "Clear all", "Center my brush", options | `#f4f0ff` on `#221640` | 14.9 | 4.5 |
| Name tag: white on ink | `#ffffff` on `#2a1300` | 17.6 | 4.5 |
| Picture outline on the canvas | `#2a1300` on `#ffffff` | 17.6 | 3 |
| Phone: pad text / pad line | `#f4f0ff` / `#c9bfe8` on `#221640` | 14.9 / 9.6 | 4.5 |
| Phone: pad text / pad line, thumb down | `#f4f0ff` / `#c9bfe8` on `#3b2c6e` | 10.6 / 6.8 | 4.5 |
| Phone: picked option, ink on moon | `#2a1300` on `#f3d98a` | 12.7 | 4.5 |
| Phone: sheet labels | `#c9bfe8` on `#2a1d4f` | 8.7 | 4.5 |
| Phone: "Your vote" value (moon) on the page | `#f3d98a` on `#1b1038` | 12.8 | 4.5 |
| Phone: motion note | `#c9bfe8` on `#31274c` | 7.9 | 4.5 |
| Phone: room line (moon) | `#f3d98a` on `#2d1a5c` | 10.7 | 4.5 |
| Shapes: swatch ring on the page, pumpkin pad edge on the pad | | 8.6 / 7.1 | 3 |

Brush colours on the dark UI: Black `#1a120c` and Purple `#8a4fd8` are close to the purple page, so every swatch, vote dot and list dot gets a light ring (`text` or `muted`). On the canvas they are on white, as today.

Flash limit (haunted-canvas Requirement 8.4: the game adds no flash):

- The new CSS has no `animation`, `transition` or `@keyframes`, the same as today.
- Light changes only when a player acts or once per second: a vote mark, the Lead_Card, the countdown number, the pad while a thumb is down.
- The pad fill while the thumb is down: `cardFoot` → `tint`, relative luminance 0.013 → 0.039 (a change of 0.026, far under 0.1).
- The Lead_Card: `card` → `tint`, 0.019 → 0.039.
- The kit flash layer is never used by this game.

## Correctness Properties

### Property 1: Colours come from the theme
Every colour in `screenStyleText()` and `phoneStyleText()` is a `PALETTE` value (or the `--c` / `--swatch` Brush_Colour set by the view), and every `PALETTE` value is a `#rrggbb` or `rgba()` string. (haunted-canvas design Property 10, with the new values.)
**Validates: Requirements 1.2, 5.4**

### Property 2: No motion
Neither style text holds `animation`, `transition` or `@keyframes`.
**Validates: Requirement 5.2**

### Property 3: No request to another site
No style text and no font code holds `fonts.googleapis.com`, and `ensureFonts` adds no `<link>`.
**Validates: Requirements 2.2, 2.3**

These are covered by fixed example tests (Testing Strategy). No property-based test is added.

## Error Handling

- If Fredoka fails to load, every text uses "Trebuchet MS", then sans-serif; `ensureFonts` still resolves.
- If the Lobby_Art fails, the Pick_View shows the `page` colour with the pills on top.

## Testing Strategy

- `theme.test.ts`: the exact key list with the new tokens; every value `#rrggbb` or `rgba()`; the new values of design.md "Tokens".
- `look/screen-style.test.ts`: the kept first rules and Lobby_Art rules; the Lead_Card rule with `moon` and `tint`; the six `nth-child` icon colours; the Canvas_Area outline `0 0 0 5px` in `ink`; the `ui` stack starts with `'Fredoka'`; no weight 800; no `animation`, `transition`, `@keyframes`; Property 1.
- `phone.test.ts` (and `phone/join-header.test.ts`, `phone/settings-sheet.test.ts`, `phone/vote-view.test.ts` only where they pin a colour, the font or a size): the phone style starts with the Phone_Kit_Css text; Vote_Card height 132 px; sheet bottom padding 72 px; `.hc-sheet-dim` fixed; Property 1, Property 2.
- New `look/fonts.test.ts`: no `<link>` is added; the promise resolves when `FontFace` is missing or fails (Property 3).
- `tests/lobby-art-files.test.ts`: the Haunted Canvas shade value, where it pins it.
- `screen/pick-view.test.ts`: only if it pins a changed colour.
- Chrome look check by Claude (not Kiro) at 1280 x 720 (the stage scales to 1152 x 720): Pick with 0 and 3 votes, Paint with 2 phones (one painting), Blank; phone: start, join, vote, paint, settings.

## Decisions

- The view files do not change; all look changes are CSS and `PALETTE`, so the rules and the DOM tests stay.
- The Sound button stays on this phone (requirements Decision 10, open).
