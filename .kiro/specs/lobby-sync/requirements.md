# Requirements Document

## Introduction

This spec covers the lobby and sync layer of Séance Kit: `kit/lobby`, `kit/sync`, `server/`, `clients/screen`, `clients/phone`, and a minimal Phantom client in `phantoms/`.

The screen creates a room and shows a room code and a QR code. Phones join by QR code or by typing the code, pick a name, and appear in the screen's player list. The server only manages rooms and relays messages. Phones send their latest input value to the screen at 30 Hz, and send discrete events (such as taps and votes) right away. The screen can send a message to all phones or to one phone only. Phones and the screen can drop and rejoin within 120 s without losing their place. The host can close the current Room and start a new one from the screen. The screen can show live delay stats per phone.

The approach is the one proven in `spike/`: a fixed 30 Hz latest-value send loop, delay measured as round trip / 2 with the screen echoing `seq`, and the server setting the sender id.

Out of scope: game rules, per-game player min/max, roles, saving and restoring game state, solo mode, game bots, inputs beyond the generic latest-value input and the generic Event_Message (tilt, shake, tap and vote, and the meaning of event payloads, belong to `kit/inputs`), outputs (`kit/outputs`), re-asking for input after the screen comes back (for example re-opening a vote, which is up to each game), and hosting.

## Glossary

- **Server**: The Node.js process in `server/`. Manages Rooms, relays messages, and (outside dev) serves the built client files and `/ws` on one port.
- **Screen**: The big shared display. Runs the Screen_Client.
- **Screen_Client**: The Vite app in `clients/screen/`. Creates a Room and shows the room code, QR code, player list and Delay_Stats.
- **Phone**: A player's controller device.
- **Phone_Client**: The Vite app in `clients/phone/` that runs on a Phone.
- **Phantom**: A fake phone in `phantoms/`. Connects over a real WebSocket and sends the same messages as a Phone_Client.
- **Lobby_Module**: The room logic in `kit/lobby/`: room codes, joining, names, Slots, locking, kicking, tokens, Grace_Periods, cleanup.
- **Sync_Module**: The code in `kit/sync/`: message types, the Message_Checker, the Send_Loop, and delay measurement.
- **Message_Checker**: The part of the Sync_Module that decides whether a received message has a valid shape.
- **Send_Loop**: The part of the Sync_Module that sends the latest input value at a fixed rate.
- **Room**: A group of one Screen and up to 8 Players, identified by a Room_Code.
- **Room_Code**: 4 uppercase letters from the alphabet A–Z without I and O (24 letters).
- **Join_URL**: `<base>/phone/?room=<Room_Code>`. `<base>` is the `PUBLIC_URL` env var if set, else the origin the Screen_Client page was loaded from.
- **Player**: A Phone or Phantom that has joined a Room. Has a Player_Id, a Player_Name and a Slot.
- **Player_Id**: The id the Server gives a Player. The Server attaches the Player_Id to every message the Player sends.
- **Player_Name**: The name a Player picks: 1–16 grapheme clusters (user-perceived characters, so an emoji counts as 1) after trimming whitespace, with no Control_Characters and no lone (unpaired) UTF-16 surrogates, at most 64 UTF-8 bytes after trimming, unique within a Room when compared case-insensitively.
- **Control_Character**: A Unicode character in the general category Cc (for example U+0000–U+001F and U+007F–U+009F).
- **Slot**: A Player's seat number in a Room, from 1 to 8.
- **Open_State**: The Room state in which new Players can join.
- **Locked_State**: The Room state in which new Players cannot join. Rejoining with a valid Rejoin_Token still works.
- **Rejoin_Token**: A secret string the Server gives a Player on join, made from at least 128 bits of the random values passed in to the Lobby_Module. The Phone_Client stores it in localStorage keyed by Room_Code.
- **Screen_Token**: A secret string the Server gives the Screen_Client on Room creation, made from at least 128 bits of the random values passed in to the Lobby_Module. The Screen_Client stores it in sessionStorage, which survives a tab reload but is separate for each tab, so a second screen tab creates its own Room.
- **Close_Room_Request**: A screen-only request that carries the Screen_Client's stored Screen_Token and asks the Server to delete that Screen_Token's Room and create a new Room.
- **Grace_Period**: 120 s, starting when a connection drops. During the Grace_Period a valid token gives back the dropped Player's (or Screen's) place.
- **Phone_Link**: The part of the Sync_Module that holds a phone's connection to the Server: joining, rejoining, reconnecting, the Send_Loop, Event_Messages and the wake ping. The Phone_Client and the Phantom both use the Phone_Link.
- **Screen_Link**: The part of the Sync_Module (`kit/sync/screen-link.ts`) that holds the Screen_Client's connection to the Server: Room creation, screen rejoin, Close_Room_Request, reconnecting, the Player list, Echoes and the screen send methods (Private_Message, Broadcast_Message, lock, unlock, kick). The Screen_Client uses the Screen_Link.
- **Try_Time_Limit**: 5 s. For the Phone_Link, counted from the moment the Phone_Link starts a join attempt, a page-load rejoin attempt, or a reconnect try; within the Try_Time_Limit the attempt must get a "joined" reply (or, for a join or page-load rejoin, a rejection). For the Screen_Link, counted from the moment the Screen_Link starts a Room creation, a screen rejoin, a Close_Room_Request (including the one sent on an already open Current_Connection after the host presses "New room"), or a reconnect try; within the Try_Time_Limit the attempt must get a Room_Code reply or a rejection.
- **Input_Message**: A phone → screen message that carries the latest input value, a `seq` number, and the sending device's `performance.now()` at send time.
- **Event_Message**: A phone → screen message that carries one discrete event (for example a tap or a vote), a `seq` number, and the sending device's `performance.now()` at send time (`t`). The Sync_Module treats the event payload as opaque; `kit/inputs` defines its meaning.
- **Private_Message**: A screen → one phone message, addressed by Player_Id.
- **Broadcast_Message**: A screen → all phones message.
- **Echo**: A screen → phone message that returns the `seq` of a received Input_Message.
- **Delay_Sample**: One one-way delay value, computed by a Phone_Client as (time the Echo arrived − send time) / 2.
- **Delay_Stats**: The median and p95 of a Player's Delay_Samples received over the last 10 s, and the Player's Input_Message rate over the same window.
- **Delay_Stats_Panel**: The part of the Screen_Client page that shows Delay_Stats. Hidden by default.
- **Screen_Away_State**: The Phone_Client state that starts when the Phone_Client receives a "screen away" notice and ends when the Phone_Client receives a "screen back" notice.
- **Ping_Message**: A client → server message of type `"ping"` that asks the Server for a Pong_Message. Separate from the WebSocket protocol ping in Requirement 6.11. It carries a number `n`.
- **Pong_Message**: A server → client message of type `"pong"`, sent in reply to a Ping_Message. It carries the same `n` as the Ping_Message it answers.
- **Current_Connection**: The WebSocket connection a Phone_Client or Screen_Client opened most recently.
- **Max_Message_Size**: 4096 bytes (4 KB) of message text.
- **Drop**: The end of a WebSocket connection without a Leave, for example a closed tab, a lost network, or a sleeping iPhone. A connection that the Server counts as dead after missed pings is also a Drop.
- **Silence_Limit**: 3 s with no message of any type arriving on the Current_Connection (no Echo, Pong_Message, notice or any other message).
- **Wake_Event**: The page becoming visible (`visibilitychange`) or the browser `online` event; for the Phantom, `goOnline`.

## Requirements

### Requirement 1: Create a Room

**User Story:** As a host, I want the screen to create a room with a short code and a QR code, so that friends can join from their phones.

#### Acceptance Criteria

