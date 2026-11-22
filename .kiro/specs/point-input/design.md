# Design Document: point-input

## Overview

Two new kit files, in the same shape as the Tilt_Input:

- `kit/inputs/point.ts`: pure maths. Constants, the Dead_Zone, the time step, one move step, the Drag_Move.
- `kit/inputs/point-input.ts`: `createPointInput(deps)` (no DOM, Node-testable) and `mountPointInput(win, opts)` (adds the `devicemotion` listener).

The game gets the Motion_Grant from `parts.grants.shake`, calls `mountPointInput`, and reads the Point_Value through `onPoint`. The game then calls `link.setInput([...])` itself.

## iPhone facts (measured in the spike, do not change)

These come from the spike `spike-paint/phone.html` on a local branch. They are copied here so the code does not have to guess.

| Fact | Value |
|---|---|
| Event | `window` `devicemotion`, field `e.rotationRate` (`alpha`, `beta`, `gamma`, degrees per second). Only `beta` and `gamma` are used. |
| Time step | `dt = (now - prev) / 1000` seconds, from the Point_Input's own clock (`performance.now()` in the page). Cap at 0.1 s. First reading: `1 / 60`. Never read `e.interval`: iOS gives seconds, Chrome gives milliseconds. |
| x move | `x = x - gamma * dt * factor / 40` |
| y move | `y = y + beta * dt * factor / 20` |
| Pose | Phone upright in portrait, back of the phone toward the screen. |
| Dead_Zone | `Math.abs(rate) < 2` counts as 0 (deg/s). A non-finite rate also counts as 0 inside `deadZone`, but a reading with a non-finite `beta` or `gamma` is skipped before that (Requirement 1.4). |
| Full_Turn | 40 degrees = full width, 20 degrees = full height, at Normal speed. Up and down felt slow at 40, so the height uses 20. |
| Permission | iOS needs `DeviceMotionEvent.requestPermission()` inside the start tap. `clients/phone/start-tap.ts` (`requestShake`) already does it, and the result is `grants.shake`. The Point_Input never calls it. |
| Clamp | Each number is clamped to 0..1 after each move. |

## `kit/inputs/point.ts`

```ts
export type PointValue = readonly [number, number];
export type SpeedSetting = "slow" | "normal" | "fast";

export const POINT_DEAD_ZONE = 2;        // deg/s
export const POINT_FULL_TURN_X = 40;     // degrees for the full width
export const POINT_FULL_TURN_Y = 20;     // degrees for the full height
export const POINT_DT_MAX_S = 0.1;
export const POINT_DT_FIRST_S = 1 / 60;
export const CENTER_VALUE: PointValue = [0.5, 0.5];
export const SPEED_FACTORS: Readonly<Record<SpeedSetting, number>> = { slow: 0.5, normal: 1, fast: 2 };

export function isSpeedSetting(s: unknown): s is SpeedSetting;
export function deadZone(rate: number): number;            // |rate| < 2 or non-finite -> 0
export function clamp01(v: number): number;                // non-finite -> 0.5
export function motionDt(prevMs: number | null, nowMs: number): number; // seconds; null -> 1/60; cap 0.1; negative -> 0
export function pointStep(p: PointValue, gamma: number, beta: number, dt: number, factor: number): PointValue;
export function dragStep(p: PointValue, dx: number, dy: number, width: number, height: number, factor: number): PointValue;
```

- `pointStep` applies `deadZone` to both rates, then the two formulas above, then `clamp01`. It returns `p` itself when both moves are 0, so the caller can skip the `onPoint` call.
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

- Start: value = `CENTER_VALUE`, speed = `"normal"`, `prevMs = null`.
- Grant `"granted"`: subscribe `motion`, mode `"sensor"`, start one `SENSOR_WAIT_MS` timer. On the timer, if no Rotation_Reading came, mode `"fallback-listening"` and `onMode`. Clamp the elapsed time with `Math.max(now() - startedAt, SENSOR_WAIT_MS)` as `tilt-input.ts` does, because a timer can fire while the clock still reads 999.x ms.
- Grant not `"granted"`: mode `"fallback-only"`, no subscription, no timer. Call `onMode("fallback-only")` once, at the end of `createPointInput`.
- On a Rotation_Reading: `dt = motionDt(prevMs, now())`, `prevMs = now()`. If the mode was `"fallback-listening"`, set `"sensor"` and call `onMode`. Then `pointStep`, and `onPoint` only when the value changed.
- A skipped event (no `rotationRate`, or `beta` or `gamma` not finite) does not update `prevMs`.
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

A Rotation_Reading whose `beta` and `gamma` both have a size below the Dead_Zone leaves the Point_Value unchanged.

### Property 3: Move follows the formula

**Validates: Requirements 1.1, 2.2**

Before the clamp, one Rotation_Reading changes x by `-gamma * dt * factor / 40` and y by `beta * dt * factor / 20`, with the rates after the Dead_Zone.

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

## Requirement coverage

| Requirement | Test |
|---|---|
| 1.1 | `point.test.ts`: `pointStep([0.5,0.5], 40, 0, 1, 1)` gives x 0.5 - 1 = clamped 0; `pointStep([0.5,0.5], -10, 5, 0.1, 1)` gives `[0.525, 0.525]`. |
| 1.2 | `point.test.ts`: rates 1.9 and -1.9 give the same `p` back. |
| 1.3 | `point.test.ts`: large moves clamp to 0 and 1. |
| 1.4 | `point-input.test.ts`: `rotationRate: null`, `beta: null`, `gamma: NaN` give no `onPoint` call. |
| 1.5 | `point.test.ts`: `motionDt(null, t)` = 1/60, `motionDt(0, 500)` = 0.1, `motionDt(0, 20)` = 0.02. `point-input.test.ts`: two readings 20 ms apart use dt 0.02. |
| 2.1–2.4 | `point-input.test.ts`: default `"normal"`; `"fast"` doubles a move; `setSpeed("turbo")` keeps the old one; value kept on change; `drag` uses the factor. |
| 3.1–3.3 | `point-input.test.ts`: starts at `[0.5, 0.5]`; `center()` calls `onPoint([0.5, 0.5])`. |
| 4.1–4.6 | `point-input.test.ts`: no reading in 1000 ms gives `"fallback-listening"` and `onMode`; a later reading gives `"sensor"`; grant `"denied"` gives `"fallback-only"` and no subscribe; `drag(10, 0, 100, 100)` moves x by 0.1; zero-size pad moves nothing; after `stop()` nothing changes. |
| 5.1–5.3 | `check.sh` (kit never imports from `games/`) and review. Not a Vitest test. |

## Decisions

- **`clamp01` of a non-finite number gives 0.5.** Only reachable through a bug. The centre is the safest place for the dot.
- **`onMode` is optional and is called on every mode change.** The game uses it to show "Drag on the pad to paint".
- **No DOM pad in the kit.** The Tilt_Input owns its Drag_Pad. Here the game owns the pad, because the same pad is also the game's own button (for example "Hold to paint"). The kit only gives `drag`.
- **Property test is optional.** A property test (any reading sequence keeps the value in 0..1; a still phone never moves) is marked optional in the tasks.
