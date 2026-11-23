# Design Document: point-input

## Overview

Two kit files, in the same shape as the Tilt_Input:

- `kit/inputs/point.ts`: pure maths. Constants, the Aim_Angles of both axes, the axis choice, the target, the smoothing step, the Drag_Move.
- `kit/inputs/point-input.ts`: `createPointInput(deps)` (no DOM, Node-testable) and `mountPointInput(win, opts)` (adds the `deviceorientation` listener).

The game gets the Orientation_Grant from `parts.grants.tilt`, calls `mountPointInput`, and reads the Point_Value through `onPoint`. The game then calls `link.setInput([...])` itself. The public `PointInput` type does not change from groups 1 and 3, so a game only changes the grant it passes.

Group 5 replaces the turn-speed maths of groups 1 and 3 (gyro rates, Dead_Zone, Gain, 1€ filter). Their code and tests are removed.

## iPhone facts (measured in the Aim spike, 2026-11-23, do not change)

From `spike-paint/phone.html` on the local branch `spike/paint` (commit "spike: aim with remote grip").

| Fact | Value |
|---|---|
| Event | `window` `deviceorientation`: `alpha`, `beta`, `gamma` in degrees (W3C: rotation `Rz(alpha) · Rx(beta) · Ry(gamma)`). |
| Back direction | `[-(cA*sG + sA*sB*cG), -(sA*sG - cA*sB*cG), -(cB*cG)]` |
| Top direction | `[-sA*cB, cA*cB, sB]` |
| Angles | `cA = cos(alpha)`, `sA = sin(alpha)`, and so on, in radians. For a direction `v`: `yaw = atan2(v[0], v[1])`, `pitch = asin(clamp(v[2], -1, 1))`, both in degrees. |
| Axis | The Reference uses the axis whose `pitch` has the smaller size. Upright phone: `"back"`. Phone held like a remote: `"top"` (the user's grip). |
| Target | `x = 0.5 + wrap(yaw - yaw0) / (80 * scale)`, `y = 0.5 - (pitch - pitch0) / (46 * scale)`, clamped. Turn right: dot right. Aim up: dot up. |
| Smooth | `value += (1 - 0.75) * (target - value)` per reading (about 60 readings a second on the iPhone). |
| Permission | iOS needs `DeviceOrientationEvent.requestPermission()` inside the start tap. `clients/phone/start-tap.ts` (`requestTilt`) already does it, and the result is `grants.tilt`. The Point_Input never calls it. |

## `kit/inputs/point.ts`

```ts
export type PointValue = readonly [number, number];
export type SpeedSetting = "slow" | "normal" | "fast";
export type AimAxis = "back" | "top";
export type AimAngles = { readonly yaw: number; readonly pitch: number };   // degrees
export type AimPair = { readonly back: AimAngles; readonly top: AimAngles };
export type AimReference = { readonly axis: AimAxis; readonly yaw0: number; readonly pitch0: number };

export const AIM_SPAN_X = 80;     // degrees for the full width at Normal speed
export const AIM_SPAN_Y = 46;     // degrees for the full height at Normal speed
export const AIM_SMOOTH = 0.75;
export const CENTER_VALUE: PointValue = [0.5, 0.5];
export const SPAN_SCALES: Readonly<Record<SpeedSetting, number>> = { slow: 1.3, normal: 1, fast: 0.7 };
export const SPEED_FACTORS: Readonly<Record<SpeedSetting, number>> = { slow: 0.5, normal: 1, fast: 2 }; // Drag_Move only

export function isSpeedSetting(s: unknown): s is SpeedSetting;
export function clamp01(v: number): number;                                   // unchanged: non-finite -> 0.5
export function wrapDeg(d: number): number;                                   // -180 <= result < 180
export function aimAngles(alpha: number, beta: number, gamma: number): AimPair;
export function pickAxis(a: AimPair): AimAxis;                                // smaller |pitch|; tie -> "back"
export function aimReference(a: AimPair): AimReference;                       // axis = pickAxis(a), yaw0/pitch0 of that axis
export function aimTarget(a: AimPair, ref: AimReference, scale: number): PointValue;
export function smoothStep(p: PointValue, target: PointValue): PointValue;    // p + (1 - AIM_SMOOTH) * (target - p), clamped
export function dragStep(p: PointValue, dx: number, dy: number, width: number, height: number, factor: number): PointValue; // unchanged
```

- `wrapDeg(d)` is `((((d + 180) % 360) + 360) % 360) - 180`.
- `aimTarget` uses `a[ref.axis]`, then the Target formula of the table, then `clamp01` on each number.
- `smoothStep` returns `p` itself when both numbers stay the same, so the caller can skip the `onPoint` call.
- `+ 0` after a clamp turns `-0` into `0`, as in `tilt.ts`.
- Removed (with their tests): `POINT_DEAD_ZONE`, `POINT_FULL_TURN_X`, `POINT_FULL_TURN_Y`, `POINT_DT_MAX_S`, `POINT_DT_FIRST_S`, the Gain and filter constants, `RateFilterState`, `deadZone`, `pointGain`, `rateFilterStep`, `motionDt`, `pointStep`.

## `kit/inputs/point-input.ts`

```ts
import type { Grant, InputMode } from "./input-mode.ts";   // reuse; SENSOR_WAIT_MS and inputMode too
import type { SensorSource } from "./tilt-input.ts";        // type-only reuse

export type AimLike = { alpha: number | null; beta: number | null; gamma: number | null };

export type PointInputDeps = {
  grant: Grant;                       // the Orientation_Grant: parts.grants.tilt
  now: () => Ms;                      // page: () => win.performance.now()
  setTimer: Timer;                    // kit Timer shape, used once for SENSOR_WAIT_MS
  orientation: SensorSource<AimLike>; // only subscribed when grant is "granted"
  onPoint: (p: PointValue) => void;
  onMode?: (m: InputMode) => void;
};

export type PointInput = {            // unchanged
  readonly mode: InputMode;
  readonly value: PointValue;
  readonly speed: SpeedSetting;
  setSpeed(s: SpeedSetting): void;
  center(): void;
  drag(dx: number, dy: number, width: number, height: number): void;
  stop(): void;
};

export function createPointInput(deps: PointInputDeps): PointInput;
export function mountPointInput(win: Window, opts: Omit<PointInputDeps, "orientation">): PointInput;
```

Behaviour:

- Start: value = `CENTER_VALUE`, speed = `"normal"`, `ref = null`, `last = null` (the last AimPair).
- Grant `"granted"`: subscribe `orientation`, mode `"sensor"`, start one `SENSOR_WAIT_MS` timer. On the timer, if no Orientation_Reading came, mode `"fallback-listening"` and `onMode`. Keep the elapsed-time clamp of groups 1 and 3 (`Math.max(now() - startedAt, SENSOR_WAIT_MS)`).
- Grant not `"granted"`: mode `"fallback-only"`, no subscription, no timer, `onMode("fallback-only")` once.
- On an Orientation_Reading: `last = aimAngles(alpha, beta, gamma)`. If `ref` is null, `ref = aimReference(last)`. If the mode was `"fallback-listening"`, set `"sensor"` and call `onMode`. Then `target = aimTarget(last, ref, SPAN_SCALES[speed])`, `next = smoothStep(value, target)`, and `onPoint` only when the value changed.
- A skipped event (`alpha`, `beta` or `gamma` not a finite number) changes nothing: not `last`, not `ref`, not the mode.
- `center()`: value = `CENTER_VALUE`, `onPoint(value)`, then `ref = last ? aimReference(last) : null`.
- `setSpeed`: as before. It keeps `value` and `ref`.
- `drag`: as before, with `SPEED_FACTORS`. It works in every mode.
- `stop`: cancel the subscription and the timer, set a `stopped` flag. Every method after `stop` does nothing.
- `mountPointInput` passes `orientation = (fn) => { win.addEventListener("deviceorientation", l); return () => win.removeEventListener("deviceorientation", l); }`, where `l` casts the event to `AimLike`.
- Removed: `RotationLike`, the `motion` dep, `prevMs` and the two filter states.

## Files

| File | Change |
|---|---|
| `kit/inputs/point.ts` | Aim maths added (task 5.1); rate maths removed (task 5.2). |
| `kit/inputs/point.test.ts` | Aim tests added (task 5.1); rate tests removed (task 5.2). |
| `kit/inputs/point-input.ts` | Reads `deviceorientation` (task 5.2). |
| `kit/inputs/point-input.test.ts` | Fake orientation source, fake clock, fake timer (task 5.2). |
| `games/haunted-canvas/phone.test.ts` | Only the "calls center" test: its fake reading becomes a `deviceorientation` event (task 5.2), so the suite stays green. The grant and text change of the game is a task of the haunted-canvas spec. |

Not touched: `kit/inputs/tilt*.ts`, `kit/inputs/input-mode.ts`, `clients/phone/start-tap.ts`, `kit/sync/messages.ts`.

## Correctness Properties

### Property 1: Dot stays on the screen

**Validates: Requirements 1.3, 1.4, 4.5**

After any list of Orientation_Readings, Drag_Moves and Center calls, both numbers of the Point_Value are from 0 to 1.

### Property 2: Same direction, same spot

**Validates: Requirements 1.3, 1.4**

With a fixed Reference and Speed_Setting, readings that keep the same phone direction bring the dot closer to the same target each time, whatever path the phone took before.

### Property 3: Center gives the middle

**Validates: Requirements 3.1, 3.3**

The Point_Value is `[0.5, 0.5]` at the start and right after every `center()` call, and the target of the reading used for the Reference is `[0.5, 0.5]`.

### Property 4: The level axis is chosen

**Validates: Requirements 1.2**

`pickAxis` returns the axis whose `pitch` has the smaller size, so the yaw of the chosen axis is never at its singular point (pitch ±90).

### Property 5: Wrap stays in range

**Validates: Requirements 1.3**

`wrapDeg(d)` is from -180 up to (not including) 180, and differs from `d` by a whole number of turns.

### Property 6: Bad readings change nothing

**Validates: Requirements 1.5**

An event with an `alpha`, `beta` or `gamma` that is not finite leaves the Point_Value, the Reference and the mode unchanged.

### Property 7: Speed changes the span, not the place

**Validates: Requirements 2.1, 2.2, 2.3, 2.4**

Setting a Speed_Setting keeps the Point_Value and the Reference, and the next target uses its Span_Scale. A value that is not a Speed_Setting changes nothing.

### Property 8: Stop is final

**Validates: Requirements 4.6**

After `stop()`, no call and no event changes the Point_Value, the mode or the Speed_Setting.

## Requirement coverage

| Requirement | Test |
|---|---|
| 1.1 | `point.test.ts`: `aimAngles(0, 90, 0).back` is yaw 0, pitch 0; `aimAngles(30, 90, 0).back.yaw` is -30; `aimAngles(0, 100, 0).back.pitch` is 10; `aimAngles(20, 0, 0).top.yaw` is -20; `aimAngles(0, 10, 0).top.pitch` is 10. Use `toBeCloseTo`. |
| 1.2 | `point.test.ts`: `pickAxis(aimAngles(0, 90, 0))` is `"back"`; `pickAxis(aimAngles(0, 10, 0))` is `"top"`. |
| 1.3 | `point.test.ts`: `wrapDeg` 190 → -170, -190 → 170, 180 → -180, 359 → -1. `aimTarget` with Reference `{ axis: "top", yaw0: 0, pitch0: 0 }`, scale 1: yaw 8 → x 0.6; pitch 4.6 → y 0.4; yaw 100 → x 1; Reference yaw0 170 and yaw -170 → x 0.75; scale 0.7 with yaw 8 → x about 0.643. |
| 1.4 | `point.test.ts`: `smoothStep([0.5, 0.5], [0.9, 0.5])` is `[0.6, 0.5]`; the same target gives the same object back. |
| 1.5 | `point-input.test.ts`: `alpha: null`, `beta: NaN`, `gamma: Infinity` give no `onPoint` call and no Reference. |
| 2.1–2.4 | `point-input.test.ts`: default `"normal"`; after `setSpeed("fast")` the same turn moves the target further; `setSpeed("turbo")` keeps the old one; value kept on change; `drag` uses the Speed_Factor. |
| 3.1–3.4 | `point-input.test.ts`: starts at `[0.5, 0.5]`; the first reading gives no move (it is the Reference); a second reading turned 8 degrees right moves x above 0.5; `center()` calls `onPoint([0.5, 0.5])` and the next reading in the same direction gives no move. |
| 4.1–4.6 | `point-input.test.ts`: no reading in 1000 ms gives `"fallback-listening"` and `onMode`; a later reading gives `"sensor"`; grant `"denied"` gives `"fallback-only"` and no subscribe; `drag(10, 0, 100, 100)` moves x by 0.1; zero-size pad moves nothing; after `stop()` nothing changes and the source is cancelled. |
| 5.1–5.3 | `check.sh` (kit never imports from `games/`) and review. Not a Vitest test. |

## Decisions

- **`clamp01` of a non-finite number gives 0.5.** Only reachable through a bug. The centre is the safest place for the dot.
- **`onMode` is optional and is called on every mode change.** The game uses it to show "Drag on the pad".
- **No DOM pad in the kit.** The game owns the pad, because the same pad is also the game's own button ("Hold to paint"). The kit only gives `drag`.
- **Smoothing on the position.** With absolute aim, smoothing the position removes hand shake and cannot cause drift: the dot always ends up at the target.
- **Axis chosen at the Reference only.** Switching axis in the middle of a move would make the dot jump, so the axis only changes on `center()` (and at the first reading).
- **Old maths removed.** Groups 1 and 3 stay ticked as history; their functions and tests are removed in task 5.2.
- **Property test is optional.** Task 5.3.
