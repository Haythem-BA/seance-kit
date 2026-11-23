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
| `constants.ts` | `VOTE_MS = 10000`, `HOST_TICK_MS = 250`, `SMOOTH_KEEP = 0.5`, `SMOOTH_REF_FRAME_MS = 16.67`, `FRAME_MS_MAX = 100`, stage and canvas sizes. |
| `theme.ts` | `PALETTE` (look A colours below), `FONTS` (`body: "IM Fell English"`, `caps: "IM Fell English SC"`). |
| `rules/pictures.ts` | `PICTURES`: the Picture_List. |
| `rules/brush.ts` | `COLOURS`, `SIZES`, `Brush`, `parseBrushInput`, `brushInput`, `defaultColour`. |
| `rules/vote.ts` | `leaders`, `pickPicture`, `secondsLeft`, `allVoted`. |
| `rules/messages.ts` | `leftMessage`, `paintMessage`, `parseGameMessage`. |
| `host/canvas-host.ts` | `createCanvasHost(deps)`. |
| `screen.ts` | `mountHauntedCanvasScreen(parts)`. |
| `screen/stage.ts` | `fitStage(w, h)`: scale and offset of the 1280 × 800 stage. |
| `screen/pick-view.ts` | `createPickView(...)`: the Pick view DOM. |
| `screen/paint-view.ts` | `createPaintView(...)`: canvas area, dots, side column. |
| `screen/paint-layer.ts` | `smoothToward`, `paintSegment`, `clearLayer` (2D context calls only). |
| `phone.ts` | `mountHauntedCanvasPhone(parts)`, `preparePhonePage(doc)`. |
| `phone/vote-view.ts` | A kit `VoteView` that shows Picture cards. |
| `phone/paint-view.ts` | Colours, pad, Center, gear. |
| `phone/settings-sheet.ts` | The Settings_Sheet. |
| `look/fonts.ts` | `ensureFonts(doc)`: the same font files as Spirit Board (`/fonts/IMFeENrm28P.ttf`, `/fonts/IMFeENsc28P.ttf`), own copy of the loader. |
| `look/screen-style.ts`, `look/phone-style.ts` | `injectScreenStyle(doc)`, `injectPhoneStyle(doc)`: one `<style>` each, with the mockup classes. |
| `clients/haunted-canvas/index.html`, `clients/haunted-canvas/phone/index.html` | Copies of the Ghost Run pages. Title "Haunted Canvas" and "Haunted Canvas – phone". Body background `#050302` and `#060403`. |
| `clients/screen/haunted-canvas.ts`, `clients/phone/haunted-canvas.ts` | Page entries, copies of the Ghost Run ones. `phonePath: "/haunted-canvas/phone/"`, `gameId: "haunted-canvas"`. |

Changed: `clients/picker/games.ts` (third entry), `server/static-files.ts` (two redirects and the comment), `vite.config.ts` (`hauntedCanvas`, `hauntedCanvasPhone`), and their tests (`clients/picker/games.test.ts`, `clients/picker/picker.test.ts`, `server/static-files.test.ts`, `tests/imports.test.ts`).

Not touched: `games/ghost-run/`, `games/spirit-board/`, `kit/`, `kit/sync/messages.ts`.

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

- A card draws the path with `fill="none"`, `stroke="#2a170a"`, round joins and caps. Blank uses `stroke-dasharray="9 8"` on cards and has no outline on the canvas.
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

## Screen layout (look A, from P_Pick and P_Paint)

The screen is one 1280 × 800 stage, scaled with `transform: scale(s)` and centred in the window (`fitStage`: `s = min(w / 1280, h / 800)`). The page background is `#050302`. All positions below are stage pixels.

Stage background: `radial-gradient(ellipse 900px 600px at 640px 300px, #3f240e 0%, #20110a 40%, #0c0705 75%, #050302 100%)` plus the vignette `radial-gradient(ellipse 980px 660px at 50% 45%, rgba(0,0,0,0) 55%, rgba(0,0,0,.65) 100%)` on top, `pointer-events: none`.

Pick view:

