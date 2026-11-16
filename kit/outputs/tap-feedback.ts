import type { AudioOut } from "./audio.ts";
import type { SoundStatus } from "./sound-status.ts";
import { TAP_SOUND } from "./sounds.ts";
import type { SoundSpec } from "./sounds.ts";

export type TapFeedback = {
  /** Every Controller_Button tap: Tap_Haptic, Audio_Resume, and the Tap_Sound when withSound. */
  controllerTap(withSound: boolean, sound?: SoundSpec): void;
};

export function createTapFeedback(deps: {
  haptic: { run(): void };
  audio: Pick<AudioOut, "supported" | "resume" | "isRunning" | "play">;
  soundStatus: SoundStatus;
}): TapFeedback {
  const { haptic, audio, soundStatus } = deps;
  const settled = (): void => {
    try {
      soundStatus.apply({ k: "resume-settled", running: audio.isRunning() });
    } catch {
      // A failing status update must not surface from a tap.
    }
  };
  return {
    controllerTap(withSound, sound = TAP_SOUND) {
      try {
        haptic.run();
      } catch {
        // Feedback steps are independent.
      }
      try {
        if (audio.supported) audio.resume().then(settled, settled);
      } catch {
        // Nothing awaits the resume.
      }
      try {
        if (withSound && soundStatus.get() === "granted") audio.play(sound);
      } catch {
        // A failed sound is not an error for the player.
      }
    },
  };
}
