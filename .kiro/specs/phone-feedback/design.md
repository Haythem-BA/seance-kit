# Design Document: phone-feedback

## Overview

This design adds sound and buzz feedback to the Game_Phone of Ghost Run and Spirit Board. It has three parts:

- `kit/outputs/feedback.ts` gives `buzz` and `sound`. Each game calls them at its moments.
- `kit/outputs/mute.ts` holds the Muted state in `localStorage`. A Mute_Toggle in the shell silences every sound and buzz of the phone, including the existing ones.
- Ghost Run gets one new private message, `clean`, from its Round_Host.

Sound is the main cue. A buzz is an extra, and no state or message depends on it.

## What the code does today

- Ghost Run `snag` (`games/ghost-run/phone.ts`): calls `signal()`, which plays `SIGNAL_SOUND` and flashes. It never vibrates. Requirement 3.1 swaps the sound to the thud and adds the buzz.
- Ghost Run `round-end` (`phone.ts`, `showEndView`): shows the End view and plays nothing.
- Ghost Run clean wave: `games/ghost-run/host/round-host.ts`, in `tick()`. Each newly resolved wave loops over the ghosts. A ghost with `credits[i][k] !== true` gets `snag`. The `else` branch is empty. A ghost with a credit on that wave has a wave with no snag, so the host sends `clean` there. Phantom ghosts are not in `ghostIds`, so they get nothing.
- Spirit Board `phase` with `ph: "won"` (`games/spirit-board/phone/phone-view.ts`): returns a step with no sound and no buzz. The win sound is new.
- Spirit Board `phase` with `ph: "lost"`: sets `scareBuzz` on the step. `phone.ts` `runScareBuzz` calls `navigator.vibrate` directly, not through a gate.
- Spirit Board sounds: `CHIME` (Medium `signal`, via `parts.signal`), `WHISPER` (new Fake_Clue), `STING` (`wrong`), `THUMP` (Keeper tap, via `feedback.controllerTap`), and the `RUMBLE` loop (Guide view, `audio.loop`). All of them sit in `games/spirit-board/phone/phone-sounds.ts` and `phone.ts`.
- The shell (`clients/phone/shell.ts`) owns the one `AudioOut`, the Flash layer and the `signal` function. Every game receives these through `PhoneShellParts`.

## Files

New:

| File | Purpose |
|---|---|
| `kit/outputs/feedback.ts` | `createFeedback(deps)` returns `{ buzz, sound }`. Imports `sounds` and `audio` types only. |
| `kit/outputs/feedback-sounds.ts` | The four Sound_Name specs and the Buzz_Pattern constants. |
| `kit/outputs/mute.ts` | `createMute(storage)`: `isMuted`, `toggle`, `onChange`. Also `createGatedAudio(audio, mute)`. |
| `clients/phone/mute-toggle.ts` | DOM button: label, `aria-pressed`, fixed placement. |
| `kit/outputs/feedback.test.ts`, `kit/outputs/mute.test.ts` | Unit tests for the kit files. |
| `clients/phone/mute-toggle.test.ts` | Label, pressed state and click for the toggle. |
| `games/ghost-run/phone-feedback.test.ts` | Snag, clean, round-end moments. |
| `games/ghost-run/host/round-host-clean.test.ts` | One `clean` per ghost per clean wave. |
| `games/spirit-board/phone-feedback.test.ts` | Win, lost and no-buzz moments. |

Changed:

| File | Change |
|---|---|
| `clients/phone/shell.ts` | Creates `Feedback` and `Mute`, wraps `audio` with `createGatedAudio`, mounts the toggle, adds `feedback` and `mute` to `PhoneShellParts`. |
| `clients/phone/away-overlay.ts`, `clients/phone/upright-note.ts` | Untouched. Only the toggle's z-index is set relative to the Flash layer. |
| `games/ghost-run/phone.ts` | `snag`: `feedback.buzz([100])` + `signal(THUD)`. `round-end` ESCAPED/LOST: `buzz` + `sound`. The flick sound uses the gated audio. |
| `games/ghost-run/host/round-host.ts` | `else` branch in the wave loop sends `{ k: "clean" }`. |
| `games/spirit-board/phone/phone-view.ts` | `PhoneStep` gets `win: boolean`, set for `ph: "won"`. |
| `games/spirit-board/phone.ts` | `win` plays `chime` + happy buzz. `runScareBuzz` calls `feedback.buzz(SCARE_BUZZ_PATTERN)`. The existing sounds keep their calls, now through the gated audio. |
| `clients/phone/spirit-board.ts`, `clients/phone/ghost-run.ts` (page entries) | No change, unless the parts type needs it. |

Not touched: `games/spirit-board/rules/`, `games/spirit-board/host/`, `kit/sync/messages.ts`, `kit/outputs/audio.ts`, `kit/outputs/sounds.ts`.

## Sounds and patterns

