# Requirements Document

## Introduction

This spec adds a kit input, the Point_Input, to `kit/inputs/`. It turns the phone into a pointer, like a laser pointer or a TV remote: the dot on the big screen is where the phone points. It reads the phone's direction from the `deviceorientation` event (`alpha`, `beta`, `gamma`, in degrees). The dot position is a pair of numbers from 0 to 1. A Center call saves the current direction as the middle of the screen.

The first version (groups 1 and 3) moved the dot by the turn speed of the gyroscope, like an air mouse. On the user's iPhone it drifted and was hard to control. A spike with absolute pointing ("Aim") felt smooth and easy, so group 5 replaces the turn-speed maths with Aim. The numbers in this spec come from that phone test (2026-11-23).

Every game can use the Point_Input, and each game decides what to send with the position. Haunted Canvas is the first game that uses it (its own spec).

This spec adds no message type.

## Glossary

- **Point_Input**: The kit module `kit/inputs/point-input.ts` with its pure maths in `kit/inputs/point.ts`.
- **Point_Value**: The dot position `[x, y]`. Each number is from 0 to 1. `[0, 0]` is the top left of the screen and `[1, 1]` is the bottom right.
- **Center_Value**: The Point_Value `[0.5, 0.5]`.
- **Orientation_Reading**: One `deviceorientation` event whose `alpha`, `beta` and `gamma` are all finite numbers, in degrees.
- **Aim_Axis**: The phone axis that points at the screen. `"back"`: the back of the phone (phone held upright, screen toward the player). `"top"`: the top edge of the phone (phone held like a TV remote).
- **Aim_Angles**: The `yaw` (left/right) and `pitch` (up/down) of an Aim_Axis direction in the world, in degrees.
- **Reference**: The Aim_Axis and the Aim_Angles saved as the middle of the screen: at the first Orientation_Reading and at each `center()`.
- **Aim_Span**: The turn in degrees that crosses the whole screen at Normal speed: 80 degrees across the width, 46 degrees across the height.
- **Smooth**: 0.75. Each reading moves the dot one quarter of the way to where the phone points.
- **Speed_Setting**: One of `"slow"`, `"normal"` and `"fast"`. Each one has a Span_Scale for Aim and a Speed_Factor for Drag_Moves.
- **Orientation_Grant**: The `Grant` of `DeviceOrientationEvent` from the page's one Start_Tap. The Phone_Shell already asks for it and passes it as `grants.tilt`.
- **Drag_Move**: The fallback move: a finger drag on a game's pad moves the dot by the drag distance, like a laptop trackpad.

## Requirements

### Requirement 1: Aim maths

**User Story:** As a player, I want the dot to be where my phone points, so that I can paint without the dot drifting away.

#### Acceptance Criteria

1. WHEN the Point_Input gets an Orientation_Reading, THE Point_Input SHALL work out the Aim_Angles of both Aim_Axes from `alpha`, `beta` and `gamma` with the rotation-matrix formula of the design, not by using the three angles directly.
2. WHEN a Reference is saved, THE Point_Input SHALL choose the Aim_Axis whose `pitch` has the smaller size (the more level one), and `"back"` on a tie.
3. THE Point_Input SHALL set the target x to `0.5 + wrap(yaw - yaw0) / (80 * scale)` and the target y to `0.5 - (pitch - pitch0) / (46 * scale)`, each clamped to 0..1, where `yaw` and `pitch` are the Aim_Angles of the Reference's Aim_Axis, `yaw0` and `pitch0` are the Reference angles, `scale` is the Span_Scale and `wrap` maps degrees to -180 up to (not including) 180.
4. WHEN an Orientation_Reading gives a target, THE Point_Input SHALL set the Point_Value to `value + (1 - 0.75) * (target - value)` for each number, clamped to 0..1.
5. IF a `deviceorientation` event has an `alpha`, `beta` or `gamma` that is not a finite number, THEN THE Point_Input SHALL ignore the event and keep the Point_Value and the Reference.

### Requirement 2: Speed setting

**User Story:** As a player, I want to pick how fast my dot moves, so that small or big screens and different wrists all feel right.

#### Acceptance Criteria

1. THE Point_Input SHALL have the Span_Scales 1.3 for `"slow"`, 1 for `"normal"` and 0.7 for `"fast"`, and SHALL start at `"normal"`. A bigger Span_Scale means a bigger turn for the same move.
2. WHEN the game sets a Speed_Setting, THE Point_Input SHALL use its Span_Scale for every later reading, and SHALL keep the current Point_Value and Reference.
3. IF the game sets a value that is not a Speed_Setting, THEN THE Point_Input SHALL keep its current Speed_Setting and show no error.
4. THE Point_Input SHALL use the Speed_Factors 0.5, 1 and 2 for Drag_Moves.

