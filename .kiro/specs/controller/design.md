# Design Document: controller

## Overview

This design covers the phone controller of Séance Kit: the four inputs in `kit/inputs/` (tilt, shake, tap, vote), the outputs in `kit/outputs/` (Signal_Sound, Flash, Tap_Sound, Tap_Haptic), the Start_Tap changes, the Demo_Controller that replaces `clients/phone/test-pad.ts`, the Screen_Client Debug_Controls, and the Phantom calls `tilt`, `shake`, `tap` and `vote`.

It builds on the lobby-sync design (`.kiro/specs/lobby-sync/design.md`). Nothing in `server/` or `kit/sync/` changes. The controller only uses the existing Phone_Link calls `setInput(v)` and `sendEvent(p)` and the existing `private` / `broadcast` link events, so the server and the games still cannot tell a Phantom from a phone.

Main decisions:

- **Pure core, thin DOM.** Every rule the requirements state as a function (tilt mapping, Drag_Pad mapping, fallback decision, shake detector, Event_Builder, Event_Parser, Command_Builder, Command_Parser, Open_Vote_Rule) lives in a Pure_Controller_File with no DOM, timer or clock reference (Requirements 13.2, 13.8). The Phantom and the Phone_Client share these files (Requirement 12.11).
- **Inputs are a core plus ports.** Each input has a core (`createTiltInput`, `createShakeInput`, ...) that takes its sensor, timer, clock, view and Phone_Link calls as plain function arguments, and a small `mount…` function that builds those ports from the real DOM. Vitest runs in the Node environment with no DOM library, so the cores are tested with fakes, the same way `away-overlay.test.ts` uses a fake `Document`. No new dependency is needed.
- **Continuous input goes only through the Send_Loop.** Tilt readings and Drag_Pad touches only call `setInput` (Requirement 1.2, `realtime.md`). Shake, tap and vote are Event_Messages sent at once with `sendEvent`.
- **Signals are sound plus Flash, never haptics** (`tech.md`, Requirement 7.5). The Signal_Output has no haptic port at all, so it cannot vibrate.

### Values chosen in design

The requirements left these values to design. The user confirmed the suggested values for the open ones before this document was written.

