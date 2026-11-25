// The Motion_File: every Motion_Value of Spirit Board as a named constant, with its starting
// value. Times are in ms, distances in Scene_Units, angles in degrees. Percent values are kept
// as percent numbers (93 for 93 %). "design" marks a value the requirements leave to design.
// This file imports nothing.

// Fixed values
export const INTENSITY_EASE_MS = 600;
export const LOW_CANDLE_FRACTION = 0.25;
export const SOUND_RAMP_MS = 300;
export const PULSE_SHARE_OF_BEAT = 0.3; // Heart_Pulse and Red_Edge_Pulse length
export const FLICKER_LOW_LEVEL = 0.3; // the flame dims to 30 % or less
export const FLICKER_FALL_MS = 60; // design: fall to the low level
export const FLICKER_RISE_MS = 120; // design: rise back at the end
export const GHOST_RISE = 60;
export const GHOST_RISE_MS = 2400;
export const GHOST_OPACITY = 0.85;
export const GHOST_FLOAT = 7; // each way, 14 in total
export const GHOST_FLOAT_LOOP_MS = 5000;
export const LOST_SMOKE_EVERY_MS = 3000;
export const LOST_SMOKE_RISE = 150;
export const LOST_SMOKE_LIFE_MS = 6000;
export const PHONE_SMOKE_RISE_PX = 40;
export const PHONE_SMOKE_OPACITY = 0.3;
export const PHONE_FLASH_OPACITY = 0.35; // design: opacity of the Flash layer on the Game_Phone, so the lit Spirit_Glass shows through
export const EMBER_LOOP_MS = 1800;
export const FAKE_TELL_LOOP_MS = 2600;
export const FAKE_TELL_FLICKS = 2;
export const FAKE_TELL_FLICK_MS = 120;
export const QR_CARD_TURN_MIN_DEG = 1;
export const QR_CARD_TURN_MAX_DEG = 3;
export const QR_CARD_TURN_DEG = 2; // design, inside the range
export const CLUE_CARD_TURN_MIN_DEG = 1;
export const CLUE_CARD_TURN_MAX_DEG = 2;
export const CLUE_CARD_TURN_DEG = 1.5; // design, inside the range
export const CLUE_BLINK_FADE_MS = 150; // design: rise and fall of the Clue_Blink
export const PLANCHETTE_LOST_OPACITY = 0.4; // design: the dimmed Planchette in Lost
export const PLANCHETTE_OUTLINE_W = 5; // design: dark outline of the body (spirit-board-kit-look section 3)
export const PLANCHETTE_RING_W = 6; // design: lens ring, its inner edge at the window radius 40 (spirit-board-kit-look section 3)
export const PLANCHETTE_ENGRAVE_W = 1.5; // design: thin engraved arrow line
export const HEART_RESTING_GLOW = 0.25; // design: resting glow opacity (Screen Heart and Heart_Button)
export const BOARD_LIGHT_OPACITY = 0.35; // design: Board_Light opacity at 100 % brightness
export const CLUE_BLINK_BRIGHTNESS = 1.25; // design: CSS brightness() of the Clue list during a Clue_Blink
export const DISABLED_OPACITY = 0.45; // design: opacity of a disabled control
export const HEART_BUTTON_SHOWN_MS = 500; // design: how long one Heart_Button pulse counts as shown (shape in the first 300 ms)

// Flame
export const FLAME_OUTER_LOOP_CALM_MS = 900;
export const FLAME_MIDDLE_LOOP_CALM_MS = 610;
export const FLAME_CORE_LOOP_CALM_MS = 470;
export const FLAME_OUTER_LOOP_FRENZY_MS = 330;
export const FLAME_MIDDLE_LOOP_FRENZY_MS = 260;
export const FLAME_CORE_LOOP_FRENZY_MS = 190;
export const FLAME_WIDTH_MIN_CALM_PCT = 93;
export const FLAME_WIDTH_MAX_CALM_PCT = 105;
export const FLAME_HEIGHT_MIN_CALM_PCT = 95;
export const FLAME_HEIGHT_MAX_CALM_PCT = 114;
export const FLAME_SQUASH_MIN_FRENZY_PCT = 78; // width and height at Frenzy
export const FLAME_SQUASH_MAX_FRENZY_PCT = 122;
export const FLAME_SWAY_CALM_DEG = 4;
export const FLAME_SWAY_FRENZY_DEG = 4; // design: the brief gives no Frenzy angle
export const FLAME_SWAY_LOOP_CALM_MS = 2700;
export const FLAME_SWAY_LOOP_FRENZY_MS = 500;
export const FLAME_BLUR_CALM = 2;
export const FLAME_BLUR_FRENZY = 2; // design: unchanged
export const FLAME_SIZE_CALM_PCT = 100;
export const FLAME_SIZE_FRENZY_PCT = 80;
export const FLAME_LEAN_CALM_DEG = 0;
export const FLAME_LEAN_MIN_FRENZY_DEG = 6;
export const FLAME_LEAN_MAX_FRENZY_DEG = 26;
export const FLAME_LEAN_LOOP_MS = 1900; // design: how fast the lean wanders in its range

