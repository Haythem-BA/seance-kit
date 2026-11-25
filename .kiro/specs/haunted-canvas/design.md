# Design Document: haunted-canvas

## Overview

Haunted Canvas is a new game folder, `games/haunted-canvas/`, wired like Ghost Run. The screen runs a Canvas_Host. The host opens a kit Picture_Vote, counts the votes, then switches to painting. Each phone uses the kit Point_Input (spec `point-input`) and sends one Brush_Input array at 30 Hz. The screen draws the dots on a DOM layer and the paint on a canvas.

```
phone                              screen (Canvas_Host + views)
 Vote view  --kit vote event-->     counts votes, timer, tally
            <--vote-open / left--   (broadcast; private to a new player)
 Paint view --input [x,y,d,c,s]-->  brushes -> dots, list, Paint_Layer
            <--paint {pic}--------
```

## Files

New (all under `games/haunted-canvas/` unless the path says otherwise):

| File | Purpose |
|---|---|
| `game.yaml` | Game_Spec_File: id `haunted-canvas`, title `Haunted Canvas`, players 1 to 8, role `painter`, input `point`. |
| `constants.ts` | `VOTE_MS = 10000`, `HOST_TICK_MS = 250`, `SMOOTH_KEEP = 0.5`, `SMOOTH_REF_FRAME_MS = 16.67`, `FRAME_MS_MAX = 100`, stage size 1280 × 800, canvas size `CANVAS_W = 880`, `CANVAS_H = 704`, `PAD_DOT_SCALE`. |
| `theme.ts` | `PALETTE` and `FONTS` of the White_Theme (section "White_Theme"). |
| `rules/pictures.ts` | `PICTURES`: the Picture_List. |
| `rules/brush.ts` | `COLOURS`, `SIZES`, `Brush`, `parseBrushInput`, `brushInput`, `defaultColour`. |
| `rules/vote.ts` | `leaders`, `pickPicture`, `secondsLeft`, `allVoted`. |
| `rules/messages.ts` | `leftMessage`, `paintMessage`, `parseGameMessage`. |
| `host/canvas-host.ts` | `createCanvasHost(deps)`. |
| `screen.ts` | `mountHauntedCanvasScreen(parts)`. |
| `screen/stage.ts` | `fitStage(w, h)`: scale and offset of the 1280 × 800 stage. |
| `screen/pick-view.ts` | `createPickView(...)`: the Pick view DOM. |
| `screen/paint-view.ts` | `createPaintView(...)`: canvas area, dots, side column. |
| `screen/paint-layer.ts` | `paintSegment`, `clearLayer` (2D context calls only). |
| `phone.ts` | `mountHauntedCanvasPhone(parts)`, `preparePhonePage(doc)`, and it re-exports `buildJoinHeader`. |
| `phone/join-header.ts` | `buildJoinHeader(doc)`: the Join_Header (section "Phone join view"). |
| `phone/vote-view.ts` | A kit `VoteView` that shows Picture cards. |
| `phone/paint-view.ts` | Colours, pad, Center, gear. |
| `phone/settings-sheet.ts` | The Settings_Sheet. |
| `look/fonts.ts` | `FONT_CSS_URL` and `ensureFonts(doc)`: adds one `<link rel="stylesheet" id="hc-font-link">` with `FONT_CSS_URL` to `<head>`, once. | (Changed by the haunted-canvas-kit-look spec, 2026-11-26: it now loads the repo Fredoka file with FontFace.)
| `look/screen-style.ts`, `look/phone-style.ts` | `injectScreenStyle(doc)`, `injectPhoneStyle(doc)`: one `<style>` each, with the mockup classes. |
| `clients/haunted-canvas/index.html`, `clients/haunted-canvas/phone/index.html` | Copies of the Ghost Run pages. Title "Haunted Canvas" and "Haunted Canvas – phone". Body background `#ffffff` on both (the colour before the script runs). |
| `clients/screen/haunted-canvas.ts`, `clients/phone/haunted-canvas.ts` | Page entries, copies of the Ghost Run ones. `phonePath: "/haunted-canvas/phone/"`, `gameId: "haunted-canvas"`. The phone entry passes `joinHeader: buildJoinHeader` to `startPhoneShell`, like `clients/phone/spirit-board.ts`. |

Changed: `clients/picker/games.ts` (third entry), `server/static-files.ts` (two redirects and the comment), `vite.config.ts` (`hauntedCanvas`, `hauntedCanvasPhone`), and their tests (`clients/picker/games.test.ts`, `clients/picker/picker.test.ts`, `server/static-files.test.ts`, `tests/imports.test.ts`).

Not touched: `games/ghost-run/`, `games/spirit-board/`, `kit/`, `kit/sync/messages.ts`, `clients/phone/shell.ts`, `clients/phone/join-form.ts`.

## Picture_List (`rules/pictures.ts`)

Copied from the mockup P_PhoneVote. One `d` string per picture, in a `0 0 120 120` box. The order is the Choice order.