| Value | Choice | Why |
|---|---|---|
| Input_Mode names | `"sensor"`, `"fallback-listening"`, `"fallback-only"` | The example names in the glossary already say what each mode does. |
| Tap DOM event | `click`, on every Controller_Button | The HTML user-activation rules count `pointerdown` as an activation only for a mouse. On a touch screen only `pointerup`, `touchend` and the `click` that follows count ([WebKit: The User Activation API](https://webkit.org/blog/13862/the-user-activation-api/)). The iOS switch haptic is a programmatic `label.click()` and needs that activation. iOS also needs a user activation to resume a Web Audio context. `click` also fires for Enter and Space on a focused button. The cost: `click` fires when the finger lifts, about 50–100 ms after it lands. That delay is constant per tap, so the Keeper's rhythm keeps its spacing. Buttons get `touch-action: manipulation` so no double-tap-zoom delay is added. |
| Shake vector | `accelerationIncludingGravity` | Every phone has the raw accelerometer. `acceleration` (gravity removed) is null on phones that cannot remove gravity ([MDN: accelerationIncludingGravity](https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent/accelerationIncludingGravity)). Desktop Chromium sends `devicemotion` events with null values ([yal.cc: device motion in 2020](https://yal.cc/js-device-motion/)). |
| Motion_Reading | A `devicemotion` event whose `accelerationIncludingGravity` is non-null and has finite `x`, `y` and `z`. | An event with only `acceleration` set, or with null parts, is not a Motion_Reading (Requirement 2.9), so it does not stop the Shake_Button from showing. |
| Shake size measure | Euclidean length √(x² + y² + z²) | It does not depend on how the phone is held or on the axis sign differences between iOS and Android. A phone at rest reads about 9.8 m/s². |
| `SHAKE_THRESHOLD` | 20 m/s² (about 2 g) | Walking peaks at about 12–15 m/s². A real shake goes well past 20. To be tuned on real phones. |
| `SHAKE_COOLDOWN_MS` | 1000 ms | One shake gesture has several peaks over about half a second. One Signal should get one Shake_Event. To be tuned on real phones. |
| `TAP_HAPTIC_MS` | 20 ms | 10 ms is too short to feel on some Android vibration motors. 20 ms is a short tick that does not blur fast taps. |
| Signal_Sound | Sine wave at 660 Hz, gain ramps from 0 to 0.5 in 5 ms, then falls exponentially to near silence over 295 ms. Total 300 ms. | It matches the 300 ms Flash. A sine is clean and easy to hear over talk. |
| New Signal_Sound cuts the old one? | No. Each Signal_Sound is its own oscillator, and two can overlap. | Nothing to track. Two overlapping 300 ms tones are still one clear cue. |
| Tap_Sound | Triangle wave at 140 Hz, gain ramps from 0 to 0.3 in 5 ms, then falls to near silence over 55 ms. Total 60 ms. | A soft, low thump that suits a heartbeat and is short enough for fast tapping. Overlapping Tap_Sounds are allowed (Requirement 3.3). |
| Flash colour | `#c8ffd8` (pale ghost green) on the whole page | Bright enough to notice, and it lights up the Medium's face less than plain white in a dark room. |
| Command_Builder and Command_Parser file | `kit/inputs/commands.ts` | All payload shapes sit next to each other (`events.ts`, `commands.ts`), and the Phantom imports one folder. Vote commands drive the Vote_Input, so `kit/inputs/` fits. |
| iOS silent switch | No change | By default iOS mutes Web Audio while the ring/silent switch is on silent. The Flash still shows (Requirement 7.11). Setting `navigator.audioSession.type = "playback"` would also pause the player's music, so it is left out. See Risks. |

## Architecture

### Runtime view

```mermaid
flowchart LR
  subgraph Phone["Phone_Client (clients/phone)"]
    ST[start-tap.ts<br/>tilt, shake, wake lock, sound]
    DC[demo-controller.ts]
    TI[Tilt_Input] --> SL
    SI[Shake_Input]
    TP[Tap_Input]
    VI[Vote_Input]
    SO[Signal_Output<br/>sound + Flash]
    TF[Tap feedback<br/>haptic, resume, Tap_Sound]
    SL["Phone_Link.setInput<br/>(30 Hz Send_Loop)"]
    SE[Phone_Link.sendEvent]
    DC --- TI & SI & TP & VI
    SI --> SE
    TP --> SE
    VI --> SE
    TP --> TF
    SI --> TF
    VI --> TF
  end
  subgraph Server["Server (unchanged)"]
    R[relay]
  end
  subgraph Screen["Screen_Client (clients/screen)"]
    DBG["debug-controls.ts<br/>(debug=1)"]
  end
  subgraph Phantoms["Phantom (phantoms/)"]
    PH["tilt / shake / tap / vote<br/>signals, openVote"]
  end
  SL -- input --> R
  SE -- event --> R
  PH -- "input, event" --> R
  R -- "input, event" --> DBG
  DBG -- "private signal,<br/>broadcast vote-open / vote-close" --> R
  R -- "private, broadcast" --> DC
  R -- "private, broadcast" --> PH
  DC -- "Command_Parser" --> VI
  DC -- "private signal" --> SO
```

### Tap handler order

Every Controller_Button uses one `click` handler. All steps run in that handler, before any `await`, and each step is wrapped so that an error in one does not stop the next.

```mermaid
sequenceDiagram
  participant U as Player
  participant B as Controller_Button (click)
  participant L as Phone_Link
  participant F as Tap feedback
  participant A as AudioOut
  U->>B: tap (finger lifts)
  B->>L: sendEvent(Event_Builder payload)
  L-->>B: "sent" / "not sent"
  B->>F: controllerTap(withSound)
  F->>F: Tap_Haptic.run() (vibrate 20 ms, or label.click())
  F->>A: resume() (Audio_Resume)
  F->>A: play(TAP_SOUND) only for the Tap_Input, only while Sound_Status is "granted"
  A-->>F: resume settles later: Sound_Status becomes "granted" if running
```

`sendEvent` comes first so that the Event_Message leaves with the least delay. For the Vote_Input, the mark is updated from the `sendEvent` result right after the send (Requirements 4.4, 4.5).

### Input_Mode transitions

Both the Tilt_Input and the Shake_Input follow this diagram. "Reading" means a Real_Reading for tilt and a Motion_Reading for shake.

```mermaid
stateDiagram-v2
  [*] --> sensor: Grant "granted"
  [*] --> fallback_only: Grant "denied" / "not supported"
  sensor --> fallback_listening: Sensor_Wait ends (1000 ms) and no reading yet
  fallback_listening --> sensor: first reading (hide fallback)
  sensor --> stopped: stop()
  fallback_listening --> stopped: stop()
  fallback_only --> stopped: stop()
  note right of sensor: after a first reading, never leaves "sensor"
```

### File layout

New and changed files. `(pure)` marks a Pure_Controller_File.

```
kit/
  inputs/
    input-mode.ts        (pure) Grant, InputMode, SENSOR_WAIT_MS, inputMode()
    input-mode.test.ts
    tilt.ts              (pure) tiltToValue(), dragToValue(), roundAngle()
    tilt.test.ts
    shake.ts             (pure) SHAKE_THRESHOLD, SHAKE_COOLDOWN_MS, motionSize(), detectShake()
    shake.test.ts
    events.ts            (pure) Input_Event types, Event_Builder, Event_Parser
    events.test.ts
    commands.ts          (pure) Screen_Command types, Command_Builder, Command_Parser
    commands.test.ts
    open-vote.ts         (pure) VoteState, Open_Vote_Rule nextVoteState(), markChoice()
    open-vote.test.ts
    tilt-input.ts        Tilt_Input core + mountTiltInput() (Drag_Pad DOM)
    tilt-input.test.ts
    shake-input.ts       Shake_Input core + mountShakeInput() (Shake_Button DOM)
    shake-input.test.ts
    tap-input.ts         Tap_Input core + mountTapInput()
    tap-input.test.ts
    vote-input.ts        Vote_Input core + mountVoteInput()
    vote-input.test.ts
    test-arbitraries.ts  fast-check generators for this folder (test-only)
  outputs/
    sounds.ts            SoundSpec, SIGNAL_SOUND, TAP_SOUND (plain data)
    audio.ts             AudioOut over an injected AudioContext factory: unlock, resume, play
    audio.test.ts
    sound-status.ts      nextSoundStatus() and a small Sound_Status store
    sound-status.test.ts
    haptic.ts            TAP_HAPTIC_MS, createTapHaptic(), mountSwitchHaptic()
    haptic.test.ts
    flash.ts             FLASH_MS, FLASH_COLOUR, createFlash() core + mountFlash()
    flash.test.ts
    signal-output.ts     createSignalOutput(): Flash + Signal_Sound, no haptic
    signal-output.test.ts
    tap-feedback.ts      createTapFeedback(): Tap_Haptic, Audio_Resume, Tap_Sound
    tap-feedback.test.ts
clients/
  phone/
    main.ts              changed: Start_Tap with four Grants, AudioOut, Demo_Controller, commands,
                         one Upright_Note per page, Grant imported from kit/inputs/input-mode.ts
    start-tap.ts         changed: devicemotion permission, Audio_Unlock, four Grants,
                         Grant imported from kit/inputs/input-mode.ts
    start-tap.test.ts    changed
    demo-controller.ts   new: the Demo_Controller view
    demo-controller.test.ts
    upright-note.ts      new: isLandscape(), createUprightNote()
    upright-note.test.ts
    test-pad.ts          deleted (Requirement 10.6)
    test-pad.test.ts     deleted
  screen/
    main.ts              changed: mounts Debug_Controls when debug=1
    player-list-view.ts  changed: optional per-Player extra node (the "Signal" button)
    debug-controls.ts    new: Signal buttons, test vote, close vote, Input_Event list
    debug-controls.test.ts
phantoms/
  phantom.ts             changed: tilt(), shake(), tap(), vote(), signals, openVote
  phantom.test.ts        changed
tests/
  controller.test.ts     new: Phantom events reach the screen, signal count, vote open
  imports.test.ts        changed: Pure_Controller_Files list and the phantoms/ rule
```

The tests for the inputs live in `kit/inputs/`, so `tests/` only holds tests that start the Server.

### Dependency rules

The lobby-sync table stays. The changes:

| Folder | May import | Must not import |
|---|---|---|
| `kit/inputs/`, `kit/outputs/` | files inside `kit/` (in practice `import type` from `kit/sync/messages.ts`, and each other) | any package, `games/`, `clients/`, `phantoms/`, `server/`, `spike/` (Requirement 13.1) |
| Pure_Controller_Files | other Pure_Controller_Files, `import type` from `kit/sync/` | any non-pure file; any reference to `document`, `window`, `navigator`, `WebSocket`, `fetch`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Date.now`, `performance.now` (Requirement 13.8) |
| `phantoms/` | `kit/sync/`, the Pure_Controller_Files, `phantoms/` | every other file in `kit/inputs/` and `kit/outputs/` (Requirement 13.9) |

The Pure_Controller_Files are `kit/inputs/input-mode.ts`, `tilt.ts`, `shake.ts`, `events.ts`, `commands.ts` and `open-vote.ts`.

The non-pure files in `kit/inputs/` and `kit/outputs/` also never touch a global at module load. They get `Document`, `Window`, `navigator.vibrate`, the AudioContext constructor and timers as arguments, so Node can import them in tests.

## Components and Interfaces

All code follows `tech.md`: no enums, namespaces or parameter properties; string unions and plain objects; `import type` for types; relative imports end in `.ts`. `Ms` and `Cancel` come from `kit/sync/messages.ts`.

### Shared port types

```ts
// kit/inputs/input-mode.ts
export type Grant = "granted" | "denied" | "not supported"; // moved here from clients/phone/start-tap.ts
export type InputMode = "sensor" | "fallback-listening" | "fallback-only";
export const SENSOR_WAIT_MS = 1000;

/** Fallback decision (Requirement 13.2). Times are ms from the input's start. */
export function inputMode(grant: Grant, firstReadingAt: Ms | null, now: Ms): InputMode;
```

`inputMode` returns:

- `"fallback-only"` when `grant !== "granted"`;
- `"sensor"` when `firstReadingAt !== null && firstReadingAt < now`;
- `"sensor"` when no such reading counts and `now < SENSOR_WAIT_MS`;
- `"fallback-listening"` otherwise.

A reading at time `t` is handled with `inputMode(grant, firstReadingAt, t)` before the reading is recorded, so a first reading at exactly 1000 ms is handled in `"fallback-listening"` (it hides the fallback), and the result after it is `"sensor"`.

`clients/phone/start-tap.ts` imports `Grant` with `import type` from this file. `kit/` never imports from `clients/`.

Ports used by the input cores (defined in the file that uses them):

```ts
export type Timer = (ms: Ms, fn: () => void) => Cancel;
/** Subscribes to one sensor event type. */
export type SensorSource<E> = (fn: (e: E) => void) => Cancel;
/** A fallback element that the core can show or hide. Both calls are idempotent. */
export type FallbackView = { show(): void; hide(): void };
```

### kit/inputs/tilt.ts (pure)

```ts
export const MAX_ANGLE = 90;
export type TiltValue = [number, number];

/** Clamp to -90..90, then Math.round (halves go toward +90), then -0 becomes 0. Non-finite becomes 0. */
export function roundAngle(v: number): number;
/** Tilt_Value mapping (Requirements 1.1, 1.3, 1.12): [roundAngle(gamma), roundAngle(beta)]. */
export function tiltToValue(gamma: number, beta: number): TiltValue;
/** Drag_Pad mapping (Requirement 1.8). (px, py) relative to the pad's top-left. */
export function dragToValue(px: number, py: number, width: number, height: number): TiltValue;
```

- `Math.round` already rounds halves toward +∞ (45.5 → 46, −45.5 → −45), which is the rule of Requirement 1.1. `+ 0` turns −0 into 0.
- `dragToValue` computes `x = px / width * 180 − 90` and `y = py / height * 180 − 90`, then `roundAngle` each. A point outside the pad clamps to the edge value. A pad with `width <= 0` or `height <= 0` (not laid out yet) gives `[0, 0]`, as the old `dragToAngles` did.
- `tiltToValue` takes `number`. The core passes `e.gamma ?? NaN` for a null reading, but it never calls `tiltToValue` for a non-Real_Reading (Requirement 1.11).

### kit/inputs/shake.ts (pure)

```ts
export const SHAKE_THRESHOLD = 20; // m/s², tune on real phones
export const SHAKE_COOLDOWN_MS = 1000; // tune on real phones

export type MotionLike = {
  accelerationIncludingGravity: { x: number | null; y: number | null; z: number | null } | null;
};
/** Size of a Motion_Reading, or null when the event is not a Motion_Reading (Requirement 2.9). */
export function motionSize(e: MotionLike): number | null;

export type ShakeState = { lastShakeAt: Ms | null };
export const INITIAL_SHAKE: ShakeState = { lastShakeAt: null };
/** Shake detector (Requirements 2.1–2.3). Returns the next state and whether this reading is a shake. */
export function detectShake(state: ShakeState, t: Ms, size: number): { state: ShakeState; shake: boolean };
```

`detectShake` returns `shake: true` exactly when `size > SHAKE_THRESHOLD` and (`state.lastShakeAt === null` or `t − state.lastShakeAt >= SHAKE_COOLDOWN_MS`). Only then does it set `lastShakeAt = t`. A reading inside the cooldown leaves the state unchanged, so the cooldown is never restarted (Requirement 2.2). The detector does not know about `sendEvent`, so its result does not depend on "sent" or "not sent".

### kit/inputs/events.ts (pure): Event_Builder and Event_Parser

```ts
export type TapEvent = { k: "tap" };
export type ShakeEvent = { k: "shake" };
export type VoteEvent = { k: "vote"; id: number; c: number };
export type InputEvent = TapEvent | ShakeEvent | VoteEvent;

export const MAX_VOTE_ID = Number.MAX_SAFE_INTEGER; // 2^53 − 1
export const MAX_CHOICE_INDEX = 7;

export type Parsed<T> = { ok: true; value: T } | { ok: false; why: string };

export function tapEvent(): TapEvent;
export function shakeEvent(): ShakeEvent;
/** Throws a RangeError for a bad id or c (Requirement 5.8). */
export function voteEvent(id: number, c: number): VoteEvent;
/** Never throws (Requirements 5.2, 5.3, 5.5, 5.7). */
export function parseEvent(p: unknown): Parsed<InputEvent>;
```

- The result shape `{ ok, value } | { ok, why }` matches `checkMessage` in `kit/sync/check.ts`. A rejection has `ok: false`, so it can never be mistaken for an Input_Event.
- `isVoteId(n)`: `Number.isSafeInteger(n) && n >= 0`. `isChoiceIndex(n)`: `Number.isInteger(n) && n >= 0 && n <= 7`. Both are exported for `commands.ts` and the tests.
- The builders return fresh objects. `voteEvent` turns `-0` into `0`, since JSON does the same.
- `parseEvent` checks: `typeof p === "object"`, not null, not an array; `Object.keys(p)` is exactly the key set of the shape named by `k` (any order, so an own `"__proto__"` key from `JSON.parse` counts as an extra field); `k` is one of the three strings (case-sensitive); `id` and `c` pass the checks above. It reads fields with `Object.hasOwn` and never touches the prototype. It returns a new object built from the checked fields, never the input object.
- `parseEvent` does not look at any Open_Vote (Requirement 5.7).

The payload types are type aliases with only `string` and `number` fields, so they are assignable to `Json` and can be passed to `sendEvent(p: Json)` without a cast.

### kit/inputs/commands.ts (pure): Command_Builder and Command_Parser

```ts
export type SignalCommand = { k: "signal" };
export type VoteOpenCommand = { k: "vote-open"; id: number; ch: string[] };
export type VoteCloseCommand = { k: "vote-close"; id: number };
export type ScreenCommand = SignalCommand | VoteOpenCommand | VoteCloseCommand;

export const MAX_CHOICES = 8;
export const MAX_CHOICE_LENGTH = 40; // UTF-16 code units

export function signalCommand(): SignalCommand;
/** Copies `choices`. Throws a RangeError for a bad id, 0 or more than 8 Choices, or a bad label (Requirement 6.7). */
export function voteOpenCommand(id: number, choices: readonly string[]): VoteOpenCommand;
/** Throws a RangeError for a bad id. */
export function voteCloseCommand(id: number): VoteCloseCommand;
/** Never throws (Requirements 6.2, 6.3, 6.6). */
export function parseCommand(p: unknown): Parsed<ScreenCommand>;
```

- `isChoice(s)`: `typeof s === "string" && s.length >= 1 && s.length <= 40`.
- `parseCommand` uses the same exact-key-set check as `parseEvent`. For `ch` it needs `Array.isArray`, length 1 to 8, and `isChoice` for every entry. It returns a new array, so a later change to the received object cannot change the Open_Vote.
- Size: the largest Vote_Open_Command is 8 labels of 40 code units. Even if every code unit is escaped as `\uXXXX` (6 bytes), the `broadcast` message is under 2,100 bytes, well under the 4,096-byte Max_Message_Size.

### kit/inputs/open-vote.ts (pure): Open_Vote_Rule

```ts
export type OpenVote = { readonly id: number; readonly ch: readonly string[] };
export type VoteState = { readonly open: OpenVote | null; readonly marked: number | null };
export type VoteStep = VoteOpenCommand | VoteCloseCommand | { k: "joined" };

export const NO_VOTE: VoteState = { open: null, marked: null };

export function isSameVote(open: OpenVote, cmd: VoteOpenCommand): boolean;
/** Open_Vote_Rule (Requirements 4.1, 4.2, 4.7, 4.8, 4.9, 4.11). Returns `state` itself when nothing changes. */
export function nextVoteState(state: VoteState, step: VoteStep): VoteState;
/** The Vote_Input calls this after sendEvent returned "sent" (Requirement 4.4). */
export function markChoice(state: VoteState, c: number): VoteState;
```

| Step | Current state | Next state |
|---|---|---|
| `vote-open` | no Open_Vote | `{ open: { id, ch }, marked: null }` |
| `vote-open`, Same_Vote | Open_Vote | `state` (same object) |
| `vote-open`, not a Same_Vote | Open_Vote | `{ open: { id, ch }, marked: null }` |
| `vote-close`, id equals the Open_Vote's | Open_Vote | `NO_VOTE` |
| `vote-close`, other id or no Open_Vote | any | `state` (same object) |
| `joined` | any | `NO_VOTE` |

`markChoice` returns `state` when there is no Open_Vote or `c` is not an index of `open.ch`; otherwise `{ open, marked: c }`. Returning the same object for "no change" lets the Vote_Input skip a redraw on a Same_Vote, so the buttons stay exactly as they are (Requirement 4.11). The Phantom only uses `nextVoteState` and keeps `marked` at null.

### kit/inputs/tilt-input.ts: Tilt_Input

```ts
export type OrientationLike = { beta: number | null; gamma: number | null };
export type PadTouch = { phase: "down" | "move" | "up"; x: number; y: number; width: number; height: number };

export type TiltInputDeps = {
  grant: Grant;
  now: () => Ms;
  setTimer: Timer;
  orientation: SensorSource<OrientationLike>; // only subscribed when grant is "granted"
  pad: FallbackView & { onTouch(fn: (t: PadTouch) => void): Cancel };
  setInput: (v: readonly number[]) => void; // Phone_Link.setInput
};
export type TiltInput = { readonly mode: InputMode; stop(): void };

export function createTiltInput(deps: TiltInputDeps): TiltInput;
/** Builds the Drag_Pad element and the ports from the DOM, then calls createTiltInput. */
export function mountTiltInput(
  doc: Document,
  win: Window,
  opts: Pick<TiltInputDeps, "grant" | "now" | "setTimer" | "setInput">,
): { element: HTMLElement; input: TiltInput };
```

Core behaviour:

- **Start.** `startedAt = now()`. With a Grant other than "granted": `mode = "fallback-only"`, `pad.show()`, attach the pad touch listener, no orientation subscription, no timer (Requirements 1.4, 1.7). With "granted": `mode = "sensor"`, subscribe to `orientation`, arm `setTimer(SENSOR_WAIT_MS, onWaitEnd)` (Requirement 1.5).
- **Orientation event.** Ignore unless both `beta` and `gamma` are finite (Real_Reading, Requirement 1.11). Let `t = now() − startedAt`. If no reading was recorded yet: `m = inputMode(grant, null, t)`, record `firstReadingAt = t`; if `m === "fallback-listening"`, hide the pad and remove the pad listener (Requirement 1.13). Set `mode = "sensor"` and call `setInput(tiltToValue(gamma, beta))`. The value goes only to `setInput` (Requirement 1.2).
- **Sensor_Wait end.** The timer firing is the end of the wait, so the handler uses `tEnd = Math.max(now() − startedAt, SENSOR_WAIT_MS)` as the time. A real timer or a coarse `performance.now()` can run the handler when the clock still reads 999.x ms; without the clamp `inputMode` would return `"sensor"`, no timer would be armed again, and the Drag_Pad would never show. If `inputMode(grant, firstReadingAt, tEnd)` is `"fallback-listening"`: `mode = "fallback-listening"`, `pad.show()`, attach the pad touch listener. The orientation subscription stays (Requirement 1.5). If a reading came first, nothing happens (Requirement 1.6). Only the elapsed value passed in is clamped; `inputMode` itself is unchanged.
- **Pad touch.** Only while the pad listener is attached. `down` and `move`: `setInput(dragToValue(...))`. `up`: nothing. The DOM view only reports `move` between a `down` and its `up` (Requirement 1.9), so the last value stays in effect. A pad touch runs no Audio_Resume and no haptic (Requirements 7.9, 8.5).
- **Stop.** Cancel the timer, unsubscribe orientation, remove the pad listener, set `stopped`. Every handler checks `stopped` first, so nothing happens after a stop, including a late timer (Requirement 1.10). `stop()` does not hide the pad: the Demo_Controller removes the whole view.

Orientation is never remapped for Landscape (Requirement 1.12).

DOM view (`mountTiltInput`):

- `orientation` is `fn => { win.addEventListener("deviceorientation", fn); return () => win.removeEventListener(...) }`.
- The Drag_Pad is a `div` with `touch-action: none`, hidden through `style.display`. Pointer handling: on `pointerdown` (first pointer only) call `setPointerCapture`, remember `pointerId`, report `down`; on `pointermove` with the same id while down, report `move`; on `pointerup`, `pointercancel` or `lostpointercapture` for that id, report `up` and forget the id. Coordinates are `clientX − rect.left`, `clientY − rect.top` with `getBoundingClientRect()` read on each event.

### kit/inputs/shake-input.ts: Shake_Input

```ts
export type ShakeInputDeps = {
  grant: Grant;
  now: () => Ms;
  setTimer: Timer;
  motion: SensorSource<MotionLike>; // only subscribed when grant is "granted"
  button: FallbackView & { onTap(fn: () => void): Cancel }; // the Shake_Button
  sendEvent: (p: ShakeEvent) => "sent" | "not sent";
  feedback: Pick<TapFeedback, "controllerTap">;
};
export type ShakeInput = { readonly mode: InputMode; stop(): void };

export function createShakeInput(deps: ShakeInputDeps): ShakeInput;
export function mountShakeInput(
  doc: Document,
  win: Window,
  opts: Omit<ShakeInputDeps, "motion" | "button">,
): { element: HTMLElement; input: ShakeInput };
```

Core behaviour mirrors the Tilt_Input:

- **Start.** Grant other than "granted": `"fallback-only"`, `button.show()`, attach the tap listener, no `devicemotion` subscription, no timer (Requirement 2.4). "granted": `"sensor"`, subscribe, arm the Sensor_Wait timer (Requirement 2.5).
- **Motion event.** `size = motionSize(e)`; ignore when null (Requirement 2.9). `t = now() − startedAt`. On the first reading, apply `inputMode` exactly as the Tilt_Input does; if it returns `"fallback-listening"`, hide the button and remove its tap listener (Requirement 2.10). Then run `detectShake(state, t, size)`. If `shake` is true, call `sendEvent(shakeEvent())` once (Requirement 2.1). The detector state is updated whatever `sendEvent` returns (Requirement 2.2). No haptic for a detected shake (Requirement 8.5).
- **Sensor_Wait end.** Same as tilt, with the same clamp: the handler passes `Math.max(now() − startedAt, SENSOR_WAIT_MS)` to `inputMode`, so a timer that fires while the clock reads 999.x ms still ends the wait. Show the button and attach the tap listener only if `inputMode` says `"fallback-listening"` (Requirements 2.5, 2.8).
- **Shake_Button tap.** `sendEvent(shakeEvent())`, then `feedback.controllerTap(false)`. No cooldown and no detector call (Requirement 2.6).
- **Stop.** Cancel the timer, unsubscribe, remove the tap listener, set `stopped` (Requirement 2.7).

The Shake_Button's `click` handler is attached to the button only while the core has the tap listener attached.

### kit/inputs/tap-input.ts: Tap_Input

```ts
export type TapInputDeps = {
  sendEvent: (p: TapEvent) => "sent" | "not sent";
  feedback: Pick<TapFeedback, "controllerTap">;
};
/** Returns the click handler body. */
export function createTapInput(deps: TapInputDeps): { tap(): void };
export function mountTapInput(doc: Document, deps: TapInputDeps): { element: HTMLButtonElement };
```

`tap()` calls `sendEvent(tapEvent())` exactly once and then `feedback.controllerTap(true)`. It keeps no state: no debounce, no queue, no retry, and the button is never disabled (Requirements 3.1, 3.2, 3.5). `sendEvent` is called inside a `try` so that a throw from the link (not expected) does not skip the feedback, and the feedback catches its own errors (Requirements 3.6, 8.4).

### kit/inputs/vote-input.ts: Vote_Input

```ts
export type VoteView = {
  /** Replaces the buttons. Labels go through textContent only (Requirement 4.10). */
  render(open: OpenVote | null, marked: number | null): void;
  onChoice(fn: (c: number) => void): Cancel;
};
export type VoteInputDeps = {
  view: VoteView;
  sendEvent: (p: VoteEvent) => "sent" | "not sent";
  feedback: Pick<TapFeedback, "controllerTap">;
};
export type VoteInput = {
  apply(step: VoteStep): void; // commands from the Command_Parser, and "joined"
  readonly state: VoteState;
};
export function createVoteInput(deps: VoteInputDeps): VoteInput;
export function mountVoteInput(doc: Document, deps: Omit<VoteInputDeps, "view">): { element: HTMLElement; input: VoteInput };
```

- `apply(step)`: `next = nextVoteState(state, step)`; if `next !== state`, store it and call `view.render(next.open, next.marked)` (Requirements 4.1, 4.2, 4.7–4.9, 4.11, 4.12).
- Choice tap `c` (only while an Open_Vote exists): `r = sendEvent(voteEvent(open.id, c))`; then `feedback.controllerTap(false)`; if `r === "sent"`, `state = markChoice(state, c)` and re-render the marks (Requirements 4.3–4.5). A tap on the already marked Choice sends again.
- The DOM view makes one `<button type="button">` per Choice in `ch` order, sets `textContent = label`, and shows the mark with `aria-pressed="true"` and a `marked` class. Buttons are never disabled (Requirement 4.6). A re-render that only changes the mark updates `aria-pressed` and the class, without rebuilding the buttons.

### kit/outputs/sounds.ts

```ts
export type SoundSpec = {
  wave: "sine" | "triangle";
  hz: number;
  peak: number; // gain at the end of the attack
  attackMs: number; // linear ramp from 0 to peak
  releaseMs: number; // exponential ramp from peak to 0.0001
};
export const SIGNAL_SOUND: SoundSpec = { wave: "sine", hz: 660, peak: 0.5, attackMs: 5, releaseMs: 295 };
export const TAP_SOUND: SoundSpec = { wave: "triangle", hz: 140, peak: 0.3, attackMs: 5, releaseMs: 55 };
```

### kit/outputs/audio.ts: AudioOut

```ts
/** The parts of AudioContext that AudioOut uses, so tests can pass a fake. */
export type AudioContextLike = {
  readonly state: string; // "suspended" | "running" | "closed" | "interrupted"
  readonly currentTime: number;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  createBuffer(channels: number, length: number, rate: number): AudioBuffer;
  createBufferSource(): AudioBufferSourceNode;
};

export type AudioOut = {
  readonly supported: boolean; // false when there is no AudioContext constructor
  /** Audio_Unlock. Creates the context if needed, plays a 1-sample silent buffer, calls resume(). Starts synchronously. */
  unlock(): Promise<void>;
  /** Audio_Resume. Same as unlock, without the silent buffer. Rejects when unsupported. */
  resume(): Promise<void>;
  /** Audio_Running: a context exists and its state is "running". */
  isRunning(): boolean;
  /** Starts one sound now. Throws when there is no context or a node call throws. */
  play(spec: SoundSpec): void;
};

export function createAudioOut(makeContext: (() => AudioContextLike) | null): AudioOut;
```

- The Phone_Client passes `makeContext = Ctor ? () => new Ctor() : null`, where `Ctor` is `window.AudioContext ?? window.webkitAudioContext` (Requirement 9.6).
- One context per page. If `makeContext` throws, `unlock()` / `resume()` reject and the next call tries again.
- `play(spec)`: `t = ctx.currentTime`; new oscillator (`type = spec.wave`, `frequency.value = spec.hz`) into a new gain node into `destination`; `gain.setValueAtTime(0, t)`, `linearRampToValueAtTime(peak, t + attack)`, `exponentialRampToValueAtTime(0.0001, t + attack + release)`; `osc.start(t)`, `osc.stop(t + attack + release)`; `osc.onended` disconnects both nodes. Each call makes new nodes, so sounds overlap and no state is kept.

### kit/outputs/sound-status.ts: Sound_Status

```ts
export type SoundStep = { k: "signal-not-running" } | { k: "resume-settled"; running: boolean };
/** Requirements 7.4 and 7.10. "not supported" never changes. */
export function nextSoundStatus(current: Grant, step: SoundStep): Grant;

export type SoundStatus = {
  get(): Grant;
  apply(step: SoundStep): void;
  onChange(fn: (g: Grant) => void): Cancel; // called only when the value changes
};
export function createSoundStatus(initial: Grant): SoundStatus;
```

| Current | Step | Next |
|---|---|---|
| `"not supported"` | any | `"not supported"` |
| other | `signal-not-running` | `"denied"` |
| other | `resume-settled`, running | `"granted"` |
| other | `resume-settled`, not running | unchanged |

The store is created once, after the Start_Tap, with the shown sound Grant (Requirement 9.3).

### kit/outputs/haptic.ts: Tap_Haptic

```ts
export const TAP_HAPTIC_MS = 20;
export type HapticDeps = {
  vibrate: ((ms: number) => boolean) | null; // navigator.vibrate bound, or null when not a function
  clickSwitch: () => void; // clicks the hidden switch label
};
/** run() never throws (Requirement 8.4). */
export function createTapHaptic(deps: HapticDeps): { run(): void };
/** Adds a visually hidden <label><input type="checkbox" switch></label> to doc.body. */
export function mountSwitchHaptic(doc: Document): { clickSwitch(): void };
```

- `run()`: if `vibrate` is a function, call `vibrate(TAP_HAPTIC_MS)` and do not click the switch (Requirement 8.2); else call `clickSwitch()` (Requirement 8.3). Both are inside `try { … } catch {}`.
- The hidden switch: one `<label>` with an `<input type="checkbox">` that has the `switch` attribute, made once per page and appended to `document.body`, outside every Controller_Button and outside the Demo_Controller. It is visually hidden (`position: fixed`, 1 px, `opacity: 0`, `pointer-events: none`), with `aria-hidden="true"` and `tabindex="-1"`. It is not `display: none`, because the haptic libraries that use this trick keep the switch rendered ([ionic-framework #29942](https://github.com/ionic-team/ionic-framework/issues/29942)). Its click toggles the hidden checkbox and changes nothing visible (Requirement 8.7). The click bubbles only to `body` and `document`, where no Controller_Button handler listens, so it sends no Input_Event and starts no Tap_Sound or Tap_Haptic.
- On a browser without switch support the label click just toggles a hidden checkbox: the "else nothing" case.

### kit/outputs/flash.ts: Flash

```ts
export const FLASH_MS = 300;
export const FLASH_COLOUR = "#c8ffd8";
export type FlashView = { show(): void; hide(): void };
export function createFlash(view: FlashView, setTimer: Timer): { show(): void; dispose(): void };
export function mountFlash(doc: Document): { element: HTMLElement; view: FlashView };
```

- `show()`: call `view.show()`, cancel the pending hide timer if any, arm a new one for `FLASH_MS` that calls `view.hide()`. A second Signal_Command during a Flash keeps it shown with no gap until 300 ms after the latest one (Requirements 7.3, 7.7).
- The DOM view is one fixed `div` covering the whole page (`inset: 0`, background `FLASH_COLOUR`, `pointer-events: none`, `z-index: 1001`, above the away overlay at 1000). It is shown and hidden through `style.display`, like `away-overlay.ts`. Being a separate layer, it leaves the view under it unchanged (Requirement 7.7), and with `pointer-events: none` the Medium can still tap the Shake_Button during a Flash.

### kit/outputs/signal-output.ts: Signal_Output

```ts
export type SignalResult = "played" | "not running" | "failed";
export function createSignalOutput(deps: {
  audio: Pick<AudioOut, "isRunning" | "play">;
  flash: { show(): void };
}): { signal(): SignalResult };
```

`signal()`: `flash.show()` first (Requirement 7.11). Then, if `!audio.isRunning()`, return `"not running"` (Requirement 7.4). Otherwise `try { audio.play(SIGNAL_SOUND); return "played" } catch { return "failed" }` (Requirement 7.8). It has no haptic port, so it never calls `navigator.vibrate` (Requirement 7.5). The caller turns `"not running"` into `soundStatus.apply({ k: "signal-not-running" })`.

### kit/outputs/tap-feedback.ts: tap feedback

```ts
export type TapFeedback = {
  /** Every Controller_Button tap: Tap_Haptic, Audio_Resume, and the Tap_Sound when withSound. */
  controllerTap(withSound: boolean): void;
};
export function createTapFeedback(deps: {
  haptic: { run(): void };
  audio: Pick<AudioOut, "supported" | "resume" | "isRunning" | "play">;
  soundStatus: SoundStatus;
}): TapFeedback;
```

`controllerTap(withSound)` runs, each in its own `try`:

1. `haptic.run()` once (Requirements 8.1, 8.6).
2. If `audio.supported`: `audio.resume()` (Requirement 7.9), with `.then(…, …)` that calls `soundStatus.apply({ k: "resume-settled", running: audio.isRunning() })` (Requirement 7.10). Nothing awaits it.
3. If `withSound` and `soundStatus.get() === "granted"`: `audio.play(TAP_SOUND)` once (Requirements 3.3, 3.4, 3.6).

Step 3 reads the Sound_Status before the resume of step 2 settles, so a tap's Tap_Sound depends on the status at tap time. The resume is started before the sound, so on a suspended-but-"granted" context the sound plays as soon as the context runs.

`controllerTap` is the only place that runs the Audio_Resume. The Drag_Pad has no feedback port, so a finger-down, move or lift on it never resumes audio: iOS does not count a finger-down as a user tap (Requirement 7.9).

### clients/phone/start-tap.ts

```ts
export type StartGrants = { tilt: Grant; shake: Grant; wakeLock: Grant; sound: Grant };

export const START_REQUEST_TIMEOUT_MS = 3000; // Start_Timeout: wake lock and Audio_Unlock
export const PERMISSION_REQUEST_TIMEOUT_MS = 30000; // Permission_Timeout: the two requestPermission() calls

/** Call directly in the tap handler: all four requests start before any await. */
export function startTap(
  audio: AudioOut,
  startTimeoutMs: number = START_REQUEST_TIMEOUT_MS,
  permissionTimeoutMs: number = PERMISSION_REQUEST_TIMEOUT_MS,
): Promise<StartGrants>;
```

- `requestTilt()` is today's `requestMotion()` (DeviceOrientationEvent), renamed.
- `requestShake()` has the same shape for `DeviceMotionEvent`: no `DeviceMotionEvent` → "not supported" (Requirement 9.5); no `requestPermission` → "granted" (Requirement 9.4); otherwise call `DeviceMotionEvent.requestPermission()` and map `"granted"` to "granted" and any other result, a rejection or a throw to "denied" (Requirements 9.1, 9.7).
- `requestSound()`: `audio.supported` false → "not supported" (Requirement 9.6). Otherwise call `audio.unlock()` inside a `try`; when it settles, return "granted" if `audio.isRunning()`, else "denied"; a rejection or a throw gives "denied" (Requirements 9.2, 9.9, 9.10).
- All four still go through the existing `withTimeout`, which resolves "denied" when its limit passes and ignores a later settle, but each request has its own limit: `requestTilt` and `requestShake` use the Permission_Timeout (30000 ms, `permissionTimeoutMs`), and `requestWakeLock` and `requestSound` use the Start_Timeout (3000 ms, `startTimeoutMs`). The iOS permission prompt waits for the player, and a first-time player who reads it for more than 3 s used to get "denied" for the whole session. `startTimeoutMs` was the old single `timeoutMs` argument, so existing calls `startTap(audio)` and `startTap(audio, ms)` still compile; the new second limit has a default, and tests can pass short limits for both (Requirements 9.3, 9.7, 9.10).
- Timing: `Promise.all` therefore settles at the latest one Permission_Timeout after the tap. While a permission prompt is still open, the wake lock and sound Grants are already decided at 3000 ms ("denied" if unsettled), and the open prompt only delays the moment all four Grants are shown together (Requirement 9.3). The join form (lobby-sync Requirement 2.8, Requirement 9.8) can therefore wait up to 30 s, and "Touch to start" stays the only tap asked for.
- Order inside the handler: `audio.unlock()` first, then `DeviceOrientationEvent.requestPermission()`, then `DeviceMotionEvent.requestPermission()`, then the wake lock request. Each is started by a plain call before the `Promise.all` and before any `await` (Requirements 9.1, 9.2). Audio goes first so it starts while the user activation is fresh; the permission calls are also activation-gated, so all of them run synchronously in the same handler.
- `Grant` is no longer defined here. `start-tap.ts` imports it with `import type { Grant } from "../../kit/inputs/input-mode.ts"` and does not re-export it; every other user imports it from `input-mode.ts` directly.

`main.ts` shows four lines, "Tilt: …", "Shake: …", "Wake lock: …", "Sound: …", replacing "Motion: …" (Requirement 9.3), and then goes on as today (Requirement 9.8). It creates the Sound_Status store with `grants.sound`. During a long wait `main.ts` shows nothing new: it keeps what it already shows after the tap (the "Touch to start" button is disabled by the existing `startBtn.disabled = true`, and the browser's own permission prompt is on screen). No waiting text or other UI is added.

### clients/phone/demo-controller.ts: Demo_Controller

```ts
export type DemoControllerDeps = {
  doc: Document;
  win: Window;
  grants: Pick<StartGrants, "tilt" | "shake">;
  now: () => Ms;
  setTimer: Timer;
  link: Pick<PhoneLink, "setInput" | "sendEvent">;
  feedback: TapFeedback;
  soundStatus: SoundStatus;
};
export type DemoController = {
  readonly element: HTMLElement;
  showDelay(ms: number | null): void; // "Delay: –" until the first sample
  command(where: "private" | "broadcast", p: Json): ParsedCommandUse; // see below
  dispose(): void; // stops the Tilt_Input and Shake_Input, removes listeners
};
export function createDemoController(deps: DemoControllerDeps): DemoController;
```

- The view holds, in one scrollable column: the player line, the delay line, the Sound_Status line, the Tilt_Input (Drag_Pad when shown), the Shake_Input (Shake_Button when shown), the Tap_Input button ("Heartbeat") and the Vote_Input (empty) (Requirements 10.1, 10.10).
- `delayText(sample)` moves here from `test-pad.ts` (Requirement 10.2).
- `command(where, p)`: `r = parseCommand(p)`; on rejection return and do nothing (Requirement 6.4). For `vote-open` and `vote-close` from either path, call `voteInput.apply(r.value)`. For `signal`, return `"signal"` only when `where === "private"`; a broadcast signal is ignored (Requirement 7.2). `main.ts` owns the Signal_Output (one per page) and calls it when `command` returns `"signal"`. `ParsedCommandUse` is `"signal" | "handled" | "ignored"`.
- `dispose()` stops both inputs and the Sound_Status subscription.

`main.ts` changes:

- On `joined`: `controller?.dispose()`, then a new Demo_Controller with the page's one set of Grants (Requirements 10.3–10.5). The new Vote_Input starts with `NO_VOTE`, which covers Requirement 4.9.
- On `ended`, or any status that shows another view (`joining`, `reconnecting`): `controller?.dispose(); controller = null` (Requirement 10.3). `screen-away` only toggles the overlay and does not dispose.
- On `private` / `broadcast`: `controller?.command(...)`; for `"signal"`, `const r = signalOutput.signal(); if (r === "not running") soundStatus.apply({ k: "signal-not-running" })`.
- Imports of `test-pad.ts` are removed and both test-pad files are deleted (Requirement 10.6).
- `Grant` is imported with `import type { Grant } from "../../kit/inputs/input-mode.ts"` instead of from `./start-tap.ts`, so `tsc --noEmit` still passes after `start-tap.ts` stops exporting it (Requirement 13.5). It is used by `grantLine` and the stored Grants.
- The Upright_Note is created once per page, in `main()` next to the away overlay, with `createUprightNote(document, window)`, and its element is put at the top of `#app`. It is not part of the Demo_Controller, so a rejoin does not add another `resize` / `orientationchange` listener. `dispose()` is called only on `pagehide`, together with `link.dispose()`.

Every file that uses `Grant` today, and how it changes:

| File | Today | After |
|---|---|---|
| `clients/phone/start-tap.ts` | defines and exports `Grant` | `import type { Grant } from "../../kit/inputs/input-mode.ts"`; no re-export |
| `clients/phone/main.ts` | `import type { Grant } from "./start-tap.ts"` | `import type { Grant } from "../../kit/inputs/input-mode.ts"` |
| `clients/phone/test-pad.ts` | `import type { Grant } from "./start-tap.ts"` | deleted (Requirement 10.6) |
| `clients/phone/start-tap.test.ts` | imports only `startTap`, not `Grant` | no import change |

The new files that use `Grant` (`tilt-input.ts`, `shake-input.ts`, `sound-status.ts`, `demo-controller.ts`) import it from `kit/inputs/input-mode.ts` directly.

### clients/phone/upright-note.ts: Upright_Note

```ts
export const UPRIGHT_TEXT = "Turn your phone upright";
export function isLandscape(width: number, height: number): boolean; // width > height
export function createUprightNote(doc: Document, win: Window): { element: HTMLElement; dispose(): void };
```

- `main.ts` creates one Upright_Note per page (see the `main.ts` changes above). The note is an in-flow line at the top of `#app`, not an overlay, so it never covers a Controller_Button or the Drag_Pad (Requirement 10.8). It updates on `resize` and `orientationchange` from `win.innerWidth` and `win.innerHeight` (Requirements 10.7, 10.9).
- It does not talk to any input. Inputs keep running and keep their Input_Mode while it is shown.

### clients/screen/debug-controls.ts: Debug_Controls

Pure helpers (tested in Node):

```ts
export type DebugVoteState = { nextId: number; lastSentId: number | null }; // starts { nextId: 1, lastSentId: null }
/** Requirements 11.4, 11.5. Null when no Player is connected; the state is then unchanged. */
export function openTestVote(players: readonly PlayerEntry[], s: DebugVoteState):
  { cmd: VoteOpenCommand; next: DebugVoteState } | null;
/** Requirements 11.6, 11.9. */
export function closeVote(s: DebugVoteState): VoteCloseCommand | null;

export type EventLogEntry = { name: string; ev: InputEvent };
export const EVENT_LOG_SIZE = 10;
/** Newest first, at most 10 (Requirement 11.7). */
export function addLogEntry(log: readonly EventLogEntry[], e: EventLogEntry): EventLogEntry[];
export function logText(e: EventLogEntry): string; // "Ann: tap", "Bob: vote 3 → 1"
```

- `openTestVote` keeps Players with `st === "connected"`, sorts by `slot`, uses their names unchanged as Choices and builds the command with `voteOpenCommand(s.nextId, names)`. `next = { nextId: s.nextId + 1, lastSentId: s.nextId }`.
- `closeVote` returns `voteCloseCommand(s.lastSentId)` or null. It can be sent again for the same id (Requirement 11.6).

DOM (`mountDebugControls(container, link)`), only when `isDebugOn(location.search)` is true (Requirements 11.1, 11.3, 11.8):

- "Open test vote" and "Close vote" buttons call the helpers and `link.broadcast(cmd)`.
- Per-Player "Signal" buttons: `createPlayerListView` gets an optional `extra(player)` callback that returns a node to append to that Player's row. With debug on, it returns a "Signal" button for `st === "connected"` and null otherwise. The button calls `link.sendPrivate(player.id, signalCommand())` once per press (Requirement 11.2) and changes nothing else on the Screen (Requirement 7.6).
- `link.onEvent((from, p) => …)`: `parseEvent(p)`; on rejection do nothing (Requirement 11.10); else look up the name in `link.players` at that moment and add an entry. The list is redrawn with `textContent` only.

### phantoms/phantom.ts

New members:

```ts
tilt(x: number, y: number): void;          // this.#link.setInput(tiltToValue(x, y))
shake(): "sent" | "not sent";              // this.#link.sendEvent(shakeEvent())
tap(): "sent" | "not sent";                // this.#link.sendEvent(tapEvent())
vote(id: number, c: number): "sent" | "not sent"; // voteEvent throws before any send (Requirement 12.9)
get signals(): number;                     // starts at 0, never reset (Requirements 12.4, 12.10)
get openVote(): { id: number; ch: readonly string[] } | null; // Requirement 12.6
```

- `#onEvent` gains: on `private`, `parseCommand(p)`; a `signal` adds 1 to `signals`; a vote command goes through `nextVoteState`. On `broadcast`, only vote commands go through `nextVoteState`; a broadcast `signal` is ignored (Requirement 12.7). On `joined`, `nextVoteState(state, { k: "joined" })` (Requirement 12.5). Rejections are ignored. The existing `privates` and `broadcasts` arrays stay.
- `setInput(v)` and `sendEvent(p)` stay raw (Requirement 12.8).
- Imports: `kit/inputs/tilt.ts`, `events.ts`, `commands.ts`, `open-vote.ts`, all Pure_Controller_Files (Requirements 12.11, 13.9).

### tests/imports.test.ts

- Add `PURE_CONTROLLER_FILES` with the six Pure_Controller_File paths. A test checks that each exists and that `findApis` with a new `CONTROLLER_FORBIDDEN` list (`document`, `window`, `navigator`, `WebSocket`, `fetch`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Date.now`, `performance.now`) finds nothing in it (Requirements 13.8, 13.10).
- The `phantoms` case of `checkRelative` accepts `kit/sync`, `phantoms`, or a target in `PURE_CONTROLLER_FILES`, and reports every other `kit/inputs/` or `kit/outputs/` file (Requirement 13.9).
- Two fake-import cases: `phantoms/a.ts` importing `../kit/inputs/events.ts` gives no violation; importing `../kit/inputs/tap-input.ts` gives one (Requirement 13.10).
- `kit/inputs` and `kit/outputs` need no new rule: the `kit` case already rejects anything outside `kit/`, and `checkBare` already rejects packages in `kit/` (Requirement 13.1).

## Data Models

### Payloads

All payloads go inside the existing lobby-sync messages, whose `p` field has the `json` kind. The server does not read them.

| Name | Direction | Carried in | Payload |
|---|---|---|---|
| Tap_Event | phone → screen | `event` | `{ "k": "tap" }` |
| Shake_Event | phone → screen | `event` | `{ "k": "shake" }` |
| Vote_Event | phone → screen | `event` | `{ "k": "vote", "id": 3, "c": 1 }` |
| Signal_Command | screen → one phone | `private` | `{ "k": "signal" }` |
| Vote_Open_Command | screen → phones | `broadcast` or `private` | `{ "k": "vote-open", "id": 3, "ch": ["Ann", "Bob"] }` |
| Vote_Close_Command | screen → phones | `broadcast` or `private` | `{ "k": "vote-close", "id": 3 }` |
| Tilt_Value | phone → screen | `input` (`v` field) | `[x, y]`, whole degrees in −90..90 |

Field rules:

- `k`: kebab-case string, case-sensitive.
- `id`: whole number 0..2^53 − 1 (`Number.isSafeInteger(id) && id >= 0`).
- `c`: whole number 0..7. The parser does not check it against the vote's Choice count.
- `ch`: array of 1..8 strings, each 1..40 UTF-16 code units, order kept.
- No other fields. Unknown fields are a rejection, not ignored.

### Phone-side state

| State | Owner | Shape | Reset |
|---|---|---|---|
| Input_Mode | Tilt_Input, Shake_Input | `InputMode` plus `firstReadingAt: Ms \| null` | new input per Demo_Controller |
| Shake detector | Shake_Input | `ShakeState` | new input per Demo_Controller |
| Open_Vote and mark | Vote_Input | `VoteState` | `NO_VOTE` on "joined" |
| Sound_Status | page | `Grant` in the `SoundStatus` store | never; set once after the Start_Tap |
| Flash timer | page | one pending `Cancel` or none | never |

### Screen-side state (Debug_Controls)

| State | Shape | Start |
|---|---|---|
| Vote ids | `DebugVoteState` | `{ nextId: 1, lastSentId: null }` |
| Input_Event list | `EventLogEntry[]`, newest first, max 10 | `[]` |

### Phantom state

| State | Shape | Start |
|---|---|---|
| `signals` | `number` | `0` |
| Open_Vote | `VoteState` (mark always null) | `NO_VOTE` |

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Several acceptance criteria are merged into one property where one model check covers them all. The "timeline" properties run an input core with a fake clock, a fake timer and fake ports, feed it a generated list of steps, and compare what the core did with a small reference model written in the test.

### Property 1: Tilt mapping is total, in range and rounds halves up

*For any* two numbers `gamma` and `beta`, including NaN, Infinity, −Infinity, −0 and exact halves, `tiltToValue(gamma, beta)` returns two whole numbers in −90..90, none of them −0. Each equals 0 when its input is not finite, and `Math.round(clamp(v, −90, 90))` otherwise.

**Validates: Requirements 1.1, 1.3, 1.12, 12.1**

### Property 2: Drag_Pad mapping is linear and clamped

*For any* position `(px, py)` and pad size `width > 0`, `height > 0`, `dragToValue` returns `[roundAngle(px / width * 180 − 90), roundAngle(py / height * 180 − 90)]`. Both numbers are whole and in −90..90, and a position outside the pad gives the value of the nearest edge.

**Validates: Requirements 1.8**

### Property 3: Tilt_Input timeline matches the model

*For any* Grant and any time-ordered list of steps (Real_Readings, non-Real_Readings with null or non-finite values, Drag_Pad `down` / `move` / `up` touches, clock advances that fire the Sensor_Wait timer, and at most one `stop`), the Tilt_Input core behaves like the reference model:

- `sendEvent` is never called;
- `setInput` is called once per Real_Reading handled while not in `"fallback-only"`, and once per pad `down` or `move` while the pad is shown and a finger is down, and at no other time;
- the pad is shown at start for a non-"granted" Grant and never hidden, and for "granted" it is shown exactly when the Sensor_Wait ends with no earlier Real_Reading, and hidden at the first Real_Reading after that;
- nothing is called after `stop`;
- the core has no audio or haptic port, so no pad `down`, `move` or `up` runs the Audio_Resume or the haptic;
- the Sensor_Wait timer ends the wait whatever the clock reads when it fires, so a timer that fires while the fake clock still reads 999 ms shows the pad and moves to `"fallback-listening"` when no Real_Reading came first.

**Validates: Requirements 1.2, 1.4, 1.5, 1.6, 1.7, 1.9, 1.10, 1.11, 1.13, 7.9, 8.5**

### Property 4: Shake detector matches the model

*For any* list of `(t, size)` readings with non-decreasing `t`, folding `detectShake` over the list from `INITIAL_SHAKE` marks a reading as a shake exactly when `size > SHAKE_THRESHOLD` and either no earlier reading was a shake or `t` is at least `SHAKE_COOLDOWN_MS` after the last shake. Any two shakes are at least `SHAKE_COOLDOWN_MS` apart.

**Validates: Requirements 2.1, 2.2, 2.3**

### Property 5: Shake_Input timeline matches the model

*For any* Grant, any list of `sendEvent` results, and any time-ordered list of steps (Motion_Readings with any size, `devicemotion` events that are not Motion_Readings, Shake_Button taps, clock advances, and at most one `stop`), the Shake_Input core behaves like the reference model:

- one Shake_Event is sent per detected shake (Property 4, run only on Motion_Readings handled while listening) and one per Shake_Button tap while the button is shown, and none after `stop`;
- the detector result does not depend on the `sendEvent` results;
- the button is shown and hidden by the same rule as the Drag_Pad in Property 3, including the Sensor_Wait timer ending the wait whatever the clock reads when it fires;
- the haptic runs once per Shake_Button tap and never for a detected shake.

**Validates: Requirements 2.2, 2.4, 2.5, 2.6, 2.7, 2.8, 2.9, 2.10, 8.5**

### Property 6: Event_Builder throws on bad input and otherwise round-trips

*For any* numbers `id` and `c` (any double), `voteEvent(id, c)` throws exactly when `id` is not a whole number in 0..2^53 − 1 or `c` is not a whole number in 0..7. Otherwise, and for `tapEvent()` and `shakeEvent()`, the payload has exactly the fields of its shape, and `parseEvent(JSON.parse(JSON.stringify(payload)))` returns `{ ok: true, value }` with `value` deeply equal to the payload.

**Validates: Requirements 5.1, 5.4, 5.8**

### Property 7: Event_Parser is total and exact

*For any* JSON value, and *for any* valid Input_Event with one change applied (a field removed, added or retyped, `k` changed in case or spelling, `id` or `c` made negative, fractional or out of range), `parseEvent` does not throw, and it returns `ok: true` exactly when a reference predicate written in the test accepts the value. The predicate checks only the value itself, with no vote context.

**Validates: Requirements 5.2, 5.3, 5.5, 5.7**

### Property 8: Command_Builder throws on bad input and otherwise round-trips

*For any* `id` and any list of strings, `voteOpenCommand(id, ch)` throws exactly when `id` is not a whole number in 0..2^53 − 1, the list has 0 or more than 8 entries, or an entry has length 0 or more than 40. Otherwise, and for `signalCommand()` and a valid `voteCloseCommand(id)`, the payload has exactly the fields of its shape, and `parseCommand(JSON.parse(JSON.stringify(payload)))` returns a value deeply equal to the payload with the Choices in the same order.

**Validates: Requirements 6.1, 6.5, 6.7**

### Property 9: Command_Parser is total and exact

*For any* JSON value, and *for any* valid Screen_Command with one change applied (a field removed, added or retyped, an unknown `k`, a bad `id`, a `ch` that is not an array, empty, 9 or more long, or that holds a non-string, an empty string or a 41-unit string), `parseCommand` does not throw, and it returns `ok: true` exactly when a reference predicate accepts the value.

**Validates: Requirements 6.2, 6.3, 6.6**

### Property 10: Open_Vote_Rule and Vote_Input match the model

*For any* list of steps (Vote_Open_Commands with ids and Choices drawn from small pools so that Same_Votes and equal ids with other Choices occur often, Vote_Close_Commands with matching and other ids, "joined", and Choice taps with a generated `sendEvent` result), running the Vote_Input core gives the same Open_Vote and mark as the reference model after every step, and:

- each Choice tap on Choice `c` sends exactly one Vote_Event `{ k: "vote", id: open.id, c }`;
- the mark is null whenever there is no Open_Vote, and otherwise is null or an index of `open.ch`;
- a Same_Vote and an ignored Vote_Close_Command return the same state object and cause no redraw.

The Phantom uses the same `nextVoteState`, so its Open_Vote follows the same model.

**Validates: Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.7, 4.8, 4.9, 4.11, 12.5**

### Property 11: Every tap sends once and gives feedback once

*For any* number of taps N ≥ 1, any per-tap `sendEvent` result, any Sound_Status, and any choice of which taps make the haptic or the Tap_Sound throw, tapping the Tap_Input N times calls `sendEvent` exactly N times with `{ k: "tap" }` in tap order, runs the haptic exactly N times, starts Audio_Resume exactly N times, and starts the Tap_Sound exactly once per tap while the Sound_Status is "granted" and never otherwise. No error escapes the tap handler.

**Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 7.9, 8.1, 8.4, 8.6**

### Property 12: The Flash stays lit until 300 ms after the latest signal

*For any* increasing list of signal times and any later check times, run with a fake timer, the Flash view is shown at time `t` exactly when some signal came at or before `t` and `t` is less than 300 ms after the latest such signal. `hide()` is never called between two signals less than 300 ms apart.

**Validates: Requirements 7.3, 7.7**

### Property 13: Sound_Status follows the two rules

*For any* starting Grant and any list of Sound_Status steps, folding `nextSoundStatus` gives "not supported" throughout when the start is "not supported". Otherwise, after each step the value is "denied" right after a `signal-not-running`, "granted" right after a `resume-settled` with `running: true`, and unchanged after a `resume-settled` with `running: false`.

**Validates: Requirements 7.4, 7.10**

### Property 14: Debug vote ids and Choices

*For any* list of presses ("open" with a generated Player list, or "close"), starting from `{ nextId: 1, lastSentId: null }`:

- each "open" with at least one connected Player gives a Vote_Open_Command whose id is 1 plus the number of earlier commands sent, and whose Choices are the connected Players' names, unchanged, in ascending Slot order;
- an "open" with no connected Player gives null and leaves the state unchanged;
- each "close" gives a Vote_Close_Command with the id of the latest sent Vote_Open_Command, or null when none was sent.

**Validates: Requirements 11.4, 11.5, 11.6, 11.9**

### Property 15: The Input_Event list keeps the 10 newest

*For any* list of accepted Input_Events with sender names, folding `addLogEntry` from `[]` gives the last `min(10, n)` entries in newest-first order, and `logText` of each entry contains the sender name, the event kind, and for a Vote_Event its id and Choice index.

**Validates: Requirements 11.7**

## Error Handling

| Situation | Handling | Requirement |
|---|---|---|
| Bad Event_Message payload on the Screen | `parseEvent` returns `ok: false`; the Debug_Controls add no entry. | 5.3, 11.10 |
| Bad `private` / `broadcast` payload on a phone | `parseCommand` returns `ok: false`; the Demo_Controller ignores it: no sound, no Flash, no vote change, no error shown. | 6.4 |
| Same on a Phantom | Ignored; `signals` and Open_Vote unchanged; no throw. | 12.7 |
| Signal_Command in a `broadcast` | Ignored on phones and Phantoms. | 7.2, 12.7 |
| Builder given a bad id, index or Choice | `RangeError`. These are code bugs, so nothing catches them, except that `Phantom.vote` lets the error reach the test before any send. | 5.8, 6.7, 12.9 |
| `sendEvent` returns "not sent" | No retry and no queue. Tap: feedback still runs. Vote: mark unchanged. Shake: detector state still moves on. | 2.2, 3.5, 4.5 |
| Sensor event with null or non-finite values | Not a Real_Reading / Motion_Reading: ignored and not counted as the first reading. | 1.11, 2.9 |
| No sensor reading at all (desktop, still Android phone) | Fallback shown after the Sensor_Wait; the input keeps listening and switches to the sensor on the first reading. | 1.5, 1.13, 2.5, 2.10 |
| Sensor_Wait timer fires early by the clock (real timers, coarse `performance.now()` reading 999.x ms) | The timer handler passes `Math.max(now() − startedAt, SENSOR_WAIT_MS)` to `inputMode`, so the firing always ends the wait and the fallback shows when no reading came first. | 1.5, 2.5 |
| Permission request (`deviceorientation` or `devicemotion`) rejects, throws or hangs | "denied", at the latest after the 30000 ms Permission_Timeout; a late settle is ignored. A first-time player who answers the prompt within 30 s gets the real result. | 9.3, 9.7 |
| Wake lock request or Audio_Unlock hangs | "denied" after the 3000 ms Start_Timeout, even while a permission prompt is still open; a late settle is ignored and the other Grants are unchanged. | 9.3, 9.10 |
| No Web Audio API | Sound "not supported"; `AudioOut.supported` is false; no resume, no sound; Flash still works. | 7.4, 9.6 |
| `AudioContext` constructor throws | `unlock()` / `resume()` reject: sound "denied" at the Start_Tap; the next Controller_Button tap tries again. | 9.10 |
| Context suspended later (sleep, call) | A Signal_Command shows the Flash, plays nothing and sets Sound_Status to "denied"; the next Controller_Button tap resumes and sets it back to "granted". | 7.4, 7.9, 7.10 |
| `audio.play` throws | Caught: the Flash still shows; the Tap_Event is still sent. | 3.6, 7.8 |
| `navigator.vibrate` or the switch click throws | Caught inside `run()`; nothing shown. | 8.4 |
| Late timer or listener after `stop()` / `dispose()` | Every handler checks a `stopped` flag first, and timers are cancelled. | 1.10, 2.7, 10.3 |
| Page rotates to Landscape | Upright_Note shown in the page flow; inputs untouched. | 10.7–10.9 |

## Testing Strategy

### Approach

- **Unit tests** cover the examples and edge cases that Requirement 13.3 lists, plus the DOM views with small fake `Document` / `Window` objects, the way `away-overlay.test.ts` already does.
- **Property tests** cover Properties 1–15 with fast-check, which the project already pins (`"fast-check": "4.10.2"`). No new dependency is added: no DOM library, because the cores run on plain function ports.
- **Integration tests** in `tests/` start the real Server and use Phantoms and the fake screen (Requirements 13.4, 13.6, 13.7).
- **A manual real-phone checklist** covers what Node cannot check: haptics, sound, permissions and rotation.
- Commands from the repository root: `vitest --run` and `tsc --noEmit`, both with exit code 0 and no skipped tests (Requirement 13.5).

### Property test rules

- Each property is one `it(...)` that calls `fc.assert(fc.property(...), { numRuns: 100 })` or more.
- Each test has a comment with the tag `Feature: controller, Property N: <property title>`.
- Generators live in `kit/inputs/test-arbitraries.ts` (the name `tests/imports.test.ts` already treats as test support, so it may import fast-check): angle doubles with halves, edges and non-finite values; orientation and motion events with null parts; timelines of input steps; valid Input_Events and Screen_Commands; one-change mutations of both; Choice strings including `<`, `&` and lone surrogates; Player lists. Numbers that must survive JSON exclude −0, as in `kit/sync/test-arbitraries.ts`.

### Test files

| File | What it covers |
|---|---|
| `kit/inputs/tilt.test.ts` | Property 1, Property 2; examples: 45.5 → 46, −45.5 → −45, clamping, the centre and four corners of the Drag_Pad, an empty pad. |
| `kit/inputs/input-mode.test.ts` | The fallback-decision examples of Requirement 13.3, for both the tilt and the shake use: "denied" and "not supported" at 0, 1000 and later, with and without a reading; first reading at 999 ms; no reading at 999 ms and 1000 ms; first reading at exactly 1000 ms; first reading at 5000 ms checked at 1000, 5000, 5001 and 60000 ms. |
| `kit/inputs/shake.test.ts` | Property 4; examples for Requirements 2.1 and 2.2; `motionSize` with `accelerationIncludingGravity` null, with a null part, with only `acceleration` set, and with a normal reading. |
| `kit/inputs/events.test.ts` | Properties 6, 7; one rejected payload each for an unknown `k`, an extra field, a missing field, a negative and a non-whole `id`, a negative and a non-whole `c`; one thrown error each for a negative, non-whole and too-large `id` and for `c` = −1 and 8. |
| `kit/inputs/commands.test.ts` | Properties 8, 9; one rejected payload each for an unknown `k`, an extra field, a missing field, a negative and a non-whole `id`, an empty `ch`, 9 Choices, an empty label, a 41-unit label; one thrown error each for a negative, non-whole and too-large `id`, 0 Choices, 9 Choices, an empty label and a 41-unit label. |
| `kit/inputs/open-vote.test.ts` | The Open_Vote_Rule examples of Requirement 13.3: open with no Open_Vote, a different id, an equal id with other Choices (mark cleared), a Same_Vote (vote and mark kept), a matching and a non-matching close, a close with no Open_Vote, and "joined". |
| `kit/inputs/tilt-input.test.ts` | Property 3; early-timer example: "granted" Grant, no Real_Reading, the fake clock reads 999 ms when the Sensor_Wait timer fires → the Drag_Pad is shown and `mode` is `"fallback-listening"`; DOM view examples: `move` is reported only between `down` and `up`; `pointercancel` ends the drag. |
| `kit/inputs/shake-input.test.ts` | Property 5; early-timer example: "granted" Grant, no Motion_Reading, the fake clock reads 999 ms when the Sensor_Wait timer fires → the Shake_Button is shown and `mode` is `"fallback-listening"`. |
| `kit/inputs/tap-input.test.ts` | Property 11. |
| `kit/inputs/vote-input.test.ts` | Property 10; examples: labels set with `textContent` (a label `<b>&` shows as typed and creates no element), buttons in `ch` order, buttons never disabled. |
| `kit/outputs/audio.test.ts` | With a fake `AudioContextLike`: `unlock` calls `resume` synchronously and plays one silent buffer; `play` builds new nodes per call with the envelope of `SoundSpec`; `supported` is false for a null factory; a throwing factory makes `unlock` reject. |
| `kit/outputs/sound-status.test.ts` | Property 13; `onChange` fires only on a real change. |
| `kit/outputs/haptic.test.ts` | `vibrate(20)` and no switch click when `vibrate` exists; one switch click when not; a throwing `vibrate` is caught; the switch is appended to `body`, outside the given container. |
| `kit/outputs/flash.test.ts` | Property 12. |
| `kit/outputs/signal-output.test.ts` | Running: Flash + one Signal_Sound; not running: Flash, no sound, `"not running"`; throwing `play`: Flash, `"failed"`; the module has no haptic port. |
| `kit/outputs/tap-feedback.test.ts` | Settled resume with a running context sets "granted"; `TapFeedback` has no Drag_Pad entry point, so only `controllerTap` starts an Audio_Resume. |
| `clients/phone/start-tap.test.ts` | Four Grants; `audio.unlock` called first, then `DeviceOrientationEvent.requestPermission`, `DeviceMotionEvent.requestPermission` and the wake lock request, all before the first `await`; no `DeviceMotionEvent` → "not supported"; without `requestPermission` → "granted"; with fake timers: a hanging tilt or shake permission request → "denied" at 30000 ms and a late settle ignored; a permission request settling at 5000 ms → "granted"; one settling at 30000 ms (after the Permission_Timeout timer fired) → "denied"; a hanging wake lock or Audio_Unlock → "denied" at 3000 ms while a permission request is still open, and the other Grants are unchanged; no Web Audio → "not supported". |
| `clients/phone/demo-controller.test.ts` | A bad payload changes nothing; a broadcast `signal` returns `"ignored"`; a private `signal` returns `"signal"`; `dispose()` removes the `deviceorientation` and `devicemotion` listeners, and two controllers in a row leave at most one of each. |
| `clients/phone/upright-note.test.ts` | `isLandscape` examples; the note toggles on `resize`. |
| `clients/screen/debug-controls.test.ts` | Properties 14, 15; a rejected payload adds no entry; "Signal" only for connected Players. |
| `phantoms/phantom.test.ts` | With a fake link: `tilt` passes the mapped value to `setInput`; `tap` / `shake` / `vote` return the link's result; `vote(−1, 0)` throws and sends nothing; `signals` survives "joined"; raw `setInput` / `sendEvent` unchanged. |
| `tests/controller.test.ts` | Requirement 13.4: a fake screen and 2 Phantoms in one Room; for each of `tap()`, `shake()` and `vote(id, c)` the screen gets exactly one `event` from that Phantom's Player_Id, and `parseEvent` of its payload equals what the Phantom built. "Exactly one" is proved with a marker, as in the private-message test in `tests/relay.test.ts` (`screen.broadcast("marker")`, about line 86), but in the phone-to-screen direction: right after the call, the same Phantom sends a marker event with its raw `sendEvent("marker")` (Requirement 12.8). Both go over that Phantom's one socket, so the server relays them in order. The test waits with `screen.waitFor` until the marker event from that Player_Id arrives, then asserts that exactly one non-marker `event` from that Player_Id came before it. No sleeps or fixed delays; `waitFor`'s timeout is only a failure bound. Requirement 13.6: a private `signal` to one Phantom, then a broadcast; after both Phantoms got the broadcast, the signal counts are 1 and 0. Requirement 13.7: a broadcast `vote-open` gives each Phantom the same id and Choices in order. |
| `tests/imports.test.ts` | Requirements 13.1, 13.8–13.10 as described above; `test-pad.ts` no longer exists. |

### Manual real-phone checklist

Run on one iPhone and one Android phone over the cloudflared tunnel, with the Screen at `?debug=1`:

1. Start_Tap shows four Grants; iOS shows one motion prompt.
2. Tilt moves the values; a phone laid still on a table still keeps tilt after it is picked up (Android first-reading delay).
3. Desktop Chrome shows the Drag_Pad and the Shake_Button after 1 s.
4. A firm shake sends one Shake_Event; walking with the phone sends none. Tune `SHAKE_THRESHOLD` and `SHAKE_COOLDOWN_MS` here.
5. Heartbeat taps: one haptic tick and one thump per tap on both phones; fast taps are all counted on the Screen.
6. "Signal" from the Screen: the addressed phone flashes `#c8ffd8` for about 300 ms and beeps; the other phone does nothing; no vibration.
7. Lock and unlock the phone, then signal: Flash only and "Sound: denied"; one Heartbeat tap brings back "Sound: granted".
8. "Open test vote" shows the names; tapping marks one; "Close vote" clears them.
9. Rotate to landscape during a drag: the Upright_Note shows and tilt values keep flowing.

## Risks

- **`click` delay on the Heartbeat.** The Tap_Event leaves when the finger lifts, about 50–100 ms after it lands. The spacing between taps stays the same, but if the Keeper's game needs exact timing, the Spirit Board spec should allow for this lag. Switching to `pointerdown` would break the iOS haptic and the iOS audio resume.
- **Sensor_Wait timer and the clock.** Real timers and a coarse `performance.now()` can run the Sensor_Wait handler while the elapsed time still reads 999.x ms. The handler clamps the elapsed time to at least `SENSOR_WAIT_MS`, so this cannot leave a player without a fallback; the early-timer examples in `tilt-input.test.ts` and `shake-input.test.ts` guard it.
- **iOS silent switch.** With the switch on silent, iOS mutes the Signal_Sound and the Tap_Sound. The Medium still sees the Flash. This was left as is on purpose.
- **Two permission calls in one tap on iOS.** Both `DeviceOrientationEvent.requestPermission()` and `DeviceMotionEvent.requestPermission()` are called in the same handler. iOS asks once for "motion and orientation" access, but whether the second call still gets the tap's activation must be checked on a real iPhone (checklist item 1).
- **Shake values are a first guess.** 20 m/s² and 1000 ms come from typical accelerometer readings, not from measurement on these phones. Both are named constants in `kit/inputs/shake.ts` so tuning changes one line each.
- **The iOS switch haptic is undocumented behaviour.** It works today because WebKit plays a haptic when an `<input type="checkbox" switch>` toggles. A future iOS update could change that; the code then falls into the "else nothing" case without errors.
