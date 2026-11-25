// Tunable numbers for the Ghost Run phone. Pure: imports nothing.

/** How long the Snagged view stays on the phone, in milliseconds (Requirement 5.1). */
export const SNAG_MS = 1000;

/** The phone view size in CSS px. The target is a 390 px wide phone (Requirement 1.9). */
export const PHONE_VIEWPORT = { width: 390, height: 664 } as const;

/** Most flashes the Phone starts in any FLASH_WINDOW_MS window (Requirement 3.5). */
export const FLASH_LIMIT = 3;

/** The sliding window of the flash limit, in milliseconds. */
export const FLASH_WINDOW_MS = 1000;

/** How long one flick flash stays lit, in milliseconds. */
export const FLICK_FLASH_MS = 120;

/** Opacity of the kit flash layer on the Game_Phone (was full strength). */
export const SNAG_FLASH_OPACITY = 0.29;