1. WHEN the Screen_Client connects to the Server without a Screen_Token, THE Server SHALL create a Room and send the Screen_Client the Room_Code, the Screen_Token, and, only when the `PUBLIC_URL` env var is set, the Join_URL base.
2. THE Lobby_Module SHALL generate each Room_Code as 4 letters drawn from the 24-letter alphabet A–Z without I and O, using the random values passed in to the Lobby_Module.
3. WHEN the Lobby_Module generates a Room_Code that an existing Room already uses, including a Room whose Screen is in its Grace_Period, THE Lobby_Module SHALL generate a different Room_Code.
4. WHEN the Screen_Client receives a Room_Code, THE Screen_Client SHALL show the Room_Code in text and a QR code that decodes to exactly the Join_URL `<base>/phone/?room=<Room_Code>`.
5. WHERE the `PUBLIC_URL` env var is set, THE Server SHALL use the value of `PUBLIC_URL`, with all trailing slashes removed, as the Join_URL base.
6. WHERE the `PUBLIC_URL` env var is not set, THE Screen_Client SHALL use the origin (scheme, host and port) the Screen_Client page was loaded from as the Join_URL base.
7. WHERE the `PUBLIC_URL` env var is not set, IF the Screen_Client page was loaded from `localhost` or `127.0.0.1`, THEN THE Screen_Client SHALL show, together with the Room_Code and the QR code, a warning that phones cannot reach the Join_URL.
8. IF the Screen_Client page was not loaded over `https`, THEN THE Screen_Client SHALL show, together with the Room_Code and the QR code, a warning that motion sensors on phones need HTTPS, whatever the host.
9. WHEN a Room is created, THE Lobby_Module SHALL put the Room in the Open_State with 0 Players.
10. IF a Room would be created, on a first connect, in place of a screen rejoin (Requirement 11.6), or after a Close_Room_Request (Requirement 12.10), while the Server already has 100 Rooms, counting Rooms whose Screen is in its Grace_Period, THEN THE Server SHALL create no Room, issue no Screen_Token, and send the Screen_Client a rejection with a "server full" reason.
11. WHEN the Screen_Client receives a "server full" rejection, THE Screen_Client SHALL show no Room_Code and no QR code, show that the server has no free rooms, and ask the host to try again later.
12. IF the `PUBLIC_URL` env var is set to a value that is not an absolute `http` or `https` URL, THEN THE Server SHALL refuse to start and print an error that names `PUBLIC_URL`.

### Requirement 2: Phone start tap

**User Story:** As a player, I want one "Touch to start" tap that sets up my phone, so that motion sensors work and my phone does not sleep during the game.

#### Acceptance Criteria

1. WHEN the Phone_Client page loads, THE Phone_Client SHALL show a "Touch to start" button and keep the join form hidden until the start tap has finished.
2. WHEN the player taps "Touch to start", THE Phone_Client SHALL call `DeviceOrientationEvent.requestPermission()` inside the tap handler, before any `await`, on browsers that provide `DeviceOrientationEvent.requestPermission`.
3. WHEN the player taps "Touch to start", THE Phone_Client SHALL request a Screen Wake Lock.
4. WHEN the motion permission request and the wake lock request have finished, THE Phone_Client SHALL show for each request exactly one status: "granted", "denied", or "not supported".
5. IF the browser API for a request is missing, THEN THE Phone_Client SHALL show "not supported" for that request.
6. WHERE `DeviceOrientationEvent` exists without `requestPermission`, THE Phone_Client SHALL show "granted" for motion.
7. IF a request is refused or fails, THEN THE Phone_Client SHALL show "denied" for that request.
8. WHEN both statuses are shown, THE Phone_Client SHALL show the join form or send the rejoin request (Requirement 10.5), whatever the statuses are.
9. WHEN the page becomes visible again after being hidden, THE Phone_Client SHALL request the Screen Wake Lock again if the start tap had granted it.
10. IF the wake lock request made when the page becomes visible again fails, THEN THE Phone_Client SHALL show "denied" for the wake lock.

### Requirement 3: Join a Room

**User Story:** As a player, I want to join by scanning the QR code or typing the code and then pick a name, so that I appear in the game.

#### Acceptance Criteria

1. WHEN the Phone_Client is opened with a `room` query parameter, THE Phone_Client SHALL fill in the room code field with that value converted to uppercase and keep the field editable.
2. THE Lobby_Module SHALL match typed Room_Codes case-insensitively.
3. WHEN a join request has a Room_Code that matches an existing Room in the Open_State, a valid Player_Name, and the Room has fewer than 8 Players, counting Players within a Grace_Period, THE Server SHALL add the Player to the Room and send the Phone_Client its Player_Id, Player_Name, Slot and Rejoin_Token.
4. WHEN a Player joins, THE Lobby_Module SHALL give the Player the lowest free Slot from 1 to 8, counting the Slots of Players within a Grace_Period as taken.
5. WHEN a Player joins, THE Lobby_Module SHALL store the Player_Name with leading and trailing whitespace removed.
6. IF a join request has a Player_Name that is empty after trimming or longer than 16 grapheme clusters after trimming, THEN THE Server SHALL reject the join with a "bad name" reason.
7. IF a join request has a Player_Name that is longer than 64 UTF-8 bytes after trimming, THEN THE Server SHALL reject the join with a "bad name" reason.
8. IF a join request has a Player_Name that contains a Control_Character, THEN THE Server SHALL reject the join with a "bad name" reason.
9. THE Lobby_Module SHALL count the length of a Player_Name in grapheme clusters, so that one emoji counts as 1 character.
10. IF a join request has a trimmed Player_Name that equals, case-insensitively, the Player_Name of a Player in the Room (connected or within a Grace_Period), THEN THE Server SHALL reject the join with a "name taken" reason.
11. WHEN the Phone_Client receives a "bad name" or "name taken" rejection, THE Phone_Client SHALL show the reason, keep the entered room code, and ask the player for another name.
12. IF a join request has a Room_Code that matches no Room, THEN THE Server SHALL reject the join with a "no such room" reason.
13. IF a join request targets a Room in the Locked_State, THEN THE Server SHALL reject the join with a "room locked" reason.
14. IF a join request targets a Room that has 8 Players, THEN THE Server SHALL reject the join with a "room full" reason.
15. WHEN the Phone_Client receives its Rejoin_Token, THE Phone_Client SHALL store the Rejoin_Token in localStorage under a key that contains the Room_Code, replacing any Rejoin_Token stored under the same key.
16. IF a connection sends a join request after the connection has already sent 10 join requests, accepted or rejected, within the preceding 60 s (sliding window), THEN THE Server SHALL reject that join request with a "too many tries" reason without checking the Room_Code or Player_Name.
17. THE Server SHALL count only join requests, accepted or rejected, toward the limit in Requirement 3.16, count no rejoin requests toward that limit, and reject no rejoin request with a "too many tries" reason.
18. WHEN the Phone_Client receives a "too many tries" rejection, THE Phone_Client SHALL show that the player must wait one minute before trying again.
19. IF a join request matches more than one rejection reason, THEN THE Server SHALL send only the first matching reason in this order: "too many tries", "no such room", "room locked", "room full", "bad name", "name taken".
20. IF the Server rejects a join request, THEN THE Server SHALL leave the Room state unchanged, give out no Rejoin_Token, and keep the connection open.
21. WHEN the Phone_Client receives a "no such room", "room locked" or "room full" rejection, THE Phone_Client SHALL show the reason, keep the entered Player_Name, and ask the player to check the room code or ask the host.
22. IF a join request has a Player_Name that contains a lone (unpaired) UTF-16 surrogate, THEN THE Server SHALL reject the join with a "bad name" reason.
23. IF the connection of a join request closes, or the Try_Time_Limit passes, before a "joined" reply or a rejection arrives, THEN THE Phone_Link SHALL close that connection and end with the reason "join failed".
24. WHEN the Phone_Link ends with the reason "join failed", THE Phone_Client SHALL show the join form again with the room code and the Player_Name the player typed, and show a "could not reach the room, try again" message.