Every sound is `attackMs + releaseMs` long, which is the time `play` schedules its stop. All are under 1000 ms (Requirement 1.6).

| Sound_Name | Wave | Pitch | Peak | Attack ms | Release ms | Total ms |
|---|---|---|---|---|---|---|
| `thud` | sine | 160 Hz glides to 90 Hz | 0.6 | 3 | 220 | 223 |
| `tick` | triangle | 1800 Hz | 0.25 | 2 | 40 | 42 |
| `chime` | sine | 880 Hz | 0.4 | 5 | 900 | 905 |
| `moan` | sawtooth, band-pass 500 Hz | 240 Hz glides to 150 Hz | 0.35 | 200 | 700 | 900 |

`feedback.sound(name)` looks up the spec and calls `audio.play(spec)`. The kit owns these four specs, so Spirit Board's `CHIME` stays in its own file.

| Buzz_Pattern | Used for | Total ms |
|---|---|---|
| `[100]` | Ghost Run snag | 100 |
| `[60, 60, 60, 60, 200]` | ESCAPED, Spirit Board win | 440 |
| `[600]` | Ghost Run LOST | 600 |
| `[200, 100, 400]` | Spirit Board lost (existing Scare_Buzz) | 700 |

`buzz` checks the total length. Above 1000 ms it returns with no vibration. It calls `navigator.vibrate` inside try/catch, and `vibrate` is `null` on iPhone.

## Feedback and mute modules

```ts
// kit/outputs/feedback.ts
export type Feedback = { buzz(p: readonly number[]): void; sound(name: SoundName): void };
export function createFeedback(deps: {
  vibrate: ((p: number[]) => unknown) | null;
  audio: Pick<AudioOut, "isRunning" | "play">;
  muted: () => boolean;
}): Feedback;

// kit/outputs/mute.ts
export type Mute = { isMuted(): boolean; toggle(): boolean; onChange(fn: (muted: boolean) => void): () => void };
export const MUTE_KEY = "seance-sound-muted";   // not "seance-tok-", which is the token prefix
export function createMute(storage: Pick<Storage, "getItem" | "setItem"> | null): Mute;
```

- `createMute` reads the key once. Any throw from `getItem` or `setItem` falls back to a variable in memory for the page load (Requirement 2.6). A missing `localStorage` is `null`.
- `createGatedAudio(audio, mute)` returns an `AudioOut`-like object. `play` is a no-op while muted. `isRunning` is passed through, so the Sound_Status logic in the kit does not change. `loop` keeps a Set of live loops. On each toggle it calls `setLevel(level * (muted ? 0 : 1), SOUND_RAMP_MS)` on each one, so a Rumble that is running mutes and unmutes at once.
- The vibration is gated by `muted` inside `createFeedback`. The Scare_Buzz goes through the same `buzz`.
- Tap_Haptic (`createTapHaptic`) is not gated, because Requirement 2.3 covers only Requirements 1, 3 and 4.

## Mute toggle placement

- `clients/phone/mute-toggle.ts` makes one `<button type="button">`. Its text is "Sound on" or "Sound off" and `aria-pressed` is `"true"` when muted.
- The shell appends it to `document.body`, next to the away overlay. The style is `position: fixed; right: max(8px, env(safe-area-inset-right)); bottom: max(8px, env(safe-area-inset-bottom)); min-height: 44px; min-width: 44px; padding: 0 12px; font-size: 16px; white-space: nowrap; z-index: 20`.
- `#app` gets `padding-bottom: 64px`, so no view sits under the button. The button is about 110 CSS px wide with "Sound off" in 16 px, so it fits at 320 px with the left side free.
- The Flash layer has a lower z-index, so the button stays tappable during a flash.

## Correctness Properties

### Property 1: A long buzz is never played

**Validates: Requirements 1.2, 1.3**

A Buzz_Pattern of 1000 ms or less calls the Vibration_API once. A longer pattern makes no vibration and shows no error.
### Property 2: Missing hardware never causes an error

**Validates: Requirements 1.4, 1.7, 5.3**

If the Vibration_API is missing or throws, or the audio context is missing or not running, the feedback calls do nothing. No error shows and every view and input keeps working.
### Property 3: Nothing repeats and everything ends

**Validates: Requirements 1.6, 5.1**

Every `buzz` and `sound` call ends on its own within 1000 ms. Nothing repeats by itself.
### Property 4: Mute silences sound and buzz but not flashes

**Validates: Requirements 2.3, 2.4**

While Muted, the Game_Phone plays no sound and makes no vibration, including the Scare_Buzz. Every visual flash that the game requires stays.
### Property 5: The Muted state survives a reload

**Validates: Requirements 2.5, 2.6**

The Muted state is stored in `localStorage` and read at page load. The default is not Muted. If `localStorage` fails, the state stays in memory and no error shows.
### Property 6: Snag and clean moments differ