```ts
export type Picture = { id: string; name: string; d: string; dashed: boolean };
export const PICTURES: readonly Picture[] = [
  { id: "pumpkin", name: "Pumpkin", dashed: false, d: "M56 30 V16 H64 V30 M60 30 C40 22 14 30 12 66 C10 98 34 110 60 106 C86 110 110 98 108 66 C106 30 80 22 60 30 Z M38 56 H50 L44 68 Z M70 56 H82 L76 68 Z M36 80 L44 90 L52 80 L60 90 L68 80 L76 90 L84 80" },
  { id: "ghost", name: "Ghost", dashed: false, d: "M32 104 V52 C32 24 88 24 88 52 V104 L79 96 L70 104 L60 96 L50 104 L41 96 Z M43 56 a5 7 0 1 0 10 0 a5 7 0 1 0 -10 0 M67 56 a5 7 0 1 0 10 0 a5 7 0 1 0 -10 0 M54 76 a6 8 0 1 0 12 0 a6 8 0 1 0 -12 0" },
  { id: "bat", name: "Bat", dashed: false, d: "M52 64 a8 14 0 1 0 16 0 a8 14 0 1 0 -16 0 M54 52 L55 40 L60 48 L65 40 L66 52 M52 60 C40 46 22 46 8 54 C16 58 18 64 16 72 C24 66 30 68 34 76 C38 68 46 68 52 72 M68 60 C80 46 98 46 112 54 C104 58 102 64 104 72 C96 66 90 68 86 76 C82 68 74 68 68 72" },
  { id: "house", name: "Haunted House", dashed: false, d: "M16 108 V62 L42 40 L68 62 V108 Z M68 108 V50 L85 22 L102 50 V108 M34 108 V86 H50 V108 M76 60 H94 V74 H76 Z M28 62 H40 V72 H28 Z M8 108 H112 M16 22 a8 8 0 1 0 16 0 a8 8 0 1 0 -16 0" },
  { id: "cat", name: "Black Cat", dashed: false, d: "M44 108 C34 108 30 96 34 84 C38 72 40 62 44 54 L40 32 L53 44 C57 42 63 42 67 44 L80 32 L76 54 C80 62 82 72 86 84 C90 96 86 108 76 108 Z M86 100 C102 100 108 86 98 76 M50 56 L56 58 M64 58 L70 56 M58 64 L60 66 L62 64" },
  { id: "hat", name: "Witch Hat", dashed: false, d: "M12 96 a48 10 0 1 0 96 0 a48 10 0 1 0 -96 0 M34 92 C44 70 52 40 72 16 C70 30 76 40 88 46 C80 56 82 74 86 92 M36 84 C52 90 70 90 84 84 M54 80 H66 V90 H54 Z" },
  { id: "blank", name: "Blank", dashed: true, d: "M20 16 H100 V104 H20 Z" },
];
```

- A card draws the path with `fill="none"`, stroke `PALETTE.text` (`#1d1d1f`), round joins and caps. Blank uses stroke `PALETTE.faint` (`#b9b9c2`) and `stroke-dasharray="8 7"` on the screen and phone cards, and has no outline on the canvas.
- SVG is built with `createElementNS` and `setAttribute("d", …)` from this constant. Nothing from a message goes into markup.

## Brush (`rules/brush.ts`)

```ts
export const COLOURS = [
  { id: "orange", name: "Orange", hex: "#f08a24" },
  { id: "black", name: "Black", hex: "#1a120c" },
  { id: "purple", name: "Purple", hex: "#8a4fd8" },
  { id: "green", name: "Green", hex: "#4fae5a" },
  { id: "white", name: "Bone white", hex: "#f3ecd8" },
  { id: "yellow", name: "Yellow", hex: "#f2c230" },
] as const;
export const SIZES = [
  { id: "small", name: "Small", stagePx: 18, listPx: 14, phonePx: 12 },
  { id: "medium", name: "Medium", stagePx: 30, listPx: 20, phonePx: 24 },
  { id: "big", name: "Big", stagePx: 46, listPx: 26, phonePx: 40 },
] as const;
export type Brush = { x: number; y: number; down: boolean; colour: number; size: number };
export function parseBrushInput(v: readonly number[]): Brush | null; // Requirement 8.2
export function brushInput(b: Brush): number[];   // [x, y, down ? 1 : 0, colour, size], x and y rounded to 4 decimals
export function defaultColour(slot: number): number; // slot mod 6, 0 for a bad slot
export const DEFAULT_SIZE = 1; // Medium
```

- `stagePx` is the dot diameter and the paint line width on the 1280 × 800 stage. `listPx` is the swatch in the player list. `phonePx` is the preview dot in the Settings_Sheet. The pad dot on the phone is `phonePx * 1.5`.

## Game messages (`rules/messages.ts`)

Screen to phone, as `broadcast` or `private` payloads. The kit commands `vote-open` and `vote-close` (`kit/inputs/commands.ts`) are used as they are.

