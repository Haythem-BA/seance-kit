# Requirements Document

## Introduction

This spec covers Game 1 of Séance Kit, Spirit Board, in `games/spirit-board/`. A round lasts at most 3 minutes. Up to 4 players share one Screen and use their phones as controllers. The Screen shows a dark room and a spirit board with the letters A–Z, YES, NO and a Pointer. The task shown at the start is: "A spirit is here. Find its name before the candle dies." Each player gets a secret Role on their phone. The Guide tilts to move the Pointer. The Seer reads clues and says them out loud. The Medium shakes when the phone flashes, which lights up the Dark_Letters. The Keeper taps a heartbeat to keep the Candle burning. Holding the Pointer on a lit letter for 2 s locks that letter. The ghost fights back with Pointer Drift and Fake_Clues. Spelling the whole Ghost_Name wins the round and the ghost appears. If the Candle dies, the round is lost and a jump scare plays.

The game uses only the kit, built in the lobby-sync spec (`.kiro/specs/lobby-sync/requirements.md`) and the controller spec (`.kiro/specs/controller/requirements.md`). Terms from those specs keep their meaning here: Server, Screen, Room, Room_Code, Player, Player_Id, Player_Name, Slot, Player list, Screen_Link, Phone_Link, Input_Message, Event_Message, Private_Message, Broadcast_Message, Tilt_Input, Tilt_Value, Drag_Pad, Shake_Input, Shake_Event, Tap_Input, Tap_Event, Signal_Command, Signal_Output, Flash, Start_Tap, Event_Parser, Command_Builder, Phantom, Locked_State, Open_State, Grace_Period and Screen_Away_State. Those specs already cover joining, the QR code, the 30 Hz Send_Loop, rejoin, the Start_Tap, sensor fallbacks, the Signal_Output (sound plus Flash, never haptics) and tap haptics. This spec does not specify them again.

Kit and shell gaps this spec needs closed. None of them adds game rules to `kit/` or `clients/`:

- The Join_URL is fixed to `<base>/phone/?room=<Room_Code>`, and the Server and Vite serve only `/` and `/phone/`. The game needs its own pages (Requirement 1). That means a configurable phone path in the Screen_Shell, two Page_Entries in `clients/`, and two more served paths.
- `clients/phone/main.ts` always mounts the Demo_Controller, and `clients/screen/main.ts` always mounts the kit demo screen. The game pages need the shell parts (connect, Start_Tap, join form, room code, QR code, Player list) without the demo parts.
- The two Page_Entries in `clients/` import `games/spirit-board/screen.ts` and `games/spirit-board/phone.ts` and pass the shell parts in as arguments (Requirement 14.10). This is the only import from `clients/` into `games/`. `games/` never imports `clients/`.
- Phantoms have no behaviour of their own. The per-role behaviour (Phantom_Bot) lives in `games/spirit-board/`. The Phantom class moves from `phantoms/phantom.ts` to `kit/phantoms/phantom.ts` (Requirement 14.9), so the Phantom_Bot imports it from `kit/` like any other kit part. `structure.md` shows the new place.
- The phone sounds (the Thump, Chime, Whisper, Rumble and Sting) and the Screen's Ambience are added by the spirit-board-look spec, through `kit/outputs`.

Out of scope: the YES and NO fields doing anything (they are decoration), Game 2, a checker for the Game_Spec_File, saving game state across a Screen reload, a pause while a Player is dropped, scores, difficulty levels, and art and sound polish beyond what the criteria name.

The file is named `games/spirit-board/game.yaml`, as the user asked, and `structure.md` shows that name.

Some criteria were changed by the spirit-board-look spec so the two specs agree; that spec owns the look and sound of this game.

## Glossary

- **Game_Folder**: `games/spirit-board/`. Holds everything specific to this game.
- **Rules**: The pure functions in `games/spirit-board/rules/rules.ts` that hold the Round_State and decide every game outcome.
- **Round_State**: The value the Rules return and take back: phase, Ghost_Name, Spelled_Letters, Dark_Letters, Lit_Until, Pointer position, Drift, Candle_Time, beat matching, Shake_Window, Clue_Set and Role holders.
- **Call_Result**: What one call to the Rules returns: the new Round_State plus a report of the feedback events of that call (Requirements 5.12 and 8.14).
- **Round_Host**: The code in the Game_Folder that runs on the Screen. It feeds Screen_Link events and the current time to the Rules, and sends Private_Messages and Broadcast_Messages from the Rules' results. It uses no DOM, so it runs in Node.
- **Game_Screen**: The Screen page at `/spirit-board/`. It runs the Round_Host and draws the board.
- **Game_Phone**: The phone page at `/spirit-board/phone/`. It shows the Phone_View for the player's Roles.
- **Screen_Shell**: The shared Screen code in `clients/screen/` (connect, room code, QR code, Player list).
- **Phone_Shell**: The shared phone code in `clients/phone/` (connect, Start_Tap, join form, reconnect views).
- **Page_Entry**: The HTML page and its start script in `clients/` for the Game_Screen or the Game_Phone. The exact file paths are chosen in design.
- **Board**: The spirit board drawn on the Screen. It holds 26 Letter_Fields (A–Z), a YES field, a NO field and the Pointer.
- **Letter_Field**: The area of the Board that belongs to one letter A–Z. No two fields of the Board (Letter_Fields, YES field, NO field) overlap or touch. The Pointer is inside a field when the Pointer position at the end of a step lies in that field, edges included.
- **Pointer**: The marker the Guide moves over the Board.
- **Pointer start position**: The centre of the Board. The Board layout puts the centre outside every Letter_Field, the YES field and the NO field.
- **Role**: One of Guide, Seer, Medium and Keeper.
- **Role_Pair**: One of the two fixed pairs of Roles used in the "share roles" Seat_Mode: Guide and Seer, and Medium and Keeper.
- **Role_Holder**: The Player who holds a Role in the current Round. At the deal, each Role gets exactly one Role_Holder. One Player can hold several Roles. A Role whose Role_Holder has left the Player list is unheld for the rest of the Round (Requirement 11.10).
- **Human_Player**: A connected Player that the Round_Host did not create as a Phantom.
- **Watcher**: A connected Player who holds no Role in the current Round. This includes every Player who joined the Room after the Start press of the Round.
- **Seat_Mode**: The host's choice when 2 or 3 Human_Players are connected at Start. "share roles" deals all 4 Roles to the Human_Players and keeps Role_Pairs together as Requirement 3.4 says. "fill with Phantoms" lets Phantoms hold the Medium and Keeper Roles that no Human_Player takes. With exactly 1 Human_Player, the deal always uses "fill with Phantoms".
- **Round**: One game, from the host pressing Start until the Won or Lost phase.
- **Phase**: One of Lobby, Playing, Won and Lost.
- **Name_List**: A fixed list of ghost names in the Game_Folder. Each name is 4 to 6 letters from A–Z.
- **Ghost_Name**: The name drawn from the Name_List for one Round.
- **Spelled_Letters**: The letters of the Ghost_Name locked so far, in order.
- **Next_Letter**: The first letter of the Ghost_Name not yet in the Spelled_Letters.
- **Lock**: The moment a letter is chosen because the Pointer stayed in that letter's Letter_Field for the Lock_Hold.
- **Dark_Letter**: A letter chosen at Round start that is drawn dark and cannot be locked unless lit.
- **Lit_Until**: The Screen time until which every Dark_Letter is lit.
- **Lockable_Letter**: A letter that is not a Dark_Letter, or a Dark_Letter while the Screen time is before Lit_Until.
- **Candle**: The candle on the Screen whose remaining Candle_Time counts down.
- **Candle_Time**: The remaining time of the Candle in ms.
- **Candle_Flicker**: A visible change in the brightness of the Candle's flame on the Game_Screen that lasts Candle_Flicker_Length and keeps the Candle length of Requirement 8.8. Only one Candle_Flicker is shown at a time: a Candle_Flicker that starts while another is shown restarts it.
- **Cost_Text**: A short text near the Candle on the Game_Screen that names the Candle_Time lost in one Call_Result. It is written as a real minus sign "−", the lost time in whole seconds and " s" (for example "−1 s" or "−10 s").
- **Beat**: A heartbeat moment on the Screen clock. Beat k falls at Round start + k × Beat_Interval, for k = 1, 2, 3 and so on.
- **Beat_Window**: For Beat k, the Screen times from (Beat k − Beat_Early) to (Beat k + Beat_Late), both ends included.
- **Beat_Cue**: The Private_Message payload the Round_Host sends to the Keeper's Role_Holder at a Beat, so that the Keeper's phone can pulse.
- **On_Beat_Tap**: A Tap_Event from the Keeper's Role_Holder that arrives inside a Beat_Window with no earlier On_Beat_Tap for that Beat.
- **Extra_Tap**: A Tap_Event from the Keeper's Role_Holder that arrives inside a Beat_Window that already has an On_Beat_Tap. An Extra_Tap costs nothing (Requirement 8.16).
- **Off_Beat_Tap**: A Tap_Event from the Keeper's Role_Holder that arrives outside every Beat_Window, including before the first Beat_Window opens.
- **Missed_Beat**: A Beat whose Beat_Window ends with no On_Beat_Tap.
- **Medium_Signal**: A Signal_Command (controller spec) sent in a Private_Message to the Medium's Role_Holder.
- **Shake_Window**: The Screen times from sending a Medium_Signal until Shake_Window_Length later, both ends included, closed early by the first counted shake.
- **Off_Flash_Shake**: A Shake_Event from the Medium's Role_Holder that arrives while no Shake_Window is open and the Screen time is not before Lit_Until.
- **Clue**: A short text shown on the Seer's phone. A Clue describes a Match_Set of letters by where those letters sit on the Board (for example "top row, near the end"). Every Clue text is built from the Clue_Phrase_List.
- **Clue_Phrase_List**: A fixed list of Clue phrases in the Game_Folder. Its contents are chosen in design.
- **Match_Set**: The letters a Clue describes, from 1 to Clue_Max_Matches letters.
- **Real_Clue**: A Clue whose Match_Set contains the Next_Letter.
- **Fake_Clue**: A Clue whose Match_Set does not contain the Next_Letter. The ghost sends Fake_Clues.
- **Fake_Tell**: A visible mark on the Seer's phone (for example flickering text) that only Fake_Clues have.
- **Clue_Set**: The Clues for the current Next_Letter: exactly one Real_Clue and at most one Fake_Clue.
- **Letter_Number**: The pair of whole numbers N and M that goes with a Clue_Set. N is the number of Spelled_Letters + 1, and M is the number of letters of the Ghost_Name.
- **Letter_Line**: The text "Letter N of M" that the Seer's Role_View shows above the Clues, with N and M from the Letter_Number (for example "Letter 2 of 5").
- **Clue_Blink**: One change in the brightness of the whole Clue list (not the Letter_Line) on the Seer's Role_View that lasts Clue_Blink_Length. The Clue_Blink is not the Fake_Tell.
- **Drift**: A push the Rules add to the Pointer's movement, which changes direction over time.
- **State_Request**: The Event_Message payload the Game_Phone sends after each "joined" and each "screen back", asking the Round_Host to send the phone's Roles and private state again.
- **Phone_View**: What the Game_Phone shows: the Waiting_View, the Role_View, the Watcher_View or the End_View.
- **Waiting_View**: The Phone_View that shows "Waiting for the host to start" and no inputs.
- **Role_View**: The Phone_View that shows the parts of the Roles the Game_Phone holds (Requirement 10.2).
- **Watcher_View**: The Phone_View for a Watcher. It shows that the player is watching this Round and has no inputs.
- **End_View**: The Phone_View that shows whether the Round was won or lost, plus the Ghost_Name.
- **Phantom_Bot**: The Game_Folder code that drives a Phantom holding the Medium or the Keeper Role.
- **Phantom_Name**: The name a Phantom that the Round_Host creates joins with: the name the Phantom_Namer of the spirit-board-look spec (Requirement 16) returns for that Phantom. That is a name from the Phantom_Name_List that no Player in the Player list and no other Phantom of the same Start press uses, or, once those names run out, "Phantom N" with N the lowest whole number from 1 up whose name no Player in the Player list and no other Phantom of the same Start press uses (all compared case-insensitively).
- **Game_Spec_File**: `games/spirit-board/game.yaml`.
- **Phantom_Namer**: Defined in the spirit-board-look spec.
- **Phantom_Name_List**: Defined in the spirit-board-look spec.
- **Phantom_Mark**: Defined in the spirit-board-look spec.
- **Seat_Row**: Defined in the spirit-board-look spec.
- **Lobby_Screen**: Defined in the spirit-board-look spec.
- **Round_Screen**: Defined in the spirit-board-look spec.
- **QR_Card**: Defined in the spirit-board-look spec.
- **Corner_Room**: Defined in the spirit-board-look spec.
- **Wrong_Notice**: Defined in the spirit-board-look spec.
- **Intensity**: Defined in the spirit-board-look spec.
- **Drawn_Intensity**: Defined in the spirit-board-look spec.
- **Stub**: Defined in the spirit-board-look spec.
- **Heart**: Defined in the spirit-board-look spec.
- **Role_Header**: Defined in the spirit-board-look spec.
- **Guide_Dial**: Defined in the spirit-board-look spec.
- **Clue_Card**: Defined in the spirit-board-look spec.
- **Spirit_Glass**: Defined in the spirit-board-look spec.
- **Heart_Button**: Defined in the spirit-board-look spec.
- **Thump**: Defined in the spirit-board-look spec.
- **Chime**: Defined in the spirit-board-look spec.
- **Whisper**: Defined in the spirit-board-look spec.
- **Rumble**: Defined in the spirit-board-look spec.
- **Sting**: Defined in the spirit-board-look spec.
- **Ambience**: Defined in the spirit-board-look spec.
- **Tunable_Constant**: A named constant in the Game_Folder whose value can change during polish without changing these requirements. The starting values are:
  - Lock_Hold: 2000 ms
  - Candle_Start: 180000 ms
  - Candle burn rate: 1 ms of Candle_Time per 1 ms of Screen time
  - Beat_Interval: 1000 ms
  - Beat_Early: 150 ms
  - Beat_Late: 350 ms. The late side is wider because a tap fires when the finger lifts, 50–100 ms after the touch, and the message also takes network time.
  - Miss_Cost: 1000 ms
  - Off_Beat_Cost: 1000 ms
  - Wrong_Lock_Cost: 10000 ms
  - Shake_Window_Length: 3000 ms
  - Light_Time: 5000 ms
  - Off_Flash_Cost: 1000 ms
  - Clue_Max_Matches: 3
  - Clue_Max_Length: 40 characters
  - Jump_Scare_Length: 2000 ms
  - Wrong_Flash_Length: 500 ms (the red flash of the locked Letter_Field after a wrong Lock)
  - Candle_Flicker_Length: 300 ms. One constant serves both the Candle_Flicker after a wrong Lock and the Candle_Flicker after an Off_Beat_Tap or a Missed_Beat.
  - Clue_Blink_Length: 600 ms
  - Cost_Text_Length: 1200 ms

  These are chosen in design: the Board layout, the Clue_Phrase_List, the Medium_Signal gap range, the number of Dark_Letters, the Fake_Clue timing and chance, the tilt dead zone and full-speed angle, the Pointer maximum speed, the Drift speed and change interval, and the Phantom_Bot delays and miss chances.

