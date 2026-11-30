import type { AudioOut } from "./audio.ts";
import type { Mute } from "./mute.ts";

export type ClipName = "psst" | "behind-you" | "boo" | "wooo" | "laugh" | "wind";

export const CLIP_PATHS: Readonly<Record<ClipName, string>> = {
  psst: "/sounds/psst.mp3",
  "behind-you": "/sounds/behind-you.mp3",
  boo: "/sounds/boo.mp3",
  wooo: "/sounds/wooo.mp3",
  laugh: "/sounds/laugh.mp3",
  wind: "/sounds/wind.mp3",
};

export type Clips = {
  /** Fetches and decodes every clip. One shared promise: later calls fetch nothing. Never rejects. */
  load(): Promise<void>;
  /** Starts one clip. Returns false when it starts nothing. */
  play(name: ClipName): boolean;
};

export function createClips(opts: {
  audio: Pick<AudioOut, "isRunning" | "decode" | "playBuffer">;
  fetchBytes: (path: string) => Promise<ArrayBuffer>;
  mute: Pick<Mute, "isMuted">;
  now: () => number; // ms, for the "already playing" check
}): Clips {
  const buffers = new Map<ClipName, AudioBuffer>();
  const lastStart = new Map<ClipName, number>();
  let loading: Promise<void> | null = null;

  async function loadOne(name: ClipName): Promise<void> {
    try {
      const bytes = await opts.fetchBytes(CLIP_PATHS[name]);
      buffers.set(name, await opts.audio.decode(bytes));
    } catch {
      // A clip that fails to fetch or decode is skipped. The others still load.
    }
  }

  return {
    load() {
      if (loading === null) {
        const names = Object.keys(CLIP_PATHS) as ClipName[];
        loading = Promise.all(names.map(loadOne)).then(() => undefined);
      }
      return loading;
    },
    play(name) {
      const buffer = buffers.get(name);
      if (buffer === undefined) return false;
      if (!opts.audio.isRunning()) return false;
      if (opts.mute.isMuted()) return false;
      const now = opts.now();
      const last = lastStart.get(name);
      if (last !== undefined && now - last < buffer.duration * 1000) return false;
      try {
        opts.audio.playBuffer(buffer);
      } catch {
        return false;
      }
      lastStart.set(name, now);
      return true;
    },
  };
}
