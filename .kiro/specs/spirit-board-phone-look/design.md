# Design Document: spirit-board-phone-look

## Overview

This design follows `requirements.md` in this folder. It changes only the look of the Spirit Board Game_Phone: five Theme values and two new tokens, one Motion_Value, the phone font, `PHONE_CSS` in `look/look.ts`, the phone HTML colour and the Guide_Dial canvas. The Game_Screen, the roles, the inputs, the texts and the sounds stay. All paths are under `games/spirit-board/` unless said.

## Architecture

```mermaid
flowchart LR
  TH["theme.ts (THEME.colours)"] --> LK["look/look.ts (themeVars, PHONE_CSS)"]
  PK["kit/look/phone-kit.ts (phoneKitCss)"] --> LK
  MO["look/motion.ts (PHONE_FLASH_OPACITY 0.29)"] --> LK
  FN["look/fonts.ts (loadScreenFont)"] --> PH["phone.ts"]
  LK --> PH
  TH --> PP["phone/phone-parts.ts (guideDial)"]
```

`PHONE_CSS` = `phoneKitCss(PHONE_KIT_VARS, "var(--f-screen)")` + Part A (section 2) + Part B (section 3). Every colour is a `var(--c-…)`, so the "no colour literal" rule of `PHONE_CSS` holds.

## The idea

- **The phone is your seat.** On the TV lobby each player is a cartoon candle on the shelf. The phone shows that same candle: lit while you wait, cold after a win, out with smoke after a loss.
- **One role = one kit panel** (Role_Panel). With two or more roles the panels stack, as today.
- **Pumpkin means "you act here":** Touch to start, Join, the Shake_Button, the dashed edge of the Drag_Pad, the small planchette on the Guide_Dial. The Heart_Button stays red.
- **Dark on purpose.** Clue cards and Role_Panels are dark, so the two phone effects (fake flick, signal flash) stay small light changes.

## Font

The Kit_Font (Fredoka), already loaded by the Game_Screen. `phone.ts` calls `loadScreenFont` instead of `loadThemeFonts` (same arguments; both are in `look/fonts.ts`). The CSS uses `var(--f-screen)`. No italic, no capitals-only text, no letter-spacing (except the room code field of the Phone_Kit_Css).

| Use | Old | New |
|---|---|---|
| Title "Spirit Board" | IM Fell SC, 2rem, gold glow | 700, 34 px, flat `tileFoot` shadow |
| Role name | IM Fell SC, 1.2rem, gold | 700, 30 px, white |
| End / waiting message | IM Fell SC, 1.6rem | 700, 28 px |
| Clue card | IM Fell, 1.4rem | 500, 22 px |
| Seat name | IM Fell SC, gold | 600, 20 px, moon |
| Role instruction | IM Fell, 1rem | 500, 18 px |
| Hint "Look at the screen" | IM Fell italic | 500, 17 px, no italic |
| "Your role", letter line | IM Fell SC, 0.8rem | 600, 14 px / 16 px |
| Heart sign | 1.1rem | 48 px |

## Tokens (`theme.ts`)

### Phone tokens, changed values

| Token | Old | New | Note |
|---|---|---|---|
| `phoneBg` | `#0d0907` | `#1b1038` | kit night (= `room`) |
| `phoneGlow` | `#3a1e0c` | `#2d1a5c` | top of the page gradient (kit night-high); no longer the clue card fill |
| `fakeTell` | `#7a5cc8` | `#7355c2` | white text on it passes 4.5:1 |
| `dangerText` | `#f06a5a` | `#ff9d8f` | the phone kit value |
| `overlayBg` | `#07060ad9` | `#1b1038e6` | Away_Overlay |
| `overlayText` | `#eadfc4` | `#f4f0ff` | Away_Overlay text |

### New tokens

| Token | Value | Used for |
|---|---|---|
| `muteBg` | `#221640ee` | Sound button fill (`tileFoot` at 93 %) |
| `star` | `#ffffff99` | the six star dots of the phone page |

### Removed tokens (task 3)

`phoneShadow` and `phonePressed` (added by spirit-board-kit-look to freeze the phone) are no longer read after this spec and are removed in task 3, with their `PHONE_CSS` uses (`.spirit-glass` shadow, `button:active`) and the test that compares the phone HTML colour with `phoneShadow`.

