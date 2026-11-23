# Design Document: ghost-run-feel

## Overview

This design makes the five changes in `requirements.md` in this folder. It removes the lobby stars, adds eyes to the Phone ghost badge, adds a flash and sound for each flick on the Phone, makes each ghost hop on the Screen when its player jumps, and widens the jump window to 0.45 s. The rules, scoring, and Round_Host outcomes do not change. Every criterion is checked by an example test, and no property-based tests are written.

## Architecture

The changes run along three paths. The Phone path runs from the flick input through the callback and the limiter to the badge and the sound. The Host path runs from `onInput` to `lastJump` and then to the view. The Screen path reads `lastJump` and draws the hop. The Host path writes `lastJump` only. The rules and scoring never read it.

## Files

| File | Change | Requirement |
|---|---|---|
| `games/ghost-run/screen/lobby-view.ts` | Remove `STARS` (line 54 to 59) and the star loop (line 142 to 156). Leave `RULE_Y` and everything else. | 1.1, 1.2, 1.3 |
| `games/ghost-run/screen/lobby-view.test.ts` | Change any star assertion to assert no stars. | 1.4 |
| `games/ghost-run/phone/views.ts` | `ghostBadge(doc, fill)` adds an `Eye_Pair` `g` element after the body path. | 2.1 to 2.4 |
| `games/ghost-run/phone/views.test.ts` | One example test for the eye drawing calls. | 2.5 |
| `kit/inputs/flick-input.ts` | Add `onFlick?: () => void` to `FlickInputDeps` (line 15). Call it after `send()` in `onPageTap` and in `onMotion` when `r.flick` is true. | 3.1, 3.2, 3.3 |
| `kit/inputs/flick-input.test.ts` | Example tests for the callback order and for the no-callback case. | 3.1, 3.2, 3.3 |
| `games/ghost-run/phone/constants.ts` | Add `FLASH_LIMIT = 3`, `FLASH_WINDOW_MS = 1000`, `FLICK_FLASH_MS = 120`. | 3.5, 3.7 |
| `games/ghost-run/phone/flash-limiter.ts` | New. `createFlashLimiter()` returns `{ allow(nowMs) }`. | 3.5, 3.6 |
| `games/ghost-run/phone/flash-limiter.test.ts` | New. Example tests and the 30-call safety test. | 3.5, 3.6, 3.7 |
| `games/ghost-run/phone.ts` | Add `audio` to `GhostRunPhoneParts`. Pass `onFlick` to `mountFlickInput`. Play `TAP_SOUND` and flash the badge through the limiter. | 3.4, 3.5 |
| `games/ghost-run/host/round-host.ts` | Keep `lastJump` per seat, set it on counted human Jumps, reset it in `deal()`, expose it on `HostView`. | 4.1, 4.2, 4.6 |
| `games/ghost-run/host/round-host.test.ts` | One example test: a counted Jump of ghost 2 sets its `lastJump` and leaves the scoring result unchanged. | 4.7 |
| `games/ghost-run/look/motion.ts` | Add `export const HOP_S = 0.25;` next to `JUMP_LIFT_PX` (line 25). | 4.3 |
| `games/ghost-run/screen/draw-ghosts.ts` | Add optional `lastJump` to `GhostScene`, add `hopLift()`, and use it in `ghostPoses` when the state kind is `"none"`. | 4.3, 4.4, 4.5 |
| `games/ghost-run/screen/draw-ghosts.test.ts` | One example test: ghost 2 is lifted at 0.1 s after a Jump and not lifted at 0.3 s. Update the comment at line 101 if it names 0.3. | 4.7, 5.3 |
| `games/ghost-run/screen.ts` | Pass `view.lastJump` into the scene at line 188. | 4.2 |
| `games/ghost-run/constants.ts` | `JUMP_WINDOW_S = 0.45` (line 8) and `PHANTOM_ERROR_S = 0.6` (Phantoms would never miss at 0.4). No other constant changes. | 5.1, 5.4 |
| `games/ghost-run/constants.test.ts` | Change the assertion at line 34 to 0.45. | 5.3 |
| `games/ghost-run/rules/step.test.ts` | Change `CLOSE_10_3_T0` (line 18) from 8.95 to 8.8, so the close time stays at 10.3 s. | 5.3 |
| `tests/*.test.ts` | No edit expected. Edit only a whole-round test that fails under 0.45. | 5.3, 5.5 |

