# Requirements Document

## Introduction

This spec covers the phone controller of Séance Kit: `kit/inputs` (tilt, shake, tap, vote) and `kit/outputs` (sound, screen flash, tap haptics). It replaces the placeholder `clients/phone/test-pad.ts` with a Demo_Controller, adds Debug_Controls to the Screen_Client, and lets Phantoms send the same input messages as real phones.

It builds on the lobby-sync spec (`.kiro/specs/lobby-sync/requirements.md`). Terms such as Phone_Link, Send_Loop, Input_Message, Event_Message, Private_Message, Broadcast_Message, Max_Message_Size, Phantom, Server, Room, Player, Player_Id, Player_Name, Slot, Player list, Delay_Sample and Screen_Away_State keep the meaning they have there.

Inputs feed the Phone_Link. Tilt is the only continuous input and goes through `setInput` and the 30 Hz Send_Loop. Shake, tap and vote are one-off actions and go through `sendEvent` as Event_Messages. A screen-to-phone Signal is sound plus screen flash, never haptics. Haptics are only feedback for the player's own tap.

Known facts from real-phone tests that shape these requirements:

- iPhone: motion permission, audio unlock and haptics work only from a user tap.
- Android Chrome fires `deviceorientation` only when the reading changes, so a still phone sends about 0 Input_Messages per second. This is accepted (lobby-sync Requirement 7.4); the screen keeps the last value. For the same reason a still Android phone may send no `deviceorientation` or `devicemotion` reading in the first second. So a fallback shown after the Sensor_Wait keeps listening and switches to the sensor on the first reading (Requirements 1.13 and 2.10); otherwise the player would be stuck on the Drag_Pad or the Shake_Button for the whole game.
- Desktop Chrome has `DeviceOrientationEvent` but no sensor, so tilt falls back to a Drag_Pad.
- A phone can suspend the Web Audio context after sleep or a call, so sound may stop working after the Start_Tap.
- A phone tilted far can make the page rotate to landscape for a moment during play.

Out of scope: game rules, roles and which input each role gets, loading a game's `phone.ts`, counting votes, Phantom bot behaviour (deciding when to act), tilt calibration, remapping tilt axes for landscape, a manual switch between tilt and the Drag_Pad, audio files, sounds other than the Tap_Sound and the Signal_Sound, vibration on a Signal, and re-opening a vote after a reload or rejoin (up to each game).

Left to design: the names of the three Input_Modes, which `devicemotion` vector and which size measure the Shake_Threshold uses, the Shake_Threshold and Shake_Cooldown values, the Tap_Haptic duration, the Signal_Sound length and whether a new Signal_Sound cuts the old one, which DOM event counts as a tap (one choice for every Controller_Button), and the file that holds the Command_Builder and the Command_Parser.

## Glossary

- **Inputs_Module**: The code in `kit/inputs/`: Tilt_Input, Shake_Input, Tap_Input, Vote_Input, the Event_Builder, the Event_Parser and the Open_Vote_Rule.
- **Outputs_Module**: The code in `kit/outputs/`: Signal_Output, Tap_Sound, Tap_Haptic, Audio_Unlock and Audio_Resume.
- **Pure_Controller_File**: A file in `kit/inputs/` or `kit/outputs/` that holds functions listed in Requirement 13.2 and meets Requirement 13.8.
- **Phone_Client**: The Vite app in `clients/phone/` (lobby-sync glossary).
- **Screen_Client**: The Vite app in `clients/screen/` (lobby-sync glossary).
- **Phone_Link**: The phone-side connection in `kit/sync/phone-link.ts` (lobby-sync glossary). `setInput(v)` feeds the Send_Loop; `sendEvent(p)` sends one Event_Message right away and returns "sent" or "not sent".
- **Phantom**: A fake phone in `phantoms/` (lobby-sync glossary).
- **Start_Tap**: The "Touch to start" tap of lobby-sync Requirement 2, in `clients/phone/start-tap.ts`. Lobby-sync Requirement 2 sets no time limit for the Start_Tap requests; the time limits are the Start_Timeout and the Permission_Timeout defined here.
- **Grant**: One of the statuses "granted", "denied" or "not supported", as in lobby-sync Requirement 2.
- **Start_Timeout**: 3000 ms, the time after which an unsettled wake lock request or an unsettled Audio_Unlock counts as "denied" (`START_REQUEST_TIMEOUT_MS` in `start-tap.ts`). It does not apply to the two permission requests.
- **Permission_Timeout**: 30000 ms, the time after which an unsettled `DeviceOrientationEvent.requestPermission()` or `DeviceMotionEvent.requestPermission()` request counts as "denied" (`PERMISSION_REQUEST_TIMEOUT_MS` in `start-tap.ts`). It is longer than the Start_Timeout because the iOS permission prompt waits for the player to read and answer it.
- **Tilt_Input**: The Inputs_Module part that turns phone tilt, or Drag_Pad touches, into a Tilt_Value and passes the Tilt_Value to `Phone_Link.setInput`.
- **Tilt_Value**: An array `[x, y]` of two whole numbers in degrees, each from −90 to 90. `x` comes from `gamma` (left/right) and `y` from `beta` (front/back), in the device's own axes.
- **Real_Reading**: A `deviceorientation` event whose `beta` and `gamma` are both finite numbers.
- **Sensor_Wait**: 1000 ms, the time an input with a "granted" Grant waits for its first sensor reading before it first shows its fallback (the Drag_Pad or the Shake_Button). A first reading counts as arriving within the Sensor_Wait only if it arrives strictly less than 1000 ms after the input started. A first reading at 1000 ms or later arrives after the Sensor_Wait ends and is handled as the first reading in the "fallback-listening" Input_Mode (Requirements 1.13 and 2.10). The Sensor_Wait decides only when the fallback is first shown; the end of the Sensor_Wait does not stop listening to the sensor.
- **Input_Mode**: The state of the Tilt_Input or the Shake_Input, one of three. The names are examples; design may rename them.
  - "sensor": the input listens to its sensor (`deviceorientation` or `devicemotion`) and does not show its fallback. This includes the time before the Sensor_Wait ends.
  - "fallback-listening": the input shows its fallback because no reading arrived within the Sensor_Wait (Requirements 1.5 and 2.5) and still listens to its sensor. The first reading moves the input to "sensor" (Requirements 1.13 and 2.10).
  - "fallback-only": the input shows its fallback because the Grant is not "granted" (Requirements 1.4 and 2.4) and does not listen to its sensor. The input stays in "fallback-only" for its whole life.
  An input never moves from "sensor" to either fallback mode after a first reading, and never moves into "fallback-only" from another mode.