| Payload | When |
|---|---|
| `{ k: "vote-open", id, ch }` | Picture_Vote opens. `ch` = the 7 Picture names. `id` starts at 1 and goes up by 1 for each new vote. |
| `{ k: "vote-close", id }` | Vote ends. |
| `{ k: "left", s }` | Seconds left, a whole number 0 to 10. Sent when the whole second changes. |
| `{ k: "paint", pic }` | Phase `"paint"` starts. `pic` = Picture index 0 to 6. |

`parseGameMessage(p)` returns `{ k: "left", s }`, `{ k: "paint", pic }` or `null`. It checks exact keys, like `parseCommand`. The phone tries `parseGameMessage` first, then `parseCommand`, and ignores the rest.

Phone to screen: kit `vote` events (`event`), and `input` with the Brush_Input `[x, y, down, colour, size]`.

## Vote rules (`rules/vote.ts`)

```ts
export function leaders(votes: readonly number[]): number[];          // Picture indexes with the most votes, [] when none
export function pickPicture(votes: readonly number[], random: () => number): number; // one of leaders; all 7 when no vote
export function secondsLeft(endsAt: number, now: number): number;     // Math.ceil((endsAt - now) / 1000), at least 0
export function allVoted(connected: readonly string[], voters: ReadonlySet<string>): boolean; // true when connected is not empty and every one voted
```

`pickPicture` uses `Math.floor(random() * list.length)`, clamped to the last index.

## Canvas_Host (`host/canvas-host.ts`)

```ts
export type HostLink = Pick<ScreenLink, "onInput" | "onEvent" | "onPlayers" | "players" | "sendPrivate" | "broadcast">;
export type CanvasHostDeps = { link: HostLink; now: () => Ms; every: (ms: Ms, fn: () => void) => Cancel; random: () => number };
export type HostPlayer = { id: PlayerId; name: string; slot: number; brush: Brush | null; vote: number | null };
export type CanvasView = {
  phase: "vote" | "paint";
  voteId: number;
  secondsLeft: number | null;   // null until the first vote
  pic: number | null;           // set in "paint"
  players: readonly HostPlayer[]; // connected only, slot order
  clears: number;               // goes up on each Clear all and each New picture
};
export type CanvasHost = {
  readonly view: CanvasView;
  onChange(fn: () => void): Cancel;  // phase, vote, timer, player list, down/colour/size changes
  brush(id: PlayerId): Brush | null; // latest Brush; read by the screen each frame
  newPicture(): void;
  clearAll(): void;
  dispose(): void;
};
```

- Start: phase `"vote"`, voteId 1, broadcast `vote-open`. One `every(HOST_TICK_MS, tick)`.
- `onEvent`: `parseEvent`. A `vote` with the open `id` and `c` 0 to 6 from a connected player sets that player's vote. The first counted vote sets `endsAt = now() + VOTE_MS`.
- `tick`: while voting with `endsAt` set, compute `secondsLeft`; broadcast `left` when it changes. When it reaches 0, or `allVoted`, end the vote: broadcast `vote-close`, `pic = pickPicture(...)`, phase `"paint"`, broadcast `paint`.
- `onInput`: `parseBrushInput`; a valid one is stored for that player. `onChange` runs only when `down`, `colour` or `size` changed, or it is the player's first Brush. A new x or y alone does not run `onChange` (30 Hz per phone).
- `onPlayers`: keep connected players only. A player that is new or came back from dropped gets a `private` with the current state: `vote-open` (and `left` when the timer runs) or `paint`. A player that is gone or dropped loses its Brush and vote.
- `newPicture`: voteId + 1, clear votes and `endsAt`, `clears + 1`, phase `"vote"`, broadcast `vote-open`. Brushes stay.
- `clearAll`: `clears + 1`. Nothing is sent.
- No timers or DOM besides `every`. No Phantoms.

## White_Theme (`theme.ts`)

Copied from the W_ mockups. `theme.ts` imports nothing. Every colour of the look files comes from here (Requirement 9.2). (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the PALETTE values below are replaced by the kit look values (purple night, white paper canvas, ink, moon, pumpkin); see the haunted-canvas-kit-look spec.)

```ts
export const PALETTE = {
  page: "#ffffff",        // page and card backgrounds
  white: "#ffffff",       // dot rings, white text on orange and on the name pill
  paintBg: "#f2f2f5",     // screen background of the Paint view
  text: "#1d1d1f",        // text, outlines, name pill, dark edges
  muted: "#6e6e78",       // small labels and lines
  quiet: "#9a9aa3",       // "pointing" in the player list
  faint: "#b9b9c2",       // Blank card outline
  card: "#f6f6f8",        // vote cards, note card, preview box
  border: "#e3e3e8",      // ghost buttons, options, QR ring
  line: "#ececf0",        // player list lines
  edge: "#d5d5dc",        // join card dash, sheet handle, Bone white swatch edge
  accent: "#f08a24",      // lead vote, primary buttons, marked options, "painting"
  tint: "#fff4e8",        // marked cards and options, pad, logo box
  padDash: "#f0b778",     // pad dashed border
  dim: "rgba(29, 29, 31, 0.35)",       // layer behind the Settings_Sheet
  shadowNear: "rgba(0, 0, 0, 0.06)",   // canvas card shadow, near part
  shadowFar: "rgba(0, 0, 0, 0.08)",    // canvas card shadow, far part
  sheetShadow: "rgba(0, 0, 0, 0.12)",  // Settings_Sheet shadow
} as const;
export const FONTS = { ui: "Nunito" } as const;
```