## Requirements

### Requirement 1: Game links and pages

**User Story:** As a host, I want Spirit Board to have its own link and look, so that the repo shows separate apps and players land in the right game.

#### Acceptance Criteria

1. WHILE running in production mode, THE Server SHALL serve the built Game_Screen at `/spirit-board/`, the built Game_Phone at `/spirit-board/phone/`, and every script, style and asset file those 2 pages load, on the same port as `/ws` and the kit demo pages of lobby-sync Requirement 6.9.
2. WHILE running in dev mode, THE Vite dev server SHALL serve the Game_Screen at `/spirit-board/` and the Game_Phone at `/spirit-board/phone/`, with `/ws` proxied to the Server as in lobby-sync Requirement 6.10.
3. WHEN the Game_Screen receives a Room_Code, THE Game_Screen SHALL show, through the Screen_Shell parts that its Page_Entry passes in, the Room_Code in text (on the QR_Card while the Lobby_Screen is shown, and as the Corner_Room while the Round_Screen is shown, as the spirit-board-look spec says) and, while the Lobby_Screen is shown, a QR code that decodes to exactly `<base>/spirit-board/phone/?room=<Room_Code>`, with `<base>` chosen as in lobby-sync Requirements 1.5 and 1.6. WHILE the Round_Screen is shown, THE Game_Screen SHALL show no QR code.
4. THE Game_Screen and the Game_Phone SHALL each have a page title that contains "Spirit Board", and THE kit demo Screen_Client and Phone_Client SHALL each have a page title that does not contain "Spirit Board".
5. THE Server and the Vite dev server SHALL keep serving the kit demo Screen_Client at `/` and the kit demo Phone_Client at `/phone/`, with the kit demo Screen_Client's QR code still decoding to the Join_URL of lobby-sync Requirement 1.4.
6. WHEN the Server receives a GET or HEAD request for exactly `/spirit-board` or exactly `/spirit-board/phone`, THE Server SHALL answer with a permanent redirect, as it does for `/phone`, to the same path with one trailing slash added and the query string unchanged (for example `/spirit-board/phone?room=ABCD` to `/spirit-board/phone/?room=ABCD`).
7. THE Game_Screen and the Game_Phone SHALL each use a page background colour with a relative luminance (WCAG 2 definition) of at most 0.05, and SHALL load no stylesheet that the kit demo Screen_Client or Phone_Client loads.
8. THE Game_Phone SHALL show no part of the Demo_Controller, and THE Game_Screen SHALL show no kit demo debug controls.
9. WHEN the Game_Phone is opened with a `room` query parameter, THE Game_Phone SHALL fill in the room code field and send a rejoin request with a stored Rejoin_Token in the same way the Phone_Client does in lobby-sync Requirements 3.1 and 10.5.
10. THE Game_Screen SHALL show the Screen_Shell's localhost warning (lobby-sync 1.7), HTTPS-needed warning (lobby-sync 1.8) and "server full" message (lobby-sync 1.11) under the same conditions as the kit demo Screen_Client while the Phase is Lobby or Playing, SHALL hide them while the Phase is Won or Lost (spirit-board-look Requirement 5.8), and SHALL show no "New room" button, no Delay_Stats_Panel and no D-key toggle.

### Requirement 2: Lobby and start

**User Story:** As a host, I want to see who joined and start the round with one press, so that the party can begin fast.

#### Acceptance Criteria

1. WHILE the Phase is Lobby, THE Game_Screen SHALL show the Room_Code, the QR code of Requirement 1.3, the Player list, the task text "A spirit is here. Find its name before the candle dies." and a Start button.
2. WHILE the Phase is Lobby, THE Game_Screen SHALL show the Start button disabled, and ignore presses on it, while the Player list holds 0 Human_Players with the status `"connected"`, and SHALL show it enabled while the Player list holds 1 or more such Human_Players. Player list entries with the status `"dropped"` or `"unknown"` do not count as connected.
3. WHILE the Phase is Lobby and 2 or 3 Human_Players are connected, THE Game_Screen SHALL show a Seat_Mode choice with the 2 options "share roles" and "fill with Phantoms", with exactly 1 option selected at a time, "share roles" selected when the choice first appears after the Game_Screen page loads, and the selected option kept while the page stays loaded, including when the choice hides and shows again and after "Play again". THE Round_Host SHALL deal with the Seat_Mode that is selected at the moment the host presses Start, or with "fill with Phantoms" when exactly 1 Human_Player is connected at that moment.
4. WHEN the host presses the enabled Start button, THE Game_Screen SHALL create or resume the Screen's Web Audio context inside that press handler, before any `await` in that handler, so that later Screen sounds can play.
5. WHEN the Rules have dealt the Roles for a Start press (Requirement 3, from the Player list of that press as in Requirement 3.12), which in the "fill with Phantoms" Seat_Mode happens only after every Phantom of Requirement 12.1 has joined, THE Round_Host SHALL send exactly 1 lock request, set the Phase to Playing, and start the Round clock at the Screen time at which the Roles were dealt.
6. WHEN the Phase changes from Won or Lost to Lobby, or WHEN the Screen_Link receives a Room_Code (after Room creation or a screen rejoin, including the first one after the Game_Screen page loads) while the Phase is Lobby, THE Round_Host SHALL send an unlock request and send a Broadcast_Message that tells every phone the Phase is Lobby.
7. WHILE the Phase is Lobby, THE Game_Screen SHALL show no letter as locked, no Spelled_Letters, no Clue text and no text or mark that ties a Player to a Role.
8. IF the host presses Start again before an earlier Start press has ended in the Playing Phase or in the Phantom join failure of Requirement 12.2, THEN THE Round_Host SHALL ignore the later press: create no Phantom, deal no Roles and send no lock request for it.
9. WHILE the Phase is Playing, Won or Lost, THE Game_Screen SHALL show no Start button and no Seat_Mode choice.
10. WHILE the Phase is Lobby and 0, 1, or 4 or more Human_Players are connected, THE Game_Screen SHALL show no Seat_Mode choice.
11. IF the Screen has no Web Audio support, or creating or resuming the Web Audio context fails in the Start press handler, THEN THE Game_Screen SHALL go on with the Start press as in criterion 5 and play no Screen sound while the page stays loaded.

