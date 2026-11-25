# Requirements Document

## Introduction

This spec changes two strings on the big Screen of Ghost Run. The change is text only: no layout, colour, font, size, rule or input changes.

1. The Lobby_View tagline, in `games/ghost-run/screen/lobby-view.ts`, changes from "Four little ghosts. One thread. Run." to "Little ghosts. One thread. Run." The new text does not name a player count, so it fits lobbies of 1 to 4 players.
2. The first Stat_Plate of the End_View, in `games/ghost-run/screen/frame.ts` (`endLabels`), changes its label from "run" to "m run". Its value stays the distance rounded to whole metres.

This spec supersedes the requirement texts in `.kiro/specs/ghost-run-screen/` that quote the old strings: Requirement 6.1 (line 133 of its requirements.md), Requirement 7.6 (line 158 of its requirements.md), and the task 8 text that quotes the label "run" (line 65 of its tasks.md). Where those texts differ from this spec, this spec applies. The existing tests that expect the old strings (`games/ghost-run/screen/frame.test.ts` and `games/ghost-run/screen/end-view.test.ts`) are updated to the new strings.

Out of scope: the phone End view. It already shows "m run" and does not change. Also out of scope: any other lobby or End text, the stat values, the Stat_Plate layout, and the game rules.

## Glossary

- **Screen**: The big shared display (lobby-sync glossary).
- **Host_View**: The Screen state that holds the phase of the round and the room data (ghost-run-screen glossary).
- **Lobby_View**: The Screen view shown while the Host_View phase is `lobby` (ghost-run-screen glossary).
- **End_View**: The Screen view shown while the Host_View phase is `ended` (ghost-run-screen glossary).
- **Stat_Plate**: One of the three linen plates on the End_View, each with a number and a label (ghost-run-screen glossary). (Changed by the ghost-run-kit-look spec, 2026-11-26: the plates are now dark tiles.)
- **Tagline**: The line of text below the title "GHOST RUN" on the Lobby_View. (Changed by the ghost-run-kit-look spec, 2026-11-26: the title text is now "Ghost Run".)

## Requirements

### Requirement 1: Lobby tagline text

**User Story:** As a player, I want the lobby tagline to fit any group of one to four players, so that the lobby reads the same whatever the size of the group.

#### Acceptance Criteria

1. WHILE the Host_View phase is `lobby`, THE Lobby_View SHALL show the Tagline "Little ghosts. One thread. Run." below the title "GHOST RUN". (Changed by the ghost-run-kit-look spec, 2026-11-26: the title text is now "Ghost Run".)
2. THE Lobby_View SHALL show the Tagline in Figtree 600 at 22 px in linen at 80 % opacity, at the same position and with the same line height as the text it replaces. (Changed by the ghost-run-kit-look spec, 2026-11-26: the Tagline is now Fredoka, on a dark kit pill.)
3. WHILE the Host_View phase is `lobby` and the number of connected humans is 1, 2, 3 or 4, THE Lobby_View SHALL show the same Tagline text, so that the Tagline fits every lobby of one to four players.
4. WHILE the Host_View phase is `lobby`, THE Lobby_View SHALL NOT show the text "Four little ghosts. One thread. Run."

### Requirement 2: End_View distance label

**User Story:** As a player, I want the first End_View plate to name its unit, so that I can read the distance without guessing.

#### Acceptance Criteria

1. WHILE the Host_View phase is `ended`, THE End_View SHALL show the first Stat_Plate with the label "m run".
2. WHILE the Host_View phase is `ended`, THE End_View SHALL show as the value of the first Stat_Plate the run distance rounded to whole metres, as before. For example, a distance of 120.4 m SHALL show the value "120" and the label "m run", so the plate reads "120 m run".
3. WHILE the Host_View phase is `ended`, THE End_View SHALL show the second Stat_Plate with the clean wave count and the label "clean waves", and the third Stat_Plate with the snag count and the label "snags", as before.
4. WHILE the Host_View phase is `ended`, THE End_View SHALL NOT show the label "run" alone on the first Stat_Plate.