- **Drag_Pad**: A touch area that maps the touch position inside the area to a Tilt_Value. The centre maps to `[0, 0]`, the top-left corner to `[−90, −90]` and the bottom-right corner to `[90, 90]` (left and top are −90, right and bottom are +90), as in `dragToAngles` of the old `test-pad.ts`. This matches tilt: tilting the top of the phone away gives a negative `beta`, which is "up".
- **Shake_Input**: The Inputs_Module part that detects a shake from `devicemotion` readings and sends one Shake_Event per shake.
- **Motion_Reading**: A `devicemotion` event that carries finite acceleration values.
- **Shake_Threshold**: A fixed Inputs_Module constant: the acceleration size above which a Motion_Reading counts as a shake. Which `devicemotion` vector and which size measure are used, and the value, are chosen in design and tuned on real phones.
- **Shake_Cooldown**: A fixed Inputs_Module constant: the time after a Shake_Event produced from a Motion_Reading during which no further Shake_Event is produced from a Motion_Reading. The Shake_Cooldown applies only to Shake_Events from Motion_Readings, not to Shake_Button taps. The value is chosen in design.
- **Shake_Button**: The button the Shake_Input shows while the Shake_Input is in the "fallback-listening" or "fallback-only" Input_Mode.
- **Tap_Input**: The Inputs_Module part that shows one tap button and sends one Tap_Event per tap (for example the Keeper's heartbeat).
- **Vote_Input**: The Inputs_Module part that shows the choices of the Open_Vote and sends a Vote_Event when the player taps a choice.
- **Tap_Event**: The Event_Message payload `{ k: "tap" }`.
- **Shake_Event**: The Event_Message payload `{ k: "shake" }`.
- **Vote_Event**: The Event_Message payload `{ k: "vote", id, c }`: `id` is the Vote_Id and `c` is the index of the chosen Choice, a whole number from 0 to 7, counted from 0.
- **Input_Event**: A Tap_Event, a Shake_Event or a Vote_Event.
- **Vote_Id**: A whole number from 0 to 2^53 − 1 (the range of the lobby-sync `int` field kind), chosen by the screen, that names one vote.
- **Choice**: One option of a vote, given as a text label of 1 to 40 characters, counted as UTF-16 code units (the JavaScript string `length`).
- **Vote_Open_Command**: The screen-to-phone payload `{ k: "vote-open", id, ch }`: `id` is a Vote_Id and `ch` is a list of 1 to 8 Choices.
- **Vote_Close_Command**: The screen-to-phone payload `{ k: "vote-close", id }`.
- **Signal_Command**: The screen-to-phone payload `{ k: "signal" }`.
- **Screen_Command**: A Vote_Open_Command, a Vote_Close_Command or a Signal_Command, sent inside a Private_Message or a Broadcast_Message.
- **Open_Vote**: The vote whose Choices the Vote_Input shows: the last Vote_Open_Command received and not yet closed.
- **Same_Vote**: A Vote_Open_Command whose Vote_Id equals the Open_Vote's Vote_Id and whose Choices are identical to the Open_Vote's Choices: the same strings, in the same order.
- **Open_Vote_Rule**: The Inputs_Module function that returns the next Open_Vote from the current Open_Vote and one of: a Vote_Open_Command, a Vote_Close_Command, or a "joined" event. The Vote_Input and the Phantom both use the Open_Vote_Rule.
- **Event_Builder**: The Inputs_Module functions that build Input_Event payloads. The Phone_Client and the Phantom both use the Event_Builder.
- **Event_Parser**: The Inputs_Module function that turns a received Event_Message payload into a typed Input_Event or a rejection. Used by screen code.
- **Command_Builder**: The kit functions that build Screen_Command payloads. Used by screen code. The Command_Builder lives in the Inputs_Module or the Outputs_Module; the file is chosen in design.
- **Command_Parser**: The kit function that turns a received Private_Message or Broadcast_Message payload into a typed Screen_Command or a rejection. Used by the Phone_Client and the Phantom. The Command_Parser lives in the Inputs_Module or the Outputs_Module, never in `clients/`; the file is chosen in design.
- **Signal_Output**: The Outputs_Module part that plays the Signal_Sound and shows the Flash.
- **Signal_Sound**: A short sound made with the Web Audio API, played for a Signal_Command. Its length, and whether a new Signal_Sound cuts one still playing, are chosen in design.
- **Tap_Sound**: A short sound made with the Web Audio API, played for the player's own tap on the Tap_Input.
- **Flash**: The whole Phone_Client page lit in a bright colour for 300 ms.
- **Audio_Unlock**: The Start_Tap step that creates or resumes the Web Audio context inside the tap handler so that later sounds can play on iPhone.
- **Audio_Resume**: The Outputs_Module step that resumes the Web Audio context inside a Controller_Button tap (Requirement 7.9), so that sound works again after the phone suspended the context.
- **Audio_Running**: The state in which the Web Audio context exists and its `state` is `"running"`.
- **Sound_Status**: The sound Grant the Phone_Client currently shows. It starts as the sound Grant shown after the Start_Tap (Requirement 9.3) and changes only as in Requirements 7.4 and 7.10.
- **Tap_Haptic**: A short vibration feedback for the player's own tap: `navigator.vibrate` where it exists, else the iOS trick of clicking a `<label>` for a hidden `<input type="checkbox" switch>`, else nothing. The vibration duration is chosen in design.
- **Controller_Button**: The Tap_Input button, a Vote_Input Choice button, or the Shake_Button. Which DOM event counts as a tap is chosen in design, as one choice for every Controller_Button.
- **Demo_Controller**: The Phone_Client view shown after joining that replaces `test-pad.ts`. It shows the Tilt_Input, Shake_Input, Tap_Input and Vote_Input on one page.
- **Landscape**: The state in which the Phone_Client page's viewport is wider than it is tall. Portrait is every other state.
- **Upright_Note**: A short "turn your phone upright" note that the Phone_Client shows while the page is in Landscape.
- **Debug_Controls**: The Screen_Client controls shown while the Screen_Client page has the query parameter `debug=1`, used to send Screen_Commands and see received Input_Events.

## Requirements

### Requirement 1: Tilt input

**User Story:** As a player with the Guide role, I want to tilt my phone to move the pointer, so that I can steer the board from what the others say.

#### Acceptance Criteria

1. WHEN the Tilt_Input receives a Real_Reading, THE Tilt_Input SHALL pass to `Phone_Link.setInput` the Tilt_Value `[x, y]`, where `x` is `gamma` and `y` is `beta`. Each number SHALL first be clamped to −90..90 and then rounded to the nearest whole number. A number exactly halfway between two whole numbers SHALL be rounded toward +90 (45.5 becomes 46, −45.5 becomes −45).
2. THE Tilt_Input SHALL pass a Tilt_Value only in response to a Real_Reading (criterion 1) or a Drag_Pad touch (criterion 8). It SHALL pass every Tilt_Value through `Phone_Link.setInput` and SHALL NOT call `Phone_Link.sendEvent`, so that only the Send_Loop decides when an Input_Message is sent.
3. FOR ALL pairs of `gamma` and `beta` numbers, including NaN, Infinity and −Infinity, THE Tilt_Input value mapping SHALL return two whole numbers, each from −90 to 90, and SHALL map each non-finite number to 0. A result of −0 counts as 0.
4. IF the tilt Grant (`deviceorientation`) from the Start_Tap is "denied" or "not supported" when the Tilt_Input starts, THEN THE Tilt_Input SHALL show the Drag_Pad at start, without waiting for the Sensor_Wait, and SHALL register no `deviceorientation` listener (the "fallback-only" Input_Mode).
5. IF the tilt Grant is "granted" when the Tilt_Input starts and no Real_Reading arrives before the Sensor_Wait ends (1000 ms counted from the start), THEN THE Tilt_Input SHALL show the Drag_Pad when the Sensor_Wait ends and SHALL keep listening to `deviceorientation` (the "fallback-listening" Input_Mode). It SHALL NOT show the Drag_Pad before the Sensor_Wait ends.
6. WHEN the Tilt_Input receives its first Real_Reading before the Sensor_Wait ends, THE Tilt_Input SHALL keep using `deviceorientation` until the Tilt_Input is stopped. It SHALL NOT show the Drag_Pad, even if no further Real_Reading arrives. A first Real_Reading after the Sensor_Wait ends is handled by criterion 13.
7. WHILE the Drag_Pad is shown because of criterion 4 (the "fallback-only" Input_Mode), THE Tilt_Input SHALL keep showing the Drag_Pad until the Tilt_Input is stopped and SHALL pass no Tilt_Value from `deviceorientation`. While the Drag_Pad is shown because of criterion 5, the Drag_Pad stays only until the first Real_Reading, as in criterion 13.
8. WHEN the player puts a finger down on the Drag_Pad, or moves that finger before lifting it, THE Tilt_Input SHALL pass to `Phone_Link.setInput` the Tilt_Value of the finger position. The mapping SHALL be linear: the left edge gives `x` = −90 and the right edge gives `x` = 90, the top edge gives `y` = −90 and the bottom edge gives `y` = 90, and the centre gives `[0, 0]`. Each number SHALL be rounded as in criterion 1. A position outside the Drag_Pad SHALL be clamped to the value of the nearest edge.
9. WHEN the player lifts the finger from the Drag_Pad, or the browser cancels the touch, THE Tilt_Input SHALL pass no new Tilt_Value from the Drag_Pad until the next finger-down on the Drag_Pad. The last Tilt_Value stays in effect and is not reset to `[0, 0]`, until the next finger-down or, in the "fallback-listening" Input_Mode, until the Real_Reading of criterion 13.
10. WHEN the Tilt_Input is stopped, in any Input_Mode (including "fallback-listening", in which the Drag_Pad and the `deviceorientation` listener are both active), THE Tilt_Input SHALL remove its `deviceorientation` and Drag_Pad listeners and cancel a running Sensor_Wait. After that it SHALL pass no Tilt_Value and SHALL NOT newly show or hide the Drag_Pad for any later Real_Reading, touch or Sensor_Wait end.
11. IF the Tilt_Input receives a `deviceorientation` event that is not a Real_Reading, THEN THE Tilt_Input SHALL pass no Tilt_Value for that event and SHALL NOT count it as the first Real_Reading in criteria 5, 6 and 13, so that such an event neither keeps the Drag_Pad from being shown nor hides a shown Drag_Pad.
12. THE Tilt_Input SHALL map every Real_Reading with the device axes of criterion 1 (`gamma` to `x`, `beta` to `y`), whether the page is in Portrait or in Landscape, with no remapping for the page or screen orientation.
13. WHILE the Drag_Pad is shown because of criterion 5 (the "fallback-listening" Input_Mode), WHEN the Tilt_Input receives its first Real_Reading, THE Tilt_Input SHALL hide the Drag_Pad, remove its Drag_Pad listeners, and pass that Real_Reading's Tilt_Value to `Phone_Link.setInput` as in criterion 1. From then on the Tilt_Input SHALL use `deviceorientation` (the "sensor" Input_Mode) until the Tilt_Input is stopped and SHALL NOT show the Drag_Pad again, even if no further Real_Reading arrives. The last Drag_Pad Tilt_Value stays in effect until that Real_Reading.

### Requirement 2: Shake input

**User Story:** As a player with the Medium role, I want to shake my phone when it flashes, so that I can answer the secret signal.

#### Acceptance Criteria

1. WHILE the Shake_Input is listening to `devicemotion`, WHEN the Shake_Input receives a Motion_Reading whose acceleration size is greater than the Shake_Threshold, and either no earlier Shake_Event came from a Motion_Reading or at least the Shake_Cooldown has passed since the Motion_Reading that produced the last Shake_Event, THE Shake_Input SHALL send exactly one Shake_Event through `Phone_Link.sendEvent`.
2. IF the Shake_Input receives a Motion_Reading less than the Shake_Cooldown after the Motion_Reading that produced the last Shake_Event, THEN THE Shake_Input SHALL send no Shake_Event for that reading, and the Shake_Input SHALL measure the Shake_Cooldown from the last Shake_Event's reading without restarting it, whatever `Phone_Link.sendEvent` returned for that Shake_Event.
3. FOR ALL sequences of Motion_Readings with non-decreasing times, THE Shake_Input detector SHALL produce a Shake_Event at a reading if and only if the reading's acceleration size is greater than the Shake_Threshold and either no earlier Shake_Event exists in the sequence or the reading's time is at least the Shake_Cooldown after the time of the reading that produced the previous Shake_Event, so that any two Shake_Events are at least the Shake_Cooldown apart.
4. WHEN the Shake_Input starts and the Start_Tap shake Grant (`devicemotion`) is "denied" or "not supported", THE Shake_Input SHALL show the Shake_Button at start, SHALL register no `devicemotion` listener, and SHALL keep showing the Shake_Button for the rest of the Shake_Input's life (the "fallback-only" Input_Mode).
5. IF the Shake_Input starts with a "granted" shake Grant (`devicemotion`) and receives no Motion_Reading within the Sensor_Wait (1000 ms) from the start, THEN THE Shake_Input SHALL show the Shake_Button when the Sensor_Wait ends and SHALL keep listening to `devicemotion` (the "fallback-listening" Input_Mode). It SHALL NOT show the Shake_Button before the Sensor_Wait ends.
6. WHEN the player taps the Shake_Button, THE Shake_Input SHALL send one Shake_Event through `Phone_Link.sendEvent` during the same tap handler, once per tap, with no Shake_Cooldown applied to Shake_Button taps.
7. WHEN the Shake_Input is stopped, in any Input_Mode (including "fallback-listening", in which the Shake_Button and the `devicemotion` listener are both active), THE Shake_Input SHALL remove its `devicemotion`, Shake_Button and timer listeners, so that no Motion_Reading, no Shake_Button tap and no Sensor_Wait timer sends a Shake_Event, shows the Shake_Button or hides the Shake_Button after the stop.
8. WHEN the Shake_Input receives its first Motion_Reading within the Sensor_Wait, THE Shake_Input SHALL keep listening to `devicemotion` for the rest of the Shake_Input's life and SHALL not show the Shake_Button, even when no further Motion_Reading arrives. A first Motion_Reading after the Sensor_Wait ends is handled by criterion 10.
9. IF the Shake_Input receives a `devicemotion` event that is not a Motion_Reading, THEN THE Shake_Input SHALL send no Shake_Event for that event and SHALL not count that event as the first Motion_Reading in criteria 5, 8 and 10, so that such an event neither keeps the Shake_Button from being shown nor hides a shown Shake_Button.
10. WHILE the Shake_Button is shown because of criterion 5 (the "fallback-listening" Input_Mode), WHEN the Shake_Input receives its first Motion_Reading, THE Shake_Input SHALL hide the Shake_Button, remove its Shake_Button listeners, and run that Motion_Reading through the shake detector as in criterion 1. From then on the Shake_Input SHALL use shake detection (the "sensor" Input_Mode) until the Shake_Input is stopped and SHALL NOT show the Shake_Button again, even if no further Motion_Reading arrives.

### Requirement 3: Tap input

**User Story:** As a player with the Keeper role, I want to tap a heartbeat button, so that I can keep the candle alive.

#### Acceptance Criteria

1. WHEN the player taps the Tap_Input button, THE Tap_Input SHALL call `Phone_Link.sendEvent` exactly once with a Tap_Event built by the Event_Builder, during the same tap handler and before any `await`.
2. WHEN the player taps the Tap_Input button N times (N ≥ 1), THE Tap_Input SHALL call `Phone_Link.sendEvent` exactly N times, one call in each tap's own handler and in tap order. This holds for any time between taps, including taps 0 ms apart: no taps are merged, dropped, debounced or rate-limited, and no tap is passed to `Phone_Link.setInput`.
3. WHILE the Sound_Status is "granted", WHEN the player taps the Tap_Input button, THE Outputs_Module SHALL start exactly one Tap_Sound during the same tap handler, before any `await`. This holds whether `Phone_Link.sendEvent` returns "sent" or "not sent", and also while an earlier Tap_Sound is still playing.
4. IF the Sound_Status is not "granted" when the player taps the Tap_Input button, THEN THE Outputs_Module SHALL play no Tap_Sound, and THE Tap_Input SHALL still send the Tap_Event as in criterion 1.
5. IF `Phone_Link.sendEvent` returns "not sent" for a Tap_Event, THEN THE Tap_Input SHALL not retry or queue that Tap_Event, SHALL keep the Tap_Input button active, and SHALL send a new Tap_Event on the next tap as in criterion 1.
6. IF starting the Tap_Sound throws, THEN THE Outputs_Module SHALL catch the error, and THE Tap_Input SHALL still send the Tap_Event for that tap as in criterion 1.

### Requirement 4: Vote input

**User Story:** As a player, I want to vote on my phone from choices the screen sends, so that hidden-role games such as The Possessed can run a vote.

#### Acceptance Criteria

1. WHEN the Phone_Client receives a Vote_Open_Command in a Private_Message or a Broadcast_Message while there is no Open_Vote, THE Vote_Input SHALL make that vote the Open_Vote and show exactly one button per Choice, labelled with the Choice text, in the order of the `ch` list, and no other Choice buttons.
2. WHEN the Phone_Client receives a Vote_Open_Command that is not a Same_Vote while a vote is the Open_Vote, THE Vote_Input SHALL replace the Open_Vote with the new vote, show the Choice buttons of the new vote as in criterion 1, and show no Choice as marked. This holds both for a different Vote_Id and for an equal Vote_Id with different Choices.
3. WHEN the player taps a Choice button of the Open_Vote, including the Choice button that is already marked, THE Vote_Input SHALL call `Phone_Link.sendEvent` exactly once with a Vote_Event whose `id` is the Open_Vote's Vote_Id and whose `c` is that Choice's index, counted from 0.
4. WHEN `Phone_Link.sendEvent` returns "sent" for a Vote_Event, THE Vote_Input SHALL show that Choice button as marked and every other Choice button of the Open_Vote as not marked, so that at most one Choice button is marked at any time.
5. IF `Phone_Link.sendEvent` returns "not sent" for a Vote_Event, THEN THE Vote_Input SHALL leave the marked Choice as it was before the tap, including leaving no Choice marked if none was marked.
6. WHILE a vote is the Open_Vote, THE Vote_Input SHALL keep every Choice button of the Open_Vote enabled, including the marked one, so that the player can change the vote by tapping another Choice.
7. WHEN the Phone_Client receives a Vote_Close_Command whose Vote_Id equals the Open_Vote's Vote_Id, THE Vote_Input SHALL remove all Choice buttons, clear the marked Choice and clear the Open_Vote.
8. IF the Phone_Client receives a Vote_Close_Command and there is no Open_Vote or the Vote_Close_Command's Vote_Id differs from the Open_Vote's Vote_Id, THEN THE Vote_Input SHALL ignore the Vote_Close_Command and leave the Open_Vote, the Choice buttons and the marked Choice unchanged.
9. WHEN the Phone_Link emits "joined", THE Vote_Input SHALL clear the Open_Vote and the marked Choice and show no Choice buttons until the next Vote_Open_Command.
10. THE Vote_Input SHALL show each Choice label as literal text, so that characters such as `<`, `>` and `&` appear exactly as received and no HTML elements are created from a label.
11. WHEN the Phone_Client receives a Vote_Open_Command that is a Same_Vote, in a Private_Message or a Broadcast_Message, THE Vote_Input SHALL keep the Open_Vote, the Choice buttons and the marked Choice unchanged.
12. THE Vote_Input SHALL compute every change of the Open_Vote in criteria 1, 2, 7, 8, 9 and 11 with the Open_Vote_Rule.

### Requirement 5: Event payloads

**User Story:** As a game developer, I want fixed, small payloads for tap, shake and vote, so that screen code can read input events safely.

#### Acceptance Criteria

1. THE Event_Builder SHALL build a Tap_Event as exactly `{ k: "tap" }`, a Shake_Event as exactly `{ k: "shake" }`, and a Vote_Event as exactly `{ k: "vote", id, c }` from a given Vote_Id `id` and Choice index `c`. None of these payloads SHALL have any other field.
2. WHEN the Event_Parser receives the `p` value of an Event_Message that meets all of the following, THE Event_Parser SHALL return the typed Input_Event with the same field values. The value is a JSON object (not an array and not null). Its own fields are exactly the fields of one Input_Event shape, in any order. Its `k` is `"tap"`, `"shake"` or `"vote"`, matched case-sensitively. For a Vote_Event, `id` is a whole number from 0 to 2^53 − 1 (the range of the lobby-sync `int` field kind) and `c` is a whole number from 0 to 7.
3. IF the Event_Parser receives a payload that does not meet every condition of criterion 2, THEN THE Event_Parser SHALL return a rejection, distinguishable from every Input_Event, without throwing. Examples of such payloads: a non-object, an array, null, a missing field, an extra field, an unknown or wrongly cased `k`, or an `id` or `c` that is not a number, negative, fractional or out of range.
4. FOR ALL Input_Events that meet criterion 2, encoding the payload built by the Event_Builder as JSON text, decoding that text, and passing the result to the Event_Parser SHALL return an Input_Event deeply equal to the original (round-trip property).
5. FOR ALL JSON values, THE Event_Parser SHALL return either a typed Input_Event or a rejection, and SHALL NOT throw.
6. THE Phone_Client and the Phantom SHALL build every Input_Event payload passed to `Phone_Link.sendEvent` with the Event_Builder. On the Phone_Client this covers the Tap_Input, the Shake_Input (including the Shake_Button) and the Vote_Input. On the Phantom it covers `tap()`, `shake()` and `vote(id, c)`; the Phantom's raw `sendEvent(p)` of Requirement 12.8 is the only exception.
7. THE Event_Parser SHALL accept or reject a payload based only on the payload. It SHALL NOT check `id` against any Open_Vote or `c` against the Choice count of any vote.
8. IF the Event_Builder is asked to build a Vote_Event with an `id` that is not a whole number from 0 to 2^53 − 1, or a `c` that is not a whole number from 0 to 7, THEN THE Event_Builder SHALL throw an error and return no payload, so that every payload the Event_Builder returns is accepted by the Event_Parser.

### Requirement 6: Screen command payloads

**User Story:** As a game developer, I want fixed payloads for signals and votes sent by the screen, so that phones and Phantoms read them the same way.

#### Acceptance Criteria

1. THE Command_Builder SHALL build a Signal_Command as `{ k: "signal" }`, a Vote_Open_Command as `{ k: "vote-open", id, ch }` with `ch` holding the given Choices in the given order, and a Vote_Close_Command as `{ k: "vote-close", id }`, each payload having no fields other than the ones listed.
2. WHEN the Command_Parser receives a payload that is an object whose `k` is exactly "signal", "vote-open" or "vote-close", that has only the fields listed for that Screen_Command, a whole-number `id` from 0 to 2^53 − 1 where the shape has an `id`, and for a Vote_Open_Command a `ch` array of 1 to 8 strings that are each 1 to 40 characters long (UTF-16 code units), THE Command_Parser SHALL return the typed Screen_Command with the same field values and the same Choice order.
3. IF the Command_Parser receives any other payload, including a non-object, an array, `null`, a missing or unknown `k`, a missing field, an extra field, an `id` that is negative, not a whole number or greater than 2^53 − 1, or a `ch` that is not an array, is empty, has more than 8 entries, or has an entry that is not a string, is an empty string or is longer than 40 characters, THEN THE Command_Parser SHALL return a rejection without throwing.
4. IF the Phone_Client receives a Private_Message or Broadcast_Message payload that the Command_Parser rejects, THEN THE Phone_Client SHALL ignore the payload: it plays no Signal_Sound, shows no Flash, leaves the Open_Vote and the marked Choice unchanged, and shows no error.
5. FOR ALL valid Screen_Commands, parsing the payload built by the Command_Builder SHALL return a Screen_Command deeply equal to the original, including the order of the Choices (round-trip property).
6. FOR ALL JSON values, THE Command_Parser SHALL return a typed Screen_Command or a rejection without throwing.
7. IF the Command_Builder is asked to build a Vote_Open_Command or a Vote_Close_Command with an `id` that is not a whole number from 0 to 2^53 − 1, or a Vote_Open_Command with 0 Choices, more than 8 Choices, or a Choice that is not a string of 1 to 40 characters, THEN THE Command_Builder SHALL throw an error and return no payload, so that every payload the Command_Builder returns is accepted by the Command_Parser.

### Requirement 7: Signal output

**User Story:** As a player with the Medium role, I want my phone alone to flash and make a sound when the screen signals me, so that I get a secret cue the others do not see.

#### Acceptance Criteria

1. WHILE the Phone_Client is in Audio_Running, WHEN the Phone_Client receives a Signal_Command in a Private_Message, THE Signal_Output SHALL start the Signal_Sound once and show the Flash, both inside the handler of that message.
2. WHEN the Phone_Client receives a Signal_Command in a Broadcast_Message, THE Phone_Client SHALL ignore the Signal_Command: start no Signal_Sound, show no Flash and change no view.
3. WHILE a Flash is showing, WHEN the Phone_Client receives a Signal_Command in a Private_Message, THE Signal_Output SHALL start the Signal_Sound once more (subject to criterion 4) and keep the Flash shown with no gap until 300 ms after that latest Signal_Command.
4. IF the Phone_Client is not in Audio_Running when a Signal_Command arrives in a Private_Message (including when the browser has no Web Audio API or the Audio_Unlock failed), THEN THE Signal_Output SHALL show the Flash and start no Signal_Sound, and THE Phone_Client SHALL set the Sound_Status to "denied", except that a Sound_Status of "not supported" stays "not supported".
5. THE Signal_Output SHALL never call `navigator.vibrate` and never run the Tap_Haptic.
6. WHEN the Screen_Client sends a Signal_Command, THE Screen_Client SHALL change nothing on the Screen outside the Debug_Controls, so that the Screen does not show which Player was signalled or when.
7. WHEN 300 ms have passed since the latest Signal_Command received in a Private_Message, THE Signal_Output SHALL hide the Flash and leave the view under the Flash as it was before the Flash.
8. IF starting the Signal_Sound throws, THEN THE Signal_Output SHALL catch the error and still show the Flash for that Signal_Command.
9. WHERE the browser has the Web Audio API, WHEN the player taps a Controller_Button, THE Outputs_Module SHALL run the Audio_Resume inside that tap handler, before any `await`. A Drag_Pad finger-down, move or lift SHALL NOT run the Audio_Resume, because iOS does not count a finger-down as a user tap.
10. WHEN an Audio_Resume settles and the Phone_Client is then in Audio_Running, THE Phone_Client SHALL set the Sound_Status to "granted".
11. THE Signal_Output SHALL show the Flash for every Signal_Command received in a Private_Message, whatever the Sound_Status and whether or not the Signal_Sound starts.

### Requirement 8: Tap haptics

**User Story:** As a player, I want a small vibration when I tap a controller button, so that I feel that my tap counted.

#### Acceptance Criteria

1. WHEN the player taps a Controller_Button, THE Outputs_Module SHALL run the Tap_Haptic exactly once for that tap, inside the same tap handler that sends the Input_Event for that tap, before any `await`, whether `Phone_Link.sendEvent` returns "sent" or "not sent".
2. WHERE `navigator.vibrate` is a function, THE Tap_Haptic SHALL call `navigator.vibrate` once per tap with the Tap_Haptic duration and SHALL NOT click the hidden switch label. The Tap_Haptic duration is one whole number of milliseconds, greater than 0, fixed in design, and the same for every tap.
3. WHERE `navigator.vibrate` is not a function, THE Tap_Haptic SHALL click the `<label>` of a hidden `<input type="checkbox" switch>` once per tap.
4. IF running the Tap_Haptic throws, THEN THE Outputs_Module SHALL catch the error, show no error to the player, and handle the tap as it would without the error (Requirements 2.6, 3.1, 3.3 and 4.3 to 4.5).
5. THE Outputs_Module SHALL NOT run the Tap_Haptic for anything other than a Controller_Button tap. This includes received Screen_Commands, Phone_Link events, Drag_Pad touches, Shake_Events detected from Motion_Readings, and the Start_Tap.
6. WHEN the player taps Controller_Buttons N times, THE Outputs_Module SHALL run the Tap_Haptic N times, once per tap, without merging or skipping taps.
7. WHEN the Tap_Haptic clicks the hidden switch label, THE Phone_Client SHALL show no visible change. THE Phone_Client SHALL also not count the click as a Controller_Button tap, so the click sends no extra Input_Event and plays no extra Tap_Sound or Tap_Haptic. On browsers without switch support, this click is the "else nothing" case of the Tap_Haptic glossary entry.

### Requirement 9: Start tap changes

**User Story:** As a player, I want the one "Touch to start" tap to also set up shake and sound, so that every controller part works on my phone after that tap.

#### Acceptance Criteria

1. WHEN the player taps "Touch to start", THE Phone_Client SHALL call `DeviceMotionEvent.requestPermission()` on browsers that provide `DeviceMotionEvent.requestPermission`. The call SHALL happen in the same tap handler as the `DeviceOrientationEvent.requestPermission()` call of lobby-sync Requirement 2.2, before any `await` in that handler.
2. WHEN the player taps "Touch to start", THE Phone_Client SHALL start the Audio_Unlock in the same tap handler as the permission calls of criterion 1 and lobby-sync Requirement 2.2, before any `await` in that handler.
3. WHEN every Start_Tap request has either settled or reached its own time limit (the Permission_Timeout for the tilt and shake permission requests, the Start_Timeout for the wake lock request and the Audio_Unlock), THE Phone_Client SHALL show exactly one Grant for each of four labelled items: tilt (`deviceorientation`, which replaces the "motion" status of lobby-sync Requirement 2.4), shake (`devicemotion`), wake lock, and sound. All four Grants SHALL be shown no later than one Permission_Timeout after the tap. WHILE a permission prompt is still open after the Start_Timeout, THE Phone_Client SHALL already count a wake lock request or an Audio_Unlock that has not settled as "denied", so that the wake lock and sound Grants are decided by the Start_Timeout and do not wait for the Permission_Timeout.
4. WHERE `DeviceMotionEvent` exists without `requestPermission`, THE Phone_Client SHALL show "granted" for shake, whether or not any Motion_Reading arrives later.
5. IF the browser has no `DeviceMotionEvent`, THEN THE Phone_Client SHALL show "not supported" for shake.
6. IF the browser has no Web Audio API (neither `AudioContext` nor the prefixed `webkitAudioContext`), THEN THE Phone_Client SHALL show "not supported" for sound.
7. IF the `devicemotion` permission request resolves with any result other than granted, rejects, throws, or has not settled within the Permission_Timeout, THEN THE Phone_Client SHALL show "denied" for shake, and SHALL keep showing "denied" for shake even if the request settles after the Permission_Timeout. The same rule applies to the `deviceorientation` permission request and the tilt Grant: IF the `DeviceOrientationEvent.requestPermission()` request resolves with any result other than granted, rejects, throws, or has not settled within the Permission_Timeout, THEN THE Phone_Client SHALL show "denied" for tilt, and SHALL keep showing "denied" for tilt even if the request settles after the Permission_Timeout.
8. WHEN all four Grants are shown, which can be up to one Permission_Timeout after the tap, THE Phone_Client SHALL go on as in lobby-sync Requirement 2.8 whatever the four Grants are, with the "Touch to start" tap as the only tap asked for.
9. WHEN the Audio_Unlock settles within the Start_Timeout and the Phone_Client is then in Audio_Running, THE Phone_Client SHALL show "granted" for sound.
10. IF the Audio_Unlock rejects, throws, has not settled within the Start_Timeout, or settles with the Phone_Client not in Audio_Running, THEN THE Phone_Client SHALL show "denied" for sound, and a late settling of the Audio_Unlock after the Start_Timeout SHALL NOT change the shown sound Grant. After the Start_Tap, the Sound_Status changes only as in Requirements 7.4 and 7.10.

### Requirement 10: Demo controller

**User Story:** As a kit developer, I want one phone page that shows every input, with the outputs triggered by taps on the page or from the screen's Debug_Controls, so that I can test the controller on real phones before any game exists.

#### Acceptance Criteria

1. WHEN the Phone_Link emits "joined", THE Phone_Client SHALL show the Demo_Controller as one view that contains, at the same time and with no other view needed to reach them (scrolling within the view is allowed), the Tilt_Input, the Shake_Input, the Tap_Input, the Vote_Input with no Choice buttons until the next Vote_Open_Command (Requirement 4.9), and a delay display that shows a placeholder for "no Delay_Sample yet" in place of a number until the first Delay_Sample after that "joined".
2. WHILE the Demo_Controller is shown, WHEN the Phone_Link emits a Delay_Sample, THE Demo_Controller SHALL replace the shown delay value with that Delay_Sample rounded to the nearest whole ms.
3. WHEN the Phone_Client replaces the Demo_Controller with any other view (the join form, the "Joining…" view, the "Reconnecting…" view, or the kicked, replaced or room-closed view), THE Phone_Client SHALL stop the Tilt_Input and the Shake_Input of that Demo_Controller as defined in Requirements 1.10 and 2.7. The Screen_Away_State overlay does not replace the Demo_Controller and does not stop these inputs.
4. WHEN the Phone_Link emits "joined" after an earlier "joined" on the same page load, THE Phone_Client SHALL stop the Tilt_Input and the Shake_Input of the earlier Demo_Controller, if they are still running, before it starts the inputs of the new Demo_Controller, and SHALL start the new inputs with the Grants of the page's one Start_Tap without showing the Start_Tap again.
5. THE Phone_Client SHALL have at most one running Tilt_Input and at most one running Shake_Input at any time, so that at most one `deviceorientation` listener and at most one `devicemotion` listener from the Demo_Controller are registered.
6. THE project SHALL contain no `clients/phone/test-pad.ts`, no `clients/phone/test-pad.test.ts`, and no source or test file that imports `test-pad.ts`.
7. WHILE the Phone_Client page is in Landscape, THE Phone_Client SHALL show the Upright_Note.
8. WHILE the Upright_Note is shown, THE Phone_Client SHALL keep every shown Controller_Button and the Drag_Pad, if shown, visible and usable, and SHALL keep the Tilt_Input, the Shake_Input, the Tap_Input and the Vote_Input running without stopping, pausing or restarting them, so that Tilt_Values keep flowing unchanged when a far tilt makes the page rotate to Landscape for a moment. The Upright_Note does not change any Input_Mode; a switch from a fallback to the sensor (Requirements 1.13 and 2.10) happens as usual while the Upright_Note is shown.
9. WHEN the Phone_Client page changes from Landscape to Portrait, THE Phone_Client SHALL hide the Upright_Note and leave every input running as before.
10. WHILE the Demo_Controller is shown, THE Demo_Controller SHALL show the current Sound_Status.

### Requirement 11: Screen debug controls

**User Story:** As a kit developer, I want screen buttons to send signals and test votes and to see incoming events, so that I can try the controller end to end.

#### Acceptance Criteria

1. WHILE the Screen_Client page has the query parameter `debug` with the value `1`, THE Screen_Client SHALL show a "Signal" button next to each Player whose Player list status is `"connected"`, and no "Signal" button next to a Player whose status is `"dropped"` or `"unknown"`.
2. WHEN the host presses a Player's "Signal" button, THE Screen_Client SHALL send exactly one Private_Message with a Signal_Command, addressed to that Player's Player_Id.
3. WHILE the Screen_Client page has the query parameter `debug` with the value `1`, THE Screen_Client SHALL show an "Open test vote" button and a "Close vote" button.
4. WHEN the host presses "Open test vote" while at least 1 Player has the status `"connected"`, THE Screen_Client SHALL send exactly one Broadcast_Message with a Vote_Open_Command built by the Command_Builder. The Vote_Id SHALL be 1 for the first Vote_Open_Command sent since the page loaded, and 1 higher than the previous Vote_Open_Command's Vote_Id for each later one. The Choices SHALL be the Player_Names of the Players whose status is `"connected"` at the moment of the press, unchanged and in ascending Slot order. Every valid Player_Name fits in a Choice: at most 16 grapheme clusters and 64 UTF-8 bytes (lobby-sync glossary) allow at most 40 UTF-16 code units (16 one-byte characters plus 24 two-byte characters).
5. IF the host presses "Open test vote" while no Player has the status `"connected"`, THEN THE Screen_Client SHALL send no Vote_Open_Command and SHALL leave the next Vote_Id unchanged.
6. WHEN the host presses "Close vote" after at least 1 Vote_Open_Command has been sent since the page loaded, THE Screen_Client SHALL send exactly one Broadcast_Message with a Vote_Close_Command whose Vote_Id equals the Vote_Id of the most recent Vote_Open_Command sent. This holds even if a Vote_Close_Command for that Vote_Id was already sent.
7. WHILE the Screen_Client page has the query parameter `debug` with the value `1`, THE Screen_Client SHALL show up to 10 of the Input_Events that the Event_Parser accepted since the page loaded, newest first. When fewer than 10 have been accepted, it SHALL show all of them. Each entry SHALL show the sender's Player_Name as plain text, taken from the Player list when the Input_Event arrived. Each entry SHALL also show the event kind (`"tap"`, `"shake"` or `"vote"`), and for a Vote_Event the Vote_Id and the Choice index.
8. WHILE the Screen_Client page does not have the query parameter `debug` with the value `1` (the parameter is missing or has any other value), THE Screen_Client SHALL show no Debug_Controls.
9. IF the host presses "Close vote" before any Vote_Open_Command has been sent since the page loaded, THEN THE Screen_Client SHALL send no Vote_Close_Command.
10. IF the Event_Parser rejects a received Event_Message payload, THEN THE Screen_Client SHALL add no entry to the Input_Event list from criterion 7 and SHALL leave the shown entries unchanged.

### Requirement 12: Phantom inputs

**User Story:** As a kit developer, I want Phantoms to tilt, shake, tap and vote, so that tests and the later solo mode can stand in for real players.

#### Acceptance Criteria

1. WHEN test code calls `tilt(x, y)` on a Phantom with any two numbers, including non-finite numbers, THE Phantom SHALL pass to `Phone_Link.setInput` the Tilt_Value that the Tilt_Input value mapping (Requirements 1.1 and 1.3) returns for `x` and `y`, and SHALL send no Input_Message itself, so that only the Send_Loop decides when the Input_Message is sent.
2. WHEN test code calls `shake()`, `tap()` or `vote(id, c)` on a Phantom, THE Phantom SHALL call `Phone_Link.sendEvent` exactly once with the Shake_Event, Tap_Event or Vote_Event built by the Event_Builder (using the given `id` and `c` for a Vote_Event), and SHALL return the "sent" or "not sent" result of that call unchanged.
3. THE Phantom SHALL send, for each of `tilt`, `shake`, `tap` and `vote`, the same message type and payload that the Phone_Client sends for the same input: an Input_Message whose value equals the Tilt_Value for `tilt`, and an Event_Message whose payload equals the Event_Builder payload for `shake`, `tap` and `vote`, with no extra field that marks the sender as a Phantom.
4. WHEN the Phantom receives a Private_Message whose payload the Command_Parser accepts as a Signal_Command, THE Phantom SHALL add 1 to a signal count that test code can read and that starts at 0 when the Phantom is created.
5. WHEN the Phantom receives a Vote_Open_Command or a Vote_Close_Command in a Private_Message or a Broadcast_Message, or the Phantom's Phone_Link emits "joined", THE Phantom SHALL update its Open_Vote with the Open_Vote_Rule, by the Open_Vote rules of Requirement 4 (4.1, 4.2, 4.7, 4.8, 4.9 and 4.11), without the parts about showing buttons or marking a Choice. A Same_Vote leaves the Phantom's Open_Vote unchanged.
6. THE Phantom SHALL expose its Open_Vote to test code as the Open_Vote's Vote_Id and its list of Choices in list order, or as no Open_Vote while none is open (after creation, after "joined", and after a matching Vote_Close_Command).
7. IF the Phantom receives a Signal_Command in a Broadcast_Message, or a Private_Message or Broadcast_Message payload that the Command_Parser rejects, THEN THE Phantom SHALL leave the signal count and the Open_Vote unchanged and SHALL not throw.
8. THE Phantom SHALL keep its raw `setInput(v)` and `sendEvent(p)`, which pass `v` and `p` to the Phone_Link unchanged without the Tilt_Input value mapping or the Event_Builder, so that tests can send broken values and payloads on purpose.
9. IF test code calls `vote(id, c)` with an `id` or `c` that the Event_Builder rejects (Requirement 5.8), THEN THE Phantom SHALL let the Event_Builder's error reach the caller and SHALL NOT call `Phone_Link.sendEvent`.
10. WHEN the Phantom's Phone_Link emits "joined", THE Phantom SHALL keep its signal count unchanged, so that the count covers every Signal_Command since the Phantom was created.
11. THE Phantom SHALL take the Tilt_Input value mapping, the Event_Builder, the Command_Parser and the Open_Vote_Rule from the Pure_Controller_Files, so that the Phantom and the Phone_Client share one implementation of each.

### Requirement 13: Module boundaries and tests

**User Story:** As a kit developer, I want the controller code to follow the repo rules and be tested in Node, so that games can rely on it.

#### Acceptance Criteria

1. THE Inputs_Module and the Outputs_Module SHALL import only files inside `kit/` and no packages, so that they import nothing from `games/`, `clients/`, `phantoms/`, `server/` or `spike/`.
2. THE Inputs_Module and the Outputs_Module SHALL provide the following as functions that take the current time in ms, sensor readings and Grants as arguments and return the same result for the same arguments: the Tilt_Value mapping (Requirements 1.1 and 1.3), the Drag_Pad mapping (Requirement 1.8), the fallback decision (which returns the Input_Mode of the Tilt_Input or the Shake_Input from the Grant, the time of the first reading if any, and the current time, both times counted in ms from the input's start, as in Requirements 1.4 to 1.7, 1.13, 2.4, 2.5, 2.8 and 2.10: "fallback-only" for a Grant other than "granted"; for a "granted" Grant, "sensor" when the first reading came before the current time, "sensor" when there is no such reading and the current time is less than 1000 ms, and "fallback-listening" when there is no such reading and the current time is 1000 ms or more. A first reading counts only for current times after the reading's time, so that the result is the Input_Mode in which a reading or a Sensor_Wait end at the current time is handled), the shake detector (Requirements 2.1 to 2.3), the Event_Builder, the Event_Parser, the Command_Builder, the Command_Parser, and the Open_Vote_Rule (Requirements 4.1, 4.2, 4.7, 4.8, 4.9 and 4.11).
3. THE project SHALL include Vitest unit tests, each in a `<name>.test.ts` file in the same folder as the `<name>.ts` file it tests, that cover:
   - the Tilt_Value mapping: the clamping and rounding of Requirement 1.1 and the property of Requirement 1.3;
   - the Drag_Pad mapping: the centre and the four corners of Requirement 1.8;
   - the fallback decision, for both the tilt and the shake use of it: "denied" and "not supported" Grants return "fallback-only" at 0 ms, at 1000 ms and later, with and without a reading; a "granted" Grant with a first reading at 999 ms returns "sensor" at 1000 ms and every later time checked; a "granted" Grant with no reading returns "sensor" at 999 ms and "fallback-listening" at 1000 ms and later; a "granted" Grant with a first reading at exactly 1000 ms (too late) returns "fallback-listening" at 1000 ms and "sensor" after it; a "granted" Grant with a first reading after the Sensor_Wait ends (for example at 5000 ms) returns "fallback-listening" from 1000 ms up to and including 5000 ms and "sensor" at every later time checked (for example 5001 ms and 60000 ms), so that there is no switch back;
   - the shake detector: Requirements 2.1 and 2.2 and the property of Requirement 2.3;
   - the Event_Parser: one rejected payload each for an unknown `k`, an extra field, a missing field, a negative or non-whole `id`, and a negative or non-whole `c`, plus the properties of Requirements 5.4 and 5.5;
   - the Event_Builder: one thrown error each for a negative, non-whole and too-large `id`, and for a `c` of −1 and of 8 (Requirement 5.8);
   - the Command_Parser: one rejected payload each for an unknown `k`, an extra field, a missing field, a negative or non-whole `id`, an empty `ch`, a `ch` of 9 Choices, a `ch` that contains an empty string, and a `ch` that contains a 41-character label, plus the properties of Requirements 6.5 and 6.6;
   - the Command_Builder: one thrown error each for a negative, non-whole and too-large `id`, 0 Choices, 9 Choices, an empty label and a 41-character label (Requirement 6.7);
   - the Open_Vote_Rule: opening with no Open_Vote, a different Vote_Id, an equal Vote_Id with different Choices (mark cleared), a Same_Vote (Open_Vote and mark kept), a matching and a non-matching Vote_Close_Command, a Vote_Close_Command with no Open_Vote, and "joined".
   Each property test SHALL run at least 100 generated cases.
4. THE project SHALL include Vitest tests in `tests/` that start the Server in Node on a free local port and connect a fake screen client and at least 2 Phantoms to one Room. For each of the Phantom calls `tap()`, `shake()` and `vote(id, c)`, the tests SHALL check that the fake screen client receives exactly one Event_Message from that Phantom's Player_Id, and that the Event_Parser accepts its payload and returns an Input_Event equal to the one the Phantom built.
5. THE project SHALL pass `tsc --noEmit` and `vitest --run`, each run from the repository root, with exit code 0 and with none of the tests of criteria 3, 4, 6, 7 and 10 skipped.
6. THE project SHALL include a Vitest test in `tests/` in which the fake screen client sends a Private_Message with a Signal_Command addressed to one of 2 connected Phantoms and then a Broadcast_Message. After both Phantoms have received the Broadcast_Message, the test SHALL check that the addressed Phantom's signal count is 1 and the other Phantom's signal count is 0.
7. THE project SHALL include a Vitest test in `tests/` in which the fake screen client sends a Broadcast_Message with a Vote_Open_Command to at least 2 connected Phantoms. The test SHALL check that each Phantom's Open_Vote then has that Vote_Id and the same Choices in the same order.
8. THE files that hold the functions of criterion 2 SHALL reference none of `document`, `window`, `navigator`, `WebSocket`, `fetch`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Date.now` or `performance.now`, so that Vitest can load and run them in its Node environment.
9. THE files in `phantoms/` SHALL import only from `kit/sync/`, from the Pure_Controller_Files, and from `phantoms/`, and SHALL import no other file of `kit/inputs/` or `kit/outputs/`.
10. THE import-rule test `tests/imports.test.ts` SHALL list the Pure_Controller_Files, SHALL check that each listed file exists and references none of the names of criterion 8, SHALL accept an import from `phantoms/` of a listed file, and SHALL report a violation for an import from `phantoms/` of any other file in `kit/inputs/` or `kit/outputs/`, with one fake-import case for each of the last two checks.