### Requirement 3: Dealing Roles

**User Story:** As a player, I want a secret Role on my phone, so that the team has to talk to win.

#### Acceptance Criteria

1. WHEN the host presses Start, THE Rules SHALL deal each of the 4 Roles to exactly one Role_Holder and pick which allowed Player gets which Role using only the random values passed in to the Rules, so that the same Player list, Seat_Mode and random values always give the same deal.
2. WHEN the host presses Start with 5 to 8 Human_Players connected, whatever the Seat_Mode, THE Rules SHALL deal exactly 1 Role to each of the 4 Human_Players with the lowest Slots and no Role to any other Player, and THE Round_Host SHALL treat every other connected Player as a Watcher.
3. WHEN the host presses Start with exactly 4 Human_Players connected, whatever the Seat_Mode, THE Rules SHALL deal exactly 1 Role to each Human_Player, and THE Round_Host SHALL create no Phantom.
4. WHERE the Seat_Mode is "share roles", WHEN the host presses Start with 2 or 3 Human_Players connected, THE Rules SHALL deal all 4 Roles to the Human_Players, none to a Phantom, by the Role_Pairs (Guide and Seer; Medium and Keeper), with the random values choosing only which Player gets which Role or pair:
   - With 2 Human_Players, one holds the Guide and the Seer, and the other holds the Medium and the Keeper.
   - With 3 Human_Players, one holds the Medium and the Keeper, and each of the other two holds one of the Guide and the Seer. The Role_Pair that stays whole is always Medium and Keeper.
5. WHEN the host presses Start with exactly 1 Human_Player connected, whatever the selected Seat_Mode, or with 2 or 3 Human_Players connected while the Seat_Mode is "fill with Phantoms", THE Rules SHALL deal the Roles as follows, with each Phantom holding exactly 1 Role:
   - With 1 Human_Player, that player gets the Guide and the Seer, and 2 Phantoms get the Medium and the Keeper.
   - With 2 Human_Players, one gets the Guide and the other gets the Seer, and 2 Phantoms get the Medium and the Keeper.
   - With 3 Human_Players, one gets the Guide, one gets the Seer, and the third gets either the Medium or the Keeper, chosen by the random values. 1 Phantom gets the remaining Role.
6. THE Rules SHALL deal no Guide or Seer Role to a Phantom that the Round_Host created, in either Seat_Mode.
7. WHEN the Roles are dealt, THE Round_Host SHALL send exactly one Private_Message to each Role_Holder, Phantoms included, and to each Watcher. Each message SHALL come before any other Private_Message of that Round to that Player. A Role_Holder's message SHALL list exactly that Role_Holder's own Roles. A Watcher's message SHALL mark the Watcher as watching and name no Role. No message SHALL contain another Player's Player_Id, Player_Name or Roles.
8. THE Game_Screen SHALL show no text, icon, colour, order or position, including in the Player list, that tells which Player holds which Role.
9. FOR ALL Player lists of 1 to 8 Human_Players with distinct Slots from 1 to 8, both Seat_Modes and all random values, THE Rules' dealing SHALL give every Role exactly one Role_Holder, meet criteria 2 to 6 and 13 (including the Role_Pairs of criterion 4, Guide and Seer, and Medium and Keeper, and the Guide and Seer rule of criterion 13), and return the same deal when called twice with the same arguments (property).
10. THE Round_Host SHALL put no Role assignment, meaning any pairing of a Player with a Role, in any Broadcast_Message.
11. IF the Rules are asked to deal Roles with 0 Human_Players, THEN THE Rules SHALL deal no Role, return a result that says no Roles were dealt, and leave the Phase as Lobby.
12. WHEN the host presses Start, THE Round_Host SHALL deal from the Human_Players connected in the Player list at the moment of that press, also when the deal happens later, after the Phantom wait of Requirement 12.1. A Human_Player in that list who drops during the wait SHALL still be dealt Roles, and every Player who joins the Room after that press SHALL be a Watcher until the Round ends.
13. WHEN the Rules deal Roles, THE Rules SHALL give the Guide and the Seer to different Players. The Guide and the Seer share a Role_Holder only when exactly 1 Human_Player is connected at the Start press (criterion 5), or when exactly 2 Human_Players are connected while the Seat_Mode is "share roles" (criterion 4).

### Requirement 4: Guide and Pointer

**User Story:** As the Guide, I want to tilt my phone to move the Pointer, so that I can steer from what the others say.

#### Acceptance Criteria

1. WHILE the Phase is Playing, WHEN the Round_Host receives an Input_Message from the Guide's Role_Holder that carries a valid Tilt_Value (criterion 9), THE Rules SHALL use that Tilt_Value as the Guide's current tilt until the next valid Input_Message from the Guide's Role_Holder or a reset under criterion 10.
2. WHILE the Phase is Playing, THE Rules SHALL move the Pointer on each step by the Guide's current tilt `[x, y]`, with the tilt size being the length of the vector (x, y), so that:
   - the horizontal part of the move goes right when `x` > 0, left when `x` < 0, and is 0 when `x` = 0;
   - the vertical part goes up when `y` < 0, down when `y` > 0, and is 0 when `y` = 0;
   - the speed is 0 when the tilt size is at or below the tilt dead zone;
   - the speed rises strictly with the tilt size between the tilt dead zone and the full-speed angle;
   - the speed equals the Pointer maximum speed when the tilt size is at or above the full-speed angle.
3. WHILE the Phase is Playing, THE Rules SHALL add the Drift to the Pointer's movement on each step, with a Drift speed of at most 0.5 × the Pointer maximum speed on every step. This lets a Guide at full tilt always move against the Drift at 0.5 × the Pointer maximum speed or faster.
4. FOR ALL Round_States, Tilt_Values from −90 to 90 on each axis, Drift values and step lengths of 0 ms or more, THE Rules SHALL keep the Pointer position inside the Pointer_Range (spirit-board-look Requirement 9.10), both edges included (property).
5. IF the Round_Host receives an Input_Message from a Player who does not hold the Guide Role, THEN THE Rules SHALL leave the Pointer position and the Guide's current tilt unchanged.
6. WHILE the Phase is Playing, WHEN the Game_Screen draws an animation frame and the drawn Pointer position differs from the Rules' Pointer position, THE Game_Screen SHALL move the drawn Pointer along the straight line toward the Rules' Pointer position by more than 0 and less than the full remaining distance.
7. THE Rules SHALL take the step length as a number of ms passed in by the caller, and SHALL count a step length below 0, or one that is not a finite number, as 0 ms. A step of 0 ms SHALL leave the Pointer position unchanged. In each step, the Guide's part of the movement SHALL equal the speed from criterion 2 × the step length, so that the same tilt held for the same total time moves the Pointer the same distance at any frame rate, as long as the Pointer does not reach an edge of the Pointer_Range (spirit-board-look Requirement 9.10) and leaving the Drift aside.
8. WHEN a Round starts, THE Rules SHALL set the Guide's current tilt to `[0, 0]` and place the Pointer at the Pointer start position (the Board centre), and THE Game_Screen SHALL draw the Pointer at that position on the first frame of the Round, with no smoothing from where it was drawn in an earlier Round.
9. IF the Round_Host receives an Input_Message from the Guide's Role_Holder whose payload is not a Tilt_Value (an array of exactly two whole numbers, each from −90 to 90), THEN THE Rules SHALL leave the Pointer position and the Guide's current tilt unchanged, and the Round SHALL continue.
10. WHILE the Phase is Playing, WHEN the Player list shows the Guide's Role_Holder as dropped, the Guide's Role_Holder leaves the Player list, or the Screen_Link loses its connection, THE Rules SHALL set the Guide's current tilt to `[0, 0]`.

### Requirement 5: Locking letters

**User Story:** As the team, we want to lock a letter by holding the Pointer on it, so that we can spell the ghost's name.

#### Acceptance Criteria

