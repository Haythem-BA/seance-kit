# Requirements Document

## Introduction

This spec adds a "Guides" setting to the Spirit Board Lobby. The host picks One, Two or Three Guides. With more than one Guide, several Human_Players hold the Guide Role together, and the Pointer moves only while every Guide tilts: it goes in the direction of their average tilt, at the speed of the weakest hand, so the Guides must move together.

The setting is an Option_Row in the Reserved_Row above the Seat_Mode Option_Row on the Lobby_Screen. The default is One, which keeps today's behaviour exactly.

The game rules otherwise do not change. The Board, the Flash, the Round timing, the Lock rules and the room code of the server and the kit stay as they are. The Difficulty row and the "Difficulty" setting are out of scope, and so are Game 2 and any change to `games/ghost-run/`.

## Glossary

- **Guides_Setting**: The Lobby choice of how many Guides the next Round uses. One of One, Two or Three. Default One. Kept on the Screen only.
- **Guides_Option_Row**: The Option_Row on the Lobby_Screen that shows the Guides_Setting, placed in the Reserved_Row.
- **Guide_Count**: The number of Guides that a Round uses. Equals the Guides_Setting, capped at the number of Human_Players at the Start press.
- **Guide_Holders**: The Human_Players who hold the Guide Role in a Round. Their number is the Guide_Count at the start of the Round and goes down when a Guide leaves.
- **Counted_Guide**: A Guide_Holder who is connected and is not a Phantom. Only Counted_Guides move the Pointer.
- **Tilt_Average**: The componentwise mean of the current Tilt_Values of all Counted_Guides.
- **Joint_Tilt**: The Guide tilt used in the Round_State. With one Counted_Guide it is that Guide's Tilt_Value. With two or more Counted_Guides it is [0, 0] when any Counted_Guide's tilt size is at or below the dead zone; otherwise it is the Tilt_Average scaled to the smaller of the Tilt_Average's size and the smallest tilt size of the Counted_Guides. The tilt size is the length of the Tilt_Value, as the existing dead zone rule uses it.
- **Human_Player**: A Player that is not a Phantom, as in the spirit-board spec.
- **Start_Press**: The Screen's press of the Start button in the Lobby, as in the spirit-board spec.
- **Round_State**: The state of one Round, as in the spirit-board spec. Holds the Holders and the Guide tilt.
- **Holders**: The map from each Role to the Player_Id that holds it, as in the spirit-board spec. Extra Guides are added to the Guide entries here.
- **Player list**: The list of Players on the Screen, with each Player's connection state, as in the lobby-sync spec.

## Requirements

### Requirement 1: Guides setting in the Lobby

**User Story:** As a host, I want to choose how many Guides a Round has, so that a group can play with more than one pointer hand.

#### Acceptance Criteria

1. WHILE the Phase is Lobby, THE Lobby_Screen SHALL show the Guides_Option_Row with the choices "1 player", "2 players" and "3 players" as bordered toggle buttons, in the same style as the Seat_Mode Option_Row.
2. THE Lobby_Screen SHALL place the Guides_Option_Row in the Reserved_Row, above the Seat_Mode Option_Row.
3. WHEN the Screen loads the Lobby, THE Screen SHALL set the Guides_Setting to One.
4. WHILE the Phase is Lobby, WHEN the host selects a choice in the Guides_Option_Row, THE Screen SHALL set the Guides_Setting to that choice and show it as selected.
5. THE Screen SHALL keep the Guides_Setting on the Screen only, and SHALL NOT send it to any Phone.
6. WHILE the Phase is Playing or the Round has ended, THE Lobby_Screen SHALL NOT show the Guides_Option_Row.
7. THE Lobby_Screen SHALL show the label "Who moves the planchette?" above the Guides_Option_Row and the hint "More hands: they must tilt together." below it, and SHALL show the label "Fewer than 4 players?" above the Seat_Mode Option_Row. Each label and hint is hidden together with its row, and keeps its space.
8. WHILE the Phase is Lobby, THE Lobby_Screen SHALL disable (dimmed, not clickable) each Guides_Option_Row choice that is higher than the number of Human_Players.
9. WHEN the Guides_Setting is higher than the number of Human_Players, THE Screen SHALL set the Guides_Setting to the highest choice that is not disabled and show it as selected. The cap in Requirement 2 is unchanged.

### Requirement 2: Deal with several Guides

**User Story:** As a host, I want the extra Guides chosen fairly at each Start press, so that every Round deals the Roles the same way.

#### Acceptance Criteria

