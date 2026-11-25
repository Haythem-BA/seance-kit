import { describe, expect, it } from "vitest";
import { JUMP_SCARE_MS } from "../constants.ts";
import * as M from "./motion.ts";

/** Every Motion_Value with the starting value of the requirements and the design. */
const STARTING_VALUES = {
  // Fixed values
  INTENSITY_EASE_MS: 600,
  LOW_CANDLE_FRACTION: 0.25,
  SOUND_RAMP_MS: 300,
  PULSE_SHARE_OF_BEAT: 0.3,
  FLICKER_LOW_LEVEL: 0.3,
  FLICKER_FALL_MS: 60,
  FLICKER_RISE_MS: 120,
  GHOST_RISE: 60,
  GHOST_RISE_MS: 2400,
  GHOST_OPACITY: 0.85,
  GHOST_FLOAT: 7,
  GHOST_FLOAT_LOOP_MS: 5000,
  LOST_SMOKE_EVERY_MS: 3000,
  LOST_SMOKE_RISE: 150,
  LOST_SMOKE_LIFE_MS: 6000,
  PHONE_SMOKE_RISE_PX: 40,
  PHONE_SMOKE_OPACITY: 0.3,
  PHONE_FLASH_OPACITY: 0.29,
  EMBER_LOOP_MS: 1800,
  LOST_SMOKE_BLUR: 4,
  LOST_SMOKE_CURL: 12,
  LOST_SMOKE_CURL_TURNS: 1.5,
  SCARE_SCALE_START: 0.85,
  SCARE_SCALE_PEAK: 1.08,
  SCARE_SCALE_END: 1.15,
  SCARE_RISE_MS: 150,
  SCARE_SHAKE_PX: 2.5,
  SCARE_SHAKE_LOOP_MS: 400,
  SCARE_VIGNETTE_INNER: 0.55,
  SCARE_HEAD_RATIO: 1.5,
  SCARE_PIN_R: 0.03,
  SCARE_BUZZ_PATTERN: [200, 100, 400],
  EMBER_GLOW_MIN: 0.5,
  EMBER_GLOW_R_MAX: 1.6,
  LOST_TEXT_SHADOW_BLUR: 12,
  LOST_TEXT_SHADOW_DY: 4,
  GHOST_BLUR: 3,
  GHOST_GLOW_BLUR: 28,
  GHOST_EYE_SOFT: 5,
  GHOST_HALO_REACH: 90,
  GHOST_HALO_PEAK: 0.3,
  GHOST_HALO_MIN_SHARE: 0.55,
  GHOST_HALO_LOOP_MS: 4000,
  GHOST_HALO_NAME_GAP: 1.15,
  GHOST_EYE_STRETCH: 1.15,
  GHOST_MOUTH_SHARE: 0.75,
  GHOST_EDGE_ALPHA: 0.5,
  LOST_SMOKE_W: 6,
  LOST_SMOKE_STEPS: 12,
  LOST_SMOKE_BLUR_BASE: 0.5,
  EMBER_GLOW_REST: 1.8,
  WON_TEXT_GLOW_BLUR: 14,
  FAKE_TELL_LOOP_MS: 2600,
  FAKE_TELL_FLICKS: 2,
  FAKE_TELL_FLICK_MS: 120,
  QR_CARD_TURN_MIN_DEG: 1,
  QR_CARD_TURN_MAX_DEG: 3,
  QR_CARD_TURN_DEG: 2,
  CLUE_CARD_TURN_MIN_DEG: 1,
  CLUE_CARD_TURN_MAX_DEG: 2,
  CLUE_CARD_TURN_DEG: 1.5,
  CLUE_BLINK_FADE_MS: 150,
  PLANCHETTE_LOST_OPACITY: 0.4,
  PLANCHETTE_OUTLINE_W: 5,
  PLANCHETTE_RING_W: 6,
  PLANCHETTE_ENGRAVE_W: 1.5,
  HEART_RESTING_GLOW: 0.25,
  BOARD_LIGHT_OPACITY: 0.35,
  CLUE_BLINK_BRIGHTNESS: 1.25,
  DISABLED_OPACITY: 0.45,
  HEART_BUTTON_SHOWN_MS: 500,
  // Flame
  FLAME_OUTER_LOOP_CALM_MS: 900,
  FLAME_MIDDLE_LOOP_CALM_MS: 610,
  FLAME_CORE_LOOP_CALM_MS: 470,
  FLAME_OUTER_LOOP_FRENZY_MS: 330,
  FLAME_MIDDLE_LOOP_FRENZY_MS: 260,
  FLAME_CORE_LOOP_FRENZY_MS: 190,
  FLAME_WIDTH_MIN_CALM_PCT: 93,
  FLAME_WIDTH_MAX_CALM_PCT: 105,
  FLAME_HEIGHT_MIN_CALM_PCT: 95,
  FLAME_HEIGHT_MAX_CALM_PCT: 114,
  FLAME_SQUASH_MIN_FRENZY_PCT: 78,
  FLAME_SQUASH_MAX_FRENZY_PCT: 122,
  FLAME_SWAY_CALM_DEG: 4,
  FLAME_SWAY_FRENZY_DEG: 4,
  FLAME_SWAY_LOOP_CALM_MS: 2700,
  FLAME_SWAY_LOOP_FRENZY_MS: 500,
  FLAME_BLUR_CALM: 2,
  FLAME_BLUR_FRENZY: 2,
  FLAME_SIZE_CALM_PCT: 100,
  FLAME_SIZE_FRENZY_PCT: 80,
  FLAME_LEAN_CALM_DEG: 0,
  FLAME_LEAN_MIN_FRENZY_DEG: 6,
  FLAME_LEAN_MAX_FRENZY_DEG: 26,
  FLAME_LEAN_LOOP_MS: 1900,
  // Glow and Board_Light
  GLOW_MIN_CALM_PCT: 72,
  GLOW_MAX_CALM_PCT: 100,
  GLOW_LOOP_CALM_MS: 3100,
  GLOW_CALM_STEPS: 8,
  GLOW_CALM_LEVELS: [1, 0.84, 0.96, 0.72, 0.9, 0.78, 0.98, 0.86],
  GLOW_MIN_FRENZY_PCT: 30,
  GLOW_MAX_FRENZY_PCT: 100,
  GLOW_LOOP_FRENZY_MS: 700,
  // Smoke_Wisp, Fog, Dust_Motes
  SMOKE_RISE_CALM: 80,
  SMOKE_EVERY_CALM_MS: 5000,
  SMOKE_LIFE_CALM_MS: 5000,
  SMOKE_WAVE: 6,
  FOG_DRIFT: 200,
  FOG_LEG_CALM_MS: 28_000,
  FOG_LEG_FRENZY_MIN_MS: 7000,
  FOG_LEG_FRENZY_MAX_MS: 9000,
  FOG_OPACITY_CALM: 0.06,
  FOG_OPACITY_FRENZY: 0.12,
  FOG_BANDS: 2,
  FOG_PATCH_OPACITY_SHARE: 0.5,
  DUST_COUNT: 5,
  DUST_RISE: 90,
  DUST_LIFE_MS: 9000,
  DUST_OPACITY: 0.5,
  // Room_Stars and Night_Shade
  STAR_COUNT: 24,
  STAR_R_MIN: 1.2,
  STAR_R_SPAN: 1.8,
  STAR_ALPHA_MIN: 0.35,
  STAR_ALPHA_SPAN: 0.35,
  NIGHT_SHADE_MAX: 0.5,
  NIGHT_STAR_FADE: 0.7,
  // Heart and Red_Edge_Pulse
  HEART_PEAK_SCALE_CALM: 1.2,
  HEART_PEAK_SCALE_FRENZY: 1.35,
  HEART_PEAK_GLOW_CALM_PCT: 50,
  HEART_PEAK_GLOW_FRENZY_PCT: 100,
  RED_EDGE_PEAK_FRENZY: 0.6,
  // Effects with no Calm_Value
  BOARD_SHAKE_FRENZY: 4,
  BOARD_SHAKE_FRENZY_DEG: 0.6,
  BOARD_SHAKE_LOOP_MS: 160,
  LETTER_JITTER_COUNT: 17,
  LETTER_JITTER_FRENZY: 2,
  LETTER_JITTER_FRENZY_DEG: 3,
  LETTER_JITTER_LOOP_MIN_MS: 170,
  LETTER_JITTER_LOOP_MAX_MS: 290,
  POINTER_TREMBLE_FRENZY: 3,
  POINTER_TREMBLE_LOOP_MS: 110,
  CRACK_COUNT: 3,
  CRACK_OPACITY_FRENZY: 0.7,
  CRACK_GLOW_FRENZY: 0.2,
  CRACK_LINE_SHARE: 0.6,
  CRACK_LINE_W: 1.5,
  CRACK_GLOW_BLUR: 14,
  CRACK_GLOW_PULSE_LOOP_MS: 1600,
  CRACK_GLOW_PULSE_MIN_SHARE: 0.55,
  FRENZY_TINT_MAX: 0.25,
  WOOD_FACE_LOOP_MS: 3400,
  WOOD_FACE_KEYS_PCT: [0, 85, 25, 95, 0],
  BLACKOUT_EVERY_MS: 4300,
  BLACKOUT_JITTER_MS: 500,
  BLACKOUT_DIP_MIN_MS: 80,
  BLACKOUT_DIP_MAX_MS: 100,
  BLACKOUT_DEPTH_MIN_PCT: 55,
  BLACKOUT_DEPTH_MAX_PCT: 78,
  // Candle look sizes
  CANDLE_BULGE: 8,
  CANDLE_TOP_ROUND: 16,
  CANDLE_DISH_OVERHANG: 16,
  CANDLE_DRIP_SHARES: [0.2, 0.5, 0.78],
  CANDLE_DRIP_LENS: [44, 70, 30],
  CANDLE_DRIP_WIDTHS: [13, 11, 10],
  CANDLE_FLAME_SCALE: 1.2,
  CANDLE_GLOW_RADIUS: 130,
  CANDLE_GLOW_PEAK: 0.7,
  // Sound levels
  AMBIENCE_LEVEL_CALM: 0.12,
  AMBIENCE_LEVEL_FRENZY: 0.3,
  HEART_SOUND_LEVEL_CALM: 0.5,
  HEART_SOUND_LEVEL_FRENZY: 0.9,
  RUMBLE_LEVEL_CALM: 0.08,
  RUMBLE_LEVEL_FRENZY: 0.4,
};

