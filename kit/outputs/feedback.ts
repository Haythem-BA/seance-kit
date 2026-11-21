import type { AudioOut } from "./audio.ts";
import { SOUNDS } from "./feedback-sounds.ts";
import type { BuzzPattern, SoundName } from "./feedback-sounds.ts";
import type { SoundSpec } from "./sounds.ts";

/** Longest vibration that `buzz` will make. Longer patterns make no vibration at all. */
export const MAX_BUZZ_MS = 1000;

export type Feedback = {
  buzz(pattern: BuzzPattern): void;
  sound(name: SoundName): void;
};

export type FeedbackDeps = {
  /** `navigator.vibrate`, or null where the browser has none (iPhone). */
  vibrate: ((pattern: number[]) => unknown) | null;
  audio: Pick<AudioOut, "isRunning" | "play">;
  muted: () => boolean;
};

/** Total length of a pattern in ms. */
export function buzzTotalMs(pattern: BuzzPattern): number {
  let total = 0;
  for (const ms of pattern) total += ms;
  return total;
}

/** Length of a sound in ms: the attack plus the release, when `play` stops it. */
export function soundTotalMs(spec: SoundSpec): number {
  return spec.attackMs + spec.releaseMs;
}

export function createFeedback(deps: FeedbackDeps): Feedback {
  return {
    buzz(pattern) {
      if (deps.muted()) return;
      if (deps.vibrate === null) return;
      if (buzzTotalMs(pattern) > MAX_BUZZ_MS) return;
      try {
        deps.vibrate([...pattern]);
      } catch {
        // A failed vibration is not an error for the game.
      }
    },
    sound(name) {
      if (deps.muted()) return;
      if (!deps.audio.isRunning()) return;
      try {
        deps.audio.play(SOUNDS[name]);
      } catch {
        // The audio context can fail between the check and the play. The game goes on silently.
      }
    },
  };
}
