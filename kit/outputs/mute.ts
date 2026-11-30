import type { AudioOut, SoundLoop } from "./audio.ts";
import type { LoopSpec, SoundSpec } from "./sounds.ts";

export type Mute = {
  isMuted(): boolean;
  /** Flips the state, writes it to storage, and returns the new state. */
  toggle(): boolean;
  /** Calls fn with the new state after each toggle. Returns an unsubscribe function. */
  onChange(fn: (muted: boolean) => void): () => void;
};

export const MUTE_KEY = "seance-sound-muted";

// Same value as SOUND_RAMP_MS in games/spirit-board/look/motion.ts. The kit cannot import from games/.
const MUTE_RAMP_MS = 300;

function readStored(storage: Pick<Storage, "getItem" | "setItem"> | null): boolean {
  if (storage === null) return false;
  try {
    return storage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeStored(storage: Pick<Storage, "getItem" | "setItem"> | null, muted: boolean): void {
  if (storage === null) return;
  try {
    storage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // Storage refused the write. The state stays in memory for this page load.
  }
}

/** Reads the stored state once. Without usable storage, the state lives in memory only. */
export function createMute(storage: Pick<Storage, "getItem" | "setItem"> | null): Mute {
  let muted = readStored(storage);
  const listeners = new Set<(muted: boolean) => void>();
  return {
    isMuted: () => muted,
    toggle() {
      muted = !muted;
      writeStored(storage, muted);
      for (const fn of listeners) fn(muted);
      return muted;
    },
    onChange(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

type LiveLoop = { inner: SoundLoop; level: number };

/**
 * Wraps an AudioOut so that nothing sounds while muted. play is skipped. Each loop
 * is ramped to 0 on mute and back to its level on unmute.
 */
export function createGatedAudio(audio: AudioOut, mute: Mute): AudioOut {
  const live = new Set<LiveLoop>();

  mute.onChange((muted) => {
    for (const entry of live) {
      try {
        entry.inner.setLevel(entry.level * (muted ? 0 : 1), MUTE_RAMP_MS);
      } catch {
        // A failed ramp leaves the level as it is.
      }
    }
  });

  return {
    supported: audio.supported,
    unlock: () => audio.unlock(),
    resume: () => audio.resume(),
    isRunning: () => audio.isRunning(),
    play(spec: SoundSpec, level?: number) {
      if (mute.isMuted()) return;
      audio.play(spec, level);
    },
    decode: (bytes: ArrayBuffer) => audio.decode(bytes),
    playBuffer(buffer: AudioBuffer, level?: number) {
      if (mute.isMuted()) return;
      audio.playBuffer(buffer, level);
    },
    loop(spec: LoopSpec): SoundLoop {
      const inner = audio.loop(spec);
      const entry: LiveLoop = { inner, level: 0 };
      live.add(entry);
      return {
        setLevel(level, rampMs) {
          entry.level = level;
          inner.setLevel(level * (mute.isMuted() ? 0 : 1), rampMs);
        },
        stop(rampMs) {
          live.delete(entry);
          inner.stop(rampMs);
        },
      };
    },
  };
}
