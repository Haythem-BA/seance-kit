# Requirements Document

## Introduction

This spec adds the shared "kit look" for the three game phones (Ghost Run, Spirit Board, Haunted Canvas). Today each phone has its own look (blue felt, brown and serif, white), and the shared shell parts (the Sound button and the Ready_Steps) use the old Spirit Board colours. After this spec there is one CSS builder, `kit/look/phone-kit.ts`, that every game phone can use for the parts the three games share: the page, the shell views (Touch to start, join form, Joining…, The game ended), the buttons, the text fields, the upright note and the away overlay.

The look was made as an in-browser mockup (11 phone frames at 390 x 844) and its decisions were taken on 2026-11-25 (see Decisions). All values and the CSS are copied into this spec folder, so the spec needs nothing outside the repo.

This spec only adds the builder and changes two shell parts. No game uses the builder yet: each game's own kit-look spec (ghost-run-kit-look, spirit-board-phone-look, haunted-canvas-kit-look) switches its phone to it. The shell logic (`clients/phone/shell.ts`, `join-form.ts`, `start-tap.ts`) does not change.

The checkpoint for this spec is that `.kiro/hooks/check.sh`, `npx tsc --noEmit` and `npx vitest --run` all pass from the workspace root.

## Glossary

- **Phone_Kit**: The new file `kit/look/phone-kit.ts`. It imports nothing.
- **Phone_Kit_Colours**: The token table `PHONE_KIT_COLOURS` in the Phone_Kit (design.md "Tokens").
- **Phone_Kit_Css**: The function `phoneKitCss(c, fontStack)` in the Phone_Kit. It returns the shared phone CSS text, with every colour taken from `c` and the font from `fontStack`.
- **Game_Phone**: The phone page of one game.
- **Mute_Toggle**: The shell's "Sound on / Sound off" button (`clients/phone/mute-toggle.ts`).
- **Ready_Steps**: The shell's "Get ready to haunt!" block in the start view (`clients/phone/ready-steps.ts`, front-page-look spec).
- **Away_Overlay**: The shell's "The screen is away" overlay (`clients/phone/away-overlay.ts`). It already reads `--away-bg` and `--away-fg`.
- **Kit_Font**: Fredoka (variable, weights 300 to 700), file `clients/public/fonts/Fredoka-Variable.ttf` (already in the repo). Stack `"Fredoka", "Trebuchet MS", sans-serif`.

## Requirements

### Requirement 1: The shared phone CSS

**User Story:** As a player, I want the three game phones to share one look for the shell parts, so that the kit feels like one product.

#### Acceptance Criteria

1. THE Phone_Kit SHALL export `PHONE_KIT_COLOURS` with the values of design.md "Tokens", the type `PhoneKitColours` (one string per key of `PHONE_KIT_COLOURS`), the number `PHONE_KIT_DISABLED_OPACITY` = 0.45, and the function `phoneKitCss(c, fontStack)`.
2. THE Phone_Kit SHALL import nothing.
3. THE Phone_Kit_Css text SHALL be the CSS of design.md "Phone_Kit_Css", with every colour taken from `c`, every font from `fontStack` and the disabled opacity from `PHONE_KIT_DISABLED_OPACITY`.
4. THE Phone_Kit_Css text SHALL hold no `url(`, no `@import`, no `@media`, no `animation`, no `transition` and no `@keyframes`.
5. THE Phone_Kit_Css text SHALL hold no colour except the values of `c` and the keyword `transparent` (no other `#…` hex, no `rgb(`, `rgba(`, `hsl(`).
6. THE Phone_Kit_Css text SHALL set the six custom properties `--away-bg`, `--away-fg`, `--mute-bg`, `--mute-fg`, `--mute-line` and `--mute-radius` on `:root`.

### Requirement 2: The Sound button reads custom properties

**User Story:** As a player, I want the Sound button to take the colours of the game page, so that it does not look like a Spirit Board part on the other phones.

#### Acceptance Criteria

1. THE Mute_Toggle background, text colour, border colour and corner radius SHALL read the custom properties `--mute-bg`, `--mute-fg`, `--mute-line` and `--mute-radius`, with today's values as the fallback (design.md section 2).
2. THE Mute_Toggle side padding SHALL be 14 px (was 12 px).
3. WHEN a page sets none of the four custom properties, THE Mute_Toggle SHALL look as before (same colours, same radius).
4. THE Mute_Toggle position, size, label, click and tap behaviour SHALL NOT change.

### Requirement 3: Bigger Ready_Steps

**User Story:** As a player, I want the ready steps to be easy to read on the phone, so that I set up my phone before the game.

#### Acceptance Criteria

1. THE Ready_Steps lead line SHALL have `font-size: 1.5em` (was `1.15em`) and `margin: 0 0 12px` (was `0 0 10px`).
2. EACH Ready_Steps row SHALL have `gap: 12px` (was `10px`), `padding: 12px 14px` (was `8px 10px`) and `border-radius: 16px` (was `12px`).
3. EVERY other Ready_Steps style, text and order SHALL NOT change (front-page-look Requirement 5).

### Requirement 4: Kept behaviour

**User Story:** As a developer, I want this spec to stay inside the look, so that nothing else breaks.

#### Acceptance Criteria

1. THE shell logic (`clients/phone/shell.ts`, `join-form.ts`, `start-tap.ts`, `away-overlay.ts`) SHALL NOT change.
2. NO game file SHALL change in this spec; each game switches to the Phone_Kit in its own spec.
3. THE change SHALL add no new dependency. THE tests that pin the old values SHALL be updated in the same task that changes the code.

## Decisions

Taken overnight 2026-11-25 (user: "take Fable's recommended pick" for every open design decision):

1. One shared file `kit/look/phone-kit.ts`; each game passes its own colours (not three copies of the CSS).
2. The Sound button becomes a round pill in kit colours on all three phones (each game sets the custom properties through the Phone_Kit_Css).
3. The Ready_Steps get a bigger lead line and bigger rows (three inline values in shared code).
4. The status views (Joining…, Reconnecting…, The game ended) stay text only: no ghost above the text, because that needs a new element in `shell.ts` (haunted-canvas Requirement 9.6 forbids changing it).
5. The six star dots of the page use one colour `star` (`#ffffff99`). The mockup used five alphas (`#ffffff66` to `#ffffffaa`); one token keeps the "no colour literal" rule simple and the difference is not visible.
6. The page gradient and the stars are on `body::before` (fixed, behind the content), because every game page sets an inline body background, and an inline style beats a CSS background on `body`.

This spec replaces these lines of other specs; notes were added there: front-page-look design.md section 3 (Ready_Steps lead and row inline values).

The steering files name the new shared look file: `look-and-motion.md` (Look sources) and `structure.md` (`kit/look/`).

No property-based tests; every criterion is a fixed example test or a Chrome look check by Claude.
