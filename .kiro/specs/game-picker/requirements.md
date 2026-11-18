# Requirements Document

## Introduction

This spec adds a game picker to the root page of Séance Kit. Today the page at `/` shows the old screen page (`clients/screen`). After this spec, `/` shows a picker: the title "SÉANCE KIT" and one card per game. A visitor taps a live game's card to open that game. A game that is not ready yet shows its card with the label "Coming soon" and does not respond to taps.

The picker reads its games from one list in code. Adding a game later (for example Ghost Run) is one new entry in that list. The picker has the same dark look as Spirit Board, works at phone width, and needs no image files or new dependencies.

The old screen page and the old phone page keep working at their own paths (`/screen/` and `/phone/`). Nothing is deleted.

Terms from the spirit-board spec and the spirit-board-look spec keep their meaning here, among them: Theme, Theme_Fonts, Font_Folder and Room_Code.

## Glossary

- **Picker_Page**: The page at `/` that lists the games. It is a client page under `clients/`, and it holds no game rules.
- **Game_List**: The one list of Game_Entries in code that the Picker_Page reads.
- **Game_Entry**: One item of the Game_List. It has an id, a name, one line of text, a Picture, a status of `live` or `coming-soon`, and an href (only for a live game).
- **Game_Card**: The card that the Picker_Page draws for one Game_Entry. It shows the name, the line and the Picture.
- **Picture**: A small drawing made in code, either inline SVG or CSS. No image file is loaded for a Picture.
- **Coming_Soon_Label**: The text "Coming soon" on a Game_Card whose Game_Entry has the status `coming-soon`.
- **Theme_Colours**: The colours from `games/spirit-board/theme.ts` (THEME.colours): the room background `#07060a`, the cream text `#eadfc4`, the gold `#d9b86a` and the brass `#a8833f`.
- **Screen_Page**: The old screen page at `/screen/`.
- **Phone_Page**: The old phone page at `/phone/`.
- **Dev_Server**: The Vite dev server, set up in `vite.config.ts`.
- **Prod_Server**: The Node server that serves the built files, set up in `server/static-files.ts`.
- **Phone_Width**: 360 CSS pixels.

## Requirements

### Requirement 1: Picker page with title

**User Story:** As a visitor, I want the root page to show the game picker with the title, so that I can see which games are available.

#### Acceptance Criteria

1. WHEN a visitor opens `/`, THE Picker_Page SHALL show the title "SÉANCE KIT" at the top of the page.
2. THE Picker_Page SHALL show the title in gold small capitals using the Theme_Fonts caps face.

### Requirement 2: Games from one list

**User Story:** As a developer, I want the games to come from one list in code, so that adding a game means adding one entry.

#### Acceptance Criteria

1. THE Picker_Page SHALL read every game from the Game_List.
2. THE Picker_Page SHALL show one Game_Card for each Game_Entry in the Game_List, in the order of the list, with the name, the line and the Picture of that Game_Entry.
3. WHEN a Game_Entry is added to the Game_List, THE Picker_Page SHALL show a Game_Card for it without any other code change.
4. THE Game_List SHALL hold the Spirit Board entry with the name "Spirit Board", the line "Spell the word together" and the status `live`, and the Ghost Run entry with the name "Ghost Run", the line "Jump together, escape the Shroud" and the status `coming-soon`.

### Requirement 3: Live game cards link to their game

**User Story:** As a visitor, I want to tap a live game's card to open that game, so that I can start playing.

#### Acceptance Criteria

1. WHEN a visitor taps the Game_Card of a live Game_Entry, THE Picker_Page SHALL open the href of that Game_Entry.
2. THE Spirit Board Game_Entry SHALL have the href `/spirit-board/`.

### Requirement 4: Coming-soon game cards

**User Story:** As a visitor, I want to see games that are not ready yet, so that I know they are coming, without being able to open them.

#### Acceptance Criteria

1. IF a Game_Entry has the status `coming-soon`, THEN THE Picker_Page SHALL show its Game_Card with the Coming_Soon_Label.
2. IF a Game_Entry has the status `coming-soon`, THEN THE Picker_Page SHALL draw its Game_Card without a link, so that a tap on it does not open any page.
3. IF a Game_Entry has the status `coming-soon`, THEN THE Picker_Page SHALL leave its Game_Card out of the keyboard tab order.

### Requirement 5: Look, phone width and page serving

**User Story:** As a visitor, I want the picker to look like Spirit Board and work on a phone, and I want the old pages to keep working, so that the whole kit stays usable.

#### Acceptance Criteria

1. THE Picker_Page SHALL use the Theme_Colours as its background, text, title and card border colours.
2. THE Picker_Page SHALL use the Theme_Fonts, loaded from the existing font files in `clients/public/fonts/`, for all its text.
3. THE Picker_Page SHALL draw every Picture as inline SVG or CSS in code, and SHALL load no image file for a Picture.
4. THE Picker_Page SHALL lay out its Game_Cards in one column that fits within Phone_Width, with no horizontal scrolling.
5. WHEN a visitor opens `/` on the Dev_Server or on the Prod_Server, THE server SHALL serve the Picker_Page at `/`.
6. WHEN a visitor opens `/screen/` or `/phone/` on the Dev_Server or on the Prod_Server, THE server SHALL serve the Screen_Page or the Phone_Page at that path, as it does today.

## Decisions

- **Location:** The Picker_Page is its own client page under `clients/picker/`. It holds only the shell and the list. No game rules go there.
- **Game_List file:** The list is `clients/picker/games.ts`. It is a plain array of plain objects with no enums.
- **Game_Entry fields:** `id`, `name`, `line`, `picture`, `href` (optional, only for live games) and `status` (`"live"` or `"coming-soon"`). A coming-soon entry has no href and is never a link.
- **Root mapping:** The Dev_Server and the Prod_Server both map `/` to the Picker_Page. The Screen_Page stays at `/screen/` in both.
- **Fonts:** The Picker_Page reuses the two TTF files already in `clients/public/fonts/`. No new font files are added.
- **Pictures:** Each Picture is a small inline SVG written in the Picker_Page code.
- **Dependencies:** No new dependencies.
