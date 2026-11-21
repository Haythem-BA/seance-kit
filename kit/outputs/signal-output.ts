import type { AudioOut } from "./audio.ts";
import { SIGNAL_SOUND } from "./sounds.ts";
import type { SoundSpec } from "./sounds.ts";

/** "flash only" is the result of `signal(null)`: the Flash shows and no sound plays. */
export type SignalResult = "played" | "not running" | "failed" | "flash only";

/**
 * Sound plus Flash. There is no haptic port, so a signal never vibrates.
 * `signal(null)` shows the Flash and plays no sound.
 */
export function createSignalOutput(deps: {
  audio: Pick<AudioOut, "isRunning" | "play">;
  flash: { show(): void };
}): { signal(sound?: SoundSpec | null): SignalResult } {
  return {
    signal(sound = SIGNAL_SOUND) {
      deps.flash.show();
      if (sound === null) return "flash only";
      if (!deps.audio.isRunning()) return "not running";
      try {
        deps.audio.play(sound);
        return "played";
      } catch {
        return "failed";
      }
    },
  };
}