// Glow and Board_Light
export const GLOW_MIN_CALM_PCT = 72;
export const GLOW_MAX_CALM_PCT = 100;
export const GLOW_LOOP_CALM_MS = 3100;
export const GLOW_CALM_STEPS = 8;
export const GLOW_CALM_LEVELS = [1, 0.84, 0.96, 0.72, 0.9, 0.78, 0.98, 0.86]; // design: share of the range per step
export const GLOW_MIN_FRENZY_PCT = 30;
export const GLOW_MAX_FRENZY_PCT = 100;
export const GLOW_LOOP_FRENZY_MS = 700;

// Candle look sizes in Board units (task 13.3); the draw code only reads them
export const CANDLE_BULGE = 8; // the wax is this much narrower at its top and bottom than at its middle, per side
export const CANDLE_TOP_ROUND = 16; // radius of the rounded top of the wax
export const CANDLE_DISH_OVERHANG = 16; // the brass dish is this much wider than the wax, per side
export const CANDLE_DRIP_SHARES = [0.2, 0.5, 0.78]; // wax drips: place across the wax (0 to 1)
export const CANDLE_DRIP_LENS = [44, 70, 30]; // wax drips: length
export const CANDLE_DRIP_WIDTHS = [13, 11, 10]; // wax drips: width
export const CANDLE_FLAME_SCALE = 1.2; // the drawn flame is this much bigger than FLAME_CALM_H
export const CANDLE_GLOW_RADIUS = 130; // the Glow round the flame
export const CANDLE_GLOW_PEAK = 0.7; // the Glow's opacity at its centre at level 1

// Smoke_Wisp, Fog, Dust_Motes
export const SMOKE_RISE_CALM = 80;
export const SMOKE_EVERY_CALM_MS = 5000;
export const SMOKE_LIFE_CALM_MS = 5000; // design
export const SMOKE_WAVE = 6; // design: sideways wave of a wisp
export const FOG_DRIFT = 200;
export const FOG_LEG_CALM_MS = 28_000;
export const FOG_LEG_FRENZY_MIN_MS = 7000;
export const FOG_LEG_FRENZY_MAX_MS = 9000;
export const FOG_OPACITY_CALM = 0.06; // design
export const FOG_OPACITY_FRENZY = 0.12; // twice the Calm opacity
export const FOG_BANDS = 2; // two soft patches (task 13.12)
export const FOG_PATCH_OPACITY_SHARE = 0.5; // each patch's share of the Fog opacity; 1 − (1 − 0.06)² = 0.1164 stays at or below FOG_OPACITY_FRENZY where they overlap
export const DUST_COUNT = 5;
export const DUST_RISE = 90;
export const DUST_LIFE_MS = 9000;
export const DUST_OPACITY = 0.5; // design

// Room_Stars and Night_Shade (spirit-board-kit-look section 4)
export const STAR_COUNT = 24;
export const STAR_R_MIN = 1.2; // Scene_Units, the smallest star radius
export const STAR_R_SPAN = 1.8; // Scene_Units added to STAR_R_MIN, so radii run from 1.2 to 3
export const STAR_ALPHA_MIN = 0.35;
export const STAR_ALPHA_SPAN = 0.35; // alphas run from 0.35 to 0.7 before the star opacity
export const NIGHT_SHADE_MAX = 0.5; // the Night_Shade opacity at Drawn_Intensity 1
export const NIGHT_STAR_FADE = 0.7; // the stars fade by this share at Drawn_Intensity 1

// Heart and Red_Edge_Pulse
export const HEART_PEAK_SCALE_CALM = 1.2;
export const HEART_PEAK_SCALE_FRENZY = 1.35;
export const HEART_PEAK_GLOW_CALM_PCT = 50;
export const HEART_PEAK_GLOW_FRENZY_PCT = 100;
export const RED_EDGE_PEAK_FRENZY = 0.6;

