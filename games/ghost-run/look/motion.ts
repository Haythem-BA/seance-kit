// Motion numbers of the Ghost Run Screen: smoothing, flash, scroll, lift, wobble and lean. These
// come from the constants table in .kiro/specs/ghost-run-screen/design.md. The file has no DOM.

/** Smoothing: the Drawn_Value keeps 0.75 of its remaining difference per 16.67 ms of frame time. */
export const SMOOTH_KEEP_PER_REF_FRAME = 0.75;
export const SMOOTH_REF_FRAME_MS = 16.67;
/** A frame gap longer than this is capped, so a background tab does not make values jump. */
export const FRAME_MS_MAX = 100;

/** Snag_Flash: the tint peaks at 0.25 alpha. It rises over 80 ms and falls over 420 ms. */
export const FLASH_PEAK = 0.25;
export const FLASH_RISE_MS = 80;
export const FLASH_FALL_MS = 420;
/** A flash start contributes nothing after this many ms. A new start must wait this long. */
export const FLASH_COOLDOWN_MS = 500;

/** Scroll: the stars, far hill and near hill move at these fractions of the ground speed. */
export const STAR_FACTOR = 0.05;
export const FAR_FACTOR = 0.15;
export const NEAR_FACTOR = 0.3;
/** Scroll speed factor while the Front_Ghost is in a Snag_Visual. */
export const SNAG_SCROLL_FACTOR = 0.6;

/** Jump: a ghost lifts up to this many scene pixels over the jump window. */
export const JUMP_LIFT_PX = 90;

/** Hop: a ghost lifts in a short sine hop of this many seconds after a counted human Jump. */
export const HOP_S = 0.25;

/** Wobble: a snagged ghost swings by this many degrees at this frequency. */
export const WOBBLE_DEG = 8;
export const WOBBLE_HZ = 2;

/** Lean: a snagged ghost leans by this many degrees. */
export const LEAN_DEG = 14;