- Title "Haunted Canvas": left 90, top 44, `400 72px 'IM Fell English SC'`, letter-spacing 5px, `#d9b86a`, glow `0 0 40px rgba(255,180,90,.3)`.
- Line: left 94, top 128, italic `26px 'IM Fell English'`, `#eadfc4`.
- Countdown: right 90, top 52, label "Voting ends in" (`16px` caps, letter-spacing 4px, `#cdb98c`) over the number (`64px` caps, `#f6e2b0`). Before the first vote the label reads "Waiting for a vote" and the number is hidden.
- Grid: left 90, top 196, width 1100, 4 columns, gap 30. Seven Picture cards and one join card.
- Picture card: height 250, padding `18px 16px 14px`, radius 6, background `radial-gradient(ellipse at 30% 20%, #f1e3bd 0%, #dcc898 60%, #bfa672 100%)`, shadow `0 18px 36px rgba(0,0,0,.75), inset 0 0 30px rgba(110,70,20,.3)`. Picture 150 × 150, stroke width 3. Name `22px` caps, letter-spacing 2px, `#2a170a`. Vote dots row height 16: one 16 px circle per vote, border `2px solid #2a170a`, filled with the voter's colour.
- Lead card (in `leaders`): `outline: 3px solid #f0c060; outline-offset: 4px` and glow `0 0 40px rgba(255,170,70,.45)`.
- Join card: `1.5px dashed rgba(217,184,106,.5)`, "Scan to join" (`16px` caps, `#cdb98c`), QR 132 × 132 on `#f1e3bd` with an 8 px border, Room_Code `34px` caps, letter-spacing 8px, `#f6e2b0`.

Paint view:

- Canvas area: left 56, top 56, 860 × 688, radius 6, background `radial-gradient(ellipse at 30% 20%, #f4e8c8 0%, #e3d1a4 60%, #c8b07c 100%)`, shadow `0 28px 60px rgba(0,0,0,.8), inset 0 0 60px rgba(110,70,20,.35)`.
- Layers inside it, bottom to top: the Paint_Layer `<canvas>` (CSS 860 × 688, pixels × 2), the outline `<svg>` (640 × 640 at left 110, top 24, viewBox `0 0 120 120`, stroke `#2a170a`, width 1.6, no fill; none for Blank), the dots layer (DOM).
- Point_Value to canvas: `px = x * 860`, `py = y * 688`.
- Player_Dot down: diameter `stagePx`, background = colour, `border: 3px solid #1a0f08`, `box-shadow: 0 0 0 3px #f6e2b0, 0 0 24px <colour>`. Not down: transparent, `border: 4px solid <colour>`, `box-shadow: 0 0 0 2px #1a0f08`. Centred with `translate(-50%, -50%)`.
- Name tag: top = dot centre + `stagePx / 2 + 9`, padding `4px 10px`, radius 4, background `rgba(20,10,4,.82)`, `16px` caps, letter-spacing 1.5px, `#f6e2b0`.
- Side column: left 960, top 56, width 264, gap 18. "Painting" (`16px` caps, `#cdb98c`), Picture name (`48px` caps, `#d9b86a`). List rows height 58, line `1px solid rgba(217,184,106,.22)`: swatch (`listPx`, border `2px solid #1a0f08`, ring `0 0 0 2px rgba(217,184,106,.5)`), name (`28px 'IM Fell English'`, `#efd9a6`), state (italic `18px`, `#a8946c`; "painting" in `#f6e2b0`). Hint italic `19px`, `#cdb98c`.
- "New picture": 264 × 60, `2px solid #d9b86a`, radius 8, `linear-gradient(#3a2413, #1c1009)`, `26px` caps, `#f6e2b0`. "Clear all": 264 × 48, `1.5px solid rgba(217,184,106,.45)`, `rgba(0,0,0,.3)`, `20px` caps, `#cdb98c`.
- Join: left 960, top 650: QR 80 × 80 with a 6 px `#f1e3bd` border, "Join anytime" (`15px` caps) and the Room_Code (`32px` caps, letter-spacing 7px).
- Vignette: `radial-gradient(ellipse 1000px 700px at 45% 50%, rgba(0,0,0,0) 60%, rgba(0,0,0,.6) 100%)`.

