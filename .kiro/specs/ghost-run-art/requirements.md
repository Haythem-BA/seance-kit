# Requirements Document

## Introduction

This spec swaps the code-drawn art of the Ghost Run Screen for SVG pictures. Each picture is drawn into the same place and size the code draws today, and keeps the same motion. The pictures are flat sticker art (ink outline, flat fills) made in Figma.

Pieces: Ghost (per seat colour, now with two hands), Moon, Tombstone, Gate, Gate_Icon, Big_Shroud (body and two arms), Mini_Shroud.

Stays code (not changed): stars, hills, ground, ghost shadows, name tags, the Rope (now from hand to hand), knots, the Moon halos, the Gate glow discs, the gap tape and its marks, the Snag_Tint, all HUD text, all motion.

While the pictures are not loaded yet (or fail to load), the Screen draws the code art of today. So the old draw code stays as the fallback, and the old draw tests keep testing it.

This spec supersedes the drawing texts of `.kiro/specs/ghost-run-screen/` and `.kiro/specs/ghost-run-kit-look/` for these pieces where they differ. Ghost Run and Spirit Board do not share look code (steering `look-and-motion.md`), so Ghost Run has its own copy of the ghost picture and its own loader.

Out of scope: the phone, the lobby and End views (their SVG ghosts use `ghostFaceSvg`), game rules, collisions, the flash limits.

## Glossary

- **Screen**: The big shared display (lobby-sync glossary).
- **Art_Set**: The loaded pictures of this spec: four tinted Ghost images (one per seat), Moon, Tombstone, Gate, Gate_Icon, Shroud_Body, Shroud_Arm_Upper, Shroud_Arm_Lower.
- **Art_File**: One SVG file under `clients/public/art/ghost-run/`.
- **Fallback**: The code drawing of today, used for a piece while the Art_Set is `null`.
- **Hand_Point**: A point on a Ghost where the Rope is held. Each Ghost has a left and a right Hand_Point.
- **Rope**: The thread between neighbour ghosts, drawn by `drawThread` (ghost-run-screen glossary: Thread).

## Requirements

### Requirement 1: Art files and loading

**User Story:** As a player, I want the Screen to show the new pictures, so that Ghost Run looks like the kit art.

#### Acceptance Criteria

1. THE repo SHALL hold the Art_Files `ghost.svg`, `moon.svg`, `tombstone.svg`, `gate.svg`, `gate-icon.svg`, `shroud-body.svg`, `shroud-arm-upper.svg` and `shroud-arm-lower.svg` under `clients/public/art/ghost-run/`, served at `/art/ghost-run/<name>.svg`. (The files are added with this spec.)
2. WHEN the Screen starts, THE Screen SHALL load every Art_File once and decode it, and SHALL hold the Art_Set only after all pictures are decoded.
3. WHEN the Screen loads the Ghost picture, THE Screen SHALL make one Ghost image per seat by replacing the fill `#FFF8EC` (body and both arms) with that seat's colour from `SEAT_COLOURS`.
4. WHILE the Art_Set is `null`, THE Screen SHALL draw every piece with its Fallback.
5. IF any Art_File fails to load or decode, THEN THE Screen SHALL keep the Art_Set `null` and keep drawing the Fallback, with no error shown to the players.

### Requirement 2: Ghosts and two-hand Rope

**User Story:** As a player, I want my ghost to hold the rope in its hands, so that the ghosts look linked.

#### Acceptance Criteria

1. WHILE the Art_Set is loaded, THE Screen SHALL draw each Ghost as its seat's Ghost image, in the same box, pivot, rotation and lift as the code ghost of today (feet at the pivot).
2. WHILE the Art_Set is loaded, THE Screen SHALL NOT draw the code body, face or highlight of a Ghost.
3. THE Screen SHALL give each Ghost a left and a right Hand_Point, which move and rotate with the Ghost.
4. THE Screen SHALL draw the Rope between each pair of neighbour ghosts from the left Hand_Point of the right ghost to the right Hand_Point of the left ghost, with the same sag, the same straight line when either ghost is snagged, and the same widths and colours as today.
5. THE Screen SHALL draw a knot on each Hand_Point that holds a Rope end, and no knot on a hand that holds no Rope.
6. THE Screen SHALL keep the name tags, the ghost shadows and the ghost motion (jump, hop, snag lean and wobble) as today.

### Requirement 3: Moon, Tombstone, Gate and Gate_Icon

**User Story:** As a player, I want the sky, the stones and the gate in the same art style, so that the scene looks like one picture.

#### Acceptance Criteria

1. WHILE the Art_Set is loaded, THE Screen SHALL draw the Moon picture centred at (872, 150) with its disc the size of today's disc, and SHALL keep the three code halos.
2. WHILE the Art_Set is loaded, THE Screen SHALL draw each Tombstone as the Tombstone picture, with its ground line on the obstacle ground (y 444) at the same x and the same height above ground as today.
3. WHILE the Art_Set is loaded and the Gate is visible, THE Screen SHALL draw the Gate picture at the same x and ground as today, with its arch the height of today's arch, on top of the two code glow discs.
4. WHILE the Art_Set is loaded, THE Screen SHALL draw the Gate_Icon picture with its feet at (777, 57), the height of today's icon.
5. WHILE the Art_Set is loaded, THE Screen SHALL NOT draw the code shapes these pictures replace.

### Requirement 4: Big_Shroud and Mini_Shroud

**User Story:** As a player, I want the shroud to reach for us with real arms, so that losing the gap feels scary.

#### Acceptance Criteria

1. WHILE the Art_Set is loaded, THE Screen SHALL draw the Shroud_Body picture with its left edge at x -56, its width 372 and its bottom at y 448.
2. WHILE the Art_Set is loaded, THE Screen SHALL draw the two arm pictures from their fixed place on the Shroud_Body to the hand tip x `handTipX(gap)`, stretched in x only, so the arms reach further as the gap is lost.
3. WHILE the Art_Set is loaded, THE Screen SHALL draw the Mini_Shroud as the Shroud_Body picture fitted inside the box (275, 20, 30, 36), with no arms.
4. WHILE the Art_Set is loaded, THE Screen SHALL NOT draw the code shroud body, face or arm strokes.

### Requirement 5: Safety and tests

**User Story:** As a developer, I want the swap to keep the flash limits and the tests, so that nothing else breaks.

#### Acceptance Criteria

1. THE Screen SHALL keep the Snag_Tint and its flash limits unchanged.
2. THE Screen SHALL draw the pieces in the same order as today.
3. THE existing draw tests SHALL keep passing against the Fallback (Art_Set `null`); tests that read `handX`/`handY` SHALL be updated to the two Hand_Points.
4. THE tests SHALL check, with a fake Art_Set, that each piece calls `drawImage` with its picture and box, and does not draw the code shape it replaces.