// Effects with no Calm_Value (size 0 at Intensity 0)
export const BOARD_SHAKE_FRENZY = 4;
export const BOARD_SHAKE_FRENZY_DEG = 0.6;
export const BOARD_SHAKE_LOOP_MS = 160;
export const LETTER_JITTER_COUNT = 17;
export const LETTER_JITTER_FRENZY = 2;
export const LETTER_JITTER_FRENZY_DEG = 3;
export const LETTER_JITTER_LOOP_MIN_MS = 170;
export const LETTER_JITTER_LOOP_MAX_MS = 290;
export const POINTER_TREMBLE_FRENZY = 3;
export const POINTER_TREMBLE_LOOP_MS = 110;
export const CRACK_COUNT = 3;
export const CRACK_OPACITY_FRENZY = 0.7; // design
export const CRACK_GLOW_FRENZY = 0.2; // design: peak glow opacity at each Heart_Pulse; kept below Saturated_Red (Property 41)
export const CRACK_LINE_SHARE = 0.6; // the steady thin amber line of a Crack, share of the Crack opacity
export const CRACK_LINE_W = 1.5; // its width, Board units
export const CRACK_GLOW_BLUR = 14; // blur of the Crack glow, Board units (task 13.12)
export const CRACK_GLOW_PULSE_LOOP_MS = 1600; // slow loop of the Crack glow; at least 500 ms
export const CRACK_GLOW_PULSE_MIN_SHARE = 0.55; // glow at the low point of the loop, share of its level
export const FRENZY_TINT_MAX = 0.25; // design: top alpha of the dark red room tint at Drawn_Intensity 1
export const WOOD_FACE_LOOP_MS = 3400;
export const WOOD_FACE_KEYS_PCT = [0, 85, 25, 95, 0]; // at 0, 1/4, 1/2, 3/4 and the end of the loop
export const BLACKOUT_EVERY_MS = 4300;
export const BLACKOUT_JITTER_MS = 500;
export const BLACKOUT_DIP_MIN_MS = 80; // one dip per Blackout (Requirement 12.7)
export const BLACKOUT_DIP_MAX_MS = 100;
export const BLACKOUT_DEPTH_MIN_PCT = 55;
export const BLACKOUT_DEPTH_MAX_PCT = 78;

// Sound levels (gain, 0 to 1), all design
export const AMBIENCE_LEVEL_CALM = 0.12;
export const AMBIENCE_LEVEL_FRENZY = 0.3;
export const HEART_SOUND_LEVEL_CALM = 0.5;
export const HEART_SOUND_LEVEL_FRENZY = 0.9;
export const RUMBLE_LEVEL_CALM = 0.08;
export const RUMBLE_LEVEL_FRENZY = 0.4;

// Look fixes, tasks 13.8 to 13.12 (design; the draw files only read these)
export const LOST_SMOKE_BLUR = 4; // blur of a Stub Smoke_Wisp, Board units
export const LOST_SMOKE_CURL = 12; // sideways curl of a Stub Smoke_Wisp, each way
export const LOST_SMOKE_CURL_TURNS = 1.5; // curl waves over a wisp's life
export const EMBER_GLOW_MIN = 0.5; // Wick_Ember glow opacity at the low point of its loop, share of its peak
export const EMBER_GLOW_R_MAX = 1.6; // Wick_Ember glow radius at the peak of its loop, times its resting radius
export const LOST_TEXT_SHADOW_BLUR = 12;
export const LOST_TEXT_SHADOW_DY = 4;
export const GHOST_BLUR = 3; // soft edge of the Ghost_Figure sheet
export const GHOST_GLOW_BLUR = 28;
export const GHOST_EYE_SOFT = 5; // soft edge of the dark eyes and mouth
export const GHOST_HALO_REACH = 90; // how far the halo reaches past the sheet's box
export const GHOST_HALO_PEAK = 0.3;
export const GHOST_HALO_MIN_SHARE = 0.55; // halo at the low point of its pulse, share of the peak
export const GHOST_HALO_LOOP_MS = 4000;
export const WON_TEXT_GLOW_BLUR = 14;
export const GHOST_HALO_NAME_GAP = 1.15; // the halo stops this many letter sizes above the Ghost_Name baseline
export const GHOST_EYE_STRETCH = 1.15; // the Ghost_Figure eyes and mouth are this many times taller than wide
export const GHOST_MOUTH_SHARE = 0.75; // mouth width, share of an eye
export const GHOST_EDGE_ALPHA = 0.5; // opacity of the soft edge stroke of the Ghost_Figure sheet
export const LOST_SMOKE_W = 6; // width of a Stub Smoke_Wisp, Board units (look A: a wide soft wisp)
export const LOST_SMOKE_STEPS = 12; // line pieces of a Stub Smoke_Wisp's curl
export const LOST_SMOKE_BLUR_BASE = 0.5; // a Smoke_Wisp's blur at its start, share of LOST_SMOKE_BLUR (it grows by its progress)
export const EMBER_GLOW_REST = 1.8; // resting glow radius of the Wick_Ember in EMBER_R; at EMBER_GLOW_R_MAX it is 14.4 units, inside the 15 of the 30 × 30 box

// Jump scare image (task 13.11)
export const SCARE_SCALE_START = 0.85;
export const SCARE_SCALE_PEAK = 1.08;
export const SCARE_SCALE_END = 1.15;
export const SCARE_RISE_MS = 150; // ease-out rise from START to PEAK
export const SCARE_SHAKE_PX = 2.5;
export const SCARE_SHAKE_LOOP_MS = 400;
export const SCARE_VIGNETTE_INNER = 0.55; // share of the half-size that stays clear
export const SCARE_HEAD_RATIO = 1.5; // fallback face: head height / head width
export const SCARE_PIN_R = 0.03; // fallback face: pinprick radius, share of the head width

// Haptics (task 22.6): the Android Scare_Buzz on a Lost Phase, in ms (on, off, on)
export const SCARE_BUZZ_PATTERN = [200, 100, 400];