Frame loop (only while phase `"paint"`): for each player with a Brush, `smoothToward(drawn, target, dt)` with `keep = SMOOTH_KEEP ** (dt / SMOOTH_REF_FRAME_MS)` and `dt` capped at `FRAME_MS_MAX`. The first frame of a player sets the drawn position directly. If the Brush was down in the previous frame and is down now, `paintSegment(ctx, from, to, colour, stagePx)` draws a line with `lineCap = "round"`. Then the dot and tag move. When `view.clears` changes, `clearLayer` runs.

## Phone layout (look A, from P_PhoneVote, P_PhonePaint, P_PhoneSettings)

Page background `radial-gradient(ellipse 380px 420px at 50% 40%, #3f240e 0%, #1a0c08 60%, #060403 100%)`. Content width = page width with 24 px sides.

- Vote view: name (`15px` caps, `#cdb98c`), "Pick a picture" (`42px` caps, `#d9b86a`), line (italic `19px`, `#eadfc4`). Grid of 2 columns, gap 12. Card: `<button type="button">`, height 138, radius 6, the card gradient, picture 78 × 78, stroke 4, name `18px` caps. Marked: `outline: 3px solid #f0c060; outline-offset: 3px` and glow. Footer: "Your vote: <name>" and "Ends in <s>" (`17px` caps).
- Vote view is the game's own `VoteView` for `createVoteInput` (`kit/inputs/vote-input.ts`): `render(open, marked)` builds one card per Choice, using the Picture at the same index for the SVG and `textContent` for the label.
- Paint view: header "Painting · <name>" (`14px` caps) and the player's name (`40px` caps, `#d9b86a`); gear button 56 × 56, round, `aria-label="Brush settings"`. Colours: 3-column grid, gap 16, each an 84 × 84 round button, `aria-label` = colour name, marked with `box-shadow: 0 0 0 4px #f6e2b0, 0 0 26px rgba(255,200,120,.6)`. Pad: grows to fill, radius 18, `2px dashed rgba(217,184,106,.55)`, `touch-action: none`, a dot of the Brush colour (`phonePx * 1.5`), the text "Hold to paint" / "Painting…" (`30px` caps) and the line "Point the phone like a TV remote" (italic `17px`). While down: solid `#f6e2b0` border and `rgba(255,190,110,.12)` fill. "Center my brush": height 56, `22px` caps.
- Fallback mode: pad text "Drag to paint", line "Motion is off. Drag on the pad." The pad's `pointermove` calls `point.drag(dx, dy, rect.width, rect.height)` while the finger is down.
- Pad events: `pointerdown` (capture, down), `pointerup`, `pointercancel`, `lostpointercapture` (up). First pointer only.
- Settings_Sheet: dim layer `rgba(4,2,1,.6)`, sheet at the bottom with radius `22px 22px 0 0`, `linear-gradient(#2a170c, #140b06)`. Preview box 96 × 96 on parchment with the dot. "Your brush" (`36px` caps). Summary `<Size> brush · <Speed> speed`. Option buttons height 64 (size options 96), marked with `#f0c060` border and `linear-gradient(#5a3a1a, #3a2413)`. "Done": height 60, `2px solid #d9b86a`.
- Fits at 320 px: colour buttons shrink to `min(84px, 26vw)`; no element is wider than the page.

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

- Before the first message: a short "Waiting for the screen…" line.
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
| 2.1, 2.3, 3.1, 3.3, 3.4, 4.x, 5.1, 5.7, 5.8, 6.1, 6.5, 7.1, 7.5, 8.4 | Chrome look check at 1280 × 800 (screen) and 390 / 320 px (phone) against the mockups. |

## Decisions

- **DOM dots, canvas paint.** The dots and tags are DOM, as in the mockup, so the styles match exactly. Only the paint needs a canvas.
- **Outline as SVG over the canvas.** Built from the Picture constant with `createElementNS`, so jsdom tests need no `Path2D`.
- **Fixed stage.** One 1280 × 800 stage scaled to the window keeps the mockup positions.
- **Smoothing 0.5 per frame.** Painting needs less lag than Ghost Run (0.75). It is a starting value.
- **The host does not run `onChange` for x and y.** The screen reads `host.brush(id)` each frame.
- **Clear all is screen-only.** The phones are not told.
- **The new-game font rule does not apply.** Look A needs IM Fell English, the same as Spirit Board.
