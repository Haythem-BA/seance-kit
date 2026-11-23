# Design Document: point-input

## Overview

Two new kit files, in the same shape as the Tilt_Input:

- `kit/inputs/point.ts`: pure maths. Constants, the soft Dead_Zone, the Gain, the Rate_Filter step, the time step, one move step, the Drag_Move.
- `kit/inputs/point-input.ts`: `createPointInput(deps)` (no DOM, Node-testable) and `mountPointInput(win, opts)` (adds the `devicemotion` listener).

The game gets the Motion_Grant from `parts.grants.shake`, calls `mountPointInput`, and reads the Point_Value through `onPoint`. The game then calls `link.setInput([...])` itself.

## iPhone facts (measured in the spike, do not change)

These come from the spike `spike-paint/phone.html` on a local branch. They are copied here so the code does not have to guess.

| Fact | Value |
|---|---|
| Event | `window` `devicemotion`, field `e.rotationRate` (`alpha`, `beta`, `gamma`, degrees per second). Only `beta` and `gamma` are used. |
| Time step | `dt = (now - prev) / 1000` seconds, from the Point_Input's own clock (`performance.now()` in the page). Cap at 0.1 s. First reading: `1 / 60`. Never read `e.interval`: iOS gives seconds, Chrome gives milliseconds. |
| x move | `x = x - g * dt * k / 40` (`g` = filtered `gamma` after the Dead_Zone, `k` = factor × Gain) |
| y move | `y = y + b * dt * k / 20` (`b` = filtered `beta` after the Dead_Zone) |
| Pose | Phone upright in portrait, back of the phone toward the screen. |
| Dead_Zone | Soft: `Math.abs(rate) <= 2` counts as 0 (deg/s), a bigger rate becomes `sign(rate) * (Math.abs(rate) - 2)`. A non-finite rate also counts as 0 inside `deadZone`, but a reading with a non-finite `beta` or `gamma` is skipped before that (Requirement 1.4). |
| Full_Turn | 40 degrees = full width, 20 degrees = full height, at Normal speed. Up and down felt slow at 40, so the height uses 20. |
| Permission | iOS needs `DeviceMotionEvent.requestPermission()` inside the start tap. `clients/phone/start-tap.ts` (`requestShake`) already does it, and the result is `grants.shake`. The Point_Input never calls it. |
| Clamp | Each number is clamped to 0..1 after each move. |

## `kit/inputs/point.ts`

```ts
export type PointValue = readonly [number, number];
export type SpeedSetting = "slow" | "normal" | "fast";

export const POINT_DEAD_ZONE = 2;        // deg/s, soft
export const POINT_GAIN_SLOW = 0.5;      // Gain at or below POINT_RATE_SLOW
export const POINT_GAIN_FAST = 1.6;      // Gain at or above POINT_RATE_FAST
export const POINT_RATE_SLOW = 10;       // deg/s
export const POINT_RATE_FAST = 120;      // deg/s
export const POINT_FILTER_MIN_CUTOFF = 1.0; // Hz
export const POINT_FILTER_BETA = 0.01;
export const POINT_FILTER_D_CUTOFF = 1.0;   // Hz
export const POINT_FULL_TURN_X = 40;     // degrees for the full width
export const POINT_FULL_TURN_Y = 20;     // degrees for the full height
export const POINT_DT_MAX_S = 0.1;
export const POINT_DT_FIRST_S = 1 / 60;
export const CENTER_VALUE: PointValue = [0.5, 0.5];
export const SPEED_FACTORS: Readonly<Record<SpeedSetting, number>> = { slow: 0.5, normal: 1, fast: 2 };

export function isSpeedSetting(s: unknown): s is SpeedSetting;
export type RateFilterState = { readonly x: number; readonly dx: number } | null; // null = no reading yet

export function deadZone(rate: number): number;            // |rate| <= 2 or non-finite -> 0, else sign * (|rate| - 2)
export function pointGain(size: number): number;           // 0.5 .. 1.6, straight line from 10 to 120 deg/s; non-finite -> 0.5
export function rateFilterStep(s: RateFilterState, rate: number, dt: number): { state: RateFilterState; rate: number };
export function clamp01(v: number): number;                // non-finite -> 0.5
export function motionDt(prevMs: number | null, nowMs: number): number; // seconds; null -> 1/60; cap 0.1; negative -> 0
export function pointStep(p: PointValue, gamma: number, beta: number, dt: number, factor: number): PointValue;
export function dragStep(p: PointValue, dx: number, dy: number, width: number, height: number, factor: number): PointValue;
```

