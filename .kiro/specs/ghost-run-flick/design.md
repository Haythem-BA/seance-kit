# Design Document: ghost-run-flick

## Overview

This design adds the Flick_Input to the phone controller. A player makes a quick upward flick, and the phone counts one Jump. When the phone gives no usable motion data, or the player has denied motion access, the player jumps by tapping the page instead. The Jump_Counter goes to the Screen as part of a fixed-rate Input_Message, so the Screen still counts every Jump when a message is lost.

The design has two layers, as the game-picker design does:

- **A pure detector.** `kit/inputs/flick.ts` holds `detectFlick`. It takes the old state, the time and one reading, and returns the new state and whether a Flick happened. It has no DOM, timers or globals.
- **A thin wrapper.** `kit/inputs/flick-input.ts` subscribes to motion and page taps, chooses the Flick_Mode, keeps the Jump_Counter, and passes the Flick_Value to `setInput`. It follows the style of `shake-input.ts`: a `createFlickInput` core that receives all ports as arguments, and a `mountFlickInput` builder that creates the listeners from the DOM.

Main decisions:

- **Pure detector, separate wrapper.** This matches `shake.ts` and `shake-input.ts`. The detector is tested with plain arrays, and the wrapper is tested with fake ports.
- **Flick values go through `setInput`, not `events.ts`.** `kit/inputs/events.ts` holds the `InputEvent` union (`tap`, `shake`, `vote`), which the Send_Loop sends as one-off events. The Flick_Value is a continuous value that the Send_Loop repeats at 30 Hz, and Tilt also sends its value through `setInput`. So the Flick_Input follows Tilt, and `events.ts` is not changed.
- **No game-spec checker to update.** The repo has no `kit/game-spec/` folder and no checker, so this feature adds no spec entry.
- **No property-based tests.** Requirements 1.5 to 1.7, 3.4 and 5.5 each name a recorded sample array, and the requirements ask for example-based tests only. No new dependency is added.

## Architecture

```mermaid
flowchart LR
  M["devicemotion (Motion_Reading)"] --> W["flick-input.ts<br/>createFlickInput"]
  T["pointerdown on page (Page_Tap)"] --> W
  W -->|"one reading per call"| D["flick.ts<br/>detectFlick (pure)"]
  D -->|"flick: true or false"| W
  W -->|"[jump, modeCode]"| S["Phone_Link.setInput"]
  S --> L["Send_Loop, 30 Hz"]
  L --> SC["Screen"]
```

Files (all new):

| File | Role |
|---|---|
| `kit/inputs/flick-constants.ts` | The tunable numbers (listed below). Imports nothing. |
| `kit/inputs/flick.ts` | `FlickState`, `INITIAL_FLICK`, `detectFlick`, and the `Vec3` type. Pure. |
| `kit/inputs/flick-input.ts` | `createFlickInput`, `mountFlickInput`, and the ports. |
| `kit/inputs/flick.test.ts` | Example tests on the recorded sample arrays. |
| `kit/inputs/flick-input.test.ts` | Example tests with fake ports. |

Constants in `flick-constants.ts`:

```ts
export const FLICK_THRESHOLD = 6; // m/s²
export const FLICK_REARM_RATIO = 0.3; // re-arm below 0.3 × 6 = 1.8
export const FLICK_DOWN_SPIKE_RATIO = 0.8; // down spike at or below −0.8 × 6 = −4.8
export const FLICK_COOLDOWN_MS = 350;
export const FLICK_DOWN_GUARD_MS = 150;
export const FLICK_SENSOR_WAIT_MS = 1000;
export const FLICK_GRAVITY_TIME_CONSTANT_S = 0.4;
```

The ratios keep the thresholds in one place. The derived values (1.8 and −4.8) come from the ratios in the detector, not from separate constants.

## Components and Interfaces

### flick.ts: the detector

```ts
export type Vec3 = { x: number; y: number; z: number };

export type FlickState = {
  gravity: Vec3 | null; // the Gravity_Estimate; null before the first reading
  lastT: Ms | null;
  armed: boolean;
  lastDownAt: Ms | null;
  lastFlickAt: Ms | null;
};

export const INITIAL_FLICK: FlickState = {
  gravity: null, lastT: null, armed: true, lastDownAt: null, lastFlickAt: null,
};

export function detectFlick(state: FlickState, t: Ms, reading: Vec3): { state: FlickState; flick: boolean };
```

