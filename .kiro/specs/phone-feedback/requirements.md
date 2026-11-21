# Requirements Document

## Introduction

This spec adds game feedback to the Game_Phone of Ghost Run and Spirit Board. On a game moment, the phone plays a short sound and, where the decision below allows it, a short vibration, the way a game controller does. A new kit module `kit/outputs/feedback.ts` provides the two calls, `buzz` and `sound`. A Mute_Toggle on the phone silences them. The spec reuses the messages the phone already receives. It adds one new game message, `clean`, for Ghost Run's clean wave.

Sound is the primary cue for every moment. A vibration is an extra that no game state or message depends on. The spec does not change the game rules, and it adds no protocol message type to `kit/sync/messages.ts`.

## Glossary

- **Feedback_Module**: The new kit file `kit/outputs/feedback.ts`. It exports `buzz` and `sound`, and nothing else game-specific.
- **Buzz_Pattern**: An array of one to 8 whole numbers, each from 0 to 1000. Odd entries are vibration on-times and even entries are off-times, in ms, as `navigator.vibrate` reads them.
- **Sound_Name**: One of the four names `"thud"`, `"tick"`, `"chime"` and `"moan"`. The Feedback_Module makes each one with Web Audio nodes.
- **Vibration_API**: The browser function `navigator.vibrate`. iPhone Safari has none.
- **Mute_Toggle**: The button on the Game_Phone that turns every sound and buzz of this spec on or off.
- **Muted**: The state in which the Mute_Toggle is pressed to silence sounds and buzzes.
- **Scare_Buzz**: The existing buzz `[200, 100, 400]` of spirit-board-look Requirement 21.7, sent on a Lost Phase to Android Game_Phones that show a Role_View or the Watcher_View.
- **Screen_Moment**: A game moment that the Screen or the Round_Host decides, such as a snag, a clean wave, an end of round or a win.
- **Clean_Message**: A new game message, `{ k: "clean" }`, sent privately by the Ghost Run Round_Host to a ghost whose wave ends with no snag.
- **Phase_Message**: The existing `phase` game message, with field `ph` set to `"lobby"`, `"won"` or `"lost"`.
- **Round_End_Message**: The existing Ghost Run `round-end` message, sent to all phones, with field `outcome` set to `"ESCAPED"` or `"LOST"`.
- **Flash_Guard**: The pure function of each game that limits the visual flashes of its display (spirit-board-look Requirement 4).

## Requirements

### Requirement 1: Feedback module

**User Story:** As a player, I want my phone to buzz and click on game moments, so that I feel the game without looking at my phone.

#### Acceptance Criteria

1. THE Feedback_Module SHALL export one `buzz` function that takes a Buzz_Pattern, and one `sound` function that takes a Sound_Name.
2. WHEN `buzz` is called with a Buzz_Pattern whose total length is at most 1000 ms, THE Feedback_Module SHALL call the Vibration_API with that pattern once.
3. IF `buzz` is called with a Buzz_Pattern whose total length is above 1000 ms, THEN THE Feedback_Module SHALL make no vibration and show no error.
4. IF the Vibration_API is not a function or throws, THEN THE Feedback_Module SHALL make no vibration, show no error and return to its caller normally.
5. THE Feedback_Module SHALL NOT use the iOS Switch_Click (the hidden checkbox switch of `kit/outputs/haptic.ts`) in `buzz` or in `sound`.
6. WHEN `sound` is called, THE Feedback_Module SHALL play the named sound once with Web Audio nodes, with no audio file, and the sound SHALL end within 1000 ms of its start.
7. IF the page has not yet run its audio unlock on the first tap, OR the audio context is missing or not running, THEN THE Feedback_Module SHALL play no sound and show no error.

### Requirement 2: Mute toggle

**User Story:** As a player, I want to turn the phone's game sounds and buzzes off, so that I can play quietly in a shared room.

#### Acceptance Criteria

1. WHILE the Game_Phone shows any view after the Start_Tap, THE Game_Phone SHALL show the Mute_Toggle in a fixed place inside the safe area of the page.
2. THE Mute_Toggle SHALL show the text "Sound on" while the phone is not Muted and "Sound off" while it is Muted, and SHALL expose its pressed state to assistive technology.
3. WHEN the player presses the Mute_Toggle, THE Game_Phone SHALL switch between Muted and not Muted, and while Muted THE Game_Phone SHALL play no sound and make no vibration from Requirements 1, 3 and 4, including the existing game sounds and the Scare_Buzz.
4. WHILE Muted, THE Game_Phone SHALL keep every visual flash that its game requires, because the Mute_Toggle silences sound and buzzes only.
5. THE Game_Phone SHALL store the Muted state in `localStorage` under one key, and SHALL read it when the page loads. The default, when no value is stored, SHALL be not Muted.
6. IF `localStorage` is missing, or a read or write throws, THEN THE Game_Phone SHALL keep the Muted state in memory for that page load and show no error.
7. THE Mute_Toggle SHALL be at least 44 × 44 CSS pixels, and its text SHALL show in full, with no cut-off and no overlap with another part of the view, at page widths of 320 CSS pixels and 390 CSS pixels in portrait.

### Requirement 3: Ghost Run moments

**User Story:** As a ghost in Ghost Run, I want my phone to react when I snag, when the team clears a wave, and when the round ends, so that I know what happened without looking up.

#### Acceptance Criteria

