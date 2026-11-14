export type SoundSpec = {
  wave: "sine" | "triangle";
  hz: number;
  peak: number; // gain at the end of the attack
  attackMs: number; // linear ramp from 0 to peak
  releaseMs: number; // exponential ramp from peak to 0.0001
};

export const SIGNAL_SOUND: SoundSpec = { wave: "sine", hz: 660, peak: 0.5, attackMs: 5, releaseMs: 295 };
export const TAP_SOUND: SoundSpec = { wave: "triangle", hz: 140, peak: 0.3, attackMs: 5, releaseMs: 55 };