- The CSS font stack is `'Nunito', system-ui, sans-serif` everywhere (Requirement 9.3). (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the font stack is now Fredoka from the repo, and Nunito is no longer loaded.)
- `FONT_CSS_URL` (in `look/fonts.ts`) = `https://fonts.googleapis.com/css2?family=Nunito:wght@400;600;700;800&display=swap`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: Fredoka is loaded from `clients/public/fonts/Fredoka-Variable.ttf` with FontFace, and no request goes to Google Fonts.)
- While tasks 9.1 to 11.4 run, the look A keys stay in `PALETTE` (and `body`, `caps` in `FONTS`), so every task compiles. Task 11.5 removes them.

## Screen layout (White_Theme, from W_Pick and W_Paint)

The screen is one 1280 × 800 stage, scaled with `transform: scale(s)` and centred in the window (`fitStage`: `s = min(w / 1280, h / 800)`). All positions below are stage pixels. Font: `'Nunito', system-ui, sans-serif`, text `#1d1d1f`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the font is Fredoka and the page is the purple kit night; text is ghost-white `#f4f0ff`.)

Page background: `html` is `#ffffff`; `html:has(.hc-stage-paint)` is `#f2f2f5`; `body` is `transparent !important` (the inline body colour of the HTML page only shows before the script runs). No vignette: the `.hc-stage::after` layer and the `hc-paint-vignette` element are removed. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the page is `#1b1038`; only the canvas card is white paper.)

Pick view (stage background `#ffffff`):

- Title "Haunted Canvas": left 90, top 50, `800 60px/1`, letter-spacing -1px, `#1d1d1f`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: weight 700 and letter-spacing 0; text colour ghost-white.)
- Line: left 92, top 124, `24px`, `#6e6e78`.
- Countdown: right 90, top 46, right aligned. Label "Voting ends in" (`600 15px`, `#6e6e78`) over the number (`800 64px/1`, `#f08a24`). Before the first vote the label reads "Waiting for a vote" and the number is hidden. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: weights 800 become 700 and 700 become 600; the number is moon.)
- Grid: left 90, top 190, width 1100, 4 columns (`minmax(0, 1fr)`), gap 28. Seven Picture cards and one join card.
- Picture card: height 250, padding `20px 16px 16px`, column, centred, gap 10, radius 18, background `#f6f6f8`, `border: 2px solid #f6f6f8`, no shadow. Picture 130 × 130, stroke width 3. Name `700 22px`, `#1d1d1f`. Vote dots row height 18: one 18 px circle per vote in the voter's colour, no border. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the card is a dark kit tile `#2a1d4f` with a coloured picture icon, not a grey card.)
- Lead card (in `leaders`): background `#fff4e8`, border colour `#f08a24`. No outline, no glow. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the lead card has a moon ring and the tile tint `#3b2c6e`, not the orange border and tint.)
- Join card: background `#ffffff`, `2px dashed #d5d5dc`, content centred, gap 8. "Scan to join" (`600 15px`, `#6e6e78`), QR 120 × 120, radius 8, `border: 8px solid #ffffff`, `box-shadow: 0 0 0 1px #e3e3e8`. Room_Code `800 30px`, letter-spacing 6px, `#1d1d1f`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the join card is the white QR card (paper `#f4f0ff`, solid, no dashed border); the Pick header texts sit on dark kit pills over the lobby picture.)

Paint view (stage class `hc-stage hc-stage-paint`, background `#f2f2f5`):