`detectFlick` runs these steps for one reading `a` at time `t`:

1. **First reading.** If `gravity` is null, set `gravity = a`, `lastT = t`, and return with no flick. The spike is 0.
2. **Time step.** `dt = max(0, (t − lastT) / 1000)` in seconds, and `alpha = dt / (0.4 + dt)`.
3. **Spike.** Compute `spike = dot(a − g, g) / |g|`, using the gravity `g` from before this reading. If `|g| = 0`, the spike is 0.
4. **Gravity update.** `gravity = g + alpha × (a − g)`, and `lastT = t`.
5. **Down spike.** If `spike ≤ −4.8`, set `lastDownAt = t`.
6. **Re-arm.** If `spike < 1.8`, set `armed = true`.
7. **Candidate.** If `spike ≥ 6` and `armed` is true, set `armed = false`. Then:
   - If `lastDownAt` is set and `t − lastDownAt ≤ 150`, cancel the candidate. Return `flick: false`. The cooldown does not start, and the Jump_Counter does not change. The detector stays not armed until step 6 applies again.
   - Otherwise, if `lastFlickAt` is set and `t − lastFlickAt < 350`, return `flick: false`. The cooldown start stays at `lastFlickAt`.
   - Otherwise return `flick: true` and set `lastFlickAt = t`.

Steps 5 and 6 run before step 7, so a reading that is both a re-arm and a candidate can never happen. The spike sign rule (step 3) is what makes the detector work with either sensor sign convention. Negating `a` and `g` flips both factors of the dot product, so the spike does not change.

The detector does not know about modes, taps or the Jump_Counter. The wrapper counts Flicks.

### flick-input.ts: the wrapper

Ports:

```ts
export type FlickInputDeps = {
  grant: Grant;                                  // from the Start_Tap
  now: () => Ms;
  setTimer: Timer;                               // added: needed for the 1000 ms wait (Requirement 4.3)
  motion: SensorSource<MotionLike>;              // only subscribed when grant is "granted"
  pageTap: (fn: () => void) => Cancel;           // pointerdown on the page
  setInput: (v: readonly number[]) => void;      // Phone_Link.setInput
};
export type FlickInput = { readonly mode: FlickMode; stop(): void };
export type FlickMode = "flick" | "tap";
```

`setTimer` is not in the list the user gave. Requirement 4.3 needs a timer that fires at 1000 ms, because a stream of readings can stop without any event. `Timer` comes from `kit/outputs/flash.ts`, the same type the Shake_Input and Tilt_Input use.

`SensorSource` and `MotionLike` come from `tilt-input.ts` and `shake.ts`. The wrapper does not add a new sensor type.

Behaviour of `createFlickInput`:

- **Start.** `jump = 0`. The wrapper calls `setInput([0, modeCode])` right away, where `modeCode` is 0 for "flick" and 1 for "tap".
- **Granted.** The mode starts as "flick". The wrapper subscribes to `motion` and sets a timer for 1000 ms. When the timer fires with no valid reading seen since start, the mode becomes "tap" and `setInput` is called. The wrapper decides at the timer's firing, not with `inputMode`, so no clock reading can cause a late switch.
- **Denied or not supported.** The mode starts as "tap". The wrapper subscribes to no motion source, and taps count from the start.
- **Valid reading.** The wrapper reads the `accelerationIncludingGravity` values. A reading with a non-finite value is ignored. In tap mode, a valid reading switches the mode to "flick" for good. The switch happens before the detector runs, so a Flick on that reading counts. Every valid reading goes to `detectFlick`. In tap mode, a Flick from the detector is not counted, because the mode is "tap" and the Jump comes from a tap.
- **Page tap.** In tap mode, every `pageTap` callback adds 1 to `jump` and calls `setInput`. Two taps at the same `t` count twice. In flick mode, page taps count nothing.
- **Flick.** In flick mode, a `flick: true` result adds 1 to `jump` and calls `setInput`.
- **Stop.** `stop()` cancels the motion listener, the page tap listener and the timer. Later calls to the callbacks do nothing, as in `shake-input.ts`.