### Requirement 3: Start and Center

**User Story:** As a player, I want to choose where the middle is with one tap, so that I can stand anywhere in the room.

#### Acceptance Criteria

1. THE Point_Input SHALL start with the Center_Value and no Reference.
2. WHEN the first Orientation_Reading arrives and there is no Reference, THE Point_Input SHALL save the Reference from that reading.
3. WHEN the game calls `center()`, THE Point_Input SHALL set the Point_Value to the Center_Value, tell the game the new value at once, and save the Reference from the last Orientation_Reading. With no reading yet, the next reading SHALL save it.
4. WHEN the Point_Value changes, THE Point_Input SHALL call the game's `onPoint` callback with the new Point_Value. It SHALL NOT send any message itself.

### Requirement 4: Permission and fallback

**User Story:** As a player whose phone has no motion sensor or who said no to motion, I want to still move my dot, so that I can play.

#### Acceptance Criteria

1. THE Point_Input SHALL take the Orientation_Grant as an argument and SHALL NOT ask for any permission itself. The iOS call `DeviceOrientationEvent.requestPermission()` stays in the Start_Tap of the Phone_Shell.
2. WHILE the Orientation_Grant is `"granted"`, THE Point_Input SHALL listen to `deviceorientation` events, and its mode SHALL be `"sensor"`.
3. IF no Orientation_Reading arrives within `SENSOR_WAIT_MS` (1000 ms) of the start, THEN THE Point_Input SHALL switch its mode to `"fallback-listening"` and tell the game. A later Orientation_Reading SHALL switch the mode back to `"sensor"` and tell the game.
4. IF the Orientation_Grant is not `"granted"`, THEN THE Point_Input SHALL start in mode `"fallback-only"`, add no `deviceorientation` listener, and tell the game.
5. WHEN the game calls `drag(dx, dy, width, height)` with a finger move in CSS pixels on a pad of that size, THE Point_Input SHALL move the dot by `dx / width * factor` and `dy / height * factor`, clamped to 0..1. A pad with a width or height that is not above 0 SHALL move nothing. In mode `"sensor"` the next reading pulls the dot back toward where the phone points.
6. WHEN the game calls `stop()`, THE Point_Input SHALL remove its `deviceorientation` listener and its timer, and every later call SHALL do nothing.

### Requirement 5: Kit rules

**User Story:** As a developer, I want the Point_Input to follow the kit rules, so that any game can use it and tests run in Node.

#### Acceptance Criteria

1. THE file `kit/inputs/point.ts` SHALL be pure: no DOM, no clock, no timer and no global.
2. THE Point_Input SHALL get the clock, the timer and the orientation source as arguments, so a test can drive it with fake events in Node.
3. THE Point_Input SHALL NOT import from `games/` or `clients/`, and this spec SHALL add no message type to `kit/sync/messages.ts`.

## Decisions

- **Aim, not turn speed (user, 2026-11-23).** The gyro air mouse (groups 1 and 3, with the 1€ filter and the speed-up Gain added the same day) drifted: the phone pointed at one place and the dot was somewhere else, and the same turn moved the dot a different distance at a different speed. Aim has no drift, because each position comes from the phone's current direction.
- **Two grips, chosen by the phone.** Held upright, the back of the phone points at the screen. Held like a TV remote, the back points at the floor, where yaw cannot be measured, so the top edge is used. The Reference picks the more level axis. In the spike the user held it like a remote (`axis top`).
- **Rotation matrix, not raw angles.** The browser angles have a gimbal lock exactly when the phone is upright (`beta` 90). The direction vector from the full rotation has no such point.
- **Numbers from the phone test.** 80 degrees for the width, 46 for the height, Smooth 0.75: the user said "smooth and easy to control".
- **Span_Scales 1.3 / 1 / 0.7 are starting values.** Drag Speed_Factors stay 0.5 / 1 / 2.
- **Orientation grant.** `deviceorientation` uses the `DeviceOrientationEvent` permission (`grants.tilt`). On iOS it is the same "Motion & Orientation" switch as the shake grant.
- **Fallback is a trackpad drag.** A pad drag moves the dot relatively, so a desktop browser or a phone without motion can still play. The game owns the pad element.
- **The game sends.** The Point_Input only reports the Point_Value. The game decides what to put in its `setInput` array.
