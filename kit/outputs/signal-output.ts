import type { AudioOut } from "./audio.ts";
import { SIGNAL_SOUND } from "./sounds.ts";
import type { SoundSpec } from "./sounds.ts";

export type SignalResult = "played" | "not running" | "failed";

/** Sound plus Flash. There is no haptic port, so a signal never vibrates. */
export function createSignalOutput(deps: {
  audio: Pick<AudioOut, "isRunning" | "play">;
  flash: { show(): void };
}): { signal(sound?: SoundSpec): SignalResult } {
  return {
    signal(sound = SIGNAL_SOUND) {
      deps.flash.show();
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