- `pointStep` gets the filtered rates. It applies `deadZone` to both, then `k = factor * pointGain(Math.hypot(g, b))`, then the two formulas above, then `clamp01`. It returns `p` itself when both moves are 0, so the caller can skip the `onPoint` call.
- `rateFilterStep` is the 1€ filter, pure (the state goes in and comes out):
  - `alpha(cutoff, dt) = 1 / (1 + 1 / (2 * Math.PI * cutoff * dt))`.
  - State `null`: return `{ state: { x: rate, dx: 0 }, rate }`.
  - `dt` not above 0: return `{ state: s, rate: s.x }`.
  - Else: `dxRaw = (rate - s.x) / dt`; `dx = s.dx + alpha(POINT_FILTER_D_CUTOFF, dt) * (dxRaw - s.dx)`; `cutoff = POINT_FILTER_MIN_CUTOFF + POINT_FILTER_BETA * Math.abs(dx)`; `x = s.x + alpha(cutoff, dt) * (rate - s.x)`; return `{ state: { x, dx }, rate: x }`.
- `dragStep` returns `p` itself when `width` or `height` is not above 0 or not finite. Otherwise `x + dx / width * factor`, `y + dy / height * factor`, clamped. A finger move to the right moves the dot to the right.
- `+ 0` after the clamp turns `-0` into `0`, as in `tilt.ts`.

## `kit/inputs/point-input.ts`

```ts
import type { Grant, InputMode } from "./input-mode.ts";   // reuse; SENSOR_WAIT_MS and inputMode too
import type { SensorSource } from "./tilt-input.ts";        // type-only reuse

export type RotationLike = { rotationRate: { beta: number | null; gamma: number | null } | null };

export type PointInputDeps = {
  grant: Grant;                       // the Motion_Grant: parts.grants.shake
  now: () => Ms;                      // page: () => win.performance.now()
  setTimer: Timer;                    // kit Timer shape, used once for SENSOR_WAIT_MS
  motion: SensorSource<RotationLike>; // only subscribed when grant is "granted"
  onPoint: (p: PointValue) => void;
  onMode?: (m: InputMode) => void;
};

export type PointInput = {
  readonly mode: InputMode;
  readonly value: PointValue;
  readonly speed: SpeedSetting;
  setSpeed(s: SpeedSetting): void;    // ignores a bad value
  center(): void;                     // Center_Value, then onPoint
  drag(dx: number, dy: number, width: number, height: number): void; // Drag_Move, then onPoint if it moved
  stop(): void;
};

export function createPointInput(deps: PointInputDeps): PointInput;
export function mountPointInput(win: Window, opts: Omit<PointInputDeps, "motion">): PointInput;
```

Behaviour:

- Start: value = `CENTER_VALUE`, speed = `"normal"`, `prevMs = null`, two Rate_Filter states `fGamma = null` and `fBeta = null`.
- Grant `"granted"`: subscribe `motion`, mode `"sensor"`, start one `SENSOR_WAIT_MS` timer. On the timer, if no Rotation_Reading came, mode `"fallback-listening"` and `onMode`. Clamp the elapsed time with `Math.max(now() - startedAt, SENSOR_WAIT_MS)` as `tilt-input.ts` does, because a timer can fire while the clock still reads 999.x ms.
- Grant not `"granted"`: mode `"fallback-only"`, no subscription, no timer. Call `onMode("fallback-only")` once, at the end of `createPointInput`.
- On a Rotation_Reading: `dt = motionDt(prevMs, now())`, `prevMs = now()`. If the mode was `"fallback-listening"`, set `"sensor"` and call `onMode`. Then `rateFilterStep` on `gamma` and on `beta` with that `dt` (store both new states), then `pointStep` with the two filtered rates, and `onPoint` only when the value changed.
- A skipped event (no `rotationRate`, or `beta` or `gamma` not finite) does not update `prevMs` or the filter states. `center`, `setSpeed` and `drag` do not touch the filter states.
- `drag` works in every mode. It is how the game's pad moves the dot when the mode is a fallback mode. The game decides when to call it.
- `stop`: cancel the subscription and the timer, set a `stopped` flag. Every method after `stop` does nothing.
- `mountPointInput` passes `motion = (fn) => { win.addEventListener("devicemotion", l); return () => win.removeEventListener("devicemotion", l); }`, where `l` casts the event to `RotationLike`.

## Files

| File | Change |
|---|---|
| `kit/inputs/point.ts` | New, pure. |
| `kit/inputs/point.test.ts` | New. Example tests of the maths. |
| `kit/inputs/point-input.ts` | New. |
| `kit/inputs/point-input.test.ts` | New. Fake motion source, fake clock and fake timer. |

Not touched: `kit/inputs/tilt*.ts`, `kit/inputs/input-mode.ts`, `clients/phone/start-tap.ts`, `kit/sync/messages.ts`, every game.

## Correctness Properties

### Property 1: Dot stays on the screen

**Validates: Requirements 1.3, 4.5**

After any list of Rotation_Readings, Drag_Moves and Center calls, both numbers of the Point_Value are from 0 to 1.

