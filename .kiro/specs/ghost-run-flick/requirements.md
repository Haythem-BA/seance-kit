# Requirements Document

## Introduction

This spec adds a flick input to the phone controller of Séance Kit. A flick is a quick upward movement of the phone. The new Flick_Input lives in `kit/inputs/`, next to the Tilt_Input, Shake_Input and Tap_Input. It counts Jumps and sends the count to the Screen through the Send_Loop, so that a game can treat each jump as one action.

The flick detection is a pure Flick_Detector with no DOM and no timers. The caller passes in the time and each Motion_Reading. A thin wrapper reads `devicemotion` and the page. When the phone gives no usable motion, the Flick_Input falls back to counting taps anywhere on the page.

The criteria are tested with example-based unit tests on recorded sample arrays. The sample arrays cover four cases: a flick, a shake, a put-down and noise. This spec requires no property-based tests and no fast-check. The shake, tilt and tap behaviour of the existing inputs does not change.

Out of scope: which game uses the flick, the rules of any game, the screen-side reaction to a Jump, and tuning the constants on real phones beyond the starting values given here.

## Glossary

- **Phone**: A player's controller device (lobby-sync glossary).
- **Screen**: The big shared display (lobby-sync glossary).
- **Send_Loop**: The fixed-rate loop that sends the latest input value at 30 Hz (lobby-sync glossary).
- **Phone_Link**: The phone-side connection, with `setInput(v)` feeding the Send_Loop (controller glossary).
- **Input_Message**: The message the Send_Loop sends with the latest input value (lobby-sync glossary).
- **Grant**: One of the statuses "granted", "denied" or "not supported" (controller glossary).
- **Motion_Reading**: A `devicemotion` event that carries finite acceleration values (controller glossary). A valid Motion_Reading has finite `x`, `y` and `z` values in `accelerationIncludingGravity`.
- **Tilt_Input**, **Shake_Input**, **Tap_Input**: The existing phone inputs in `kit/inputs/` (controller glossary).
- **Start_Tap**: The "Touch to start" tap that requests the Grants (controller glossary).
- **Flick_Input**: The Inputs_Module part in `kit/inputs/` that counts Jumps and passes the Flick_Value to `Phone_Link.setInput`.
- **Flick_Detector**: The pure part of the Flick_Input. It takes the time and each Motion_Reading as arguments, and uses no DOM, timer, network or global state.
- **Gravity_Estimate**: The value the Flick_Detector holds: a low-pass of the `accelerationIncludingGravity` of the Motion_Readings, with a time constant of 0.4 s.
- **Spike**: For one Motion_Reading with acceleration `a`, and the Gravity_Estimate `g` from before that reading, the dot product of `(a − g)` with `g`, divided by the length of `g`. The Spike is 0 when `g` has length 0.
- **Down_Spike**: A Spike of −0.8 × FLICK_THRESHOLD or lower.
- **FLICK_THRESHOLD**: 6 m/s². A Spike of this value or higher starts a flick candidate.
- **Armed**: The state of the Flick_Detector in which it may start a flick candidate. The Flick_Detector starts Armed.
- **Flick**: A flick candidate that is Armed, outside the Flick_Cooldown and not cancelled by the Flick_Guard. In flick mode, one Flick is one Jump.
- **FLICK_COOLDOWN_MS**: 350 ms. The time after a Flick during which no further Flick is reported.
- **FLICK_DOWN_GUARD_MS**: 150 ms. The time before a flick candidate in which a Down_Spike cancels that candidate.
- **FLICK_SENSOR_WAIT_MS**: 1000 ms. The time after the Flick_Input starts within which the first valid Motion_Reading must arrive.
- **Flick_Guard**: The check that cancels a flick candidate when a Down_Spike falls within FLICK_DOWN_GUARD_MS before it.
- **Flick_Mode**: Either "flick", when Jumps come from Flicks, or "tap", when Jumps come from taps. The Flick_Mode is sent as `modeCode` in `v[1]`, using the codes given in Flick_Value.
- **Page_Tap**: A `pointerdown` event on the page.
- **Jump**: One step of the Jump_Counter: one Flick in flick mode, or one Page_Tap in tap mode.
- **Jump_Counter**: The number of Jumps since the Flick_Input started. It starts at 0 and only grows.
- **Flick_Value**: The number array `v = [jump, modeCode]`, where `jump` is the Jump_Counter and `modeCode` is 0 for Flick_Mode "flick" and 1 for Flick_Mode "tap". The Flick_Value is the `v` of the Input_Message. The Send_Loop's own `seq` stays on the Input_Message and is not part of the Flick_Value.