1. WHILE the Phase is Playing, WHEN a step brings the hold time in one Letter_Field to the Lock_Hold or more, THE Rules SHALL Lock that Letter_Field's letter in that same step. The hold time is the sum of the step lengths passed to the Rules (Requirement 4.7) during which the Pointer stayed inside that Letter_Field (judged at the end of each step, as the Glossary defines) and that letter stayed a Lockable_Letter.
2. WHEN the Rules Lock a letter that equals the Next_Letter, THE Rules SHALL append that letter to the end of the Spelled_Letters and leave the Candle_Time unchanged by the Lock.
3. IF the Rules Lock a letter that differs from the Next_Letter, THEN THE Rules SHALL leave the Spelled_Letters unchanged and subtract the Wrong_Lock_Cost from the Candle_Time once for that Lock. If this brings the Candle_Time to 0 or less, Requirement 9.2 applies.
4. WHEN the Rules Lock a letter, THE Rules SHALL count no hold time in that Letter_Field until the Pointer has left it, and SHALL count the hold time from 0 when the Pointer comes back in. This means a double letter (for example the two Ns in a name with "NN") needs the Pointer to leave the Letter_Field and come back.
5. WHEN the Pointer leaves a Letter_Field before a Lock, or that letter stops being a Lockable_Letter before a Lock (including when the Screen time reaches Lit_Until while the Pointer is on a Dark_Letter), THE Rules SHALL set the hold time to 0. The Rules SHALL count new hold time only from the step in which the Pointer is inside a Letter_Field whose letter is a Lockable_Letter again.
6. WHILE the Pointer is inside the YES field, inside the NO field, or outside every Letter_Field, THE Rules SHALL count no hold time and Lock no letter.
7. WHILE the Phase is Playing and the Pointer is inside the Letter_Field of a Lockable_Letter that criterion 4 does not block, THE Game_Screen SHALL show a hold mark on that Letter_Field only. The mark SHALL fill in proportion to the hold time divided by the Lock_Hold: empty at hold time 0, full at the Lock, and back to empty whenever the Rules set the hold time to 0. THE Game_Screen SHALL show no hold mark at any other time.
8. WHILE the Phase is Playing, THE Game_Screen SHALL show exactly as many blanks as the Ghost_Name has letters (4 to 6). It SHALL fill blanks 1 to n, left to right, with the n Spelled_Letters in order, show no letter in the other blanks, and fill no blank for a wrong Lock.
9. WHEN a Round starts, THE Rules SHALL draw the Ghost_Name from the Name_List and choose the Dark_Letters from A–Z, using only the random values passed in to the Rules. The number of Dark_Letters SHALL be the design value, and at least one Dark_Letter SHALL be a letter of the Ghost_Name.
10. FOR ALL Round_States, Pointer paths, Lit_Until values and step lengths, THE Rules SHALL Lock a letter only after at least the Lock_Hold of hold time, counted under criteria 1, 5 and 6. THE Rules SHALL Lock at most one letter per step, and SHALL never Lock twice without the Pointer leaving the Letter_Field between the two Locks (property).
11. FOR ALL random values, THE Rules SHALL draw a Ghost_Name that is in the Name_List and choose a Dark_Letter set that holds the design number of letters and at least one letter of the Ghost_Name (property).
12. WHEN the Rules Lock a letter that differs from the Next_Letter, THE Rules SHALL report that wrong Lock and its letter in the Call_Result of the call that made the Lock, and SHALL report no wrong Lock in any other Call_Result.
13. WHILE the Phase is Playing, WHEN a Call_Result reports a wrong Lock, THE Game_Screen SHALL draw that letter's Letter_Field red for Wrong_Flash_Length (starting value 500 ms), show one Candle_Flicker, show the Cost_Text near the Candle ("−10 s" with the starting values, the Wrong_Lock_Cost, or one Cost_Text with the total of all costs when the same Call_Result also reports Off_Beat_Taps or Missed_Beats, as Requirement 8.17 says), and play a short "wrong" sound on the Screen once (unless Requirement 2.11 applies), and THE Round_Host SHALL send one Wrong_Notice (spirit-board-look Requirement 20.5). A correct Lock gets no feedback beyond the filled blank of criterion 8 and the rise in Intensity it causes (spirit-board-look Requirement 3). If the same call sets the Phase to Lost, the jump scare of Requirement 9.5 is shown instead of this feedback, with no Cost_Text and no Wrong_Notice.

### Requirement 6: Seer and Clues

**User Story:** As the Seer, I want clues on my phone about the next letter, so that I can tell the Guide where to go.

#### Acceptance Criteria

1. WHEN a Round starts, THE Rules SHALL make a Clue_Set for the first letter of the Ghost_Name that holds exactly one Real_Clue and no Clue from any earlier Round.
2. WHILE the Phase is Playing, THE Rules SHALL add at most one Fake_Clue to each Clue_Set. THE Rules SHALL compute the Screen time of that addition only from the random values passed in to the Rules and the Screen time at which the Clue_Set was made, so that the same random values always give the same addition time and no Lock changes it.
3. WHEN the Clue_Set changes, THE Round_Host SHALL send the full Clue_Set to the Seer's Role_Holder in one Private_Message, in the same Round_Host step that changed the Clue_Set. The message SHALL put a mark on each Fake_Clue and on no Real_Clue, and SHALL carry the Letter_Number of that Clue_Set.
4. WHILE the Seer's Role_View shows a Clue_Set, THE Game_Phone SHALL show the text of every Clue in the latest Clue_Set it received, in the order of that Clue_Set, show no Clue from an earlier Clue_Set, show the Fake_Tell on each Fake_Clue and on no Real_Clue, and show the Letter_Line for the Letter_Number of that Clue_Set above the Clues.
5. THE Game_Screen SHALL draw no Clue text.
6. FOR ALL Ghost_Names in the Name_List, all Spelled_Letters shorter than the Ghost_Name and all random values, THE Rules SHALL make each Clue with a text of 1 to Clue_Max_Length characters built from the Clue_Phrase_List and a Match_Set that holds 1 to Clue_Max_Matches distinct letters from A–Z. Each Real_Clue's Match_Set SHALL contain the Next_Letter, and each Fake_Clue's Match_Set SHALL leave out the Next_Letter (property).
7. FOR ALL Clues the Rules make, THE Rules' Match_Set function SHALL take only the Clue text and the Board layout and return exactly the letters of that Clue's Match_Set, so that a test can check each Clue text against its Match_Set without reading the stored Match_Set (property).
8. WHEN the Spelled_Letters grow and still hold fewer letters than the Ghost_Name, THE Rules SHALL replace the whole Clue_Set with a new Clue_Set for the new Next_Letter that holds exactly one Real_Clue.
9. IF a Lock leaves the Spelled_Letters unchanged, THEN THE Rules SHALL keep the current Clue_Set and make no new Real_Clue.
10. THE Round_Host SHALL send no Clue text in a Broadcast_Message, and SHALL send no Clue text in a Private_Message to any Player who does not hold the Seer Role.
11. WHEN the Rules add a Fake_Clue, THE Rules SHALL place the Fake_Clue before or after the Real_Clue as chosen by the random values, and SHALL keep the Fake_Clue in the Clue_Set until the Clue_Set is replaced under criterion 8.
12. THE Rules SHALL give each Clue_Set a Letter_Number whose N is the number of Spelled_Letters + 1 and whose M is the number of letters of the Ghost_Name, so that N grows by 1 each time the Spelled_Letters grow (criterion 8) and stays the same after a Lock that leaves the Spelled_Letters unchanged (criterion 9). FOR ALL Ghost_Names in the Name_List and all Spelled_Letters shorter than the Ghost_Name, THE Rules SHALL give a Letter_Number with 1 ≤ N ≤ M and 4 ≤ M ≤ 6 (property).
13. WHEN the Round_Host sends the Private_Message of Requirement 3.7 to the Seer's Role_Holder, THE Round_Host SHALL put in that message the current Clue_Set, with the Fake_Clue marks of criterion 3, and the Letter_Number of that Clue_Set.
14. THE Round_Host SHALL send the Letter_Number only in Private_Messages to the Seer's Role_Holder (criteria 3 and 13 and Requirement 11.2), SHALL send no Letter_Number in a Broadcast_Message or in a Private_Message to a Player who does not hold the Seer Role, and THE Game_Screen SHALL draw no Letter_Number.
15. WHEN the Seer's Game_Phone receives a Clue_Set that differs from the Clue_Set its Role_View shows, THE Game_Phone SHALL start one Clue_Blink inside the handler of that message. A Clue_Set differs from the shown one when its N or M differs, or when its list of Clues differs in length or in the text, Fake mark or order of any Clue. WHILE the Game_Phone shows no Clue_Set (Waiting_View, Watcher_View, End_View or a Role_View without the Seer Role), every Clue_Set it receives differs, so the first Clue_Set after the Roles arrive starts a Clue_Blink. A Clue_Set with the same Clue texts as the shown one but another N differs, and SHALL start a Clue_Blink.
16. THE Clue_Blink SHALL be one single brightness change of the whole Clue list that lasts Clue_Blink_Length (starting value 600 ms), applied alike to every Real_Clue and every Fake_Clue, SHALL keep every Clue text readable, and SHALL add no Fake_Tell to a Clue and remove none, so that the Fake_Tell stays on each Fake_Clue and on no Real_Clue (criterion 4) and the Clue_Blink does not look like the Fake_Tell. A Clue_Blink that starts while another is running SHALL restart it.
17. WHILE the Seer's Role_View shows a Clue_Set, WHEN the Game_Phone receives a Clue_Set that does not differ from it under criterion 15, including a Clue_Set that arrives as the reply to a State_Request (Requirement 11.2) or after a "screen back" notice (Requirement 11.9), THE Game_Phone SHALL start no Clue_Blink, SHALL keep the Clues and the Letter_Line shown, and SHALL leave a running Clue_Blink unchanged.
18. FOR ALL shown Clue_Sets (or none shown) and all received Clue_Sets, including received Clue_Sets with the same Clue texts as the shown one, THE Game_Phone's Clue_Blink decision SHALL be true exactly when the received Clue_Set differs from the shown one under criterion 15 (property).

### Requirement 7: Medium and Dark_Letters

**User Story:** As the Medium, I want my phone alone to flash so that I can shake at the right moment, so that hidden letters light up for the team.

#### Acceptance Criteria

