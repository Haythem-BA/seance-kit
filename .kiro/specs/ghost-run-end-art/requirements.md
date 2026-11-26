# Requirements Document

## Introduction

The Ghost Run end screen (Escaped and Lost) is built from code shapes: code ghosts, a code Shroud with stroked hands, and a code gate. The play view now uses SVG pictures (spec `ghost-run-art`), so the end screen still shows the old monster. This spec makes the end screen use the same pictures.

Not changed: the title, the line, the Stat_Plates, the Another run button, the star dots, the mound, the gate glow circles, the ghost shadows, the ground line, the lobby (its seat ghosts stay as they are), and all end screen text and motion.

This spec supersedes the drawing texts of `.kiro/specs/ghost-run-screen/` for the end screen art where they differ.

While the Art_Set is not loaded (`null`), the end screen draws the code art of today.

## Glossary

- **Art_Set**: the `GhostRunArt` object of `screen/art.ts`, or `null`.

## Requirements

### Requirement 1: End screen takes the Art_Set

**User Story:** As a developer, I want the end screen to receive the loaded pictures, so that it can draw them.

#### Acceptance Criteria

1. THE end view `update` SHALL take the current Art_Set (or `null`) as a third argument, and the Screen SHALL pass its Art_Set when it calls `update`.
2. WHEN a picture is drawn in the end view, THE end view SHALL use an SVG `image` element whose `href` is the `src` of the loaded picture.
3. WHILE the Art_Set is `null`, THE end view SHALL draw exactly what it draws today.

### Requirement 2: Lost screen

#### Acceptance Criteria

1. WHILE the Art_Set is loaded, THE end view SHALL draw each ghost as its seat-tinted ghost picture, in the box and transform of the play view ghost.
2. WHILE the Art_Set is loaded, THE end view SHALL draw the Shroud as the Shroud_Body picture, centred on x 720 above the ghosts, and SHALL NOT draw the code Shroud body, face, or the two stroked hands.

### Requirement 3: Escaped screen

#### Acceptance Criteria

1. WHILE the Art_Set is loaded, THE end view SHALL draw each of the four ghosts as its seat-tinted ghost picture.
2. WHILE the Art_Set is loaded, THE end view SHALL draw the Gate picture in place of the code gate (the stone arch, its shade, the light opening and the moon arc), standing on the ground line, centred on x 716. The mound, the glow circles, the ghost shadows and the ground line stay.

### Requirement 4: Tests

#### Acceptance Criteria

1. THE existing end view tests SHALL keep passing with `art` `null` (callers pass `null`).
2. THE tests SHALL check, with a fake Art_Set, that the Lost and Escaped screens contain `image` elements with the right `href`, and do not contain the code shapes they replace.