- Canvas card: left 48, top 48, 880 × 704, radius 16, `overflow: hidden`, background `#ffffff`, shadow `0 1px 2px rgba(0,0,0,.06), 0 12px 32px rgba(0,0,0,.08)`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the card also has a 5 px ink `#2a1300` outline and a flat shadow.)
- Layers inside it, bottom to top: the Paint_Layer `<canvas>` (CSS 880 × 704, pixels × 2), the outline `<svg>` (650 × 650 at left 115, top 27, viewBox `0 0 120 120`, stroke `#1d1d1f`, width 1.6, no fill; none for Blank), the dots layer (DOM).
- Point_Value to canvas: `px = x * CANVAS_W` (880), `py = y * CANVAS_H` (704).
- Player_Dot down: diameter `stagePx`, background = colour, `border: 3px solid #ffffff` (Small: 2px), `box-shadow: 0 0 0 2px #1d1d1f`. Not down: background `#ffffff`, `border: 4px solid <colour>`, no shadow. Centred with `translate(-50%, -50%)`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the ring is white and the thin edge is ink `#2a1300`.)
- Name tag: top = dot bottom + 9 px, centred, padding `3px 10px`, radius 999px, background `#1d1d1f`, `700 14px`, `#ffffff`, no wrap. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the tag is white text on ink `#2a1300`.)
- Side column: left 968, top 56, width 264, gap 18. "Painting" (`600 15px`, `#6e6e78`), Picture name (margin-top 4, `800 44px/1.05`, `#1d1d1f`).
- Player list: `border-top: 1px solid #ececf0`. Row height 56, gap 12, `border-bottom: 1px solid #ececf0`. Swatch: a 30 px wide slot with a centred circle of `listPx` in the Brush colour, no border, no ring. Name `700 24px`, `#1d1d1f`, ellipsis. State: `margin-left: auto`, `17px`, `#9a9aa3`; "painting" in `700`, `#f08a24`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: swatches and list dots get a light ring; "painting" is moon.)
- Hint: `17px/1.4`, `#6e6e78`.
- "New picture": margin-top 6, 264 × 56, no border, radius 14, background `#f08a24`, `800 22px/1`, `#ffffff`. "Clear all": 264 × 48, `2px solid #e3e3e8`, radius 14, background `#ffffff`, `700 18px/1`, `#1d1d1f`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the button is pumpkin `#ff8a2a`, a round pill with a flat darker edge.)
- Join: left 968, top 640, row, gap 14: QR 84 × 84, radius 8, `border: 8px solid #ffffff`, `box-shadow: 0 0 0 1px #e3e3e8`; "Join anytime" (`600 14px`, `#6e6e78`) over the Room_Code (`800 30px`, letter-spacing 6px).

Frame loop (only while phase `"paint"`): for each player with a Brush, `smoothToward(drawn, target, dt)` with `keep = SMOOTH_KEEP ** (dt / SMOOTH_REF_FRAME_MS)` and `dt` capped at `FRAME_MS_MAX`. The first frame of a player sets the drawn position directly. If the Brush was down in the previous frame and is down now, `paintSegment(ctx, from, to, colour, stagePx)` draws a line with `lineCap = "round"` from the previous drawn position to the new one. Then the dot and tag move. `resetTracking` forgets the drawn positions, so no line starts from an old place. When `view.clears` changes, `clearLayer` runs.

## Phone layout (White_Theme, from W_PhoneVote, W_PhonePaint, W_PhoneSettings)

Page background `#ffffff` (`html`; `body` is `transparent !important`). Text `#1d1d1f`, font `'Nunito', system-ui, sans-serif`. Content width = page width with 24 px sides (Vote view 20 px), max 390 px; top padding 56 px (Vote view 60 px). (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the phone page is `#2d1a5c` at the top fading to `#1b1038` with stars, text ghost-white; see the phone-kit-look spec.)

Buttons:

- Primary (`button.hc-sheet-done`, and the shell's `section > button` and `.join-form button`): height 60, no border, radius 16, background `#f08a24`, `800 22px/1`, `#ffffff`. Disabled: opacity 0.5. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: primary buttons are pumpkin round pills with a flat darker edge.)
- Ghost (every other `button` of the game, and the shell's mute toggle): min-height 54, `2px solid #e3e3e8`, radius 16, background `#ffffff`, `700 19px/1`, `#1d1d1f`.
- Small label (`.hc-label`): `700 15px`, `#6e6e78`.

Vote view:

- Label "<name> · vote" (`700 15px`, `#6e6e78`), "Pick a picture" (margin-top 6, `800 32px/1.1`), line "You can change your vote until time runs out." (margin `6px 0 18px`, `16px`, `#6e6e78`). All left aligned.
- Grid of 2 columns (`minmax(0, 1fr)`), gap 12. Card: `<button type="button">`, height 142, padding `12px 6px 10px`, column, centred, gap 6, radius 16, background `#f6f6f8`, `border: 2px solid #f6f6f8`, no shadow. Picture 74 × 74, stroke 4. Name `700 15px`, centred. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: vote cards are dark kit tiles `#2a1d4f` and 132 px high (was 142).)
- Marked: background `#fff4e8`, border colour `#f08a24`. No outline, no glow. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the marked card has a moon ring and tile tint `#3b2c6e`.)
- Footer "Your vote: <name>" and "Ends in <s>": `700 15px`; labels `#6e6e78`, values `#1d1d1f`.
- Vote view is the game's own `VoteView` for `createVoteInput` (`kit/inputs/vote-input.ts`): `render(open, marked)` builds one card per Choice, using the Picture at the same index for the SVG and `textContent` for the label.

Paint view (top 56, bottom 28, a column that fills the page height):

