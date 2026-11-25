---
inclusion: fileMatch
fileMatchPattern:
  - "games/*/look/**/*.ts"
  - "games/*/screen/**/*.ts"
  - "games/*/theme.ts"
---

# Look and motion

Visual effects in the games stay inside the flash limits below. Colours and motion values come from the source files named here.

## Flash limits

Each limit has a guard file and a test file next to it.

- Spirit Board: a span of 1000 ms (`FLASH_SPAN_MS`) holds at most 3 Flash_Cycles and Red_Flash_Cycles (`FLASH_MAX_CYCLES`). A change counts when Relative_Luminance changes by 0.1 or more (`FLASH_MIN_CHANGE`). Numbers: `games/spirit-board/constants.ts`. Guard: `games/spirit-board/look/flash-guard.ts`. Test: `games/spirit-board/look/flash-guard.test.ts`.
- Ghost Run snag flash: the flash rises over 80 ms (`FLASH_RISE_MS`), falls over 420 ms (`FLASH_FALL_MS`), and a new flash start waits 500 ms (`FLASH_COOLDOWN_MS`). Numbers: `games/ghost-run/look/motion.ts`. Guard: `games/ghost-run/look/flash.ts`. Test: `games/ghost-run/look/flash.test.ts`.
- Ghost Run phone: at most 3 flashes (`FLASH_LIMIT`) in any 1000 ms window (`FLASH_WINDOW_MS`). Numbers: `games/ghost-run/phone/constants.ts`. Guard: `games/ghost-run/phone/flash-limiter.ts`. Test: `games/ghost-run/phone/flash-limiter.test.ts`.

## Look sources

- Each game has its own look. Spirit Board uses `games/spirit-board/look/`. Ghost Run uses `games/ghost-run/look/`. Do not share look code between the two games.
- Shared phone parts: `kit/look/phone-kit.ts` (`PHONE_KIT_COLOURS`, `phoneKitCss`) is the one shared look file. It imports nothing; each game passes its own colours from its Theme_File (phone-kit-look spec).
- Colours come from the Theme_File of the game: `games/spirit-board/theme.ts` (`THEME.colours`) and `games/ghost-run/theme.ts` (`PALETTE`, `SEAT_COLOURS`, `SHROUD`).
- Motion values come from the Motion_File of the game: `games/spirit-board/look/motion.ts` and `games/ghost-run/look/motion.ts`.
- Do not write a colour or a motion value as a literal in game code. Add it to the source file first.

## Phone layout

- Ghost Run: the game view has a maximum width of 390 px. Source: `games/ghost-run/look/phone-style.ts` (`.ghost-run-view`) and `games/ghost-run/phone/constants.ts` (`PHONE_VIEWPORT`).
- Spirit Board: the phone page uses a fluid width with at least 16 px page padding on `#app` (more where the device safe area needs it), and has no width breakpoint. Source: `games/spirit-board/look/look.ts` (`PHONE_CSS`).
- No `@media` rule exists in `clients/`, `games/` or `kit/`.

## Decisions

- The browser layout check and its result are in `.kiro/specs/steering-pack/requirements.md`, Decisions.