### What the phone CSS reads now (old token → new token)

| Old token (value) | New token (value) | Where |
|---|---|---|
| `cream` `#eadfc4` | `ghostWhite` `#f4f0ff` | body text, role instruction |
| `creamBright` `#fff4d6` | `ghostWhite` | clue text, heart sign |
| `gold` `#d9b86a` | `ghostWhite` (titles), `moon` `#f3d98a` (seat name, letter line, grant dots) | headings, labels |
| `muted` `#9a8f7c` | `ghostDim` `#c9bfe8` | labels, hints |
| `controlFill` `#1a120d` | `tile` (Role_Panel), `tileFoot` (pads, quiet buttons, clue cards) | cards, controls |
| `controlBorder`, `brass` `#a8833f` | `pillLine` (lines), `moon` (glass rim, clue edge), `ink` (outlines) | borders |
| `goldBright` `#f2d58a` | `slime` (focus), `moon` (upright note) | focus ring, note |
| `phonePressed` | not used (no pressed colour) | `button:active` |
| `phoneShadow` | `tileFoot` | inner shadow of the Spirit_Glass |
| `crack` `#0c0604` | `ink` | wick |
| `cream` + `brass` (wax, dish) | `wax`, `waxShade`, `pumpkinDark`, `ink` | candle |
| Dial: `wood`, `woodGrain`, `brass`, `gold` | `wood`, `woodGrainLine`, `boardRim`, `ink`, `pumpkin` | Guide_Dial canvas |

Not changed (the Flash_Guard or the motion uses them): `glow`, `flame*`, `smoke`, `ghost`, `heart`, `heartDull`, `heartGlow`, `glassDark`, `glassLit`, every `--m-*` value except `--m-phone-flash-opacity`, all sounds and buzzes. Every screen token stays.

### One motion value

| Value | Old | New | Why |
|---|---|---|---|
| `PHONE_FLASH_OPACITY` (`look/motion.ts`) | 0.35 | 0.29 | keeps the signal flash under the 0.1 limit on the new page |

`clients/spirit-board/phone/index.html`: inline body background `#07060a` → `#1b1038` (= `phoneBg`).

## Components and Interfaces

### 1. Phone kit colours (Requirement 2.1)

In `look/look.ts` (import `phoneKitCss` and `PhoneKitColours` from `../../../kit/look/phone-kit.ts`):

```ts
/** The phone kit colours as Theme variables, so PHONE_CSS keeps no colour literal. */
const PHONE_KIT_VARS: PhoneKitColours = {
  night: "var(--c-phone-bg)", nightHigh: "var(--c-phone-glow)", tile: "var(--c-tile)",
  tileFoot: "var(--c-tile-foot)", tileLine: "var(--c-tile-line)", pillLine: "var(--c-pill-line)",
  shadow: "var(--c-shadow)", pumpkin: "var(--c-pumpkin)", pumpkinDark: "var(--c-pumpkin-dark)",
  ink: "var(--c-ink)", slime: "var(--c-slime)", ghostWhite: "var(--c-ghost-white)",
  ghostDim: "var(--c-ghost-dim)", moon: "var(--c-moon)", dangerText: "var(--c-danger-text)",
  awayBg: "var(--c-overlay-bg)", muteBg: "var(--c-mute-bg)", sheetDim: "var(--c-night-shade)",
  star: "var(--c-star)",
};
export const PHONE_CSS = `${phoneKitCss(PHONE_KIT_VARS, "var(--f-screen)")}
${PART_A}
${PART_B}`;
```

(`PART_A` and `PART_B` can be inline in the one template literal; the names are only for this design.) `sheetDim` is not read by the phone CSS. `themeVars()` keeps setting `--away-bg` (`overlayBg`) and `--away-fg` (`overlayText`) on `<html>`; with the new values they equal the kit values. The `--mute-*` properties come from the Phone_Kit_Css `:root` rule. Update the `PHONE_CSS` doc comment: the phone kit part holds two fixed opacities (0.45 for disabled, 0.5 for the grants), every colour is still a `var(--c-…)`.

### 2. Part A: shared parts and the candle (Requirement 2)