Flick_Value changes are sent through `setInput` only when `jump` or the mode changes. The Send_Loop keeps sending the latest value at 30 Hz, so a repeated `setInput` with the same value is not needed.

Taps made before the mode switch count nothing. In granted mode, a player who taps during the first second loses those taps. This follows Requirement 4.4 and 4.5, and the design does not change it.

`mountFlickInput(doc, win, opts)` does three things:

- It sets `grant` to "not supported" when `DeviceMotionEvent` is missing from `win`, so no listener is attached (Requirement 4.2).
- It creates the `devicemotion` listener on `win` and returns its cancel function as `motion`.
- It creates the `pointerdown` listener on `doc` and returns its cancel function as `pageTap`.

It creates no element and shows no button, because the tap fallback uses the whole page.

## Data Models

- **`Vec3`**: `{ x, y, z }` numbers. The wrapper builds one from each valid `accelerationIncludingGravity`.
- **`FlickState`**: the detector state listed above. `armed` starts true (Requirement 1.4 and the Armed definition).
- **`FlickMode`**: `"flick" | "tap"`. Union type, as `tech.md` asks.
- **Flick_Value**: a `number[]` of length 2, `[jump, modeCode]`. `jump` is the Jump_Counter and only grows. `modeCode` is 0 or 1. The Input_Message `seq` is set by the Send_Loop and is not in this array.

No value is persisted. The state lives only as long as the Flick_Input.

## Correctness Properties

### Property 1: Flipping gravity changes nothing

**Validates: Requirements 1.7**

If the x, y and z values of every reading are negated, the Flick_Detector reports the same Flicks at the same times.
### Property 2: Noise gives no Flick

**Validates: Requirements 1.6**

If no Spike reaches FLICK_THRESHOLD, the Flick_Detector reports no Flick.
### Property 3: Flicks are at least 350 ms apart

**Validates: Requirements 2.1, 2.2, 5.5**

After a Flick, no other Flick is reported before FLICK_COOLDOWN_MS has passed. This holds for a shake with large spikes in both directions.
### Property 4: Put-down is not a Flick

**Validates: Requirements 3.1, 3.2, 3.4**

A flick candidate that starts within FLICK_DOWN_GUARD_MS after a Down_Spike is cancelled. A put-down gives no Flick.
### Property 5: A cancelled candidate leaves no trace

**Validates: Requirements 3.3**

A cancelled candidate starts no Flick_Cooldown and does not change the Jump_Counter.
### Property 6: The Jump_Counter only grows, one step at a time

**Validates: Requirements 5.1**

The Jump_Counter starts at 0 and grows by exactly 1 for each Jump. It never goes down.
### Property 7: The total is sent, not the change

**Validates: Requirements 5.2, 5.4**

The Flick_Value is `[jump, modeCode]` with the total Jump_Counter. A lost Input_Message is covered by the next one.
### Property 8: Every tap counts in tap mode

**Validates: Requirements 4.4, 4.5, 4.6**

In tap mode, each Page_Tap counts one Jump, even taps 0 ms apart. After a valid Motion_Reading the mode is "flick" and does not go back. After stop, nothing is counted or sent.

## Error Handling

- **Motion reading with a missing or non-finite value.** The wrapper ignores it. It is not a Motion_Reading, so it does not start the 1000 ms switch and does not reach the detector.
- **Denied or missing motion.** The mode is "tap" from the start. No listener is attached, so no error is raised.
- **`setInput` throws.** The wrapper catches the error and keeps its own count, so the Jump_Counter is still correct for the next call. The same pattern is used in `shake-input.ts`.
- **Repeated or out-of-order times.** A `dt` below 0 is treated as 0. Then `alpha` is 0, and the gravity does not move.
- **Zero gravity.** If `|g| = 0`, the spike is 0. This avoids a division by zero.
- **Calls after `stop()`.** Every callback checks a `stopped` flag first.
- **Timer fires after a valid reading.** The wrapper checks whether a valid reading was seen before the timer runs its callback, and does nothing when one was.