### Property 2: A still phone does not move the dot

**Validates: Requirements 1.2**

A `pointStep` whose two rates both have a size of 2 or less leaves the Point_Value unchanged.

### Property 3: Move follows the formula

**Validates: Requirements 1.1, 2.2, 6.3, 6.4**

Before the clamp, `pointStep` changes x by `-g * dt * k / 40` and y by `b * dt * k / 20`, with `g`, `b` after the soft Dead_Zone and `k = factor * pointGain(hypot(g, b))`.

### Property 4: Time step is bounded

**Validates: Requirements 1.5**

The time step used for any Rotation_Reading is from 0 to 0.1 seconds, and it is 1/60 second for the first one.

### Property 5: Bad readings change nothing

**Validates: Requirements 1.4**

An event with no `rotationRate`, or with a `beta` or `gamma` that is not finite, leaves the Point_Value and the time of the previous reading unchanged.

### Property 6: Center gives the middle

**Validates: Requirements 3.1, 3.2**

The Point_Value is `[0.5, 0.5]` at the start and right after every `center()` call.

### Property 7: Speed changes the move, not the place

**Validates: Requirements 2.2, 2.3, 2.4**

Setting a Speed_Setting keeps the Point_Value, and the next move is scaled by its Speed_Factor. A value that is not a Speed_Setting changes nothing.

### Property 8: Stop is final

**Validates: Requirements 4.6**

After `stop()`, no call and no event changes the Point_Value, the mode or the Speed_Setting.

### Property 9: Gain stays in its range

**Validates: Requirements 6.3**

For every rate size, `pointGain` is from 0.5 to 1.6 and never gets smaller when the size grows.

### Property 10: The filter stays between old and new

**Validates: Requirements 6.1, 6.2**

For `dt` above 0, the filtered rate is between the last filtered rate and the new raw rate, and a constant rate stays the same.

### Property 11: The filter follows fast changes more

**Validates: Requirements 6.1**

From the same state and `dt`, a big jump in the rate moves the filtered rate by a bigger share of the jump than a small jump does.

## Requirement coverage

| Requirement | Test |
|---|---|
| 1.1 | `point.test.ts`: `pointStep([0.5,0.5], 42, 0, 1, 1)` gives `[0, 0.5]` (g 40, Gain 0.8, clamped); `pointStep([0.5,0.5], -12, 7, 0.1, 1)` gives about `[0.5128, 0.5128]`. (Before task 3.1: the linear examples `40, 0` and `-10, 5`.) |
| 1.2 | `point.test.ts`: `deadZone` 1.9 and 2 give 0, 5 gives 3; rates 2 and -2 give the same `p` back. |
| 1.3 | `point.test.ts`: large moves clamp to 0 and 1. |
| 1.4 | `point-input.test.ts`: `rotationRate: null`, `beta: null`, `gamma: NaN` give no `onPoint` call. |
| 1.5 | `point.test.ts`: `motionDt(null, t)` = 1/60, `motionDt(0, 500)` = 0.1, `motionDt(0, 20)` = 0.02. `point-input.test.ts`: two readings 20 ms apart use dt 0.02. |
| 2.1–2.4 | `point-input.test.ts`: default `"normal"`; `"fast"` doubles a move; `setSpeed("turbo")` keeps the old one; value kept on change; `drag` uses the factor. |
| 3.1–3.3 | `point-input.test.ts`: starts at `[0.5, 0.5]`; `center()` calls `onPoint([0.5, 0.5])`. |
| 4.1–4.6 | `point-input.test.ts`: no reading in 1000 ms gives `"fallback-listening"` and `onMode`; a later reading gives `"sensor"`; grant `"denied"` gives `"fallback-only"` and no subscribe; `drag(10, 0, 100, 100)` moves x by 0.1; zero-size pad moves nothing; after `stop()` nothing changes. |
| 6.1–6.5 | `point.test.ts` (task 3.1): see the task list. `point-input.test.ts` (task 3.2): see the task list. |
| 5.1–5.3 | `check.sh` (kit never imports from `games/`) and review. Not a Vitest test. |

## Decisions

- **`clamp01` of a non-finite number gives 0.5.** Only reachable through a bug. The centre is the safest place for the dot.
- **`onMode` is optional and is called on every mode change.** The game uses it to show "Drag on the pad to paint".
- **No DOM pad in the kit.** The Tilt_Input owns its Drag_Pad. Here the game owns the pad, because the same pad is also the game's own button (for example "Hold to paint"). The kit only gives `drag`.
- **Filter on the rate, not on the position.** Smoothing the rate removes the hand shake and does not make the dot trail behind a still phone.
- **One Gain for both axes.** It uses the size of both rates together, so a diagonal stays a diagonal.
- **Property test is optional.** A property test (any reading sequence keeps the value in 0..1; a still phone never moves) is marked optional in the tasks.
