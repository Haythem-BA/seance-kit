# Requirements Document

## Introduction

The Ghost Run play view draws a 960 x 540 scene, scaled to fit and centred. On a window that is not 16:9 the rest of the window is flat denim, so the game does not look full screen. This spec makes the play view full screen: the canvas covers the whole window and the background (sky, stars, hills, ground, pads, ground line) is drawn over all of it. The play area (ghosts, obstacles, HUD, moon, gate) keeps its place and size.

This spec supersedes the fit text of `.kiro/specs/ghost-run-screen/` (scene scaled to fit, rest of the window denim) for the play view.

Not changed: the lobby (its picture already covers the window), the end view, the Snag_Tint and its flash limits, all motion and rules.

## Glossary

- **Scene**: the 960 x 540 scene units the game is drawn in.
- **View_Rect**: the part of the Scene that the window shows, in scene units: `x0, y0, x1, y1`. It contains the whole Scene and is centred on it.

## Requirements

### Requirement 1: Full-window canvas

**User Story:** As a player, I want the game to fill the screen, so that it looks like a full screen game on any TV or window.

#### Acceptance Criteria

1. WHILE the phase is `playing`, THE Screen SHALL size the canvas to the whole window, at the top left corner, with the pixel size following the device pixel ratio.
2. THE Screen SHALL keep the Scene scaled to fit the window and centred, as today, so the ghosts, obstacles and HUD keep their place and size.
3. THE Screen SHALL provide `viewRect(innerWidth, innerHeight)` that returns the View_Rect from the same fit maths as `fitScene`.

### Requirement 2: Background fills the window

**User Story:** As a player, I want the sky and ground to continue to the edges, so that I see no bars.

#### Acceptance Criteria

1. WHEN a View_Rect is given, THE Backdrop SHALL fill the sky from the top of the View_Rect to the ground line, and the ground from the ground line to the bottom of the View_Rect, over the full width of the View_Rect.
2. WHEN a View_Rect is given, THE Backdrop SHALL repeat the stars, both hills, the ground pads and the ground line sideways so they cover the full width of the View_Rect, scrolling as today.
3. WHEN no View_Rect is given, THE Backdrop SHALL draw exactly what it draws today (the Scene only).
4. THE Moon, the ghost shadows, the Big_Shroud, the ghosts, the obstacles, the Rope and the HUD SHALL stay at their Scene positions.

### Requirement 3: Safety and tests

#### Acceptance Criteria

1. THE Snag_Tint SHALL stay on the Scene rectangle only, so the flash area and `look/flash.test.ts` do not change.
2. THE existing draw tests SHALL keep passing without change.
3. THE tests SHALL check that `viewRect` contains the Scene, is centred, and equals the Scene for a 16:9 window; and that the Backdrop with a wide View_Rect fills sky and ground over the full width and with a tall View_Rect fills sky up to the top and ground down to the bottom.