1. WHILE the Phase is Playing, THE Round_Host SHALL send each Medium_Signal in a Private_Message to the Medium's Role_Holder only. The first Medium_Signal SHALL go out one gap after Round start, each later Medium_Signal SHALL go out one gap after the previous Shake_Window closed, and no Medium_Signal SHALL go out while a Shake_Window is open. Each gap SHALL be drawn from the Medium_Signal gap range using the random values passed in to the Rules.
2. WHEN the Round_Host sends a Medium_Signal, THE Rules SHALL open a Shake_Window that starts at the Screen time at which the Medium_Signal was sent.
3. WHILE a Shake_Window is open, WHEN the Round_Host receives a Shake_Event from the Medium's Role_Holder, THE Rules SHALL judge the Shake_Event by the Screen time at which the Round_Host received it, use no time sent by the phone, set Lit_Until to that Screen time + Light_Time, and close the Shake_Window.
4. WHEN the Screen time passes the end of a Shake_Window (the Medium_Signal's send time + Shake_Window_Length, which still belongs to the Shake_Window) and no Shake_Event was counted in that Shake_Window, THE Rules SHALL close that Shake_Window and leave Lit_Until and the Candle_Time unchanged.
5. IF the Round_Host receives an Off_Flash_Shake, judged by the Screen time at which the Round_Host received it, THEN THE Rules SHALL subtract the Off_Flash_Cost from the Candle_Time once for that Shake_Event and leave Lit_Until unchanged.
6. WHILE the Phase is Playing, THE Game_Screen SHALL draw every Dark_Letter lit, looking the same as a letter that is not a Dark_Letter, while the Screen time is before Lit_Until, and SHALL draw every Dark_Letter dimmer than the other letters but still readable at all other Screen times.
7. IF the Round_Host receives a Shake_Event from a Player who does not hold the Medium Role, THEN THE Rules SHALL change no Round_State, including Lit_Until, the Shake_Window and the Candle_Time.
8. THE Round_Host SHALL send no Medium_Signal in a Broadcast_Message.
9. WHEN a Round starts, THE Rules SHALL set Lit_Until to the Round start time or earlier and have no Shake_Window open, so that every Dark_Letter is drawn dark when the Round starts.
10. IF the Round_Host receives a Shake_Event from the Medium's Role_Holder while no Shake_Window is open and the Screen time is before Lit_Until, THEN THE Rules SHALL change no Round_State.
11. THE Game_Screen SHALL draw no element and play no sound that depends on whether a Medium_Signal was sent or a Shake_Window is open, so that the Screen does not show when the Medium was signalled.
12. WHEN a Shake_Window closes with no counted Shake_Event (criterion 4), THE Game_Screen and every Game_Phone SHALL draw no change and play no sound because of that closing, so that a missed Medium_Signal stays hidden as criterion 11 requires.
13. WHEN the Rules judge an Off_Flash_Shake (criterion 5), THE Game_Screen SHALL show no Cost_Text, no Candle_Flicker and no other change because of it, and THE Off_Flash_Cost SHALL be part of no Cost_Text total (Requirement 8.17), so that criteria 11 and 12 stay true.

### Requirement 8: Keeper, heartbeat and Candle

**User Story:** As the Keeper, I want to tap with the heartbeat, so that the Candle keeps burning long enough to spell the name.

#### Acceptance Criteria

1. WHEN a Round starts, THE Rules SHALL set the Candle_Time to Candle_Start (starting value 180000 ms).
2. WHILE the Phase is Playing, THE Rules SHALL lower the Candle_Time on each step by the burn rate times the step length passed in by the caller, counted as in Requirement 4.7. With the starting values and no costs, the Candle_Time therefore reaches 0 at Round start + 180000 ms.
3. WHILE the Phase is Playing, WHEN the Round_Host receives a Tap_Event from the Keeper's Role_Holder, THE Rules SHALL judge the tap as an On_Beat_Tap, an Extra_Tap or an Off_Beat_Tap. The Rules SHALL use the Screen time at which the Round_Host received the Tap_Event, SHALL use no time sent by the phone, and SHALL judge Tap_Events in the order the Round_Host received them.
4. WHEN the Rules judge an On_Beat_Tap, THE Rules SHALL mark that Beat as kept and subtract no cost from the Candle_Time for that tap. This includes a tap received at exactly Beat k − Beat_Early or exactly Beat k + Beat_Late.
5. IF the Rules judge an Off_Beat_Tap, THEN THE Rules SHALL subtract the Off_Beat_Cost (starting value 1000 ms) from the Candle_Time once for that tap and leave every Beat's kept mark unchanged. Only a tap outside every Beat_Window is an Off_Beat_Tap. This includes a tap before the first Beat_Window opens (Round start + 850 ms with the starting values). A second or later tap inside the same Beat_Window is an Extra_Tap (criterion 16), not an Off_Beat_Tap.
6. WHILE the Phase is Playing, IF a Beat becomes a Missed_Beat, THEN THE Rules SHALL subtract the Miss_Cost (starting value 1000 ms) from the Candle_Time once for that Beat. The cost applies on the first step whose Screen time is after Beat k + Beat_Late, and applies once per Missed_Beat when one step passes the end of more than one Beat_Window.
7. IF the Round_Host receives a Tap_Event from a Player who does not hold the Keeper Role, THEN THE Rules SHALL change no Round_State. This includes a Watcher and a Player who holds other Roles but not the Keeper.
8. WHILE the Phase is Playing, THE Game_Screen SHALL draw the Candle with a wax height above the Stub proportional to Candle_Time ÷ Candle_Start, with that ratio clamped to 0 to 1, and SHALL draw a Candle_Time of 0 or less as fully burned, with only the Stub left (spirit-board-look Requirement 10.2).
9. WHILE the Phase is Playing, WHEN a step's Screen time reaches one or more Beats that no earlier step reached, THE Round_Host SHALL send exactly one Beat_Cue, for the latest of those Beats, in a Private_Message to the Keeper's Role_Holder only, and SHALL send no Beat_Cue for the earlier Beats that step passed. THE Round_Host SHALL send no Beat_Cue in a Broadcast_Message.
10. FOR ALL sequences of Tap_Event arrival times in increasing order within a Round that stays in the Playing Phase and receives no other inputs, THE Rules SHALL count each Beat as kept at most once, count each ended Beat_Window with no On_Beat_Tap as exactly one Missed_Beat, count every tap outside every Beat_Window as an Off_Beat_Tap, and count every tap inside a Beat_Window that already has an On_Beat_Tap as an Extra_Tap that costs nothing. THE Rules SHALL also lower the Candle_Time by exactly (burn rate × elapsed Playing time) + (Miss_Cost × Missed_Beats) + (Off_Beat_Cost × Off_Beat_Taps), with Extra_Taps adding nothing (property).
11. FOR ALL sequences of steps and inputs, THE Rules SHALL never raise the Candle_Time between any two steps of a Round (property).
12. WHILE the Phase is Playing, WHEN a drawn frame's Screen time reaches one or more Beats that no earlier frame reached, THE Game_Screen SHALL pulse the Heart on the Screen once and play a heartbeat sound on the Screen once for the latest of those Beats. The pulse and the sound stay on the Beats at every Intensity; the Drawn_Intensity changes only the pulse's strength and the sound's loudness, as spirit-board-look Requirements 11.3 and 19.4 say.
13. WHILE the Phase is Playing and the Screen_Link is disconnected, THE Round_Host SHALL keep stepping the Rules with the Screen time, so that the Candle_Time keeps burning, Beats and Missed_Beats are judged as in this Requirement, and the Phase can change to Lost. THE Round_Host SHALL not send later any Private_Message it could not send while the Screen_Link was disconnected.
14. THE Rules SHALL report in each Call_Result the number of Off_Beat_Taps judged and the number of Missed_Beats counted in that call, and these numbers SHALL equal the Off_Beat_Costs and Miss_Costs subtracted in that call. The reported Off_Beat_Tap number SHALL count no Extra_Tap.
15. WHILE the Phase is Playing, WHEN a Call_Result reports 1 or more Off_Beat_Taps or Missed_Beats, THE Game_Screen SHALL show one Candle_Flicker for that Call_Result, whatever the count, together with one Cost_Text near the Candle that names the Candle_Time lost in that Call_Result (Requirement 8.17), and SHALL play no sound for those events. A Candle_Flicker trigger that comes while a Candle_Flicker is shown joins it, restarting its time with no new dip (spirit-board-look Requirement 10.6). If the same call sets the Phase to Lost, the jump scare of Requirement 9.5 is shown instead of this feedback, with no Cost_Text.
16. WHEN the Rules judge an Extra_Tap, THE Rules SHALL leave the whole Round_State unchanged, subtract no cost from the Candle_Time for that tap, and report no Off_Beat_Tap for that tap, so that the Extra_Tap gives no Candle_Flicker under criterion 15.
17. WHEN the Game_Screen shows a Cost_Text for a Call_Result (Requirement 5.13 or criterion 15), THE Game_Screen SHALL write one Cost_Text for that Call_Result as "−", the total in whole seconds and " s" (for example "−2 s" for two Missed_Beats). The total is (Wrong_Lock_Cost if the Call_Result reports a wrong Lock) + (Off_Beat_Taps × Off_Beat_Cost) + (Missed_Beats × Miss_Cost), divided by 1000 and rounded to the nearest whole number, with every count taken from the Call_Result (Requirements 5.12 and 8.14) and no Off_Flash_Cost in it. The Rules SHALL need no new report field for this.
18. THE Game_Screen SHALL keep a Cost_Text shown near the Candle for Cost_Text_Length (starting value 1200 ms), and a Cost_Text that starts while another is shown SHALL replace it and restart that time.
19. FOR ALL Call_Results that report a wrong Lock or 1 or more Off_Beat_Taps or Missed_Beats and do not set the Phase to Lost, THE Game_Screen's Cost_Text SHALL equal "−" + the total of criterion 17 in whole seconds + " s", and FOR ALL Call_Results that set the Phase to Lost, THE Game_Screen SHALL show no Cost_Text (property).

### Requirement 9: Winning and losing

**User Story:** As the team, we want a clear win or a scare, so that the round has a strong ending.

#### Acceptance Criteria

1. WHILE the Phase is Playing, WHEN a Lock adds the last letter of the Ghost_Name to the Spelled_Letters, THE Rules SHALL set the Phase to Won in the same call to the Rules that made the Lock.
2. WHILE the Phase is Playing, WHEN the Candle_Time reaches 0 or less and the Spelled_Letters do not equal the whole Ghost_Name, THE Rules SHALL set the Phase to Lost in the same call to the Rules that brought the Candle_Time to 0 or less. This applies whether the drop came from the burn of Requirement 8.2 or from a Wrong_Lock_Cost, Off_Beat_Cost, Miss_Cost or Off_Flash_Cost.
3. IF one call to the Rules both adds the last letter of the Ghost_Name to the Spelled_Letters and brings the Candle_Time to 0 or less, THEN THE Rules SHALL set the Phase to Won and not to Lost, whichever of the two happens first within that call.
4. WHEN the Phase changes to Won, THE Game_Screen SHALL show a ghost figure appearing over the Board together with every letter of the Ghost_Name and the text "You found the spirit: NAME", with NAME the Ghost_Name, and SHALL keep all three shown while the Phase is Won.
5. WHEN the Phase changes to Lost, THE Game_Screen SHALL cover the whole Game_Screen page with a jump scare face from the Scare_Image file (a simple dark face drawn in code if that file has not loaded) and start a jump scare sound on the Screen in the same animation frame, and SHALL keep the jump scare face shown for Jump_Scare_Length (starting value 2000 ms). After the jump scare ends, THE Game_Screen SHALL show every letter of the Ghost_Name and the text "The candle died" while the Phase is Lost, and SHALL show that text at no time during the jump scare.
6. WHEN the Phase changes to Won or Lost, THE Round_Host SHALL send exactly one Broadcast_Message that holds the result ("won" or "lost") and the Ghost_Name.
7. WHEN the host presses "Play again", THE Round_Host SHALL send a kick request for every Phantom it created for the Round, connected or dropped, close those Phantoms, and then set the Phase to Lobby (Requirement 2.6). The Room, the Room_Code and every Human_Player in the Player list SHALL stay the same.
8. WHILE the Phase is Won or Lost, THE Rules SHALL leave the whole Round_State unchanged for every step, Input_Message and Event_Message until the host presses "Play again". The Round_State here includes the Phase, the Spelled_Letters, the Candle_Time, the Pointer position, Lit_Until, the beat matching and the Shake_Window. No Missed_Beat and no cost is counted in this time. The Round_Host still answers State_Requests as Requirement 11.4 says.
9. WHILE the Phase is Won or Lost, THE Round_Host SHALL send no Medium_Signal and no Beat_Cue, and THE Game_Screen SHALL play no heartbeat sound and pulse no heart.
10. WHEN the Phase changes to Won, or WHEN the jump scare of criterion 5 ends while the Phase is Lost, THE Game_Screen SHALL show one enabled "Play again" button. WHILE the Phase is Lobby or Playing, or the jump scare face is shown, THE Game_Screen SHALL show no "Play again" button.
11. FOR ALL Round starts and all sequences of steps, Input_Messages and Event_Messages, THE Rules SHALL set the Phase to at most one of Won and Lost per Round, and once it is set, keep the Phase and the Round_State unchanged until "Play again" (property).

### Requirement 10: Phone views

**User Story:** As a player, I want my phone to show only what my Roles need, so that I know what to do at a glance.

#### Acceptance Criteria

1. WHEN the Phone_Link emits "joined", THE Game_Phone SHALL stop every input of the Phone_View it shows, so that it passes no further Tilt_Value to the Phone_Link, sends no further Shake_Event or Tap_Event and keeps no input control on the page. THE Game_Phone SHALL then show the Waiting_View until it receives its Roles, a watching mark, a Round result or the Lobby Phase (criteria 2, 5, 6 and 7).
2. WHEN the Game_Phone receives its Roles in a Private_Message, THE Game_Phone SHALL replace the Phone_View it shows with one Role_View, inside the handler of that message. For each Role listed in that message, the Role_View SHALL hold a Role_Header (the label "Your role", the Role name and a one-sentence instruction that names the Role's action) and the Role's part, with the Roles placed from top to bottom in the order Guide, Seer, Medium, Keeper. The actions are: tilt to move the Pointer for the Guide, say the clues out loud for the Seer, shake when the phone flashes for the Medium, and tap with the heartbeat for the Keeper. The parts are: the Tilt_Input with the Guide_Dial for the Guide, the Letter_Line above the Clue_Set shown as Clue_Cards for the Seer, the Shake_Input with the Spirit_Glass for the Medium, and the Tap_Input as the Heart_Button for the Keeper (spirit-board-look Requirement 18). The Role_View SHALL hold no name, instruction, input, Letter_Line or Clue of any Role not listed in that message.
3. WHEN the Game_Phone of the Medium's Role_Holder receives a Medium_Signal in a Private_Message, THE Game_Phone SHALL run the kit Signal_Output (Signal_Sound plus Flash) inside the handler of that message, and SHALL start no vibration and no Tap_Haptic for it.
4. WHEN the Game_Phone of the Keeper's Role_Holder receives a Beat_Cue, THE Game_Phone SHALL start a visible change in the Heart_Button's size or brightness inside the handler of that message. The change SHALL end less than Beat_Interval after it starts. THE Game_Phone SHALL start no vibration, no Tap_Haptic, no sound and no Flash for the Beat_Cue.
5. WHEN the Game_Phone receives a Private_Message that marks it as watching, THE Game_Phone SHALL stop every input of the Phone_View it shows (as in criterion 1) and show the Watcher_View, which holds no input, no Role name and no Clue.
6. WHEN the Game_Phone receives the result of a Round, THE Game_Phone SHALL stop every input of the Phone_View it shows (as in criterion 1) and show the End_View with "won" or "lost" and the Ghost_Name.
7. WHEN the Game_Phone receives the Lobby Phase, THE Game_Phone SHALL stop every input of the Phone_View it shows (as in criterion 1) and show the Waiting_View.
8. THE Game_Phone SHALL use the kit Tilt_Input, Shake_Input, Tap_Input and Signal_Output and the Phone_Shell's Start_Tap, and SHALL hold no copy of their logic.
9. WHILE the Game_Phone shows a Role_View, THE Game_Phone SHALL run at most one Tilt_Input, one Shake_Input and one Tap_Input. This includes the case where the same Roles arrive again in answer to a State_Request (Requirements 11.2 and 11.9).
10. WHILE the Game_Phone shows a Role_View that holds the Seer Role, WHEN the Game_Phone receives a Clue_Set, THE Game_Phone SHALL replace the shown Clues and the Letter_Line with that Clue_Set and its Letter_Number inside the handler of that message, keep no Clue of the earlier Clue_Set on the page, and start the Clue_Blink where Requirement 6.15 requires it.
11. IF the Game_Phone receives a Medium_Signal while its Phone_View is not a Role_View holding the Medium Role, a Beat_Cue while its Phone_View is not a Role_View holding the Keeper Role, or a Round_Host message it cannot read, THEN THE Game_Phone SHALL keep the shown Phone_View unchanged, run no Signal_Output and change no heart button.

### Requirement 11: Rejoin and resend

**User Story:** As a player whose phone dropped or reloaded, I want my Role and clues back, so that the round can go on.

#### Acceptance Criteria

1. WHEN the Phone_Link emits "joined", THE Game_Phone SHALL send exactly one State_Request Event_Message for that "joined". This holds after a first join, a page-load rejoin, or a reconnect.
2. WHILE the Phase is Playing, WHEN the Round_Host receives a State_Request from a Role_Holder, THE Round_Host SHALL send that Player exactly one Private_Message. The message SHALL list all of that Player's Roles and no other Player's Roles. WHERE that Player holds the Seer Role, the message SHALL also carry the Clue_Set that is current when the State_Request arrives, with the Fake_Clue marks of Requirement 6.3 and the Letter_Number of that Clue_Set. WHERE that Player holds the Guide Role, the message SHALL also carry the current Intensity, rounded to the nearest 0.05 (spirit-board-look Requirement 20.14). The Round_Host SHALL find the Role_Holder by Player_Id, which a rejoin within the Grace_Period keeps unchanged (lobby-sync Requirement 10.2).
3. WHILE the Phase is Playing, WHEN the Round_Host receives a State_Request from a Player who holds no Role, THE Round_Host SHALL send that Player exactly one Private_Message that marks the Player as watching and holds no Roles and no Clues.
4. WHILE the Phase is Lobby, Won or Lost, WHEN the Round_Host receives a State_Request, THE Round_Host SHALL send that Player exactly one Private_Message with the current Phase and no Roles and no Clues. WHERE the Phase is Won or Lost, the message SHALL also carry the result ("won" or "lost") and the Ghost_Name, so that the Game_Phone can show the End_View.
5. WHILE a Role_Holder is dropped, THE Rules SHALL keep the Round running with no pause. The Candle_Time SHALL keep burning, Beats and Missed_Beats SHALL be judged as in Requirement 8, Medium_Signals and Shake_Windows SHALL go on as in Requirement 7, and that Player SHALL stay the Role_Holder under the same Player_Id. Inputs and events that the Player sends after a rejoin SHALL count for that Player's Roles.
6. IF the Round_Host gets a "player away" or "no such player" notice for a Private_Message, THEN THE Round_Host SHALL not resend that Private_Message on its own. The Round_Host SHALL send that Player's state again only as the reply to a later State_Request (criteria 2 to 4). That reply SHALL carry the current state and SHALL repeat no Medium_Signal or Beat_Cue that was sent earlier.
7. WHEN the Game_Screen page loads, THE Round_Host SHALL start in the Lobby Phase and send the unlock request and the Lobby Broadcast_Message of Requirement 2.6, so that a Screen reload ends any Round that was running and every connected Game_Phone shows the Waiting_View (Requirement 10.7).
8. WHEN the Phone_Link emits "joined" after an earlier "joined" on the same page load, THE Game_Phone SHALL stop every input of the earlier Role_View before it starts the inputs of the new Role_View. It SHALL start the new inputs with the Grants of the page's one Start_Tap and SHALL not show the Start_Tap again.
9. WHEN the Game_Phone receives a "screen back" notice (lobby-sync Requirement 11.13), THE Game_Phone SHALL send exactly one State_Request Event_Message for that notice, after the Phone_Link has left the Screen_Away_State.
10. WHILE the Phase is Playing, WHEN a Role_Holder leaves the Player list (the Grace_Period ends, a leave request, or a kick), THE Rules SHALL keep the Round running with that Player's Roles unheld until the Round ends: no Player's inputs or events count for an unheld Role, the Round_Host sends the Private_Messages of an unheld Role to no Player, Beats and Missed_Beats are judged as in Requirement 8, and Medium_Signals and Shake_Windows go on as in Requirement 7.

### Requirement 12: Phantoms and solo play

**User Story:** As a judge playing alone, I want Phantoms to take the roles I cannot play, so that I can try the whole game by myself.

#### Acceptance Criteria

1. WHEN the host presses Start in a case where Requirement 3.5 gives Roles to Phantoms (1 Human_Player, or 2 or 3 Human_Players with the "fill with Phantoms" Seat_Mode), THE Round_Host SHALL create in the Game_Screen page one Phantom per Role left for Phantoms by Requirement 3.5 (2 Phantoms for 1 or 2 Human_Players, 1 Phantom for 3 Human_Players), have each Phantom join the Room with the Phantom_Name that the Phantom_Namer returns for it (spirit-board-look Requirement 16), which differs from every other Phantom_Name created for that Start press and from every Player_Name in the Player list of that press, and deal the Roles, from the Player list of the Start press (Requirement 3.12), only after every such Phantom shows as a connected Player in the Player list. THE Round_Host SHALL know which Players it created as Phantoms, so that the Game_Screen can show the Phantom_Mark in their Seat_Rows (spirit-board-look Requirements 6.16 and 16.10).
2. IF any Phantom created for a Start press has not joined the Room within 5000 ms of Screen time after that press, THEN THE Round_Host SHALL deal no Roles, send no lock request, keep the Phase at Lobby, send a kick request for every Phantom of that press that joined, close every Phantom of that press, and show a message on the Game_Screen that the Phantoms could not join until the host presses Start again. A Phantom whose join is rejected counts as not joined, and the Round_Host still waits the full 5000 ms.
3. THE Phantoms that the Round_Host creates SHALL connect to the Server and send messages only through the Phantom class of `kit/phantoms/phantom.ts`, and SHALL send only the message types and fields that a Game_Phone sends, with no field that marks them as Phantoms.
4. WHILE a Phantom holds the Medium Role, WHEN the Phantom receives a Medium_Signal, THE Phantom_Bot SHALL either make the Phantom send exactly one Shake_Event after a delay from 0 ms to below Shake_Window_Length − 36 ms (below 2964 ms with the starting values), so that the Shake_Event reaches the Round_Host inside the Shake_Window when the one-way network delay is the spike baseline's 18 ms median in both directions, or send no Shake_Event for that Medium_Signal with the Phantom_Bot's Medium miss chance, which is at least 0 and below 1.
5. WHILE a Phantom holds the Keeper Role, WHEN the Phantom receives a Beat_Cue for Beat k, THE Phantom_Bot SHALL either make the Phantom send exactly one Tap_Event after a delay from 0 ms to Beat_Late − 36 ms (0 to 314 ms with the starting values), so that the Tap_Event reaches the Round_Host inside Beat k's Beat_Window when the Beat_Cue is sent at Beat k and the one-way network delay is the spike baseline's 18 ms median in both directions, or send no Tap_Event for that Beat with the Phantom_Bot's Keeper miss chance, which is at least 0 and below 1.
6. THE Phantom_Bot SHALL take the current time and the random values as arguments from its caller, and its source files SHALL meet the banned-name rule of Requirement 13.2, so that a test that passes the same times, random values and received messages gets the same Shake_Events and Tap_Events at the same times.
7. WHILE the Round_Host is waiting for the Phantoms of a Start press to join, WHEN the host presses Start again, THE Round_Host SHALL create no further Phantoms and deal no Roles for that later press.
8. THE Phantom_Bot SHALL make a Phantom send a Shake_Event only as the answer to a Medium_Signal under criterion 4, and a Tap_Event only as the answer to a Beat_Cue under criterion 5, so that no Phantom causes an Off_Flash_Shake or an Off_Beat_Tap.
9. THE Phantoms that the Round_Host creates SHALL send no State_Request.

### Requirement 13: Pure Rules and tests

**User Story:** As a developer, I want the Rules to be pure and the game to be tested in Node, so that Phantoms and tests can play whole rounds without a browser.

#### Acceptance Criteria

1. WHEN the Rules are called twice with deep-equal arguments (the previous Round_State, the current Screen time, the step length, the random values and the received input), THE Rules SHALL return deep-equal Round_States both times and SHALL leave every argument value unchanged.
2. THE source text of `games/spirit-board/rules/rules.ts`, of every Round_Host file and of every Phantom_Bot file, comments excluded, SHALL contain none of `document`, `window`, `navigator`, `WebSocket`, `fetch`, `setTimeout`, `setInterval`, `requestAnimationFrame`, `Date.now`, `new Date`, `performance.now`, `Math.random` or `crypto`. Modules that these files import are not checked by this criterion.
3. THE project SHALL include Vitest unit tests next to `rules.ts` in which each of Requirements 3.9, 4.4, 5.1 to 5.6, 5.12, 6.6, 6.7, 7.3 to 7.5, 8.3 to 8.6, 8.10, 8.11, 8.14, 8.16 and 9.1 to 9.3 has at least one `describe` or `it` title containing that criterion number. Each property test (3.9, 4.4, 6.6, 6.7, 8.10 and 8.11) SHALL run at least 100 generated cases.
4. THE project SHALL include a Vitest test in `tests/` that does the following: start the Server on a free local port; run the Round_Host in Node against that Server; have test code create 4 Phantoms that join the Room before Start; press Start; drive the Medium's and the Keeper's Phantoms with the Phantom_Bot; and drive the Guide's Phantom with Tilt_Values from test code. Because the Round_Host did not create these 4 Phantoms, it counts them as 4 Human_Players and deals 1 Role to each by Requirement 3.3, with no test-only dealing input. The test SHALL pass only if all of these hold: the Phase becomes Won; the Spelled_Letters equal the Ghost_Name; every Phantom received the won result; for each Next_Letter of the Round, the Seer's Phantom received a Clue_Set holding exactly one Real_Clue; and no other Phantom received a Clue.
5. THE project SHALL include a Vitest test in `tests/` set up as in criterion 4, in which the Keeper's Phantom sends no Tap_Event, the Guide's Phantom sends no Tilt_Value, and the test's fixed random values are chosen so that the Drift alone does not complete the Ghost_Name. The test SHALL pass only if the Phase becomes Lost, every Phantom received the lost result, and the Rules counted each Beat whose Beat_Window ended before the Lost as exactly one Missed_Beat.
6. THE project SHALL include a Vitest test in `tests/` set up as in criterion 4. While the Phase is Playing, the Seer's Phantom goes offline until the Player list shows the Seer as dropped. It then comes back online within the Grace_Period, and after it is joined again, test code sends one State_Request through it. The test SHALL pass only if the Phase stayed Playing through the whole drop, the Seer's Phantom kept its Player_Id, and within 2000 ms of the State_Request the Seer's Phantom received a Private_Message listing the Seer Role and a Clue_Set equal to the Round_Host's current Clue_Set.
7. THE project SHALL pass `tsc --noEmit` and `vitest --run`, both run from the repository root, with exit code 0 and with no test of criteria 3 to 6 skipped or marked todo.
8. THE Round_Host SHALL take the Screen_Link game methods (send, listen, lock, unlock, kick), the current Screen time, a timer function and the random values from its caller, so that a test can run the Round_Host in Node with a test clock.
9. WHEN a test of criteria 4 to 6 runs, THE test SHALL pass fixed random values to the Round_Host and the Phantom_Bots, give the Round_Host and the Phantom_Bots the same test clock, and finish within 30000 ms of real time.

### Requirement 14: Folder rules, game spec file and words

**User Story:** As a kit developer, I want the game to stay inside its folder and use only the kit, so that the kit stays reusable for Game 2.

#### Acceptance Criteria

1. THE files in the Game_Folder whose names do not end in `.test.ts` SHALL import only from `kit/lobby/`, `kit/sync/`, `kit/inputs/`, `kit/outputs/`, `kit/phantoms/`, `kit/look/` and the Game_Folder, and SHALL import no path inside `clients/` or `server/`, no npm package and no Node built-in module, where "import" covers `import`, `import type`, `export … from` and dynamic `import()`.
2. THE files in `kit/` and `server/` SHALL hold no import, as defined in criterion 1, of any path inside `games/`. THE files in `clients/` SHALL import from `games/` only `games/spirit-board/screen.ts`, from the Game_Screen's Page_Entry, and `games/spirit-board/phone.ts`, from the Game_Phone's Page_Entry.
3. THE files in `clients/` and `server/` SHALL contain no Role name (Guide, Seer, Medium or Keeper, matched case-sensitively as whole words) and no code that reads, builds or changes a Round_State, a Clue, the Candle_Time or the Phase.
4. THE Game_Folder SHALL hold the Game_Spec_File `games/spirit-board/game.yaml`, written in YAML, with each of the top-level sections `id`, `title`, `players`, `roles`, `inputs`, `outputs`, `screens`, `win` and `lose` present exactly once as a line that starts at column 1 with the section name and a colon, with `id` set to `spirit-board` and `title` set to `Spirit Board`, and with no checker for the file in this spec. A test SHALL check these sections as text lines, with no YAML parser added as a dependency.
5. THE Game_Folder files, the Game_Spec_File, and the UI text of the Game_Screen and the Game_Phone (page titles included) SHALL contain no name listed in `.kiro/trademarks.txt`, matched case-insensitively, and SHALL use the words "spirit board" (any letter case) wherever the board is named and the word "Phantom" wherever a fake phone is named.
6. THE `.test.ts` files in the Game_Folder SHALL import only what criterion 1 allows, plus Vitest and other packages already listed in the root `package.json`.
7. THE changes this spec makes in `clients/` and `server/` SHALL be limited to serving the paths `/spirit-board/` and `/spirit-board/phone/`, the trailing-slash redirect of Requirement 1.6, the two Page_Entries of criterion 10, a configurable phone path in the Screen_Shell, and separating the Screen_Shell and Phone_Shell parts from the kit demo parts. The spirit-board-look spec MAY also change `clients/` with the changes listed in its Requirement 23.6, and the kit demo Screen_Client and Phone_Client SHALL keep their current views and look.
8. THE Game_Spec_File SHALL name, in `players`, 1 to 8 Players and 4 Roles; in `roles`, exactly the Guide, Seer, Medium and Keeper; in `inputs`, the Tilt_Input for the Guide, the Shake_Input for the Medium and the Tap_Input for the Keeper; in `outputs`, the Signal_Output for the Medium_Signal, the heart pulse for the Beat_Cue, the Clue_Set text for the Seer, the Wrong_Notice for a wrong Lock, the Thump for the Keeper's tap, the Chime for the Medium_Signal, the Whisper for a new Fake_Clue, the Rumble for the Guide, the Sting for the Wrong_Notice and the Ambience on the Game_Screen; in `screens`, the Game_Screen, the Waiting_View, the Role_View, the Watcher_View and the End_View; in `win`, the Spelled_Letters equalling the whole Ghost_Name (Requirements 9.1 and 9.3); and in `lose`, the Candle_Time reaching 0 or less (Requirement 9.2).
9. THE Phantom class SHALL live at `kit/phantoms/phantom.ts`, with its unit test next to it at `kit/phantoms/phantom.test.ts`, and the repository SHALL hold no top-level `phantoms/` folder. Every file that uses the Phantom class, including the files in `tests/`, SHALL import it from `kit/phantoms/phantom.ts`.
10. THE Game_Screen's Page_Entry SHALL pass the Screen_Shell parts to `games/spirit-board/screen.ts` as arguments, and THE Game_Phone's Page_Entry SHALL pass the Phone_Shell parts to `games/spirit-board/phone.ts` as arguments.

## Defaults chosen

The user asked for the simplest option that keeps the demo working on these open questions. Each line names the original question and the criteria it affects.

- OQ-9: The Guide's tilt resets to `[0, 0]` when the Guide drops, leaves, or the Screen_Link loses its connection. Affects 4.1, 4.10.
- OQ-10: As written: a dropped Medium or Keeper still gets Shake_Windows and Missed_Beats, and missed Beat_Cues are not resent. Affects 7.1, 8.6, 8.9, 11.5, 11.6.
- OQ-13: Role parts go top to bottom as Guide, Seer, Medium, Keeper. The instruction wording stays as in 10.2. Affects 10.2.
- OQ-14: "Dark" means a page background with relative luminance of at most 0.05. Affects 1.7.
- OQ-15: The Game_Screen shows the localhost, HTTPS and "server full" messages, but no "New room" button, Delay_Stats_Panel or D-key toggle. Affects 1.8, 1.10.
- OQ-16: Only the Server redirects paths without the trailing slash. The Vite dev server does not have to. Affects 1.2, 1.6.
- OQ-17: If Web Audio is missing or fails, the Round starts silently. Affects 2.4, 2.11.
- OQ-18: The Seat_Mode selection is kept while the page stays loaded, including after "Play again". Affects 2.3.
- OQ-19: With 0 Human_Players the Seat_Mode choice is hidden (it shows only with 2 or 3). Affects 2.3, 2.10.
- OQ-20: Confirmed as written: the third Human_Player in "fill with Phantoms" gets the Medium or the Keeper at random, and 0 Human_Players means no deal. Affects 3.5, 3.11.
- OQ-21: Tilt size is the vector length of (x, y). Affects 4.2.
- OQ-22: The Pointer starts at the Board centre, which the layout keeps outside every field. Affects 4.8, Glossary.
- OQ-23: No catch-up bound for the drawn Pointer. The smoothing is left to design and polish. Affects 4.6.
- OQ-24: A negative or non-finite step length counts as 0 ms. Affects 4.7, 8.2.
- OQ-25: A correct Lock gets no feedback beyond the filled blank. A wrong Lock flashes the Letter_Field red for Wrong_Flash_Length (500 ms), shows a Candle_Flicker (Candle_Flicker_Length, 300 ms), shows the Cost_Text "−10 s" near the Candle and plays a short "wrong" sound on the Screen. Affects 5.2, 5.3, 5.12, 5.13.
- OQ-26: Fields never touch. "Inside" is judged by the end-of-step position, edges included. Affects 5.1, 5.5, Glossary.
- OQ-27: No limit beyond 5.9: any Ghost_Name letter, the first one included, may be dark. Affects 5.9, 5.11.
- OQ-28: An unlit Dark_Letter is dimmer but readable, a lit one looks like a normal letter, and there is no extra hint (an unlit one gets no hold mark under 5.7). Affects 5.7, 7.6.
- OQ-29: Clue texts come from a fixed Clue_Phrase_List and are at most Clue_Max_Length (40) characters. Affects 6.6, 6.7, Glossary.
- OQ-30: A Fake_Clue stays until the Clue_Set is replaced. Its position before or after the Real_Clue is random. Affects 6.2, 6.4, 6.11.
- OQ-31: A wrong Lock does not trigger or move a Fake_Clue. Affects 6.2, 6.9.
- OQ-32: The first Medium_Signal comes one gap after Round start. Each later one comes one gap after the previous Shake_Window closed, and none comes while a window is open. A counted shake sets Lit_Until. Affects 7.1 to 7.3.
- OQ-33: The end of the Shake_Window is included. Affects 7.4, 12.4, Glossary.
- OQ-34: Confirmed: a missed Medium_Signal costs no Candle_Time and gets no feedback on the Screen or any phone, so the Screen does not show when the Medium was signalled. Affects 7.4, 7.11, 7.12.
- OQ-35: An Off_Beat_Tap or a Missed_Beat shows a Candle_Flicker (Candle_Flicker_Length, 300 ms) on the Screen with no sound, together with a Cost_Text near the Candle that shows the total lost in that call (for example "−1 s"). Several in one Rules call give one Candle_Flicker and one Cost_Text. Affects 8.5, 8.6, 8.14, 8.15, 8.17.
- OQ-36: When one step passes several Beats, every Missed_Beat is still charged, but the Beat_Cue, the heart pulse and the heartbeat sound happen once, for the latest Beat only. Affects 8.6, 8.9, 8.12.
- OQ-37: The ghost stays shown for the whole Won Phase with no win sound required. The appear animation is left to polish. Affects 9.4.
- OQ-38: The jump scare lasts Jump_Scare_Length (2000 ms). There is no loudness requirement. Affects 9.5.
- OQ-39: "Play again" appears on Lost only after the jump scare ends. Affects 9.5, 9.10.
- OQ-40: At "Play again" the Round_Host kicks every Phantom it created, connected or dropped. Affects 9.7, 12.2.
- OQ-41: The "Phantoms could not join" message stays until the next Start press. Affects 12.2.
- OQ-42: A rejected Phantom join counts as not joined, and the Round_Host waits the full 5000 ms. Affects 12.1, 12.2.
- OQ-43: Phantoms that the Round_Host creates send no State_Request. Affects 11.1, 12.3, 12.9.
- OQ-44: Accepted: after a Screen reload, old Phantoms stay as dropped Players until their Grace_Period ends. Affects 11.7, 12.1.
- OQ-46: In the Lost test the Guide sends no tilt, and the fixed random values keep the Drift from completing the name. Affects 13.5.
- OQ-47: Confirmed: 30000 ms real-time limit. Affects 13.9.
- OQ-48: `crypto` and `new Date` stay banned, and the Phantom_Bot files fall under 13.2 too. Affects 12.6, 13.2.
- OQ-49: The unit-test list in 13.3 stays as written, plus 8.16 for the Extra_Tap rule. Affects 13.3.
- OQ-50: The Clue_Set does not change while the Seer is offline in the rejoin test. The 11.6 reply carries the current state. Affects 11.6, 13.6.
- OQ-51: Confirmed: non-test Game_Folder files import no npm package. The QR code comes from the Screen_Shell parts passed in. Affects 1.3, 14.1, 14.10.
- OQ-52: `game.yaml` sections are checked as text lines, with no YAML dependency added. Affects 14.4.
- OQ-53: 14.8 is enough until the game-spec spec fixes the format. Affects 14.4, 14.8.
- OQ-54: `structure.md` now shows `game.yaml`. Affects 14.4, Introduction.
- OQ-55: The future game-spec spec will add `kit/game-spec/` to the list in 14.1. Affects 14.1.
- OQ-56: Task 24 (folder move) adds `kit/look/` to the list in 14.1: the colour maths in `kit/look/colour.ts`, which imports nothing, so Game 2 can use it. Affects 14.1.
- OQ-56: The Role_Pairs are Guide and Seer, and Medium and Keeper, replacing Guide and Keeper, and Seer and Medium. After a play test, tilting while tapping every second was too hard for one Player. The new pairs also match solo mode, where Phantoms hold the Medium and the Keeper. With 3 Human_Players in "share roles", Medium and Keeper always stay together. Affects 3.4, 3.9, 3.13.
- OQ-57: The Seer's Role_View shows "Letter N of M" above the Clues, and the Clue list blinks once (Clue_Blink_Length, 600 ms) when the Clue_Set differs from the shown one, because two neighbouring letters can give the same Clue text (for example D and E) and the Seer could not see that a new Clue_Set had arrived. The Clue_Blink is a single change on the whole list, not the Fake_Tell. The Letter_Number goes only to the Seer. When a Game_Phone shows no Clue_Set, for example after a rejoin that shows the Waiting_View first, the first Clue_Set blinks. Affects 6.3, 6.4, 6.12 to 6.18, 10.2, 10.10, 11.2.
- OQ-58: The Game_Screen shows "You found the spirit: NAME" in Won and "The candle died" in Lost, the latter only after the jump scare. Affects 9.4, 9.5.
- OQ-59: A Cost_Text shows the Candle_Time lost in one Call_Result (a wrong Lock, Off_Beat_Taps and Missed_Beats, added up) for Cost_Text_Length (1200 ms). A new Cost_Text replaces a shown one. No Cost_Text shows when the same call sets the Phase to Lost. Totals are rounded to whole seconds. Affects 5.13, 8.15, 8.17, 8.18, 8.19.
- OQ-60: An Off_Flash_Shake gets no Cost_Text and no Candle_Flicker, so the Screen still does not show when the Medium was signalled. Affects 7.5, 7.11, 7.12, 7.13.
