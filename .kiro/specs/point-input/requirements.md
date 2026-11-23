# Requirements Document

## Introduction

This spec adds a new kit input, the Point_Input, to `kit/inputs/`. It turns the phone into an "air mouse": the player aims the phone at the big screen and turns it, and a dot on the screen moves by the amount of the turn. It reads the gyroscope rate (`DeviceMotionEvent.rotationRate`, in degrees per second), not the tilt angle. When the phone stops, the dot stops. The dot position is a pair of numbers from 0 to 1. A Center call puts it back in the middle.

The numbers in this spec were measured on the user's iPhone in a spike. Every game can use the Point_Input, and each game decides what to send with the position. Haunted Canvas is the first game that uses it (its own spec).

This spec changes no game and adds no message type.

## Glossary

- **Point_Input**: The new kit module `kit/inputs/point-input.ts` with its pure maths in `kit/inputs/point.ts`.
- **Point_Value**: The dot position `[x, y]`. Each number is from 0 to 1. `[0, 0]` is the top left of the screen and `[1, 1]` is the bottom right.
- **Center_Value**: The Point_Value `[0.5, 0.5]`.
- **Rotation_Reading**: One `devicemotion` event whose `rotationRate.beta` and `rotationRate.gamma` are both finite numbers, in degrees per second.
- **Dead_Zone**: 2 degrees per second, soft. A rate whose size is 2 or less counts as 0. A bigger rate keeps its sign and loses 2 from its size, so the dot starts moving smoothly instead of with a jump.
- **Full_Turn**: The turn in degrees that moves the dot across the whole screen at Normal speed and a Gain of 1: 40 degrees across the width, 20 degrees across the height.
- **Rate_Filter**: A "1€ filter" (Casiez, Roussel and Vogel, CHI 2012) on each rate. It smooths a lot when the rate changes slowly (less shake) and little when it changes fast (less lag).
- **Gain**: A number that multiplies every move and grows with how fast the phone turns, like the pointer speed-up of a laptop mouse. Slow turn: 0.5 (fine control). Fast turn: 1.6 (cross the screen with a small turn).
- **Speed_Setting**: One of `"slow"`, `"normal"` and `"fast"`. Each one has a Speed_Factor that multiplies every move.
- **Motion_Grant**: The `Grant` of `DeviceMotionEvent` from the page's one Start_Tap. The Phone_Shell already asks for it and passes it as `grants.shake`.
- **Drag_Move**: The fallback move: a finger drag on a game's pad moves the dot by the drag distance, like a laptop trackpad.

## Requirements

### Requirement 1: Relative point maths

**User Story:** As a player, I want the dot to move when I turn my phone and stop when I stop, so that I can aim it like a mouse.

#### Acceptance Criteria

1. WHEN the Point_Input gets a Rotation_Reading with a time step `dt` in seconds, THE Point_Input SHALL set the new x to `x - g * dt * k / 40` and the new y to `y + b * dt * k / 20`, where `g` and `b` are `gamma` and `beta` after the Rate_Filter and then the Dead_Zone, and `k` is the Speed_Factor times the Gain of `hypot(g, b)` (Requirement 6).
2. WHEN a rate's size is 2 or less after the Rate_Filter, THE Point_Input SHALL use 0 for that rate, so a phone held still does not move the dot. A bigger rate SHALL lose 2 from its size and keep its sign.
3. THE Point_Input SHALL clamp each number of the Point_Value to the range 0 to 1 after every move.
4. IF a `devicemotion` event has no `rotationRate`, or its `beta` or `gamma` is not a finite number, THEN THE Point_Input SHALL ignore the event and keep the Point_Value.
5. THE Point_Input SHALL measure the time step itself, from its clock, as the time since the previous Rotation_Reading, capped at 0.1 seconds. The first Rotation_Reading SHALL use a time step of 1/60 second. It SHALL NOT read the event's `interval` field.

### Requirement 2: Speed setting

**User Story:** As a player, I want to pick how fast my dot moves, so that small or big screens and different wrists all feel right.

#### Acceptance Criteria

1. THE Point_Input SHALL have the Speed_Factors 0.5 for `"slow"`, 1 for `"normal"` and 2 for `"fast"`, and SHALL start at `"normal"`.
2. WHEN the game sets a Speed_Setting, THE Point_Input SHALL use its Speed_Factor for every later move, and SHALL keep the current Point_Value.
3. IF the game sets a value that is not a Speed_Setting, THEN THE Point_Input SHALL keep its current Speed_Setting and show no error.
4. THE Point_Input SHALL use the Speed_Factor for Drag_Moves too.

### Requirement 3: Start and Center

**User Story:** As a player, I want my dot to start in the middle and to bring it back there with one tap, so that I never lose it at an edge.

#### Acceptance Criteria

