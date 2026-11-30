import { describe, expect, it } from "vitest";
import type { AudioOut } from "./audio.ts";
import { CLIP_PATHS, createClips } from "./clips.ts";
import type { ClipName } from "./clips.ts";

const DURATION_S = 2;

type FakeBuffer = { path: string; duration: number };

function makeFakes(opts: { failFetch?: string; failDecode?: string } = {}) {
  const fetched: string[] = [];
  const pathOf = new Map<ArrayBuffer, string>();
  const played: FakeBuffer[] = [];
  const state = { running: true, muted: false, now: 0, playThrows: false };

  const audio = {
    isRunning: () => state.running,
    decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
      const path = pathOf.get(bytes) ?? "";
      if (path === opts.failDecode) return Promise.reject(new Error("bad mp3"));
      return Promise.resolve({ path, duration: DURATION_S } as unknown as AudioBuffer);
    },
    playBuffer(buffer: AudioBuffer) {
      if (state.playThrows) throw new Error("node failed");
      played.push(buffer as unknown as FakeBuffer);
    },
  } satisfies Pick<AudioOut, "isRunning" | "decode" | "playBuffer">;

  const fetchBytes = (path: string): Promise<ArrayBuffer> => {
    fetched.push(path);
    if (path === opts.failFetch) return Promise.reject(new Error("404"));
    const bytes = new ArrayBuffer(8);
    pathOf.set(bytes, path);
    return Promise.resolve(bytes);
  };

  const mute = { isMuted: () => state.muted };
  const clips = createClips({ audio, fetchBytes, mute, now: () => state.now });
  return { clips, fetched, played, state };
}

describe("createClips load", () => {
  it("fetches and decodes all six clips, one path each", async () => {
    const f = makeFakes();
    await f.clips.load();
    expect([...f.fetched].sort()).toEqual(Object.values(CLIP_PATHS).sort());
    for (const name of Object.keys(CLIP_PATHS) as ClipName[]) {
      expect(f.clips.play(name)).toBe(true);
    }
  });

  it("skips a clip whose fetch fails and still loads the others", async () => {
    const f = makeFakes({ failFetch: CLIP_PATHS.boo });
    await expect(f.clips.load()).resolves.toBeUndefined();
    expect(f.clips.play("boo")).toBe(false);
    expect(f.clips.play("psst")).toBe(true);
    expect(f.clips.play("laugh")).toBe(true);
  });

  it("skips a clip whose decode fails and still loads the others", async () => {
    const f = makeFakes({ failDecode: CLIP_PATHS.wind });
    await expect(f.clips.load()).resolves.toBeUndefined();
    expect(f.clips.play("wind")).toBe(false);
    expect(f.clips.play("wooo")).toBe(true);
  });

  it("a second load() fetches nothing new and returns the same promise", async () => {
    const f = makeFakes();
    const first = f.clips.load();
    await first;
    const count = f.fetched.length;
    const second = f.clips.load();
    expect(second).toBe(first);
    await second;
    expect(f.fetched).toHaveLength(count);
  });
});

describe("createClips play", () => {
  it("returns false before load", () => {
    const f = makeFakes();
    expect(f.clips.play("psst")).toBe(false);
    expect(f.played).toHaveLength(0);
  });

  it("returns false when the AudioOut is not running", async () => {
    const f = makeFakes();
    await f.clips.load();
    f.state.running = false;
    expect(f.clips.play("psst")).toBe(false);
    expect(f.played).toHaveLength(0);
  });

  it("returns false while Muted and starts no buffer", async () => {
    const f = makeFakes();
    await f.clips.load();
    f.state.muted = true;
    expect(f.clips.play("psst")).toBe(false);
    expect(f.clips.play("boo")).toBe(false);
    expect(f.played).toHaveLength(0);
  });

  it("returns false when the same clip is still playing, true once its length has passed", async () => {
    const f = makeFakes();
    await f.clips.load();
    f.state.now = 1000;
    expect(f.clips.play("wooo")).toBe(true);
    f.state.now = 2999;
    expect(f.clips.play("wooo")).toBe(false);
    expect(f.played).toHaveLength(1);
    f.state.now = 3000;
    expect(f.clips.play("wooo")).toBe(true);
    expect(f.played).toHaveLength(2);
  });

  it("does not block a different clip while one is playing", async () => {
    const f = makeFakes();
    await f.clips.load();
    f.state.now = 0;
    expect(f.clips.play("wooo")).toBe(true);
    expect(f.clips.play("laugh")).toBe(true);
    expect(f.played.map((b) => b.path)).toEqual([CLIP_PATHS.wooo, CLIP_PATHS.laugh]);
  });

  it("returns true and starts exactly one buffer when loaded, running, not muted and not playing", async () => {
    const f = makeFakes();
    await f.clips.load();
    expect(f.clips.play("behind-you")).toBe(true);
    expect(f.played).toEqual([{ path: CLIP_PATHS["behind-you"], duration: DURATION_S }]);
  });

  it("returns false when playBuffer throws and does not start the clip's timer", async () => {
    const f = makeFakes();
    await f.clips.load();
    f.state.playThrows = true;
    f.state.now = 0;
    expect(f.clips.play("psst")).toBe(false);
    f.state.playThrows = false;
    expect(f.clips.play("psst")).toBe(true);
  });
});