**Validates: Requirements 3.1, 3.2**

A `snag` message runs `buzz` with `[100]` and plays "thud". A Clean_Message plays "tick" and makes no vibration.
### Property 7: Each round outcome has its own feedback

**Validates: Requirements 3.3, 3.4, 3.5**

"ESCAPED" gives the happy buzz and "chime". "LOST" gives the low buzz and "moan". Any other outcome gives no sound and no vibration.
### Property 8: The game does not depend on the buzz

**Validates: Requirements 5.4**

The game state and the game messages are the same whether or not a buzz was run. A phone without vibration plays the same game.

## Requirement coverage

All tests are plain example tests. No property-based tests.

| Requirement | Test |
|---|---|
| 1.1, 1.2 | `feedback.test.ts`: `buzz([60,60,60,60,200])` calls vibrate once with that array. |
| 1.3 | `feedback.test.ts`: `buzz` with 1001 ms total makes no call. |
| 1.4 | `feedback.test.ts`: vibrate missing or throwing gives no error. |
| 1.6, 1.7 | `feedback.test.ts`: `sound("moan")` calls `play` once with the moan spec, total under 1000 ms. Audio not running means no `play` call. |
| 1.5 | `feedback.test.ts`: `buzz` and `sound` never call the switch function (none is passed in). |
| 2.1, 2.2 | `mute-toggle.test.ts`: label and `aria-pressed` for both states. |
| 2.3 | `feedback.test.ts` and `mute.test.ts`: while muted, `buzz`, `sound` and gated `play` do nothing. |
| 2.4 | `phone-feedback.test.ts` (Ghost Run): snag still calls `flash.show` while muted. |
| 2.5, 2.6 | `mute.test.ts`: stored value read on create, default false, throwing storage stays in memory. |
| 2.7 | Playwright check at 320 and 390 CSS px in portrait (MCP `browser_take_screenshot`). Not a Vitest test. |
| 3.1 | `games/ghost-run/phone-feedback.test.ts`: snag calls `buzz([100])` and `sound("thud")`. |
| 3.2 | Same file: clean calls `sound("tick")` and `buzz` is not called. |
| 3.3, 3.4, 3.5 | Same file: ESCAPED and LOST buzz and sound; other outcome calls neither. |
| 3.6 | `round-host-clean.test.ts`: one `clean` per clean ghost per wave; none to Phantoms. |
| 4.1 | `games/spirit-board/phone-feedback.test.ts`: `nextPhoneView` for `won` sets `win`, and the phone calls `chime` + happy buzz. |
| 4.2 | Same file: `lost` on a Role_View or watch view calls `buzz(SCARE_BUZZ_PATTERN)` once and no sound. |
| 4.3 | Same file: `wrong`, `beat`, `signal`, `intensity` give no buzz. |
| 5.1 | `feedback-sounds` check in `feedback.test.ts`: all totals under 1000 ms. |
| 5.2 | Existing flash tests stay as they are; no new flash added. |
| 5.3 | `feedback.test.ts`: no vibrate and no audio gives no-ops, no throw. |
| 5.4 | `round-host-clean.test.ts`: the round state after a clean wave is the same with and without a `clean` listener. |
| 5.5 | `kit/sync/messages.test.ts` (existing or new): `MESSAGES` still has 21 keys and no `clean` key. The rules/host untouched check is a `git diff --stat` at review, not a Vitest test. |

## Decisions

- **Requirement 1.1 read as factory members.** `createFeedback(deps)` returns `buzz` and `sound`. A module-level singleton would make tests depend on globals. The shell creates the one instance per page.
- **Mute gating by wrapper.** The existing game sounds keep their code and get a gated `AudioOut`. This changes no game sound call, and only the audio object differs.
- **Clean wave is per wave.** A ghost with a clean wave gets one `clean` for each such wave. Requirement 3.6 reads that way ("a wave ends with no snag").
- **No protocol type.** `clean` is a value of `k` in a private message. `MESSAGES` is unchanged.
- **Ghost Run flick sound is muted too.** Requirement 2.3 says "including the existing game sounds", so the flick `TAP_SOUND` goes through the gated audio.
- **Win on every phone.** `won` buzzes and chimes on watcher phones as well, because Phase_Message reaches every phone.
- **Snag keeps the flash.** `signal(THUD)` plays the thud and flashes. The old `SIGNAL_SOUND` is no longer used for snag.
- **Scare_Buzz routed through the gate.** `runScareBuzz` now uses `feedback.buzz`. That is the only change to its behaviour, and it matches Requirement 2.3.
- **Buzz numbers are starting values.** They are tuned on a real phone later.
- **Layout check is manual.** jsdom has no layout, so Requirement 2.7 is a Playwright screenshot check.
- **Assumption to verify in tasks.** Ghost Run's `phone.ts` switch ignores unknown `k` values. If a Ghost Run wire parser exists, it must accept `clean`.