1. THE Point_Input SHALL start with the Center_Value.
2. WHEN the game calls `center()`, THE Point_Input SHALL set the Point_Value to the Center_Value and tell the game the new value at once.
3. WHEN the Point_Value changes, THE Point_Input SHALL call the game's `onPoint` callback with the new Point_Value. It SHALL NOT send any message itself.

### Requirement 4: Permission and fallback

**User Story:** As a player whose phone has no gyroscope or who said no to motion, I want to still move my dot, so that I can play.

#### Acceptance Criteria

1. THE Point_Input SHALL take the Motion_Grant as an argument and SHALL NOT ask for any permission itself. The iOS call `DeviceMotionEvent.requestPermission()` stays in the Start_Tap of the Phone_Shell.
2. WHILE the Motion_Grant is `"granted"`, THE Point_Input SHALL listen to `devicemotion` events, and its mode SHALL be `"sensor"`.
3. IF no Rotation_Reading arrives within `SENSOR_WAIT_MS` (1000 ms) of the start, THEN THE Point_Input SHALL switch its mode to `"fallback-listening"` and tell the game. A later Rotation_Reading SHALL switch the mode back to `"sensor"` and tell the game.
4. IF the Motion_Grant is not `"granted"`, THEN THE Point_Input SHALL start in mode `"fallback-only"`, add no `devicemotion` listener, and tell the game.
5. WHEN the game calls `drag(dx, dy, width, height)` with a finger move in CSS pixels on a pad of that size, THE Point_Input SHALL move the dot by `dx / width * factor` and `dy / height * factor`, clamped as in Requirement 1.3. A pad with a width or height that is not above 0 SHALL move nothing.
6. WHEN the game calls `stop()`, THE Point_Input SHALL remove its `devicemotion` listener and its timer, and every later call SHALL do nothing.

### Requirement 5: Kit rules

**User Story:** As a developer, I want the Point_Input to follow the kit rules, so that any game can use it and tests run in Node.

#### Acceptance Criteria

1. THE file `kit/inputs/point.ts` SHALL be pure: no DOM, no clock, no timer and no global.
2. THE Point_Input SHALL get the clock, the timer and the motion source as arguments, so a test can drive it with fake events in Node.
3. THE Point_Input SHALL NOT import from `games/` or `clients/`, and this spec SHALL add no message type to `kit/sync/messages.ts`.

### Requirement 6: Smooth control

**User Story:** As a player, I want the dot to be easy to control, without shake, so that I can paint small details and still cross the screen fast.

#### Acceptance Criteria

1. THE Point_Input SHALL pass each rate (`gamma` and `beta`, each with its own state) through the Rate_Filter before the Dead_Zone, with `minCutoff` 1.0 Hz, `beta` 0.01 and `dCutoff` 1.0 Hz, and the same `dt` as the move.
2. THE first Rotation_Reading SHALL pass through the Rate_Filter unchanged. A time step of 0 SHALL give the last filtered rate and keep the filter state.
3. THE Gain SHALL be 0.5 for a rate size (`hypot(g, b)`, deg/s) of 10 or less, 1.6 for 120 or more, and grow in a straight line between them (`0.5 + (size - 10) * 0.01`).
4. THE Gain SHALL use the size of both rates together, so a diagonal move keeps its direction.
5. A skipped event (Requirement 1.4) SHALL NOT change the Rate_Filter state. `center()`, `setSpeed()` and `drag()` SHALL NOT change it either.

## Decisions

- **Rates, not angles.** The spike tried tilt (angle) and point (rate). The user chose point: the dot stays where it is when the phone stops.
- **Signs and scale from the phone test.** Phone upright in portrait, back toward the screen: x goes down with `gamma`, y goes up with `beta`. 40 degrees for the width and 20 for the height felt even on the iPhone.
- **Own time step.** iOS Safari reports `interval` in seconds and Chrome in milliseconds, so the input measures time itself.
- **Smooth control (user, 2026-11-23).** The first phone test said the dot was hard to control. Three common pointer fixes were added: the 1€ filter, a pointer speed-up Gain and a soft Dead_Zone. A gravity-based axis fix (true left/right when the phone is held tilted) waits for the next phone test.
- **Filter and Gain numbers are starting values**, to be tuned on a real phone, like the speed factors.
- **Speed factors are starting values.** 0.5, 1 and 2 are first choices, to be tuned on a real phone.
- **No new permission call.** The Phone_Shell already asks for `DeviceMotionEvent` permission on the Start_Tap (it is the shake grant). Ghost Run's flick input uses the same grant.
- **Fallback is a trackpad drag.** A pad drag moves the dot relatively, so a desktop browser or a phone without motion can still play. The game owns the pad element.
- **The game sends.** The Point_Input only reports the Point_Value. The game decides what to put in its `setInput` array, so it can add its own numbers (for example brush down, colour, size).
