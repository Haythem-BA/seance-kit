export type Wave = "sine" | "triangle" | "sawtooth" | "square" | "noise";

export type SoundSpec = {
  wave: Wave;
  hz: number;
  peak: number; // gain at the end of the attack
  attackMs: number; // linear ramp from 0 to peak
  releaseMs: number; // exponential ramp from peak to 0.0001
  endHz?: number; // pitch glide: the pitch ramps from hz to endHz over the whole sound
  filterHz?: number; // band-pass centre; used mostly for noise
};

/** One voice of a looping sound. */
export type LoopLayer = {
  wave: Wave;
  hz: number;
  gain: number;
  wobbleHz?: number;
  wobble?: number;
  filterHz?: number;
};

export type LoopSpec = { layers: readonly LoopLayer[] };

export const SIGNAL_SOUND: SoundSpec = { wave: "sine", hz: 660, peak: 0.5, attackMs: 5, releaseMs: 295 };
export const TAP_SOUND: SoundSpec = { wave: "triangle", hz: 140, peak: 0.3, attackMs: 5, releaseMs: 55 };