describe("Motion_File starting values (Requirement 2.1)", () => {
  it("holds every Motion_Value at its starting value, and nothing else", () => {
    expect({ ...M }).toEqual(STARTING_VALUES);
  });

  it("holds every Motion_Value as a finite number or a list of finite numbers", () => {
    for (const [name, value] of Object.entries(M)) {
      const numbers = Array.isArray(value) ? value : [value];
      for (const n of numbers) expect(Number.isFinite(n), name).toBe(true);
    }
  });
});

describe("Flame_Layer loop order (Requirement 2.9)", () => {
  it("gives the outer layer the longest loop and the core the shortest at the Calm_Values", () => {
    expect(M.FLAME_OUTER_LOOP_CALM_MS).toBeGreaterThan(M.FLAME_MIDDLE_LOOP_CALM_MS);
    expect(M.FLAME_MIDDLE_LOOP_CALM_MS).toBeGreaterThan(M.FLAME_CORE_LOOP_CALM_MS);
  });

  it("gives the outer layer the longest loop and the core the shortest at the Frenzy_Values", () => {
    expect(M.FLAME_OUTER_LOOP_FRENZY_MS).toBeGreaterThan(M.FLAME_MIDDLE_LOOP_FRENZY_MS);
    expect(M.FLAME_MIDDLE_LOOP_FRENZY_MS).toBeGreaterThan(M.FLAME_CORE_LOOP_FRENZY_MS);
  });
});