1. WHEN a Start_Press occurs, THE Round_Host SHALL set the Guide_Count to the smaller of the Guides_Setting and the number of Human_Players in the snapshot of that Start_Press.
2. WHEN the Guide_Count is greater than one, THE Round_Host SHALL add the Guide Role to Human_Players in the order the deal already uses, skipping any Human_Player who already holds the Guide Role.
3. WHEN extra Guides are added, THE Round_Host SHALL leave each other Role with the holder that the deal gives it, and SHALL NOT change any other Role.
4. THE Round_Host SHALL NOT give the Guide Role to a Phantom.
5. WHEN the Seat_Mode is share or fill, THE Round_Host SHALL apply Criteria 1 to 4 in the same way.
6. WHEN the Guide_Count is one, THE Round_Host SHALL deal the Roles with the same random draws as before this spec.

### Requirement 3: Pointer moves only when all Guides tilt together

**User Story:** As a player, I want the Pointer to move only while every Guide tilts, in the direction of their hands and at the speed of the weakest hand, so that no Guide can carry the Pointer alone.

#### Acceptance Criteria

1. WHILE the Phase is Playing, THE Round_Host SHALL compute the Joint_Tilt over the Counted_Guides, using the latest Tilt_Value that each Counted_Guide sent, or [0, 0] for a Counted_Guide who has sent none.
2. WHILE the Phase is Playing, THE Round_Host SHALL use the Joint_Tilt as the Guide tilt in the Round_State, and SHALL apply the existing dead zone, speed and direction rules to it.
3. WHEN a Guide sends a Tilt_Value, THE Round_Host SHALL store that value for that Guide only.
4. WHEN a Human_Player who is not a Guide sends a Tilt_Value, THE Round_Host SHALL ignore it for the Pointer.
5. WHEN the Guide_Count is one, THE Round_Host SHALL move the Pointer exactly as before this spec.
6. WHILE two or more Counted_Guides exist, WHEN any Counted_Guide's tilt size is at or below the dead zone, THE Round_Host SHALL set the Guide tilt to [0, 0], so one Guide alone cannot move the Pointer.
7. WHILE two or more Counted_Guides exist and every Counted_Guide tilts past the dead zone, THE Round_Host SHALL set the Guide tilt to the Tilt_Average direction with the size of the smaller of the Tilt_Average's size and the smallest Counted_Guide tilt size.
8. WHEN only one Counted_Guide is left (the others left or are not connected), THE Round_Host SHALL use that Guide's Tilt_Value as the Guide tilt.

### Requirement 4: Guides who leave or rejoin

**User Story:** As a player, I want a Guide who leaves to stop pulling the Pointer, and to count again when they come back, so that a Round goes on with the Guides who are present.

#### Acceptance Criteria

1. WHEN a Guide is removed from the Player list, THE Round_Host SHALL remove that Guide from the Guide Role and SHALL NOT give the Guide Role to any other Player during the Round.
2. WHEN a Guide's Player becomes not connected or away, THE Round_Host SHALL exclude that Guide from the Counted_Guides and SHALL keep the Guide Role for that Player_Id.
3. WHEN a Guide who was not connected reconnects with the same Player_Id during the Round, THE Round_Host SHALL count that Guide again in the Counted_Guides.
4. WHILE the Round is Playing and no Counted_Guide exists, THE Round_Host SHALL set the Guide tilt to [0, 0] and SHALL keep the existing Guide-away handling.
5. WHEN a Guide leaves or rejoins, THE Round_Host SHALL NOT change the Roles held by other Players.

### Requirement 5: Default unchanged and tests

**User Story:** As a developer, I want the default game to stay the same and the new rules to have tests, so that the change is safe to ship.

#### Acceptance Criteria

1. WHILE the Guides_Setting is One, THE Round_Host SHALL behave the same as before this spec in the deal, the tilt rule and the Pointer motion.
2. THE Spirit_Board_Tests SHALL include unit tests, next to the code they test, for the Joint_Tilt over several Counted_Guides: all tilting, one at rest, opposite tilts, and one Counted_Guide left.
3. THE Spirit_Board_Tests SHALL include unit tests for a Guide who leaves, a Guide who is not connected, and a Guide who rejoins with the same Player_Id.
4. THE Spirit_Board_Tests SHALL include unit tests that the Guide_Count is capped at the number of Human_Players, and that a Phantom never receives the Guide Role.
5. THE Spirit_Board_Tests SHALL include a unit test that the Guide_Count of One gives the same Roles and the same random draws as before this spec.
6. WHEN the Vitest suite runs with `vitest --run`, THE existing flash tests SHALL pass without change.
7. THE implementation SHALL NOT change the server room code, the kit room life, or any file under `games/ghost-run/`.