## Testing Strategy

Property-based testing does not apply. The requirements name recorded sample arrays and fixed cases, so the tests are example-based, with Vitest like the other tests in `kit/`. No new dependency is added.

### flick.test.ts: recorded sample arrays

Each array is a single axis: `x = y = 0`, `z` is the `accelerationIncludingGravity.z` value. Samples are 60 Hz, so sample `k` is at `t = 16.7 × k` ms. The first gravity is 9.8. Each test feeds the array in order and collects the times of the readings where `flick` is true.

| Test | Samples | Expected |
|---|---|---|
| Flick (Requirement 1.5) | `k = 0..19`: `z = 9.8`, except `z = 17.8` at `k = 10` | One Flick at 167 ms |
| Sign-flipped flick (Requirement 1.7) | Every `x`, `y`, `z` of the flick array negated | One Flick at 167 ms |
| Shake (Requirement 5.5) | `k = 0..9`: `z = 9.8`. `k = 10..29`: `z = 34.8` at even `k`, `z = −15.2` at odd `k` | One Flick at 167 ms, and no other Flick |
| Put-down (Requirement 3.4) | `k = 0..9`: `z = 9.8`. `k = 10`: `z = −2.2`. `k = 11`: `z = 9.8`. `k = 12`: `z = 17.8`. `k = 13`: `z = 9.8` | No Flick |
| Noise (Requirement 1.6) | `k = 0..9`: `z = 9.8 + n_k`, with `n = [0.5, −0.8, 1.2, −1.5, 0.9, −0.4, 1.4, −1.1, 0.7, −1.3]` | No Flick |

I ran the algorithm by hand on each array. The results match the expected column above.

- **Flick.** The gravity moves from 9.8 to about 10.12 after `k = 10`. The spike at `k = 10` is 8, which is at least 6 while armed. The readings at `k = 11..19` have spikes near −0.3, so none is a down spike or a candidate.
- **Sign-flipped flick.** Negating every value gives a spike of 8 at `k = 10`, and the gravity is about −10.12. The result is the same.
- **Shake.** The first candidate at `k = 10` (spike 25) gives the Flick at 167 ms. The down spike at `k = 11` is at 183.7 ms. Each later candidate (even `k`) comes 16.7 ms after a down spike, so the guard cancels every one of them. The detector reports one Flick.
- **Put-down.** The down spike at `k = 10` is −12 at 167 ms. The candidate at `k = 12` is at 200.4 ms, 33.4 ms after the down spike, so the guard cancels it.
- **Noise.** The largest positive spike is about 1.4 and the largest negative spike is about −1.5. Neither reaches 6 or −4.8, so no candidate and no down spike occurs.

The implementer can check the gravity values with these numbers: `g ≈ 9.8` before `k = 10`, `g ≈ 10.12` after the update at `k = 10`, `g ≈ 10.80` after `k = 10` in the shake array, and `g ≈ 9.76` after `k = 11` in the shake array.

### flick-input.test.ts: fake ports

The tests use fake `grant`, `now`, `setTimer`, `motion`, `pageTap` and `setInput`. No DOM is needed.

- **Denied or not supported.** The mode is "tap" from the start. `setInput` is called with `[0, 1]`. Taps count, and each call gives `[n, 1]`.
- **Granted, no reading.** The mode is "flick" at 999 ms and "tap" at 1000 ms.
- **Valid reading in tap mode.** The mode becomes "flick". Later taps count nothing, and the value stays at the value before the switch.
- **Two taps at one time.** Two taps with the same `t` in tap mode count 2.
- **Stop.** After `stop()`, later taps and readings count nothing, and no listener remains on the fake ports.
- **Counter.** The counter starts at 0 and only grows. A test checks the values passed to `setInput` in order and confirms that no value is smaller than the one before.

### Regression

`kit/inputs/shake.test.ts`, the tilt tests and the tap tests must pass without any change. This design does not edit `shake.ts`, `shake-input.ts`, `tilt-input.ts`, `tilt.ts`, `events.ts` or `input-mode.ts`.