### Requirement 4: Player list

**User Story:** As a host, I want the screen to show who has joined, so that everyone can see the room is ready.

#### Acceptance Criteria

1. WHILE the Screen_Client's connection is linked to a Room, WHEN a Player joins, rejoins, drops, leaves, is kicked, or loses their Slot, THE Server SHALL send the Screen_Client the full updated list of Players before relaying any later message from that Room.
2. THE Server SHALL put in each Player list entry exactly the Player_Id, Player_Name, Slot, and connected status (`"connected"` or `"dropped"`, never `"unknown"`), and no token.
3. WHEN the Screen_Client receives a Player list from the Screen_Link (a list from the Server, the empty list of Requirement 11.36, or the `"unknown"` list of Requirement 11.47), THE Screen_Client SHALL replace the shown list and show every Player's Player_Name in ascending Slot order.
4. WHILE a Player's status is `"dropped"`, THE Screen_Client SHALL show a "reconnecting" marker next to that Player's Player_Name.
5. WHEN a Player's status changes from `"dropped"` to `"connected"` or `"unknown"`, THE Screen_Client SHALL remove the "reconnecting" marker of that Player.
6. WHEN the Screen_Client connects or rejoins, THE Server SHALL send the Screen_Client the current Player list.
7. WHEN a Room is created, THE Server SHALL send the Screen_Client an empty Player list.
8. WHEN the Screen_Client rejoins, THE Server SHALL send a Player list that reflects every join, rejoin, drop, leave, kick and Slot loss that happened while the Screen was away.
9. WHILE the Player list is empty, THE Screen_Client SHALL show a "no players yet" notice next to the Room_Code and the QR code.
10. THE Screen_Client SHALL show each Player_Name as plain text and never interpret a Player_Name as markup.
11. WHILE a Player list entry has the status `"unknown"` (Requirement 11.47), until the next Player list from the Server replaces it (Requirement 11.48), THE Screen_Client SHALL show an "away" marker and no "reconnecting" marker next to that Player's Player_Name, and SHALL NOT show that Player as connected.

### Requirement 5: Lock, unlock, and kick

**User Story:** As a host, I want to lock the room at game start and remove a player, so that I control who plays.

#### Acceptance Criteria

1. WHEN the Screen_Client sends a lock request, THE Lobby_Module SHALL put the Room in the Locked_State and keep the Players unchanged, also when the Room is already in the Locked_State.
2. WHEN the Screen_Client sends an unlock request, THE Lobby_Module SHALL put the Room in the Open_State and keep the Players unchanged, also when the Room is already in the Open_State.
3. WHEN the Screen_Client sends a kick request for a Player_Id in the Room, connected or dropped, THE Lobby_Module SHALL remove that Player, free that Player's Slot and Player_Name, and cancel that Player's Rejoin_Token.
4. WHEN a connected Player is kicked, THE Server SHALL send that Phone_Client a "kicked" notice and close that Phone_Client's connection without starting a Grace_Period.
5. WHEN the Phone_Client receives a "kicked" notice, THE Phone_Client SHALL delete the stored Rejoin_Token for that Room_Code, show that the player was removed by the screen, and make no reconnect attempt.
6. IF a rejoin request carries a cancelled Rejoin_Token, THEN THE Server SHALL reject the rejoin with a "bad token" reason and leave the Room state unchanged.
7. WHEN a Player sends a leave request, THE Lobby_Module SHALL remove that Player, free that Player's Slot and Player_Name, and cancel that Player's Rejoin_Token.
8. IF the Screen_Client sends a kick request for a Player_Id that is not in the Room, THEN THE Server SHALL send the Screen_Client a "no such player" notice and leave the Room state unchanged.
9. WHEN a Player sends a leave request, THE Server SHALL close that Player's connection without starting a Grace_Period.
10. WHEN the Phone_Client sends a leave request, THE Phone_Client SHALL delete the stored Rejoin_Token for that Room_Code and make no reconnect attempt.

### Requirement 6: Server role

**User Story:** As a kit developer, I want the server to only manage rooms and relay messages, so that game logic stays on the screen and the server stays fast.

#### Acceptance Criteria

1. THE Server SHALL handle only Room management and message relay, contain no game rules, import nothing from `games/`, and, apart from the Message_Checker's shape check (Requirement 6.3), read only the message `type` and the routing and lobby fields the Server needs (the target Player_Id, the `seq` of an Echo, and the tokens, Player_Names and Room_Codes in lobby requests), leaving the payloads of Input_Messages, Event_Messages, Private_Messages and Broadcast_Messages unread and unchanged.
2. WHEN the Server relays a message from a Player, THE Server SHALL set the sender field to that Player's Player_Id and replace any sender field the client supplied, including a sender field that names another Player_Id.
3. WHEN the Server receives a message, THE Server SHALL check the message with the Message_Checker before acting on the message and before any state change.
4. IF the Message_Checker rejects a message, THEN THE Server SHALL drop the message, change no state, and keep the connection open.
5. IF a message that only the Screen_Client may send (lock, unlock, kick, Close_Room_Request, Private_Message, Broadcast_Message, Echo) arrives from a Phone or Phantom connection, THEN THE Server SHALL drop the message, change no state, and keep the connection open.
6. THE Server SHALL relay each message without synchronous file or network work and without `await` in the relay path.
7. THE Server SHALL send each relayed message once to each recipient.
8. THE Server SHALL relay the messages from one sender to each recipient in the order the Server received the messages.
9. WHILE running in production mode, THE Server SHALL serve the built Screen_Client at `/`, the built Phone_Client at `/phone/`, and the WebSocket endpoint at `/ws`, on one port.
10. WHILE running in dev mode, THE Vite dev server SHALL serve the Screen_Client and the Phone_Client and proxy `/ws` to the Server.
11. WHILE a WebSocket connection is open, THE Server SHALL send a WebSocket ping on that connection every 5 s.
12. IF a connection misses the pong replies to 2 pings in a row, THEN THE Server SHALL close that connection, count the connection as a Drop no later than 15 s after the last pong, and start the Grace_Period for the Player or Screen of that connection.
13. IF a join, rejoin, leave, Input_Message or Event_Message arrives from the Screen_Client connection, THEN THE Server SHALL drop the message.
14. IF an Input_Message, Event_Message or leave request arrives from a connection that is not linked to a Player, THEN THE Server SHALL drop the message.
15. WHEN the Server receives a Ping_Message from any connection, THE Server SHALL reply with a Pong_Message to that connection only, change no state, and count the Ping_Message toward no limit.
16. WHEN the Server receives a Ping_Message, THE Server SHALL send the Pong_Message of Requirement 6.15, with the Ping_Message's `n`, in the same handling step, starting no timer, using no `await`, and doing no file or network work before the send.

### Requirement 7: Phone → screen input at 30 Hz

**User Story:** As a game developer, I want phones to send their latest input value at a fixed rate, so that the screen gets fresh input with low delay.

#### Acceptance Criteria