1. WHEN a Ghost Run Game_Phone receives a `snag` message, THE Game_Phone SHALL run `buzz` with the snag Buzz_Pattern `[100]` and call `sound` with `"thud"`, both in the same message handler, and SHALL keep its existing flash.
2. WHEN a Ghost Run Game_Phone receives a Clean_Message, THE Game_Phone SHALL call `sound` with `"tick"` once and SHALL make no vibration.
3. WHEN a Game_Phone receives a Round_End_Message with `outcome` set to `"ESCAPED"`, THE Game_Phone SHALL run `buzz` with the happy Buzz_Pattern `[60, 60, 60, 60, 200]` and call `sound` with `"chime"`, both in the same message handler.
4. WHEN a Game_Phone receives a Round_End_Message with `outcome` set to `"LOST"`, THE Game_Phone SHALL run `buzz` with the low Buzz_Pattern `[600]` and call `sound` with `"moan"`, both in the same message handler.
5. WHEN a Round_End_Message has any other `outcome`, THE Game_Phone SHALL play no sound and make no vibration for it.
6. WHEN a ghost's wave ends with no snag for that ghost, THE Ghost Run Round_Host SHALL send that ghost exactly one private Clean_Message, and SHALL send no Clean_Message to a player who is not a ghost.

### Requirement 4: Spirit Board moments

**User Story:** As a player of Spirit Board, I want my phone to react when the spirit is named and when the candle dies, so that the team feels each step of the round.

#### Acceptance Criteria

1. WHEN a Spirit Board Game_Phone receives a Phase_Message with `ph` set to `"won"`, THE Game_Phone SHALL run `buzz` with the happy Buzz_Pattern `[60, 60, 60, 60, 200]` and call `sound` with `"chime"`, both in the same message handler.
2. WHEN a Spirit Board Game_Phone that shows a Role_View or the Watcher_View receives a Phase_Message with `ph` set to `"lost"`, THE Game_Phone SHALL run the Scare_Buzz through `buzz` once, and SHALL play no other sound or buzz from this spec for that message. The candle dies in the same message as the jump scare, so no separate low buzz is added.
3. WHEN a Spirit Board Game_Phone receives a `wrong`, `beat` or `signal` message, or an `intensity` message, THE Game_Phone SHALL make no vibration for it, as spirit-board-look Requirement 21.3 says.

### Requirement 5: Safety and limits

**User Story:** As a player, I want the feedback to be safe, short and never stuck, so that it never breaks the game or the phone.

#### Acceptance Criteria

1. THE Feedback_Module SHALL start no vibration or sound that repeats by itself, and every call of `buzz` or `sound` SHALL end on its own within 1000 ms.
2. THE Game_Phone SHALL add no new visual flash or brightness effect for this spec, and every existing flash SHALL stay under the Flash_Guard of its game (spirit-board-look Requirement 4 for Spirit Board).
3. WHILE the Game_Phone is Muted, or the Vibration_API or the audio context is missing, THE Game_Phone SHALL run the feedback calls as no-ops with no error, and SHALL keep every view and input working.
4. FOR EVERY Screen_Moment in Requirements 3 and 4, THE game state and the game messages SHALL NOT depend on whether a buzz was run, so that a phone without vibration plays the same game.
5. THE changes of this spec SHALL NOT change `games/spirit-board/rules/` or `games/spirit-board/host/`, SHALL add no message type to `MESSAGES` in `kit/sync/messages.ts`, and SHALL add only the game message value `clean` (Requirement 3.6).

## Decisions

- **Mute scope.** The Mute_Toggle silences all sounds and buzzes of the Game_Phone, including the existing Thump, Chime, Whisper, Rumble, Sting and Scare_Buzz. Flashes stay on. The default is not Muted.
- **Ticks are sound-only on screen moments.** The iOS Switch_Click only works inside the player's own tap (tech rule). So the clean-wave tick uses sound alone, with no vibration.
- **Buzzes on screen moments.** The user asked for these buzzes on purpose, so they are kept as optional extras and sound stays the main cue. No confirmation is needed.
- **Lost on Spirit Board: one buzz.** Candle dies and the jump scare arrive in the same Phase_Message. The existing Scare_Buzz is the only buzz for Lost, so no second low buzz is added.
- **Mute also silences the Scare_Buzz.** spirit-board-look Requirement 21.7 says the Scare_Buzz runs whether or not sound is granted. Requirement 2.3 lets the Mute_Toggle silence it, so the user's choice to mute wins. This changes 21.7 for muted phones only.
- **Found-letter tick is deferred.** The spirit-board host is owned by another work stream, so this spec makes no host change and adds no found-letter tick.
- **Snag sound changes.** The snag currently plays the signal chime. Requirement 3.1 replaces that sound with the thud and keeps the flash.
- **New game values, not protocol types.** `clean` is a payload value of the game's `k` field. The 21 protocol message types in `controller-protocol.md` stay as they are.
- **Existing messages reused.** ESCAPED and LOST use `round-end`. The win uses `phase` with `ph: "won"`. The jump scare uses `phase` with `ph: "lost"`. Only the clean wave needs a new message from the ghost host.
- **Buzz patterns are starting values.** The numbers in Requirements 3 and 4 are first choices, to be tuned on a real phone.
- **Over-long patterns are dropped.** A pattern above 1000 ms makes no vibration at all. It is not cut short.
- **Watchers buzz too.** The Round_End_Message reaches every phone, so ESCAPED and LOST buzz on watcher phones as well.
- **Mute survives reloads.** The Muted state is kept in `localStorage`, so a reload keeps it.