## Requirements

### Requirement 1: Flick detection

**User Story:** As a player, I want a quick upward flick of my phone to count as one jump, so that a game can use a jump as one action.

#### Acceptance Criteria

1. WHEN the Flick_Detector receives its first Motion_Reading, THE Flick_Detector SHALL set the Gravity_Estimate to the `accelerationIncludingGravity` of that reading. WHEN the Flick_Detector receives a later Motion_Reading, THE Flick_Detector SHALL move the Gravity_Estimate toward that reading by the factor dt / (0.4 s + dt), where dt is the time since the previous Motion_Reading.
2. WHEN the Flick_Detector receives a Motion_Reading, THE Flick_Detector SHALL compute the Spike from that reading's acceleration and the Gravity_Estimate from before that reading.
3. WHEN the Spike is at least FLICK_THRESHOLD (6 m/s²) and the Flick_Detector is Armed, THE Flick_Detector SHALL start a flick candidate at the time of that reading, subject to Requirements 2 and 3.
4. WHEN the Spike falls below 30 percent of FLICK_THRESHOLD (1.8 m/s²), THE Flick_Detector SHALL become Armed. WHILE the Flick_Detector is not Armed, THE Flick_Detector SHALL start no flick candidate.
5. WHEN a recorded flick sample array is fed to the Flick_Detector, THE Flick_Detector SHALL report exactly one Flick, at the time of the reading that first reaches FLICK_THRESHOLD. This criterion is tested with an example-based unit test on a recorded flick sample array.
6. WHEN a recorded noise sample array is fed to the Flick_Detector, in which no Spike reaches FLICK_THRESHOLD, THE Flick_Detector SHALL report no Flick. This criterion is tested with an example-based unit test on a recorded noise sample array.
7. WHEN a recorded flick sample array is fed to the Flick_Detector with the x, y and z values of every `accelerationIncludingGravity` negated, THE Flick_Detector SHALL report the same Flicks at the same times as for the original array, because the Spike depends only on the direction of the Gravity_Estimate. This criterion is tested with an example-based unit test.
8. THE Flick_Detector SHALL receive the time and each Motion_Reading as arguments, SHALL use no DOM, timer or network, and SHALL import nothing from `games/`.

### Requirement 2: Flick cooldown

**User Story:** As a player, I want one jump to count once, so that a single flick does not count as two jumps.

#### Acceptance Criteria

1. WHEN the Flick_Detector reports a Flick at time t, THE Flick_Detector SHALL report no further Flick before t plus FLICK_COOLDOWN_MS (350 ms).
2. WHILE the Flick_Cooldown runs, WHEN the Spike reaches FLICK_THRESHOLD, THE Flick_Detector SHALL report no Flick and SHALL keep the start of the Flick_Cooldown at the time of the last Flick.
3. WHEN a flick candidate arrives at least FLICK_COOLDOWN_MS after the last Flick, and the Flick_Detector is Armed, and Requirement 3 does not cancel the candidate, THE Flick_Detector SHALL report a Flick.

### Requirement 3: Flick-down guard

**User Story:** As a player, I want putting my phone down not to count as a jump, so that the Jump_Counter counts only real jumps.

#### Acceptance Criteria