1. WHILE an input source is active, THE Send_Loop SHALL check for a new input value on a fixed schedule of one check every 1000/30 ms and send at most one Input_Message per check.
2. THE Send_Loop SHALL send no more than 31 Input_Messages in any 1000 ms window.
3. WHEN an input value changes between two sends, THE Send_Loop SHALL send only the most recent value at the next send.
4. WHEN no new input value has arrived since the last send, THE Send_Loop SHALL skip that send and use no `seq` number for the skipped send.
5. THE Send_Loop SHALL put in each Input_Message a `seq` number one higher than the previous Input_Message from the same Player, and the sending device's `performance.now()` at send time.
6. WHEN the Server receives an Input_Message from a Player, THE Server SHALL relay the Input_Message, with the sender field set to that Player's Player_Id, only to the connected Screen_Client of that Player's Room.
7. WHILE the Phone_Client or Phantom is not connected, THE Send_Loop SHALL skip sends, keep the latest input value, and queue no messages.
8. WHEN the Phone_Client or Phantom reconnects, THE Send_Loop SHALL send at most one Input_Message at the first check after the reconnect.
9. WHILE the Phone_Client is in the Screen_Away_State, THE Send_Loop SHALL keep sending on the fixed schedule, and the Server drops those Input_Messages (Requirement 11.8).

### Requirement 8: Phone → screen events

**User Story:** As a game developer, I want phones to send discrete events such as taps and votes right away, so that no event is lost or merged by the 30 Hz Send_Loop.

#### Acceptance Criteria

1. WHEN the Phone_Client or Phantom sends an Event_Message, THE Sync_Module SHALL write the Event_Message to the connection during the same call, outside the Send_Loop's 30 Hz schedule.
2. THE Sync_Module SHALL put in each Event_Message a `seq` number one higher than the previous Event_Message sent on the same connection by the same Player, using an Event_Message `seq` counter separate from the Input_Message `seq`, and the sending device's `performance.now()` at send time as `t`.
3. WHEN N events are sent within one Send_Loop interval, THE Sync_Module SHALL send N Event_Messages in the order the events were sent, without merging any of them.
4. WHEN the Sync_Module sends an Event_Message, THE Sync_Module SHALL leave the Send_Loop state and the Input_Message `seq` unchanged.
5. WHEN the Server receives an Event_Message from a Player, THE Server SHALL relay the Event_Message, with the sender field set to that Player's Player_Id, only to the Screen_Client of that Player's Room, in the order the Server received the Event_Messages.
6. THE Sync_Module SHALL pass the Event_Message payload through without reading or changing the payload, so that the payload arrives unchanged.
7. IF the Sync_Module is asked to send an Event_Message while not connected, THEN THE Sync_Module SHALL send nothing, queue nothing, leave the Event_Message `seq` unchanged, and return "not sent".

### Requirement 9: Screen → phones messages

**User Story:** As a game developer, I want the screen to send a message to all phones or to one phone, so that games can share public updates and secret clues.

#### Acceptance Criteria

1. WHEN the Screen_Client sends a Broadcast_Message, THE Server SHALL relay the Broadcast_Message once to each open Player connection in the Room, and to no dropped Player, no other Room, and not the Screen_Client.
2. IF the Screen_Client sends a Broadcast_Message while the Room has no connected Players, THEN THE Server SHALL drop the Broadcast_Message and send no notice.
3. WHEN the Screen_Client sends a Private_Message addressed to a Player_Id, THE Server SHALL relay the Private_Message only to the connection of that Player and to no other connection.
4. IF a Private_Message is addressed to a Player_Id that is not in the Room (never issued, issued in another Room, or belonging to a kicked, left or expired Player), THEN THE Server SHALL drop the Private_Message and send the Screen_Client a "no such player" notice that includes the Player_Id.
5. IF a Private_Message is addressed to a Player that is dropped and within the Grace_Period, THEN THE Server SHALL drop the Private_Message and send the Screen_Client a "player away" notice that includes the Player_Id.
6. WHEN a dropped Player rejoins, THE Server SHALL deliver none of the messages that were dropped while the Player was dropped.
7. THE Server SHALL relay Broadcast_Message and Private_Message payloads unchanged.
8. THE Server SHALL deliver Broadcast_Messages and Private_Messages to each recipient in the order the Screen_Client sent them.

### Requirement 10: Phone rejoin

**User Story:** As a player whose phone dropped, I want to come back to the same room with my name and slot, so that the game can go on without a restart.

#### Acceptance Criteria