- Header row (space between, centred): "Painting · <name>" (`700 15px`, `#6e6e78`) over the player's name (margin-top 2, `800 32px`). Gear button 52 × 52, round, `2px solid #e3e3e8`, background `#ffffff`, `aria-label="Brush settings"`, with an SVG gear icon (26 × 26, viewBox `0 0 24 24`, stroke `#1d1d1f`, width 2, round caps and joins: `circle cx 12 cy 12 r 3` and the path `M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1`), built with `createElementNS`. The "⚙" text is removed.
- Colours: margin-top 22, 3-column grid, gap `16px 0`. Each a round button `min(72px, 22vw)` square, centred, no border (Bone white: `2px solid #d5d5dc`), `aria-label` = colour name. Marked: `box-shadow: 0 0 0 4px #ffffff, 0 0 0 7px #1d1d1f`.
- Pad: grows to fill, margin-top 20, column, centred, gap 12, radius 22, background `#fff4e8`, `2px dashed #f0b778`, `touch-action: none`. The dot of the Brush colour (`phonePx * 1.5`) has `border: 3px solid #ffffff` and `box-shadow: 0 0 0 2px #1d1d1f` from the `.hc-pad-dot` class (no inline border). Pad text "Hold to paint" / "Painting…" (`800 28px`); line "Point the phone like a TV remote" (`16px`, `#6e6e78`). While down: `2px solid #f08a24` border, same tint. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the pad edge stays dashed pumpkin; the fill gets lighter (tint) while the thumb is down.)
- "Center my brush": a ghost button, margin-top 14.
- Fallback mode: pad text "Drag to paint", line "Motion is off. Drag on the pad." The pad's `pointermove` calls `point.drag(dx, dy, rect.width, rect.height)` while the finger is down.
- Pad events: `pointerdown` (capture, down), `pointerup`, `pointercancel`, `lostpointercapture` (up). First pointer only.

Settings_Sheet:

- Dim layer `rgba(29,29,31,.35)`. Sheet at the bottom: padding `12px 24px 30px`, column, gap 22, radius `24px 24px 0 0`, background `#ffffff`, shadow `0 -10px 30px rgba(0,0,0,.12)`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the sheet has more space under Done (bottom padding 72 px).)
- A handle first (`aria-hidden="true"`): 44 × 5, radius 3, `#d5d5dc`, centred.
- Head row (gap 16, centred): the preview box 84 × 84, radius 16, `#f6f6f8`, with the dot (`phonePx` in the Brush colour, no border); then "Your brush" (`800 30px`) over the summary `<Size> brush · <Speed> speed` (margin-top 4, `16px`, `#6e6e78`).
- Groups: column, gap 10. Label "Speed" / "Size" (small label). Options: a row, gap 8, each `flex: 1`, height 60 (Size 96), column, centred, gap 6, radius 14, `2px solid #e3e3e8`, background `#ffffff`, `700 18px`. Each Size option shows a dot of `phonePx` in the Brush colour above its name (the button `textContent` stays the name). Marked: border `#f08a24`, background `#fff4e8`. Speed hint `15px`, `#6e6e78`. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the marked option is moon fill with ink text.)
- "Done": a primary button.
- Fits at 320 px: no element is wider than the page.

## Phone join view (`phone/join-header.ts`, Requirement 10)

The Phone_Shell already has the option `joinHeader?: (doc) => HTMLElement`. It calls it twice and puts one header before the start button (section class `start-view`) and one before the join form. The game builds the header and styles both views from its own CSS. The shell and the join form do not change.

`buildJoinHeader(doc)` returns `<div class="hc-join-head">` (plus class `has-room` when the page address has a room code) with, in order:

1. `.hc-join-brand` (row, centred, gap 12): a logo box 52 × 52, radius 14, `#fff4e8`, with the Pumpkin SVG (38 × 38, viewBox `0 0 120 120`, stroke `#1d1d1f`, width 6, round caps and joins, `d` from `PICTURES[0]`); then "Haunted Canvas" (`800 26px/1.1`) over "Room <CODE>" (`15px`, `#6e6e78`). The room line is left out when there is no code. (Changed by the haunted-canvas-kit-look spec, 2026-11-26: the logo box and text use the kit colours.)
2. `h1.hc-join-title` "What is your name?": margin-top 56, `800 36px/1.1`, letter-spacing -0.5px.
3. `p.hc-join-line` "It shows next to your brush on the big screen.": margin-top 10, `17px`, `#6e6e78`.
4. `.hc-join-note`: row, gap 10, padding 16, radius 16, `#f6f6f8`: a phone SVG (22 × 22, viewBox `0 0 24 24`, stroke `#6e6e78`, width 2, `rect x 7 y 2 w 10 h 20 rx 2` and `path M11 18h2`, `aria-hidden="true"`), then the text "You point your brush by moving the phone. Allow motion when the phone asks." (`15px/1.4`, `#6e6e78`).

