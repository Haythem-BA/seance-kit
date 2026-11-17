// The phone sounds of Spirit Board, as kit SoundSpec and LoopSpec data. Web Audio only:
// no audio file and no music. The game chooses these as the sounds of the phone's
// Tap_Input, Signal_Output and views; `phone.ts` plays them through the kit AudioOut.
import type { LoopSpec, SoundSpec } from "../../../kit/outputs/sounds.ts";

/** The Keeper's tap on the Heart_Button: a short low knock that falls in pitch. */
export const THUMP: SoundSpec = { wave: "sine", hz: 80, endHz: 40, peak: 0.6, attackMs: 3, releaseMs: 160 };

/** The Medium_Signal chime, played together with the Flash. */
export const CHIME: SoundSpec = { wave: "sine", hz: 880, peak: 0.4, attackMs: 5, releaseMs: 900 };

/** A new Fake_Clue for the Seer: soft band-passed noise that swells in slowly. */
export const WHISPER: SoundSpec = { wave: "noise", hz: 0, filterHz: 2500, peak: 0.12, attackMs: 150, releaseMs: 700 };

/** A Wrong_Notice: a sharp buzz that drops in pitch. */
export const STING: SoundSpec = { wave: "square", hz: 330, endHz: 165, peak: 0.3, attackMs: 2, releaseMs: 350 };

/**
 * The Guide's Rumble: a low sine drone with a slow wobble and a quiet low noise layer.
 * The level is set by the Game_Phone (RUMBLE_LEVEL_CALM to RUMBLE_LEVEL_FRENZY).
 */
export const RUMBLE: LoopSpec = {
  layers: [
    { wave: "sine", hz: 38, gain: 0.5, wobbleHz: 0.3, wobble: 0.15 },
    { wave: "noise", hz: 0, gain: 0.1, filterHz: 120 },
  ],
};