1. WHEN a Player's connection Drops, THE Lobby_Module SHALL keep that Player's Player_Id, Player_Name and Slot for the Grace_Period, counted from the time the Server detects the Drop.
2. WHEN a rejoin request carries a valid Rejoin_Token (issued for that Room, not cancelled, and less than 120 s since the Server detected the Drop) for a Player within the Grace_Period, THE Server SHALL link the new connection to that Player and send the Phone_Client the same Player_Id, Player_Name and Slot.
3. WHILE the Room is in the Locked_State, THE Server SHALL accept rejoin requests that carry a valid Rejoin_Token.
4. WHEN the Grace_Period of a dropped Player ends, THE Lobby_Module SHALL remove that Player, free that Player's Slot, and cancel that Player's Rejoin_Token.
5. WHEN the Phone_Client page loads with a `room` value that matches, case-insensitively, the Room_Code of a stored Rejoin_Token, THE Phone_Client SHALL send a rejoin request with that Rejoin_Token after the start tap and keep the join form hidden unless the rejoin is rejected or fails (Requirements 10.22 and 10.23).
6. WHEN the Phone_Client's connection closes without a "kicked", "replaced" or "room closed" notice and without a leave request, THE Phone_Client SHALL try to reconnect and rejoin with the stored Rejoin_Token.
7. WHILE the Phone_Client is trying to reconnect, THE Phone_Client SHALL wait 250 ms before the first try, then 500 ms, 1000 ms and 2000 ms, and then 2000 ms between all later tries.
8. THE Phone_Client SHALL count a reconnect try as failed when the connection fails to open, closes before the Server accepts the rejoin, or gets no "joined" reply within the Try_Time_Limit (Requirement 10.21), and SHALL then schedule the next try with the wait of Requirement 10.7.
9. WHILE the Phone_Client is trying to reconnect, WHEN the page becomes visible (`visibilitychange`) or the browser fires the `online` event, THE Phone_Client SHALL start a reconnect try within 100 ms, without resetting the 120 s count, and, if a try is in flight at that moment, first close that try's connection and count that try as failed so that the next wait of Requirement 10.7 is the one after it.
10. IF 120 s, measured on the Phone, have passed since the Phone_Client's connection closed without a successful rejoin, THEN THE Phone_Client SHALL stop trying to reconnect and show the join form with the room code filled in.
11. IF a rejoin is rejected with a "bad token" reason, THEN THE Phone_Client SHALL delete the stored Rejoin_Token, stop trying to reconnect, and show the join form.
12. WHEN a Player rejoins, THE Sync_Module on that Phone_Client SHALL remove all pending `seq` entries so that Echoes from the previous connection create no Delay_Samples.
13. WHEN a rejoin request carries a valid Rejoin_Token for a Player whose previous connection is still open, THE Server SHALL link the new connection to that Player, send the previous connection a "replaced" notice, and close the previous connection without starting a Grace_Period.
14. WHEN the Phone_Client receives a "replaced" notice, THE Phone_Client SHALL stop trying to reconnect and show that the player is now playing from another tab or device.
15. IF a rejoin request carries a Rejoin_Token that was never issued or was issued for another Room, THEN THE Server SHALL reject the rejoin with a "bad token" reason and change no state.
16. WHILE the Phone_Client is trying to reconnect, THE Phone_Client SHALL show "reconnecting" and send no Input_Messages or Event_Messages.
17. WHEN a Player rejoins while the Screen is away, THE Server SHALL send that Phone_Client a "screen away" notice (Requirement 11.14).
18. WHILE the Phone_Client is connected or in the Screen_Away_State, WHEN the page becomes visible (`visibilitychange`) or the browser fires the `online` event, THE Phone_Client SHALL send a Ping_Message at once.
19. IF no Pong_Message with the same `n` arrives within 1 s after the Ping_Message of Requirement 10.18, whether the Phone_Client is connected or in the Screen_Away_State, THEN THE Phone_Client SHALL close that connection and start the reconnect and rejoin of Requirements 10.6–10.9.
20. THE Phone_Client SHALL act only on messages, close events and error events from its Current_Connection and ignore those events from every other connection, so that a notice on an old connection leaves the Phone_Client state unchanged.
21. IF a reconnect try gets no "joined" reply within the Try_Time_Limit, whether the try's connection is still opening or is open without a reply, THEN THE Phone_Client SHALL close that try's connection and count the try as failed (Requirement 10.8).
22. IF the connection of the page-load rejoin request (Requirement 10.5) closes, or the Try_Time_Limit passes, before a "joined" reply or a rejection arrives, THEN THE Phone_Link SHALL close that connection, end with the reason "rejoin failed", and keep the stored Rejoin_Token.
23. WHEN the Phone_Link ends with the reason "rejoin failed", THE Phone_Client SHALL show the join form with the room code filled in.
24. THE Phone_Link SHALL provide a dispose operation, which the Phone_Client uses when its page is torn down and the Phantom uses when the Phantom is torn down.
25. WHEN the Phone_Link is disposed, THE Phone_Link SHALL stop listening for Wake_Events, cancel every pending timer (reconnect wait, 120 s give-up, Ping_Message timeout, Try_Time_Limit, and Silence_Limit), and stop the Send_Loop.
26. WHEN the Phone_Link is disposed, THE Phone_Link SHALL close the Current_Connection without sending a leave request and keep the stored Rejoin_Token.
27. WHEN the Phone_Link is disposed, THE Phone_Link SHALL report no status change and no end of the link to its listeners.
28. WHILE the Phone_Link is disposed, THE Phone_Link SHALL treat every later call as a no-op that sends nothing, opens no connection and starts no timer, and SHALL return "not sent" for every request to send an Event_Message.
29. WHILE the Phone_Link is connected or in the Screen_Away_State, IF the Silence_Limit passes on the Current_Connection, counted from the later of the "joined" reply and the last message of any type that arrived on the Current_Connection, and no Ping_Message is waiting for its Pong_Message, THEN THE Phone_Link SHALL send one Ping_Message.
30. IF no Pong_Message with the same `n` as the waiting Ping_Message (Requirement 10.18 or 10.29) arrives on the Current_Connection within 1 s after that Ping_Message was sent, THEN THE Phone_Link SHALL close the Current_Connection and start the reconnect and rejoin of Requirements 10.6–10.9, and SHALL count no other message that arrives in that 1 s as a Pong_Message.
31. THE Phone_Link SHALL keep at most one Ping_Message waiting for a Pong_Message, shared by the wake check (Requirement 10.18) and the silence check (Requirement 10.29); IF a Wake_Event arrives while a Ping_Message is waiting, THEN THE Phone_Link SHALL send no new Ping_Message and keep the 1 s deadline of the waiting Ping_Message.
32. IF a Wake_Event arrives less than 500 ms after the last Wake_Event the Phone_Link acted on, THEN THE Phone_Link SHALL ignore that Wake_Event and SHALL not restart the 500 ms window from it, so that `visibilitychange` and `online` fired together on unlock count as one wake (one Ping_Message under Requirement 10.18, or one reconnect try under Requirement 10.9). A Wake_Event that is not ignored counts as acted on, also when Requirement 10.31 sends no new Ping_Message.
33. IF opening the connection of a reconnect try throws (for example a bad or blocked URL), THEN THE Phone_Link SHALL count the try as failed and schedule the next try with the wait of Requirement 10.7, the same as a close (Requirement 10.8).
34. IF opening the connection of a join request or of the page-load rejoin request throws, THEN THE Phone_Link SHALL end with the reason "join failed" (Requirement 3.23) or "rejoin failed" (Requirement 10.22), the same as a close.
35. IF a reconnect try's rejoin is rejected with a reason other than "bad token", THEN THE Phone_Link SHALL close that try's connection, keep the stored Rejoin_Token, count the try as failed, and schedule the next try with the wait of Requirement 10.7, with the 120 s limit of Requirement 10.10 still in force.
36. WHILE a reconnect try is in flight, WHEN 120 s have passed under Requirement 10.10, THE Phone_Link SHALL close that try's connection, start no later reconnect try, and end as in Requirement 10.10.

### Requirement 11: Screen rejoin

**User Story:** As a host, I want a screen tab reload to keep the room, so that a reload does not end the party.

#### Acceptance Criteria