1. WHEN the Spike is −0.8 × FLICK_THRESHOLD (−4.8 m/s²) or lower, THE Flick_Detector SHALL record the time of that reading as the time of the last Down_Spike.
2. IF a flick candidate starts at most FLICK_DOWN_GUARD_MS (150 ms) after the time of the last Down_Spike, THEN THE Flick_Detector SHALL cancel that candidate and report no Flick.
3. WHEN the Flick_Detector cancels a flick candidate, THE Flick_Detector SHALL start no Flick_Cooldown, SHALL NOT change the Jump_Counter, and SHALL stay not Armed until Requirement 1.4 applies.
4. WHEN a recorded put-down sample array is fed to the Flick_Detector, THE Flick_Detector SHALL report no Flick. This criterion is tested with an example-based unit test on a recorded put-down sample array.

### Requirement 4: Tap fallback

**User Story:** As a player whose phone gives no motion data or whose motion permission is denied, I want to jump by tapping the page, so that I can still play.

#### Acceptance Criteria

1. THE Flick_Input SHALL use the `devicemotion` Grant from the Start_Tap, which the Shake_Input also uses, and SHALL make no permission request of its own.
2. IF the `devicemotion` Grant is "denied" or "not supported", OR `DeviceMotionEvent` does not exist on the page, THEN THE Flick_Input SHALL set the Flick_Mode to "tap" when it starts, SHALL register no `devicemotion` listener, and SHALL keep the Flick_Mode at "tap" for the rest of its life.
3. IF the `devicemotion` Grant is "granted" and no valid Motion_Reading arrives within FLICK_SENSOR_WAIT_MS (1000 ms) after the Flick_Input starts, THEN THE Flick_Input SHALL set the Flick_Mode to "tap" when that wait ends and SHALL keep listening to `devicemotion`. THE Flick_Input SHALL NOT set the Flick_Mode to "tap" before that wait ends.
4. WHILE the Flick_Mode is "tap", WHEN the player makes a Page_Tap, THE Flick_Input SHALL count one Jump for that Page_Tap. Every Page_Tap SHALL count, including taps 0 ms apart, and no Page_Tap SHALL be merged or dropped.
5. WHILE the Flick_Mode is "tap", WHEN a valid Motion_Reading arrives, THE Flick_Input SHALL set the Flick_Mode to "flick", SHALL run that reading through the Flick_Detector, and SHALL NOT return to "tap". Page_Taps after that SHALL count no Jump.
6. WHEN the Flick_Input is stopped, THE Flick_Input SHALL remove its `devicemotion` and Page_Tap listeners, and SHALL count no Jump and send no Flick_Value after that.

### Requirement 5: Jump count sending and unchanged inputs

**User Story:** As a game on the Screen, I want the phone's latest Jump_Counter at a fixed rate, so that the Screen counts every Jump even when a message is lost.

#### Acceptance Criteria

1. WHEN a Jump happens, THE Flick_Input SHALL increase the Jump_Counter by exactly 1. The Jump_Counter SHALL start at 0 when the Flick_Input starts.
2. THE Flick_Input SHALL pass the latest Flick_Value, `v = [jump, modeCode]`, to `Phone_Link.setInput`, where `jump` is the Jump_Counter and `modeCode` is 0 for Flick_Mode "flick" and 1 for "tap". THE Flick_Input SHALL NOT set the `seq` of the Input_Message, which the Send_Loop sets.
3. THE Send_Loop SHALL send the latest Flick_Value at the fixed 30 Hz rate of the Send_Loop, never faster, and SHALL NOT send one Input_Message for each Jump. THE Send_Loop SHALL set the `seq` on each Input_Message, and that `seq` is not part of the Flick_Value.
4. THE Flick_Value SHALL carry the total Jump_Counter and not the change since the last message, so that the next Input_Message that arrives covers any Input_Message lost before it. The `seq` on the Input_Message is not part of the Flick_Value.
5. WHEN a recorded shake sample array is fed to the Flick_Detector, with large spikes in both directions as in the Spirit Board Medium's shake, THE Flick_Detector SHALL report at most one Flick in each FLICK_COOLDOWN_MS (350 ms) span, so that any two Flicks are at least 350 ms apart. This criterion is tested with an example-based unit test on a recorded shake sample array.
6. THE Shake_Input, Tilt_Input and Tap_Input SHALL keep their behaviour, and every existing test of them, including the shake patterns in `kit/inputs/shake.test.ts`, SHALL pass without change.
