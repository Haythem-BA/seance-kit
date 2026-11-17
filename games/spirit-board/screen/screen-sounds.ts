// The sounds of the Game_Screen, as kit SoundSpec data. `fxFrame` names the sound
// ("heart", "wrong", "scare"); `screen.ts` plays its specs through the kit AudioOut.
import type { LoopSpec, SoundSpec } from "../../../kit/outputs/sounds.ts";

export const HEART_SOUND: SoundSpec = { wave: "triangle", hz: 55, peak: 0.5, attackMs: 5, releaseMs: 180 };
export const WRONG_SOUND: SoundSpec = { wave: "triangle", hz: 110, peak: 0.4, attackMs: 5, releaseMs: 250 };
/** Two tones played together; the peaks add up to less than 1. */
export const SCARE_SOUNDS: readonly SoundSpec[] = [
  { wave: "sine", hz: 90, peak: 0.45, attackMs: 2, releaseMs: 1500 },
  { wave: "triangle", hz: 233, peak: 0.35, attackMs: 2, releaseMs: 1500 },
];

/**
 * The Ambience: two detuned sine drones with a slow wobble and a quiet low noise layer.
 * Each layer's wobble is below its gain, so the layer gain never goes negative.
 */
export const AMBIENCE: LoopSpec = {
  layers: [
    { wave: "sine", hz: 55, gain: 0.5, wobbleHz: 0.13, wobble: 0.2 },
    { wave: "sine", hz: 82.4, gain: 0.35, wobbleHz: 0.19, wobble: 0.15 },
    { wave: "noise", hz: 0, gain: 0.08, filterHz: 200 },
  ],
};

export type ScreenSoundName = "heart" | "wrong" | "scare";

/** The specs to start for each sound name. */
export const SCREEN_SOUNDS: Readonly<Record<ScreenSoundName, readonly SoundSpec[]>> = {
  heart: [HEART_SOUND],
  wrong: [WRONG_SOUND],
  scare: SCARE_SOUNDS,
};