The room code is read with `new URLSearchParams(doc.defaultView?.location.search ?? "").get("room")`, trimmed and upper-cased (the same rule as the shell's `roomFromSearch`; games do not import from `clients/`).

CSS (in `look/phone-style.ts`):

- The start and join sections (`section.start-view`, `section:has(> .join-form)`): column, padding `72px 24px 0`, max width 390, centred, `box-sizing: border-box`, `min-height: calc(100svh - 64px)` (the shell adds 64 px at the bottom of `#app`). `#app` gets no padding of its own, so the game view keeps its own padding.
- `.hc-join-head { display: contents }`, so its four parts are items of the section. `.hc-join-note { order: 1; margin-top: auto }` puts the note at the bottom, after the form or the start button.
- Join form: column. Name field: height 60, padding `0 18px`, `2px solid #1d1d1f`, radius 16, `700 22px`, margin-top 28. The label text "Your name" is hidden on screen with `font-size: 0; color: transparent` on the label (the input sets its own font size), so screen readers still read it. Join button: primary, margin-top 16. Message lines: `15px`, `#1d1d1f`.
- Room field: `.hc-join-head.has-room ~ .join-form:not(:has(.join-message p)) label:has(input[name="room"]) { display: none }`. So the field is hidden only with a code and no message (Requirement 10.3). When it shows, its label "Room code" is a small label and the input looks like the name field.
- Start view: `.start-view .hc-join-title, .start-view .hc-join-line { display: none }`. The "Touch to start" button is primary, margin-top 56.

## Phone flow (`phone.ts`)

```ts
export type HauntedCanvasPhoneParts = {
  doc: Document;
  win: Window;
  view: HTMLElement;                 // the shell's joined section
  link: Pick<PhoneLink, "on" | "setInput" | "sendEvent" | "player">;
  grants: { tilt: Grant };           // the Orientation_Grant (Aim pointing)
  feedback: Pick<TapFeedback, "controllerTap">; // for the kit Vote_Input
  now: () => Ms;
  setTimer: Timer;
};
```

The type is written out structurally in `phone.ts` (games never import from `clients/`), like `GhostRunPhoneParts`.

- `preparePhonePage(doc)` calls `ensureFonts(doc)` and `injectPhoneStyle(doc)` before the shell starts, so the start and join views are styled too.
- Before the first message: a short "Waiting for the screen…" line (`17px`, `#6e6e78`, centred).
- `vote-open` / `vote-close` go to the Vote_Input. `vote-open` shows the Vote view. `left` sets "Ends in". `joined` resets the Vote_Input.
- `paint`: show the Paint view. The first time, `mountPointInput(win, { grant: grants.tilt, now, setTimer, onPoint, onMode })`. Each time, `point.center()`.
- Brush state on the phone: colour `defaultColour(player.slot)`, size `DEFAULT_SIZE`, down false. Every change calls `link.setInput(brushInput(brush))`.
- Leaving the Paint view (a new `vote-open`) sets down to 0 and sends once.

## Correctness Properties

### Property 1: One vote per player

**Validates: Requirements 2.2, 7.4**

Each connected player has at most one counted vote in the open Picture_Vote, and a player who is gone or dropped has none.

### Property 2: The winner has the most votes

**Validates: Requirements 2.4**

The picked Picture is always one of `leaders(votes)`. When there is no vote, it is one of the 7 Pictures. Ties are broken by the random source only.

### Property 3: The vote ends on time

**Validates: Requirements 2.3, 2.4, 2.5**

No vote ends before the first counted vote. After it, the vote ends no later than Vote_Time plus one host tick, or earlier when every connected player has voted.

### Property 4: Bad data is ignored

**Validates: Requirements 2.6, 8.2, 8.3**

A Brush_Input or a vote event that breaks the rules of Requirements 2.6 and 8.2 leaves the host state unchanged. A game message that `parseGameMessage` and `parseCommand` both reject changes nothing on the phone.

### Property 5: Brush_Input round trip

**Validates: Requirements 5.3, 8.2**

For every valid Brush, `parseBrushInput(brushInput(b))` gives back `b` with x and y rounded to 4 decimals.

### Property 6: Late joiners see the current phase

**Validates: Requirements 7.3**

A player who joins or comes back gets the private state for the current phase: the open Picture_Vote during `"vote"`, or `paint` with the current Picture during `"paint"`.

### Property 7: New picture starts a fresh vote

**Validates: Requirements 7.1, 7.2**

After `newPicture()`, the phase is `"vote"`, the vote id is one higher, no vote is counted, and `clears` is one higher. After `clearAll()`, only `clears` changes.

### Property 8: Smoothing never overshoots

**Validates: Requirements 4.4**

`smoothToward` returns a point on the line from the drawn position to the target, never past the target, and it returns the drawn position for a 0 ms frame.

### Property 9: Phone down flag is safe

**Validates: Requirements 5.4, 6.4**

The down flag in the Brush_Input is 1 only while a finger holds the pad, the Paint view shows, and the Settings_Sheet is closed.

### Property 10: Colours come from the theme

**Validates: Requirements 9.2**

Every colour in the game's look files is a `PALETTE` value of `theme.ts` or a Brush_Colour, and every `PALETTE` value is a `#rrggbb` or `rgba()` string.

### Property 11: The room field is hidden only with a code

**Validates: Requirements 10.3**

The room code field is hidden only when the page address has a room code and the join form shows no message.

## Requirement coverage

Needed tests only. Layout and look are checked in Chrome against the mockups, not in Vitest.

| Requirement | Test |
|---|---|
| 1.1 | `new-game-check.sh haunted-canvas` in the task. |
| 1.2 | `clients/picker/games.test.ts`: third entry live with href. `server/static-files.test.ts`: two new redirects. |
| 1.3, 1.4, 8.1 | `check.sh` (trademarks, kit imports) and `git diff --stat` at review. |
| 2.2, 2.4, 2.5, 2.6 | `host/canvas-host.test.ts`: vote replace, timer from first vote, `left` per second, end at 0 s, end when all voted, tie with fixed random, bad votes ignored. |
| 2.4 | `rules/vote.test.ts`: `leaders`, `pickPicture`, `secondsLeft`, `allVoted`. |
| 7.2, 7.3, 7.4 | `canvas-host.test.ts`: new picture gives new id; joiner gets private state in both phases; gone player loses brush and vote. |
| 8.2 | `rules/brush.test.ts`: valid and each kind of bad Brush_Input; `brushInput` round trip. |
| 8.3 | `rules/messages.test.ts`: good and bad `left` and `paint`. |
| 3.2 | `phone/vote-view.test.ts`: a tap sends the vote and marks the card. |
| 5.3–5.6 | `phone.test.ts`: `paint` shows the view and calls `setInput` with `[0.5, 0.5, 0, slot mod 6, 1]`; pad down/up; colour tap; Center. |
| 6.2–6.4 | `phone/settings-sheet.test.ts`: speed calls `setSpeed`, size changes the next input, Done closes, down is 0 while open. |
| 4.3, 4.4 | `screen/paint-layer.test.ts`: `smoothToward` moves part of the way and never past the target; a 0 ms frame does not move; `paintSegment` draws a round line. |
| 9.2, 9.3 | `theme.test.ts`: the key White_Theme values, `FONTS.ui` is `"Nunito"`, every `PALETTE` value is `#rrggbb` or `rgba()`, no look A key is left (after task 11.5). |
| 10.1, 10.3 | `phone/join-header.test.ts` (jsdom): the texts, "Room KXQP" and class `has-room` for `?room=kxqp`, no room line and no class without it. |
| 2.1, 2.3, 3.1, 3.3, 3.4, 4.1, 4.5, 5.1, 5.7, 5.8, 6.1, 6.5, 7.1, 7.5, 8.4, 9.1, 9.4, 9.5, 10.2, 10.4, 10.5 | Chrome look check at 1280 × 800 (screen) and 390 / 320 px (phone) against the W_ mockups. |
| 9.6, 10.6 | `git diff --stat` at review: no change under `games/ghost-run/`, `games/spirit-board/`, `clients/phone/shell.ts`, `clients/phone/join-form.ts`. |

## Decisions

- **DOM dots, canvas paint.** The dots and tags are DOM, as in the mockup, so the styles match exactly. Only the paint needs a canvas.
- **Outline as SVG over the canvas.** Built from the Picture constant with `createElementNS`, so jsdom tests need no `Path2D`.
- **Fixed stage.** One 1280 × 800 stage scaled to the window keeps the mockup positions.
- **Screen smoothing kept (user, 2026-11-23).** A test without the screen smoothing felt only a little smoother, so the user chose to keep it simple and follow `realtime.md` "Screen side". Task 8.1 (remove the smoothing) was built, then reverted (commit 103b8f8), and is taken out of the plan.
- **White theme (user, 2026-11-23).** The user chose the simple white theme on 2026-11-23. The values are copied from the W_ mockups. Look A stays for Spirit Board and Ghost Run only.
- **Canvas 880 × 704.** W_Paint has a bigger canvas card (left 48, top 48). Same 1.25 shape as before, so the Point_Value mapping only changes its numbers.
- **Join view through `joinHeader`.** The shell already supports a game header before the start button and the join form (Spirit Board uses it). The heading, the line, the logo and the motion note go in it. CSS `display: contents` and `order` put the note at the bottom. The room field is hidden with CSS `:has()` only while there is a code and no message, so a wrong code can still be fixed. No shell change.
- **Gap: the join view title.** The shell puts the same header in the start view. CSS hides the heading and its line there. The shell texts "Touch to start", "Joining…" and the labels "Room code" and "Your name" stay as they are.
- **Fonts from Google Fonts.** The white mockups use Nunito from Google Fonts, so the game adds one `<link>`. With no network, the pages use `system-ui`.
- **The host does not run `onChange` for x and y.** The screen reads `host.brush(id)` each frame.
- **Clear all is screen-only.** The phones are not told.
- **The new-game font rule does not apply.** It is only for the `/new-game` command.