1. WHEN the Screen_Client receives a Screen_Token, THE Screen_Client SHALL store the Screen_Token and the Room_Code in sessionStorage, replacing any stored values.
2. WHEN the Screen_Client's connection Drops, THE Lobby_Module SHALL keep the Room, its Players, its Open_State or Locked_State, and the Players' connections for the Grace_Period.
3. WHEN the Screen_Client's connection Drops, THE Server SHALL send every connected Player a "screen away" notice.
4. WHEN the Screen_Client page loads with a Screen_Token stored in the sessionStorage of the current tab and without the query parameter `new=1`, THE Screen_Client SHALL send a screen rejoin request with that Screen_Token.
5. WHEN a screen rejoin request carries a valid Screen_Token within the Grace_Period, THE Server SHALL link the new connection to the Room, send the Screen_Client the Room_Code and Player list, send every connected Player a "screen back" notice, and end the Screen's Grace_Period.
6. IF a screen rejoin request carries a Screen_Token that is unknown or past its Grace_Period, THEN THE Server SHALL handle the request as a Room creation under Requirement 1 (a new Room, or a "server full" rejection under Requirement 1.10).
7. WHEN the Server creates a new Room in place of a screen rejoin or after a Close_Room_Request, THE Screen_Client SHALL replace the stored Screen_Token and Room_Code and show the new Room_Code and QR code, with the Player list cleared under Requirement 11.36.
8. WHILE the Screen of a Room is away (from the Screen's Drop until a screen rejoin under Requirement 11.5 or the end of the Screen's Grace_Period), THE Server SHALL drop Input_Messages and Event_Messages from Players in that Room and never deliver the dropped messages later.
9. WHEN the Phone_Client receives a "screen away" notice, THE Phone_Client SHALL enter the Screen_Away_State and show that the screen is reconnecting and that input is not counted.
10. WHEN a screen rejoin request carries a valid Screen_Token for a Room whose previous Screen_Client connection is still open, THE Server SHALL link the new connection to the Room, send the new connection the Room_Code and Player list, send the previous connection a "replaced" notice, close the previous connection, and send the Players no "screen away" or "screen back" notice.
11. WHEN the Screen_Client receives a "replaced" notice, THE Screen_Client SHALL show that the room is now shown in another tab or window, make no reconnect try, and send no more screen rejoin requests until the page reloads.
12. WHILE the Phone_Client is in the Screen_Away_State, THE Phone_Client SHALL block taps, send no Event_Messages, and keep no events to send later.
13. WHEN the Phone_Client receives a "screen back" notice, THE Phone_Client SHALL leave the Screen_Away_State, clear the screen-away display, and accept taps and send Event_Messages again.
14. WHEN a Player rejoins while the Screen is away, THE Server SHALL send that Phone_Client a "screen away" notice right after the rejoin response.
15. THE Screen_Client SHALL show a "New room" button.
16. WHEN the host presses the "New room" button, or the Screen_Client page loads with the query parameter `new=1`, THE Screen_Client SHALL ignore the stored Screen_Token for rejoining and request a new Room for the current tab only.
17. WHEN the Screen_Client requests a new Room while the sessionStorage of the current tab holds a Screen_Token, THE Screen_Client SHALL send a Close_Room_Request with that Screen_Token.
18. WHEN the Screen_Client requests a new Room while the sessionStorage of the current tab holds no Screen_Token, THE Screen_Client SHALL connect without a Screen_Token (Requirement 1.1).
19. WHEN the Screen_Link's Current_Connection closes without a "replaced" notice or a "room closed" notice, including the connection of a Room creation, screen rejoin or Close_Room_Request that has not yet received a Room_Code reply, THE Screen_Link SHALL try to reconnect, with each try sending the request chosen under Requirements 11.26 and 11.27.
20. WHILE the Screen_Link is trying to reconnect, THE Screen_Link SHALL wait between tries as in Requirement 10.7 (250 ms, 500 ms, 1000 ms, then 2000 ms between all later tries), counting only the tries failed since the later of the last Room_Code reply and the start of the latest request started by a page load, the "New room" button or the retry button (Requirement 11.35), and keep trying until a Room_Code reply arrives, a "server full" rejection arrives (Requirement 1.10), or the 120 s limit of Requirement 11.28 passes.
21. THE Screen_Link SHALL act only on messages, close events and error events from its Current_Connection and ignore those events from every other connection, so that a notice on an old connection leaves the Screen_Link state unchanged.
22. WHILE the Screen_Link is linked to a Room (from the Room_Code reply until a "replaced" or "room closed" notice, a connection close, or the Screen_Link sending a Close_Room_Request), IF the Silence_Limit passes on the Current_Connection, counted from the later of that reply and the last message of any type that arrived on the Current_Connection, and no Ping_Message sent on the Current_Connection is waiting for its Pong_Message, THEN THE Screen_Link SHALL send one Ping_Message.
23. IF no Pong_Message with the same `n` arrives on the Current_Connection within 1 s after the waiting Ping_Message (Requirement 11.22 or 11.39) was sent, THEN THE Screen_Link SHALL close that connection and start one reconnect as in Requirements 11.19 and 11.20, and SHALL count no other message that arrives in that 1 s as a Pong_Message.
24. IF opening any Screen_Link connection throws (Room creation, Close_Room_Request, screen rejoin, or reconnect try), THEN THE Screen_Link SHALL count the throw as a failed try, the same as a connection close under Requirement 11.19, and schedule the next try with the wait of Requirement 11.20; the next try SHALL send the request chosen under Requirements 11.26 and 11.27.
25. IF a Room creation, screen rejoin, Close_Room_Request (including the one sent on an already open Current_Connection after the host presses "New room") or reconnect try gets no Room_Code reply and no rejection within the Try_Time_Limit, whether the try's connection is still opening or is open without a reply, THEN THE Screen_Link SHALL close that try's connection, count the try as failed, and schedule the next try with the wait of Requirement 11.20.
26. WHILE the Screen_Link is trying to reconnect after a "New room" request or a page load with `new=1` (Requirement 11.16) and no Room_Code reply has arrived since that request, THE Screen_Link SHALL make each try send a Close_Room_Request with the stored Screen_Token, or a Room creation request without a Screen_Token (Requirement 11.18) if none is stored, so that no try rejoins the old Room.
27. WHILE the Screen_Link is trying to reconnect after a page load without `new=1` or after the Current_Connection of a linked Room closed, and Requirement 11.26 does not apply, THE Screen_Link SHALL make each try send a screen rejoin request with the stored Screen_Token, or a Room creation request without a Screen_Token (Requirement 11.18) if none is stored.
28. IF 120 s, measured on the Screen's own clock, pass without a Room_Code reply, counted from the start of the latest Room creation, screen rejoin or Close_Room_Request started by a page load, the "New room" button or the retry button (Requirement 11.35) if that request has received no Room_Code reply, and otherwise from the close of the Current_Connection that last received a Room_Code reply, THEN THE Screen_Link SHALL stop trying to reconnect.
29. WHEN the Screen_Link stops trying to reconnect under Requirement 11.28 while a Screen_Token is stored, THE Screen_Link SHALL send one give-up request on a new connection: a Close_Room_Request with the stored Screen_Token, with its own Try_Time_Limit.
30. IF the give-up request of Requirement 11.29 gets no Room_Code reply because the Try_Time_Limit passes, the connection closes, opening the connection throws, or a rejection other than "server full" arrives, THEN THE Screen_Link SHALL close that connection, make no later try, and end with the status "room-lost"; a "server full" rejection SHALL be handled under Requirements 1.10 and 1.11.
31. WHEN the Screen_Link stops trying to reconnect under Requirement 11.28 while no Screen_Token is stored, THE Screen_Link SHALL make no later try and end with the status "room-lost".
32. WHILE a try is in flight, WHEN the 120 s of Requirement 11.28 have passed, THE Screen_Link SHALL close that try's connection, start no later reconnect try, and continue as in Requirement 11.29 or 11.31.
33. WHEN the Screen_Link ends with the status "room-lost" under Requirement 11.30, THE Screen_Client SHALL show "Room lost — start a new room" next to the "New room" button.
34. WHEN the Screen_Link ends with the status "room-lost" under Requirement 11.31, THE Screen_Client SHALL show "Could not reach the server — try again" with a retry button.
35. WHEN the host presses the retry button of Requirement 11.34, THE Screen_Client SHALL start the Screen_Link again as on a page load without `new=1` (Requirement 11.4 or 11.18).
36. WHEN the Screen_Link receives a Room_Code reply whose Screen_Token differs from the Screen_Token stored before the reply (compared before Requirement 11.1 replaces the stored value), or arrives while no Screen_Token is stored, THE Screen_Link SHALL treat the Room as a new Room, clear the Player list and all Delay_Stats at once, and notify the Player list listeners once with the empty list, without waiting for a Player list message from the Server.
37. WHEN the Screen_Link detects a new Room (Requirement 11.36) in reply to a screen rejoin request (reconnect try or page load) or to the give-up request of Requirement 11.29, and the reconnecting did not start from a "New room" request or a page load with `new=1`, THE Screen_Client SHALL show "Room lost — everyone scan the new code" together with the new Room_Code and QR code for 10 s.
38. WHILE the Screen_Link is trying to reconnect, WHEN a Wake_Event arrives that Requirement 11.41 does not ignore, THE Screen_Link SHALL start a reconnect try within 100 ms, without resetting the 120 s count of Requirement 11.28, and, if a try is in flight at that moment, first close that try's connection and count that try as failed so that the next wait of Requirement 11.20 is the one after it.
39. WHILE the Screen_Link is linked to a Room, WHEN a Wake_Event arrives that Requirement 11.41 does not ignore, THE Screen_Link SHALL send a Ping_Message at once, subject to Requirement 11.40.
40. THE Screen_Link SHALL keep at most one Ping_Message waiting for a Pong_Message, shared by the silence check (Requirement 11.22) and the wake check (Requirement 11.39); IF a Wake_Event arrives while a Ping_Message is waiting, THEN THE Screen_Link SHALL send no new Ping_Message and keep the 1 s deadline of the waiting Ping_Message.
41. IF a Wake_Event arrives less than 500 ms after the last Wake_Event the Screen_Link acted on, THEN THE Screen_Link SHALL ignore that Wake_Event and SHALL not restart the 500 ms window from it. A Wake_Event that is not ignored counts as acted on, also when Requirement 11.40 sends no new Ping_Message.
42. THE Screen_Link SHALL provide a dispose operation, which the Screen_Client uses when its page is torn down.
43. WHEN the Screen_Link is disposed, THE Screen_Link SHALL stop listening for Wake_Events and cancel every pending timer (reconnect wait, 120 s give-up, Ping_Message timeout, Try_Time_Limit, and Silence_Limit).
44. WHEN the Screen_Link is disposed, THE Screen_Link SHALL close the Current_Connection without sending a Close_Room_Request and keep the stored Screen_Token.
45. WHEN the Screen_Link is disposed, THE Screen_Link SHALL report no status change, no Player list change and no notice to its listeners.
46. WHILE the Screen_Link is disposed, THE Screen_Link SHALL treat every later call as a no-op that sends nothing, opens no connection and starts no timer, and SHALL return "not sent" from every send method.
47. WHEN the Screen_Link leaves the linked-to-a-Room state of Requirement 11.22 for any reason other than dispose, including sending a Close_Room_Request, THE Screen_Link SHALL set the status of every Player list entry to `"unknown"` (a third value besides `"connected"` and `"dropped"`) and notify the Player list listeners once.
48. WHEN the Screen_Link receives the next Player list from the Server, THE Screen_Link SHALL replace every `"unknown"` entry with the received list.
49. WHEN a game calls `sendPrivate`, `broadcast`, `lock`, `unlock` or `kick` while the Screen_Link is linked to a Room and the Current_Connection is open, THE Screen_Link SHALL write the message to the Current_Connection during the same call and return "sent".
50. IF a game calls `sendPrivate`, `broadcast`, `lock`, `unlock` or `kick` while the Screen_Link is not linked to a Room or the Current_Connection is not open, THEN THE Screen_Link SHALL send nothing, queue nothing, and return "not sent".
51. IF a rejection other than "server full" arrives while the Screen_Link is waiting for the reply to a Room creation, screen rejoin, Close_Room_Request or reconnect try, THEN THE Screen_Link SHALL close that try's connection, count the try as failed, and schedule the next try with the wait of Requirement 11.20, with the 120 s limit of Requirement 11.28 still in force; a "server full" rejection SHALL be handled under Requirements 1.10 and 1.11.
52. WHEN the Screen_Link receives a "room closed" notice, THE Screen_Link SHALL delete the stored Screen_Token and Room_Code, make no reconnect try, and end with the status "room-closed", which the Screen_Client shows as the room having been closed from another tab or window.