Remove the old `PHONE_CSS` text from its start to the end of the `.end-view` rule (page, `#app`, `.join-header`, `h1, h2`, `p`, `label`, `button, input`, `button:active`, `button:disabled`, sections, start view, join form, candle, Seat_View, `.signal-flash`, `.grants`, Grant_Dots, `.upright-note`, `.screen-away-overlay`, `.waiting-view`, `.end-view`). Put this Part A after the Phone_Kit_Css (from the mockup "SPIRIT BOARD PHONE CSS" block, `.ph.sb` dropped, `844px` → `100svh`, with the game's animation lines kept):

```css
#app > section { display: flex; flex-direction: column; align-items: stretch; gap: 12px; }
.join-header { text-align: center; }
.join-header h1 { margin: 0 0 6px; font-size: 34px; text-shadow: 0 4px 0 var(--c-tile-foot); }

/* Join header and Seat_View candle: the cartoon seat candle of the TV lobby. Flame layers sway and breathe by the --m-flame-* variables; the Glow breathes behind them. */
.join-candle { position: relative; width: 72px; height: 150px; margin: 8px auto 12px; }
.join-glow {
  position: absolute; left: 50%; top: 0; width: 112px; height: 112px; margin-left: -56px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--c-glow), transparent 70%);
  animation: join-glow-breathe var(--m-glow-loop) ease-in-out infinite alternate;
}
.join-flame {
  position: absolute; left: 50%; bottom: 92px;
  border-radius: 50% 50% 50% 50% / 62% 62% 38% 38%;
  transform-origin: 50% 100%;
  animation: join-flame-breathe var(--m-flame-outer-loop) ease-in-out infinite alternate, join-flame-sway var(--m-flame-sway-loop) ease-in-out infinite alternate;
}
.join-flame-outer { width: 28px; height: 54px; margin-left: -14px; background: var(--c-flame-outer); }
.join-flame-middle {
  width: 19px; height: 38px; margin-left: -9.5px; background: var(--c-flame-middle);
  animation-duration: var(--m-flame-middle-loop), var(--m-flame-sway-loop);
}
.join-flame-core {
  width: 10px; height: 22px; margin-left: -5px; background: var(--c-flame-core);
  animation-duration: var(--m-flame-core-loop), var(--m-flame-sway-loop);
}
.join-wick { position: absolute; left: 50%; bottom: 86px; width: 4px; height: 10px; margin-left: -2px; background: var(--c-ink); }
.join-wax {
  position: absolute; left: 50%; bottom: 8px; width: 52px; height: 80px; margin-left: -26px;
  border: 3px solid var(--c-ink); border-radius: 13px 13px 5px 5px;
  background: linear-gradient(90deg, var(--c-wax) 70%, var(--c-wax-shade) 70%);
  box-shadow: 0 8px 0 -1px var(--c-pumpkin-dark), 0 8px 0 2px var(--c-ink);
}
```

then the three `@keyframes` `join-flame-breathe`, `join-flame-sway` and `join-glow-breathe` **exactly as they are today**, then:

```css
/* Seat view: the candle (lit, out or cold), the name with the seat, the hint and the message. */
.seat-view { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; min-height: calc(100svh - 150px); text-align: center; }
.seat-view p { margin: 0; max-width: 100%; overflow-wrap: anywhere; }
.seat-view-name { font-size: 20px; font-weight: 600; color: var(--c-moon); }
.seat-view-hint { font-size: 17px; font-weight: 500; font-style: normal; color: var(--c-ghost-dim); }
.seat-view > p:last-child, .end-view { margin-top: 10px; font-size: 28px; font-weight: 700; font-style: normal; line-height: 1.15; letter-spacing: 0; text-transform: none; color: var(--c-ghost-white); }
.waiting-view, .watcher-view { text-align: center; font-style: normal; }
.join-candle.out .join-glow { display: none; }
.join-smoke {
  position: absolute; left: 50%; bottom: 96px; width: 3px; height: 40px; margin-left: -1.5px;
  border-radius: 2px;
  background: linear-gradient(to top, var(--c-smoke), transparent);
  opacity: 0;
  animation: join-smoke-rise var(--m-lost-smoke-life) ease-out infinite;
}
.join-candle.cold .join-glow { background: radial-gradient(circle, var(--c-ghost), transparent 70%); animation: none; opacity: 0.4; }
```

then `@keyframes join-smoke-rise` **exactly as it is today**, then:

```css
/* Flash: the kit's full-page layer is dimmed, so the lit Spirit_Glass under it stays the bright spot. */
.signal-flash { opacity: var(--m-phone-flash-opacity); }
.grant-dots { display: flex; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 0 20px; font-size: 15px; color: var(--c-ghost-dim); }
.grant-row { display: inline-flex; align-items: center; gap: 6px; }
.grant-dots.all-granted { display: none; }
.grant-dot { box-sizing: border-box; display: inline-block; width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--c-moon); line-height: 10px; text-align: center; font-size: 12px; color: var(--c-moon); }
.grant-dot.filled { background: var(--c-moon); }
.grant-dot.ring { background: transparent; }
.grant-dot.cross { background: transparent; border-style: dashed; }
```

The mockup shows the candle glow at 0.55 and the smoke at 0.3 as still frames; in the game the animations set these opacities, as today.

### 3. Part B: Role views (Requirement 3)

Replace the old `PHONE_CSS` text from `/* Phone: one block per held Role */` to the end with this (from the mockup, with the game's class names, animations and Motion_Values kept):

```css
/* Phone: one Role_Panel per held Role */
.role {
  margin: 0 0 4px; padding: 18px;
  border: none; border-radius: 20px;
  background: var(--c-tile);
  box-shadow: 0 10px 30px var(--c-shadow), inset 0 0 0 2px var(--c-tile-line);
}
.role-label { margin: 0; font-size: 14px; font-weight: 600; letter-spacing: 0; text-transform: none; color: var(--c-ghost-dim); }
.role-name { margin: 2px 0 0; font-size: 30px; }
.role-divider { height: 2px; margin: 10px 0; border-radius: 1px; background: var(--c-pill-line); }
.role-instruction { margin: 0 0 10px; font-size: 18px; font-weight: 500; color: var(--c-ghost-white); }
.letter-line { margin: 8px 0 0; font-size: 16px; font-weight: 600; letter-spacing: 0; text-transform: none; color: var(--c-moon); }
.clue-list { margin: 8px 0 0; padding: 0; list-style: none; font-size: 22px; font-weight: 500; }
.clue-card {
  margin: 8px 0; padding: 10px 14px;
  overflow-wrap: anywhere; white-space: normal;
  border-left: 5px solid var(--c-moon); border-radius: 12px;
  background: var(--c-tile-foot); color: var(--c-ghost-white);
}

/* Fake_Tell: the phone starts each flick through the flick gate and adds .flick for FAKE_TELL_FLICK_MS. The card turns violet; the text colour, size and place stay. */
.${FAKE_TELL_CLASS}.${FLICK_CLASS} { background: var(--c-fake-tell); }
```

then the `.${CLUE_BLINK_CLASS}` rule and `@keyframes clue-blink-flash` **exactly as they are today**, then:

```css
/* Guide: the dial canvas and the Drag_Pad (the kit's inline border is replaced) */
.guide-dial { display: block; width: 200px; max-width: 100%; height: auto; margin: 12px auto 0; }
.drag-pad {
  border: 3px dashed var(--c-pumpkin) !important; border-radius: 22px !important;
  background: var(--c-tile-foot); color: var(--c-ghost-white);
  font-size: 20px; font-weight: 600; letter-spacing: 0; text-transform: none;
}

/* Medium: the Spirit_Glass is dark until the Flash; .lit uses the Flash colour. The Shake_Button is the action, so it is pumpkin (the kit's inline style stays). */
.spirit-glass {
  box-sizing: border-box; width: 144px; height: 144px; margin: 14px auto;
  border: 5px solid var(--c-moon); border-radius: 50%;
  background: var(--c-glass-dark);
  box-shadow: 0 0 0 3px var(--c-ink), inset 0 0 14px var(--c-tile-foot);
}
.spirit-glass.lit { background: var(--c-glass-lit); }
.shake-button {
  width: 100%; border: none; border-radius: 20px;
  background: var(--c-pumpkin); color: var(--c-ink);
  font-size: 24px; font-weight: 700; letter-spacing: 0; text-transform: none;
  box-shadow: 0 6px 0 var(--c-pumpkin-dark);
}

/* Heart button: a round blood-red button with an ink outline. A pulse scales it up and brightens its glow, then back. */
.heart-button {
  display: block; width: 144px; height: 144px; margin: 14px auto 6px; padding: 0;
  border: 4px solid var(--c-ink); border-radius: 50%;
  background: radial-gradient(circle at 50% 38%, var(--c-heart-glow), var(--c-heart) 70%, var(--c-heart-dull));
  color: var(--c-ghost-white); font-size: 48px;
  box-shadow: 0 0 10px color-mix(in srgb, var(--c-heart-glow) calc(var(--m-heart-resting-glow) * 100%), transparent);
}
```

then the three `.heart-button.${HEART_BUTTON_PULSE_CLASS}` / `${HEART_BUTTON_GLOW_CLASS}` rules and the two `@keyframes` `heart-pulse-size` and `heart-pulse-glow` **exactly as they are today** (the resting `box-shadow` in the keyframes stays `0 0 10px …`, the same as the new resting rule). The mockup class `.pulse-peak` only shows the peak; it is not copied.

After Part B nothing reads `phoneShadow` or `phonePressed`: remove both from `theme.ts`.

### 4. Guide_Dial (Requirement 4)

`phone/phone-parts.ts`, `guideDial`. Same canvas, constants and order; only colours and widths change (`c = THEME.colours`):

| Step | Old | New |
|---|---|---|
| Disc, radius `DIAL_DISC_RADIUS` (96) | fill `c.wood` | same (the value is now `#6b3d1c`) |
| Two rings (radius 56 and 72) | `c.woodGrain`, width 1 | `c.woodGrainLine`, width 2 |
| Rim | `c.brass`, width 4, radius 96 | `c.boardRim`, width 4, radius **89** |
| Outline (new, after the rim) | - | `c.ink`, width 4, radius 96 |
| Crosshair and inner circle | `c.brass`, width 1 | `c.boardRim`, width 1.5 |
| Small planchette fill | `c.gold` | `c.pumpkin` |
| Small planchette outline | `c.brass` (width 1.5 from the crosshair) | `c.ink`, width 3 |
| Highlight | `c.goldCream` | same |

Update the doc comment ("a wooden dial, a brass rim" → "a wooden dial, a rim with an ink outline, … a pumpkin planchette").

## Checked numbers

Contrast (WCAG):

| Text | Colours | Ratio | Need |
|---|---|---|---|
| Title, body text on the page (top) | `#f4f0ff` on `#2d1a5c` | 13.3 | 4.5 |
| Seat name (moon) on the page | `#f3d98a` on `#2d1a5c` | 10.7 | 4.5 |
| Hint, field label (ghostDim) on the page | `#c9bfe8` on `#2d1a5c` | 8.6 | 4.5 |
| Role name, instruction on the Role_Panel | `#f4f0ff` on `#2a1d4f` | 13.5 | 4.5 |
| "Your role" (ghostDim) on the Role_Panel | `#c9bfe8` on `#2a1d4f` | 8.7 | 4.5 |
| Letter line (moon) on the Role_Panel | `#f3d98a` on `#2a1d4f` | 10.9 | 4.5 |
| Clue text on a clue card | `#f4f0ff` on `#221640` | 14.9 | 4.5 |
| Clue text on the fake flick card | `#f4f0ff` on `#7355c2` | 4.9 | 4.5 |
| (same with the old violet `#7a5cc8`) | | 4.48 | fails |
| Drag_Pad text | `#f4f0ff` on `#221640` | 14.9 | 4.5 |
| Ink on pumpkin (Join, Touch to start, Shake) | `#2a1300` on `#ff8a2a` | 7.5 | 4.5 |
| Ink in a text field | `#2a1300` on `#f4f0ff` | 15.7 | 4.5 |
| Error text, page top / bottom | `#ff9d8f` | 7.4 / 8.9 | 4.5 |
| Heart sign on the heart (darkest part) | `#f4f0ff` on `#b01a34` | 6.2 | 3 |
| Grant label on the page bottom | `#c9bfe8` on `#1b1038` | 10.3 | 4.5 |
| Away text over a Role_Panel | `#f4f0ff` on `#1c113a` | 15.8 | 4.5 |
| Shapes: planchette dot / dial rim on the wood | | 3.9 / 4.4 | 3 |
| Shape: glass rim (moon) on the Role_Panel | | 10.9 | 3 |

Flash limits (steering `look-and-motion.md`: at most 3 cycles per 1000 ms; a change counts from 0.1 relative luminance). No timing changes. Relative luminance:

| Effect | Old | New | Counts as a flash? |
|---|---|---|---|
| Page (limit for a dark page 0.05) | 0.003 | 0.009 (bottom), 0.021 (top) | - |
| Fake flick: card → violet, 120 ms, 2 per 2.6 s | 0.019 → 0.160 (+0.141) | 0.013 → 0.140 (+0.128) | yes, as today; smaller; under 1 per second |
| Signal flash layer over the page at 35 % | 0.003 → 0.102 (+0.099) | 0.021 → 0.147 (+0.127) | would start to count |
| Signal flash layer over the page at 29 % | - | 0.021 → 0.114 (+0.094) | no |
| Signal flash layer over a Role_Panel at 29 % | (35 %: +0.111) | 0.019 → 0.114 (+0.095) | no (today it does) |
| Spirit_Glass dark → lit (5 % of the page) | +0.829 | same | unchanged |
| Heart pulse, once per beat (1 s) | same | same | unchanged |
| Clue_Blink: brightness 1.25 over 300 ms | on `#3a1e0c` cards | on `#221640` cards: smaller | unchanged motion |

## Correctness Properties

### Property 1: The screen does not change
Every Game_Screen token, `SCREEN_CSS` and the screen HTML colour are the same as before this spec.
**Validates: Requirement 5.1**

### Property 2: The signal flash stays under the limit
The `glassLit` layer at `PHONE_FLASH_OPACITY` (0.29) over `phoneBg` and over `phoneGlow` changes the relative luminance by less than `FLASH_MIN_CHANGE` (0.1).
**Validates: Requirements 1.2, 5.2**

### Property 3: No colour literal in PHONE_CSS
`PHONE_CSS` holds no `url(`, `@import`, `@media` or colour literal, and every `var(--c-…)` it reads exists in `themeVars()`.
**Validates: Requirement 2.6**

These are covered by fixed example tests (Testing Strategy). No property-based test is added.

## Error Handling

- If Fredoka fails to load, the phone uses "Trebuchet MS", then sans-serif (`var(--f-screen)`).

## Testing Strategy

- `look/look.test.ts`: `PHONE_CSS` starts with the Phone_Kit_Css text; no `url(`, `@import`, `@media` or colour literal; every `var(--c-…)` (including `--c-mute-bg`, `--c-star`, `--c-tile`, `--c-pumpkin`) exists in `themeVars()`; no `--f-body` or `--f-caps` in `PHONE_CSS`; the candle and heart `@keyframes` and the `animation` lines are still there; `.signal-flash` reads `--m-phone-flash-opacity`; after task 3 no `--c-phone-shadow` or `--c-phone-pressed`.
- `look/motion.test.ts`: `PHONE_FLASH_OPACITY` 0.29.
- `look/flash-guard.test.ts`: every existing test passes with the new values (Property 2 is the existing signal-flash check). If one fails, stop and ask.
- `tests/spirit-board-look-files.test.ts` and `tests/spirit-board-files.test.ts`: the phone HTML body background equals `phoneBg` (was `phoneShadow`); page luminance ≤ 0.05; the screen HTML is unchanged.
- `phone.test.ts`: the phone loads the screen font (`loadScreenFont`).
- `phone/phone-parts.test.ts` (or the Guide_Dial test): the new colours and widths of section 4; geometry unchanged.
- Chrome look check by Claude (not Kiro) with a phone tab at `/spirit-board/phone/?room=CODE`: start, join, waiting, the four roles, a fake flick, a signal flash, a heart beat, both ends, the away overlay.

## Decisions

- `PHONE_CSS` passes `var(--c-…)` strings to the Phone_Kit_Css, so its old "every colour is a Theme variable" rule still holds.
- The animations and `@keyframes` are kept word for word; only sizes and colours of the candle and the role parts change.
- `phoneShadow` and `phonePressed` go in task 3, when the last rule that reads them goes.
