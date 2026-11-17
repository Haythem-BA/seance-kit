// Tunable constants of Spirit Board. Times are in ms of Screen time.

export const LOCK_HOLD_MS = 2000;
export const CANDLE_START_MS = 180_000;
export const BURN_RATE = 1; // ms of Candle_Time per ms of Screen time
export const BEAT_INTERVAL_MS = 1000;
export const BEAT_EARLY_MS = 150;
export const BEAT_LATE_MS = 350;
export const MISS_COST_MS = 1000;
export const OFF_BEAT_COST_MS = 1000;
export const WRONG_LOCK_COST_MS = 10_000;
export const SHAKE_WINDOW_MS = 3000;
export const LIGHT_TIME_MS = 5000;
export const OFF_FLASH_COST_MS = 1000;
export const CLUE_MAX_MATCHES = 3;
export const CLUE_MAX_LENGTH = 40;
export const JUMP_SCARE_MS = 2000;
export const SCARE_IMAGE_PATH = "/scare/scare-face.jpg"; // same-origin, served from clients/public
export const WRONG_FLASH_MS = 500;
export const CANDLE_FLICKER_MS = 300;
export const CLUE_BLINK_MS = 600;
export const COST_TEXT_MS = 1200;

// Design values
export const TILT_DEAD_ZONE = 4; // degrees
export const TILT_FULL_SPEED = 30; // degrees
export const POINTER_MAX_SPEED = 0.4; // Board units per ms
export const DRIFT_SPEED = 0.03; // at most 0.5 * POINTER_MAX_SPEED
export const DRIFT_CHANGE_MS = 4000;
export const DARK_LETTER_COUNT = 6;
export const SIGNAL_GAP_MS = { min: 6000, max: 12_000 };
export const FAKE_CLUE_CHANCE = 0.5;
export const FAKE_CLUE_DELAY_MS = { min: 5000, max: 15_000 };
export const HOST_TICK_MS = 20;
export const MAX_STEP_MS = 100; // longest gap the Round_Host passes to one `step` call
export const PHANTOM_JOIN_LIMIT_MS = 5000;
export const BOT_MEDIUM = { delay: { min: 300, max: 1500 }, miss: 0.15 };
export const BOT_KEEPER = { delay: { min: 30, max: 150 }, miss: 0.05 };
export const POINTER_SMOOTHING = 0.3;

// Look values (spirit-board-look)
export const INTENSITY_STEPS = 20; // the Intensity is sent to the Guide's phone in twentieths
export const NOTICE_GAP_MS = 500; // shortest gap between two Intensity_Notices

// Flash limit numbers
export const FLASH_SPAN_MS = 1000;
export const FLASH_MAX_CYCLES = 3; // Flash_Cycles (and Red_Flash_Cycles) per span
export const FLASH_MIN_CHANGE = 0.1; // change in Relative_Luminance that counts
export const FLASH_DARK_BELOW = 0.8; // the darker state must lie below this Relative_Luminance
export const FLASH_FIELD_SHARE = 0.25; // share of a Flash_Field the changed pixels must cover

// Red flash numbers
export const RED_SATURATED_SHARE = 0.8; // R / (R + G + B) in Linear_RGB at or above this is Saturated_Red
export const RED_MEASURE_FACTOR = 320; // Red_Measure = (R - G - B) * this, in Linear_RGB
export const RED_MIN_CHANGE = 20; // a change in Red_Measure counts when it is above this
export const MAX_FRAME_MS = 100; // longest frame time the Game_Screen's frame step uses (Requirement 3.15)