#### Phone_Link rules and the Screen_Link

Each Phone_Link rule below either has a Screen_Link counterpart or does not apply to the Screen_Link.

| Phone_Link rule | Screen_Link |
| --- | --- |
| Glossary Try_Time_Limit | Applies: the glossary entry covers the Screen_Link; see 11.25. |
| Glossary Silence_Limit | Applies: see 11.22. |
| Glossary Wake_Event | Applies (page visible or `online`): see 11.38–11.41. The Phantom's `goOnline` does not apply, because no Phantom acts as a screen. |
| Ping_Message / Pong_Message `n` | Applies: see 11.22, 11.23 and 11.40. |
| 3.23 join fails at once | Maps to the start rules: a failed start counts as a failed try and is retried (11.19, 11.24, 11.25); the link ends only at the 120 s give-up (11.28–11.31). |
| 3.24 join form with "try again" | Maps to 11.33–11.35. |
| 6.16 Pong in the same handling step | Server-side; already covers Ping_Messages from the Screen_Client. No Screen_Link rule needed. |
| 10.5 page-load rejoin | Applies: see 11.4 and 11.27. |
| 10.7 backoff | Applies: see 11.20. |
| 10.8 what counts as a failed try | Applies: see 11.19, 11.24, 11.25 and 11.51. |
| 10.9 wake while reconnecting | Applies: see 11.38. |
| 10.10 120 s give-up | Applies: see 11.28–11.31. |
| 10.12 clear pending `seq` entries | Does not apply: the Screen sends no Input_Messages, so it has no pending `seq` entries. |
| 10.18 wake ping | Applies: see 11.39. |
| 10.19 wake ping timeout | Applies: see 11.23. |
| 10.20 Current_Connection only | Applies: see 11.21. |
| 10.21 per-try time limit | Applies: see 11.25. |
| 10.22 page-load rejoin fails | Maps to the retry rules: a failing page-load screen rejoin is retried with the stored Screen_Token kept (11.19, 11.25, 11.27) until the give-up (11.28). |
| 10.23 join form after "rejoin failed" | Maps to 11.33 and 11.34. |
| 10.24 dispose operation | Applies: see 11.42. |
| 10.25 dispose stops listeners and timers | Applies: see 11.43. |
| 10.26 dispose closes without leave | Applies: see 11.44 (no Close_Room_Request, Screen_Token kept). |
| 10.27 dispose reports nothing | Applies: see 11.45. |
| 10.28 calls after dispose | Applies: see 11.46. |
| 10.29 silence ping | Applies: see 11.22. |
| 10.30 ping timeout | Applies: see 11.23. |
| 10.31 one waiting ping | Applies: see 11.40. |
| 10.32 500 ms wake window | Applies: see 11.41. |
| 10.33 throw on reconnect try | Applies: see 11.24. |
| 10.34 throw on join or page-load rejoin | Applies, with retry instead of ending: see 11.24. |
| 10.35 other rejections on a try | Applies: see 11.51. |
| 10.36 in-flight try at 120 s | Applies: see 11.32. |

### Requirement 12: Room cleanup

**User Story:** As an operator, I want rooms without a screen to be removed, so that the server does not keep dead rooms.

#### Acceptance Criteria

1. WHEN the passed-in time is 120 s or more after the Screen's Drop, THE Lobby_Module SHALL delete the Room, cancel the Screen_Token, and cancel every Rejoin_Token of that Room, whether or not Players are still connected.
2. WHILE the passed-in time is less than 120 s after the Screen's Drop, THE Lobby_Module SHALL keep the Room, its Players, the Screen_Token and every Rejoin_Token of that Room.
3. WHEN a Room is deleted while Players are connected, THE Server SHALL send each connected Player a "room closed" notice within 1 s of the deletion and then close each Player's connection.
4. WHEN the Phone_Client receives a "room closed" notice, THE Phone_Client SHALL delete the stored Rejoin_Token for that Room_Code, leave the Screen_Away_State, and show that the room has closed.
5. WHEN the Phone_Client receives a "room closed" notice, THE Phone_Client SHALL make no reconnect attempt.
6. WHEN a Room is deleted, THE Lobby_Module SHALL make that Room's Room_Code available for new Rooms.
7. WHEN a Room is deleted, THE Server SHALL stop counting that Room toward the 100-Room limit.
8. IF a join request has the Room_Code of a deleted Room that no new Room uses, THEN THE Server SHALL reject the join with a "no such room" reason.
9. WHEN the Server receives a Close_Room_Request whose Screen_Token belongs to an existing Room, THE Server SHALL delete that Room at once, cancel the Screen_Token, and cancel every Rejoin_Token of that Room, so that Requirements 12.3, 12.6 and 12.7 apply.
10. WHEN the Server has handled a Close_Room_Request, including one whose Screen_Token matches no existing Room, THE Server SHALL create a new Room for the sending Screen_Client connection under Requirement 1 (a new Room, or a "server full" rejection under Requirement 1.10).
11. THE Server SHALL delete, for a Close_Room_Request, only the Room that the request's Screen_Token belongs to.
12. IF a Close_Room_Request arrives from a Screen_Client connection linked to a Room whose Screen_Token differs from the Screen_Token in the request, THEN THE Server SHALL drop the Close_Room_Request and change no state.

### Requirement 13: Delay measurement and stats

**User Story:** As a kit developer, I want the screen to show live delay per phone, so that I can check that play feels responsive.

#### Acceptance Criteria