Files checked and not changed:

- `games/ghost-run/rules/wave.ts` reads `JUMP_WINDOW_S`, so Requirement 5.2 needs no code change there.
- `games/ghost-run/screen/frame.ts` reads `JUMP_WINDOW_S` in `snagOf` (line 108) and `jumpOf` (line 119). The visual jump arc and snag start widen with the constant. This is a consequence of Requirement 5.1, not a new change.
- `clients/phone/shell.ts` already passes `audio` into `createGame`, so it needs no change.

## Components and Interfaces

### 1. Lobby stars (requirement 1)

Delete the `STARS` constant and its loop. The rule line `RULE_Y` and all other drawing calls stay in place. The existing lobby tests keep their other assertions.

### 2. Badge eyes (requirement 2)

`ghostBadge()` appends one `g` element after the body path. The `g` holds two ink circles and four linen dots. The numbers match `drawEyes` in `draw-ghosts.ts`:

- Ink circles: radius 5.6, centres (21, 29) and (39, 29).
- Linen dots: radius 1, at x offsets of -1.7 and +1.7 from each ink centre, at y = 29.

The eyes use the same geometry for every seat colour. The numbers are repeated, not shared, because a shared function would cross the `games/` and `clients/` boundary.

### 3. Flick feedback (requirement 3)

`createFlashLimiter` keeps the start times of the flashes that started in the last `FLASH_WINDOW_MS`. It allows a flash only when fewer than `FLASH_LIMIT` such starts are in the list. Four allowed flashes therefore span at least 1 s.

```ts
// games/ghost-run/phone/flash-limiter.ts
import { FLASH_LIMIT, FLASH_WINDOW_MS } from "./constants.ts";

export type FlashLimiter = { allow(nowMs: number): boolean };

export function createFlashLimiter(): FlashLimiter {
  const starts: number[] = [];
  return {
    allow(nowMs) {
      while (starts.length > 0 && nowMs - starts[0]! >= FLASH_WINDOW_MS) starts.shift();
      if (starts.length >= FLASH_LIMIT) return false;
      starts.push(nowMs);
      return true;
    },
  };
}
```

The Flick_Input calls the callback after `send()`:

```ts
// kit/inputs/flick-input.ts
function onPageTap(): void {
  jump += 1;
  send();
  deps.onFlick?.();
}

function onMotion(e: MotionLike): void {
  // ...reads the reading and runs the detector, giving r.flick
  if (r.flick) jump += 1;
  send();
  if (r.flick) deps.onFlick?.();
}
```

`phone.ts` handles the callback. Sound plays every time. The flash runs only when a badge is shown and the limiter allows it:

```ts
// games/ghost-run/phone.ts (inside the phone game)
const limiter = createFlashLimiter();
function flickFeedback(): void {
  if (parts.audio.isRunning()) {
    try { parts.audio.play(TAP_SOUND); } catch { /* sound is optional */ }
  }
  const badge = doc.querySelector<SVGElement>(".ghost-badge");
  if (!badge || !limiter.allow(parts.now())) return;
  badge.style.filter = "brightness(1.6)";
  parts.setTimer(FLICK_FLASH_MS, () => { badge.style.filter = ""; });
}
```

The flash does not use `parts.signal`. That port calls the full-screen flash on every call, which would break the limit.

### 4. Hop on the Screen (requirement 4)

When the Host counts a Jump from a human seat, it stores the Receive_Time (`state.time`) in `lastJump[k]`. Phantom jumps do not set it (see Decisions). The Screen reads the array from the view and lifts the ghost with a sine arc:

```ts
// games/ghost-run/screen/draw-ghosts.ts
import { HOP_S, JUMP_LIFT_PX } from "../look/motion.ts";

export function hopLift(scene: GhostScene, k: number): number {
  const at = scene.lastJump?.[k];
  if (at == null) return 0;
  const elapsed = scene.time - at;
  if (elapsed < 0 || elapsed >= HOP_S) return 0;
  return JUMP_LIFT_PX * Math.sin((Math.PI * elapsed) / HOP_S);
}
```

In `ghostPoses`, a `"jump"` state uses the rules lift, a `"none"` state uses `hopLift`, and a `"snag"` state uses 0.

### 5. Wider jump window (requirement 5)

Change `JUMP_WINDOW_S` from 0.3 to 0.45. `wave.ts`, `frame.ts`, and the rules read the constant, so no other code changes. Update the tests listed in the Files table.

## Data Models

- `HostView` gains `lastJump: readonly (number | null)[]`, one entry per seat. It is `null` before a seat's first counted Jump in the round. `deal()` resets it.
- `GhostScene` gains an optional `lastJump?: readonly (number | null)[]`. Existing draw tests that do not pass it still work.
- `GhostRunPhoneParts` gains `audio: Pick<AudioOut, "isRunning" | "play">`.
- `FlickInputDeps` gains `onFlick?: () => void`.

## Correctness Properties

### Property 1: At most 3 flashes in any second

**Validates: Requirements 3.5, 3.6, 3.7**

The Phone starts no more than 3 flashes in any 1 s window. The sound of each Flick_Feedback still plays.
### Property 2: Flick feedback is optional and comes after the send

**Validates: Requirements 3.1, 3.2, 3.3**

Flick_Callback runs once for each counted Jump, after the new count is sent. Without `onFlick`, Jumps are counted and sent as before.
### Property 3: The eyes do not depend on the seat

**Validates: Requirements 2.2, 2.3, 2.4**

`ghostBadge()` draws the same Eye_Pair for every seat colour: two ink circles and four linen dots.
### Property 4: A Hop shows only for a short time

**Validates: Requirements 4.3, 4.4**

A ghost is lifted only while the time since its Last_Jump_Time is less than Hop_Duration. Otherwise it is drawn without a Hop.
### Property 5: A snagged ghost does not hop

**Validates: Requirements 4.5**

While a ghost is in a Snag_Visual, the Screen draws it without a Hop.
### Property 6: A Hop never changes the score

**Validates: Requirements 4.6**

The Last_Jump_Time changes no Credit, snag, distance, clean-pass or `round-end` value.
### Property 7: The jump window is measured from the Receive_Time

**Validates: Requirements 5.1, 5.2**

JUMP_WINDOW_S is 0.45. A Jump whose Receive_Time is within the Jump_Window of an obstacle is a clean pass.

## Error Handling

- If `TAP_SOUND` playback throws, the call is caught and the flash still runs.
- If no `.ghost-badge` is shown, no flash starts and the limiter is not called, so a later flash is not blocked by a skipped one.
- If `setInput` throws, the kit already catches it, so `onFlick` still runs in the same call path.
- If the view has no state, `ghostPoses` has no hop and draws the ghosts as before.
- The limiter assumes the clock does not go backward. The Phone clock is monotonic.

## Testing Strategy

Example tests only. No property-based tests.