describe("Intensity_Ease and Jump_Scare_Length (Requirement 3.14)", () => {
  it("sets Intensity_Ease no longer than Jump_Scare_Length", () => {
    expect(M.INTENSITY_EASE_MS).toBeLessThanOrEqual(JUMP_SCARE_MS);
  });
});

describe("card turns inside their ranges (Requirement 2.1)", () => {
  it("turns the QR_Card by 1° to 3°", () => {
    expect(M.QR_CARD_TURN_DEG).toBeGreaterThanOrEqual(M.QR_CARD_TURN_MIN_DEG);
    expect(M.QR_CARD_TURN_DEG).toBeLessThanOrEqual(M.QR_CARD_TURN_MAX_DEG);
  });

  it("turns the Clue_Card by 1° to 2°", () => {
    expect(M.CLUE_CARD_TURN_DEG).toBeGreaterThanOrEqual(M.CLUE_CARD_TURN_MIN_DEG);
    expect(M.CLUE_CARD_TURN_DEG).toBeLessThanOrEqual(M.CLUE_CARD_TURN_MAX_DEG);
  });
});

describe("sound levels (Requirement 12.8)", () => {
  it("makes each Frenzy sound level louder than its Calm level", () => {
    expect(M.AMBIENCE_LEVEL_FRENZY).toBeGreaterThan(M.AMBIENCE_LEVEL_CALM);
    expect(M.HEART_SOUND_LEVEL_FRENZY).toBeGreaterThan(M.HEART_SOUND_LEVEL_CALM);
    expect(M.RUMBLE_LEVEL_FRENZY).toBeGreaterThan(M.RUMBLE_LEVEL_CALM);
  });

  it("keeps every sound level a gain from 0 to 1", () => {
    for (const level of [
      M.AMBIENCE_LEVEL_CALM,
      M.AMBIENCE_LEVEL_FRENZY,
      M.HEART_SOUND_LEVEL_CALM,
      M.HEART_SOUND_LEVEL_FRENZY,
      M.RUMBLE_LEVEL_CALM,
      M.RUMBLE_LEVEL_FRENZY,
    ]) {
      expect(level).toBeGreaterThanOrEqual(0);
      expect(level).toBeLessThanOrEqual(1);
    }
  });
});

describe("Glow Calm steps (Requirement 2.1)", () => {
  it("has GLOW_CALM_STEPS step levels, each a share of the range from 0 to 1", () => {
    expect(M.GLOW_CALM_LEVELS).toHaveLength(M.GLOW_CALM_STEPS);
    for (const level of M.GLOW_CALM_LEVELS) {
      expect(level).toBeGreaterThanOrEqual(0);
      expect(level).toBeLessThanOrEqual(1);
    }
  });
});