1. WHEN the Screen_Client receives an Input_Message, THE Screen_Client SHALL send exactly one Echo with that Input_Message's `seq`, addressed to the sending Player_Id.
2. WHEN the Server receives an Echo, THE Server SHALL relay the Echo only to the addressed Player's connection.
3. IF an Echo is addressed to a Player_Id that is unknown or belongs to a dropped Player, THEN THE Server SHALL drop the Echo and send no notice.
4. WHEN the Sync_Module sends an Input_Message, THE Sync_Module SHALL record the `seq` and the send time as a pending entry.
5. WHEN the Phone_Client receives an Echo whose `seq` is pending, THE Sync_Module SHALL compute one Delay_Sample in ms from the same device's clock and remove that `seq` from the pending entries.
6. WHEN the Phone_Client receives an Echo whose `seq` matches no pending entry, THE Sync_Module SHALL ignore the Echo.
7. WHEN a pending `seq` entry is 5 s old without an Echo, THE Sync_Module SHALL remove that entry and create no Delay_Sample for that entry.
8. WHEN the Phone_Client has Delay_Samples that it has not yet reported, THE Phone_Client SHALL attach at most 30 of those Delay_Samples, oldest first, to the next Input_Message, clear the attached Delay_Samples, and keep the rest for later Input_Messages.
9. THE Sync_Module SHALL compute Delay_Stats only from Delay_Samples reported by the same Player, over the last 10 s measured on the Screen's own clock, and never compare timestamps from two devices.
10. THE Sync_Module SHALL compute a Player's Input_Message rate as the number of Input_Messages received from that Player in the last 10 s divided by 10.
11. WHILE the Delay_Stats_Panel is shown, THE Screen_Client SHALL show for every connected Player the Player_Name, the Input_Message rate, the median and the p95 in whole ms, and refresh the display every 500 ms.
12. FOR ALL non-empty lists of n Delay_Samples, THE Sync_Module SHALL return as the median the value at rank ⌈0.5n⌉ and as the p95 the value at rank ⌈0.95n⌉ of the list sorted in ascending order (1-based ranks), both values from the list, with the median less than or equal to the p95.
13. IF a Player has no Delay_Samples in the last 10 s, THEN THE Screen_Client SHALL show "no data" for the median and the p95 and still show the Input_Message rate.
14. WHEN the Screen_Client page loads without the query parameter `debug=1`, THE Screen_Client SHALL hide the Delay_Stats_Panel.
15. WHEN the Screen_Client page loads with the query parameter `debug=1`, THE Screen_Client SHALL show the Delay_Stats_Panel.
16. WHEN the host presses the D key (`d` or `D` without Ctrl, Alt or Meta) on the Screen, THE Screen_Client SHALL switch the Delay_Stats_Panel from hidden to shown or from shown to hidden.

### Requirement 14: Message checks

**User Story:** As a kit developer, I want every message checked against a fixed set of message types, so that bad or hostile messages cannot break a room.

#### Acceptance Criteria

1. THE Sync_Module SHALL define every message type as a kebab-case `type` string with a fixed set of fields, each field with a fixed type (string, integer, number, boolean, array, or object).
2. WHEN the Message_Checker receives text that is not valid JSON or whose top-level value is not an object, THE Message_Checker SHALL return a rejection with the reason "not a message object".
3. WHEN the Message_Checker receives a message whose `type` is missing, is not a string, or is unknown, THE Message_Checker SHALL return a rejection with the reason "unknown type".
4. WHEN the Message_Checker receives a message that is missing a required field or has a field of the wrong type, THE Message_Checker SHALL return a rejection with a reason that names the field.
5. WHEN the Message_Checker receives a message larger than the Max_Message_Size, counted in UTF-8 bytes, THE Message_Checker SHALL return a rejection with a reason, checking the size before parsing.
6. WHEN the Message_Checker receives an otherwise valid message of exactly 4096 UTF-8 bytes, THE Message_Checker SHALL accept the message, and SHALL reject a message of 4097 bytes.
7. WHEN the Message_Checker accepts a message, THE Message_Checker SHALL return the message with its `type` and fields.
8. THE Message_Checker SHALL accept any JSON value as the payload of an Event_Message.
9. IF the Server receives a message larger than the Max_Message_Size, THEN THE Server SHALL drop the message.
10. THE Sync_Module SHALL provide an encoder that turns a message object into JSON text.
11. FOR ALL valid message objects whose encoded text is at most the Max_Message_Size, encoding then checking SHALL return a message deeply equal to the original (round-trip property).
12. FOR ALL valid message objects whose encoded text is at most the Max_Message_Size, the Message_Checker SHALL accept the encoded message.
13. FOR ALL input strings, THE Message_Checker SHALL return an acceptance or a rejection without throwing.

### Requirement 15: Testable room logic

**User Story:** As a kit developer, I want room logic as plain functions with time passed in, so that tests can run it in Node without waiting.

#### Acceptance Criteria

1. THE Lobby_Module SHALL take the current time in ms and random values as inputs, read none of `Date.now`, `performance.now`, `Math.random` or `crypto`, and use no timers, network, file access, DOM or other browser globals.
2. FOR ALL sequences of join, leave, drop, rejoin, kick, lock, unlock and time-passing steps, THE Lobby_Module SHALL keep every Room at 8 Players or fewer, counting dropped Players.
3. FOR ALL sequences of join, leave, drop, rejoin, kick, lock, unlock and time-passing steps, THE Lobby_Module SHALL keep the Slots within each Room unique and from 1 to 8, counting dropped Players.
4. FOR ALL sequences of join, leave, drop, rejoin, kick, lock, unlock and time-passing steps, THE Lobby_Module SHALL keep the Player_Names within each Room unique case-insensitively, counting dropped Players.
5. FOR ALL sequences of drop and rejoin steps within the Grace_Period, THE Lobby_Module SHALL give the Player back the same Player_Id, Player_Name and Slot.
6. FOR ALL dropped Players, THE Lobby_Module SHALL reject with a "bad token" reason a rejoin request whose passed-in time is 120 s or more after that Player's Drop.
7. FOR ALL generated Room_Codes, THE Lobby_Module SHALL produce exactly 4 letters, none of them I or O, different from the Room_Codes of existing Rooms.
8. FOR ALL inputs, THE Lobby_Module SHALL return the same outputs when given the same inputs (deterministic).
9. THE Lobby_Module SHALL build each Rejoin_Token and each Screen_Token from at least 128 bits of the random values passed in to the Lobby_Module.

### Requirement 16: Phantom client and tests

**User Story:** As a kit developer, I want a minimal fake phone and Vitest tests, so that I can check rooms and relaying without real phones.

#### Acceptance Criteria

1. THE Phantom SHALL connect to the Server over a real WebSocket at `/ws`, encode messages with the Sync_Module encoder, and send only the phone message types that the Phone_Client sends.
2. THE Phantom SHALL support joining with a Room_Code and Player_Name, rejoining with a Rejoin_Token, sending Input_Messages through the Send_Loop, sending Event_Messages, and computing Delay_Samples from Echoes.
3. THE Server SHALL apply identical rules to a Phantom connection and a Phone_Client connection.
4. THE Phantom SHALL send no field that marks the Phantom as a Phantom.
5. THE Phantom SHALL expose to the test code its Player_Id, Player_Name, Slot, Rejoin_Token, the rejection reasons it received, and the notices it received.
6. THE project SHALL include Vitest unit tests next to the code they test for the Lobby_Module and the Message_Checker, covering Room_Code generation, lowest free Slot, each join rejection reason, Grace_Period expiry with passed-in time, the Message_Checker rejection cases, the round-trip and accept properties, and the room invariant properties.
7. THE project SHALL include Vitest tests in `tests/` that start the Server in Node on a free local port and use Phantoms and a fake screen client that sends only screen message types to check joining, "bad name" rejection, "name taken" rejection, locking, kicking, phone rejoin, screen rejoin, Private_Message delivery to only the addressed Phantom, and Echo delivery.
8. THE tests in `tests/` SHALL check Grace_Period expiry without waiting the real 120 s, and each test SHALL finish within 10 s.
9. WHEN a test in `tests/` ends, whether the test passed or failed, THE test SHALL close all connections and stop the Server.
10. THE project SHALL run all tests with `vitest --run`, which SHALL exit with code 0 when all tests pass and with a non-zero code otherwise.