- `games/ghost-run/screen/lobby-view.test.ts`: no star drawing calls (1.1, 1.2, 1.3, 1.4).
- `games/ghost-run/phone/views.test.ts`: `ghostBadge()` records two ink circles at (21, 29) and (39, 29) with radius 5.6, and four linen dots of radius 1 at the offsets in 2.3 (2.1 to 2.5).
- `kit/inputs/flick-input.test.ts`: `onFlick` runs once per tap, once per flick motion, and after `setInput`; with no `onFlick`, the sent counts are unchanged (3.1, 3.2, 3.3).
- `games/ghost-run/phone/flash-limiter.test.ts`: a fresh limiter allows a flash; a fourth flash within 1 s is refused; a flash is allowed again at exactly 1 s after the first; a fake clock drives all cases (3.5, 3.6).
- `games/ghost-run/phone/flash-limiter.test.ts` (safety): 30 calls spaced 0.05 s apart. Every window of 1 s, checked as a half-open window, holds no more than 3 allowed flashes (3.7).
- `games/ghost-run/host/round-host.test.ts`: a counted Jump of ghost 2 with no Credit sets `lastJump[2]` and leaves the scoring result unchanged (4.1, 4.2, 4.6, 4.7).
- `games/ghost-run/screen/draw-ghosts.test.ts`: ghost 2 is lifted 0.1 s after its Jump and not lifted 0.3 s after it; a snagged ghost is not lifted (4.3, 4.4, 4.5, 4.7).
- `games/ghost-run/constants.test.ts`: `JUMP_WINDOW_S === 0.45` (5.1).
- `games/ghost-run/rules/step.test.ts` and the existing whole-round tests under `tests/`: pass with 0.45 and the same outcomes (5.2, 5.3, 5.5).
- Checkpoint: from the workspace root, run `npx tsc --noEmit` and then `npx vitest --run`. Both run once, with no watch mode.

## Decisions

- **Example tests only.** Each criterion maps to a fixed example, so the design has no property tests.
- **Flash limit applies to flashes, not sounds.** Every counted flick plays its sound. The limit is about light. The sound is short and quiet (`TAP_SOUND`, 55 ms release).
- **Flash on the badge.** The flash is a brightness change on the `.ghost-badge`, not a full-screen flash. The full-screen flash is harder on the eyes. The brief allows either.
- **Flash skipped with no badge.** No badge means no flash, and the limiter is not called.
- **Sliding window.** The limiter counts starts in the last 1 s. A fixed window would allow 6 flashes across a window boundary.
- **Limiter uses the Phone clock.** `allow(nowMs)` takes the time as an argument, so tests use a fake clock.
- **Constants in `phone/constants.ts`.** This file imports nothing, so tests can load it without a DOM.
- **No haptics.** Flick feedback uses only a flash and a sound. iPhone has no `navigator.vibrate`.
- **Callback in the kit, wiring in the game.** `onFlick` is optional, so existing Flick_Input users are not affected.
- **`signal` port not used for flashes.** `createSignalOutput` flashes the full screen on every call, which would bypass the limit.
- **Hop length 0.25 s.** The hop is short enough that the next flick does not look hidden.
- **Hop lift equals the jump lift.** The hop reuses `JUMP_LIFT_PX`, so one jump has one height.
- **Hop uses the round clock.** The hop starts at `state.time` at the Receive_Time. A second clock would drift from the rules.
- **Hop only for human flicks.** Phantom jumps have no Receive_Time and are not flicks, so they do not set `lastJump`. Requirement 4.1 says "every counted flick", so this reading is flagged for the user.
- **No hop while snagged.** The snag pose already shows the lean, and a hop on top would hide it.
- **Host view field.** `lastJump` is a field on `HostView`. A separate message would add a second path to keep in step. Every fake `HostView` in tests needs the new field, and `tsc --noEmit` shows which ones.
- **Lobby: stars only.** Only `STARS` and its loop are removed. The rest of the lobby is unchanged.
- **Eyes repeated, not shared.** The numbers match `drawEyes`. Sharing would cross the `games/` and `clients/` boundary.
- **Window change is one constant.** Changing `JUMP_WINDOW_S` also widens the visual jump arc and the visual snag start in `frame.ts`. The brief asks for the wider window, so this is accepted and flagged for the user.
- **Files outside the criteria's named list.** `games/ghost-run/screen.ts`, `games/ghost-run/look/motion.ts`, `games/ghost-run/phone/constants.ts`, the new `flash-limiter.ts` and its test, and `games/ghost-run/phone.ts` support named criteria. They are listed in the Files table and flagged for the user.
- **`step.test.ts` constant changes.** `CLOSE_10_3_T0` moves from 8.95 to 8.8. With the wider window, 8.8 + 3 × 0.35 + 0.45 = 10.3 s, so the test still closes at 10.3 s.
- **Whole-round tests edited only on failure.** The expected outcomes stay the same. A test is edited only when a run fails under 0.45.
