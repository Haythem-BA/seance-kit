import { describe, expect, it } from "vitest";
import type { AudioOut } from "./audio.ts";
import { MUTE_KEY, createGatedAudio, createMute } from "./mute.ts";
import type { LoopSpec, SoundSpec } from "./sounds.ts";

const SPEC: SoundSpec = { wave: "sine", hz: 660, peak: 0.5, attackMs: 5, releaseMs: 295 };
const LOOP: LoopSpec = { layers: [{ wave: "sawtooth", hz: 120, gain: 0.3 }] };

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  const writes: [string, string][] = [];
  return {
    data,
    writes,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      writes.push([key, value]);
      data.set(key, value);
    },
  };
}

function throwingStorage() {
  return {
    getItem: (): string | null => {
      throw new Error("storage blocked");
    },
    setItem: (): void => {
      throw new Error("storage blocked");
    },
  };
}

type LoopRecord = { spec: LoopSpec; levels: [number, number][]; stops: number[] };

function fakeAudio(running = true) {
  const plays: [SoundSpec, number | undefined][] = [];
  const loops: LoopRecord[] = [];
  const buffers: [AudioBuffer, number | undefined][] = [];
  const decodes: ArrayBuffer[] = [];
  const audio: AudioOut = {
    supported: true,
    unlock: () => Promise.resolve(),
    resume: () => Promise.resolve(),
    isRunning: () => running,
    play(spec, level) {
      plays.push([spec, level]);
    },
    decode(bytes) {
      decodes.push(bytes);
      return Promise.resolve({ id: "decoded" } as unknown as AudioBuffer);
    },
    playBuffer(buffer, level) {
      buffers.push([buffer, level]);
    },
    loop(spec) {
      const rec: LoopRecord = { spec, levels: [], stops: [] };
      loops.push(rec);
      return {
        setLevel(level, rampMs) {
          rec.levels.push([level, rampMs]);
        },
        stop(rampMs) {
          rec.stops.push(rampMs);
        },
      };
    },
  };
  return { audio, plays, loops, buffers, decodes };
}

describe("createMute", () => {
  it("reads the stored value once on create", () => {
    const storage = fakeStorage({ [MUTE_KEY]: "1" });
    expect(createMute(storage).isMuted()).toBe(true);
    expect(createMute(fakeStorage({ [MUTE_KEY]: "0" })).isMuted()).toBe(false);
  });

  it("is not muted when nothing is stored, or when there is no storage", () => {
    expect(createMute(fakeStorage()).isMuted()).toBe(false);
    expect(createMute(null).isMuted()).toBe(false);
  });

  it("keeps the state in memory when storage throws or is missing", () => {
    const blocked = createMute(throwingStorage());
    expect(blocked.isMuted()).toBe(false);
    expect(blocked.toggle()).toBe(true);
    expect(blocked.isMuted()).toBe(true);
    expect(blocked.toggle()).toBe(false);

    const none = createMute(null);
    expect(none.toggle()).toBe(true);
    expect(none.isMuted()).toBe(true);
  });

  it("toggle writes the key and flips the state", () => {
    const storage = fakeStorage();
    const mute = createMute(storage);
    expect(mute.toggle()).toBe(true);
    expect(mute.isMuted()).toBe(true);
    expect(storage.writes).toEqual([[MUTE_KEY, "1"]]);
    expect(mute.toggle()).toBe(false);
    expect(mute.isMuted()).toBe(false);
    expect(storage.writes).toEqual([
      [MUTE_KEY, "1"],
      [MUTE_KEY, "0"],
    ]);
  });
});

describe("createGatedAudio", () => {
  it("play does nothing while muted and plays while not muted; isRunning passes through", () => {
    const { audio, plays } = fakeAudio(true);
    const mute = createMute(fakeStorage());
    const gated = createGatedAudio(audio, mute);

    expect(gated.isRunning()).toBe(true);
    gated.play(SPEC, 0.5);
    expect(plays).toEqual([[SPEC, 0.5]]);

    mute.toggle();
    gated.play(SPEC);
    expect(plays).toHaveLength(1);

    mute.toggle();
    gated.play(SPEC);
    expect(plays).toEqual([
      [SPEC, 0.5],
      [SPEC, undefined],
    ]);
  });

  it("a running loop drops to 0 on mute and returns to its level on unmute", () => {
    const { audio, loops } = fakeAudio();
    const mute = createMute(fakeStorage());
    const gated = createGatedAudio(audio, mute);

    const loop = gated.loop(LOOP);
    loop.setLevel(0.8, 300);
    expect(loops[0]!.levels).toEqual([[0.8, 300]]);

    mute.toggle();
    expect(loops[0]!.levels).toEqual([
      [0.8, 300],
      [0, 300],
    ]);

    mute.toggle();
    expect(loops[0]!.levels).toEqual([
      [0.8, 300],
      [0, 300],
      [0.8, 300],
    ]);
  });

  it("a loop started while muted stays at 0 until unmuted, and a stopped loop is no longer changed", () => {
    const { audio, loops } = fakeAudio();
    const mute = createMute(fakeStorage());
    const gated = createGatedAudio(audio, mute);

    mute.toggle();
    const loop = gated.loop(LOOP);
    loop.setLevel(0.6, 300);
    expect(loops[0]!.levels).toEqual([[0, 300]]);

    mute.toggle();
    expect(loops[0]!.levels.at(-1)).toEqual([0.6, 300]);

    loop.stop(300);
    expect(loops[0]!.stops).toEqual([300]);
    const before = loops[0]!.levels.length;
    mute.toggle();
    expect(loops[0]!.levels).toHaveLength(before);
  });
});

describe("createGatedAudio buffers", () => {
  const BUF = { id: "clip" } as unknown as AudioBuffer;

  it("playBuffer starts nothing while muted and plays when not muted", () => {
    const { audio, buffers } = fakeAudio(true);
    const mute = createMute(fakeStorage());
    const gated = createGatedAudio(audio, mute);

    mute.toggle();
    gated.playBuffer(BUF, 0.4);
    expect(buffers).toHaveLength(0);

    mute.toggle();
    gated.playBuffer(BUF, 0.4);
    gated.playBuffer(BUF);
    expect(buffers).toEqual([
      [BUF, 0.4],
      [BUF, undefined],
    ]);
  });

  it("decode passes the bytes through and resolves with the inner result", async () => {
    const { audio, decodes } = fakeAudio(true);
    const gated = createGatedAudio(audio, createMute(fakeStorage()));
    const bytes = new ArrayBuffer(3);
    const buf = await gated.decode(bytes);
    expect(decodes).toEqual([bytes]);
    expect(buf).toEqual({ id: "decoded" });
  });
});
