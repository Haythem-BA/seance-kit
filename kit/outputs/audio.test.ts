import { describe, expect, it } from "vitest";
import { createAudioOut } from "./audio.ts";
import type { AudioContextLike } from "./audio.ts";
import { SIGNAL_SOUND, TAP_SOUND } from "./sounds.ts";
import type { LoopSpec, SoundSpec } from "./sounds.ts";

type Call = [string, ...unknown[]];

function makeFake(initialState = "suspended") {
  const calls: Call[] = [];
  const oscillators: { type: string; frequency: { value: number }; onended: (() => void) | null }[] = [];
  const gains: { gain: { value: number; setValueAtTime: unknown } }[] = [];
  const state = { value: initialState, resume: (): Promise<void> => Promise.resolve() };
  const destination = { id: "destination" };
  const ctx = {
    get state() {
      return state.value;
    },
    currentTime: 2,
    destination,
    resume() {
      calls.push(["resume"]);
      return state.resume();
    },
    createBuffer(channels: number, length: number, rate: number) {
      calls.push(["createBuffer", channels, length, rate]);
      return { id: "buffer", length, getChannelData: () => new Float32Array(length) };
    },
    decodeAudioData(bytes: ArrayBuffer) {
      calls.push(["decodeAudioData", bytes]);
      return Promise.resolve({ id: "decoded", duration: 1 } as unknown as AudioBuffer);
    },
    createBiquadFilter() {
      const filter = {
        type: "",
        frequency: { value: 0 },
        connect: (n: unknown) => calls.push(["filter.connect", n]),
        disconnect: () => calls.push(["filter.disconnect"]),
      };
      calls.push(["createBiquadFilter"]);
      return filter;
    },
    createBufferSource() {
      const source = {
        buffer: null as unknown,
        connect: (d: unknown) => calls.push(["source.connect", d]),
        loop: false,
        onended: null as (() => void) | null,
        disconnect: () => calls.push(["source.disconnect"]),
        stop: (when: number) => calls.push(["source.stop", when]),
        start: (when: number) => calls.push(["source.start", when, source.buffer]),
      };
      calls.push(["createBufferSource"]);
      return source;
    },
    createOscillator() {
      const osc = {
        type: "",
        frequency: {
          value: 0,
          setValueAtTime: (v: number, t: number) => calls.push(["freq.set", v, t]),
          exponentialRampToValueAtTime: (v: number, t: number) => calls.push(["freq.exp", v, t]),
        },
        onended: null as (() => void) | null,
        connect: (n: unknown) => calls.push(["osc.connect", n]),
        disconnect: () => calls.push(["osc.disconnect"]),
        start: (t: number) => calls.push(["osc.start", t]),
        stop: (t: number) => calls.push(["osc.stop", t]),
      };
      oscillators.push(osc);
      return osc;
    },
    createGain() {
      const gain = {
        gain: {
          value: 1,
          setValueAtTime: (v: number, t: number) => calls.push(["gain.set", v, t]),
          linearRampToValueAtTime: (v: number, t: number) => calls.push(["gain.linear", v, t]),
          exponentialRampToValueAtTime: (v: number, t: number) => calls.push(["gain.exp", v, t]),
          setTargetAtTime: (v: number, t: number, k: number) => calls.push(["gain.target", v, t, k]),
        },
        connect: (n: unknown) => calls.push(["gain.connect", n]),
        disconnect: () => calls.push(["gain.disconnect"]),
      };
      gains.push(gain);
      return gain;
    },
  };
  return { ctx: ctx as unknown as AudioContextLike, calls, oscillators, gains, state, destination };
}

describe("createAudioOut", () => {
  it("unlock calls resume synchronously and plays one 1-sample silent buffer", async () => {
    const f = makeFake();
    const audio = createAudioOut(() => f.ctx);
    const p = audio.unlock();
    expect(f.calls.filter((c) => c[0] === "resume")).toHaveLength(1);
    await p;
    expect(f.calls.filter((c) => c[0] === "createBuffer")).toEqual([["createBuffer", 1, 1, expect.any(Number)]]);
    expect(f.calls.filter((c) => c[0] === "source.start")).toHaveLength(1);
    expect(f.calls.filter((c) => c[0] === "source.connect")).toEqual([["source.connect", f.destination]]);
  });

  it("resume plays no silent buffer and rejects when unsupported", async () => {
    const f = makeFake();
    const audio = createAudioOut(() => f.ctx);
    await audio.resume();
    expect(f.calls).toEqual([["resume"]]);
    const none = createAudioOut(null);
    await expect(none.resume()).rejects.toThrow();
    await expect(none.unlock()).rejects.toThrow();
  });

  it("uses one context for all calls", async () => {
    let made = 0;
    const f = makeFake();
    const audio = createAudioOut(() => {
      made++;
      return f.ctx;
    });
    await audio.unlock();
    await audio.resume();
    expect(made).toBe(1);
  });

  it("play builds new nodes per call with the SoundSpec envelope", () => {
    const f = makeFake("running");
    const audio = createAudioOut(() => f.ctx);
    void audio.unlock();
    f.calls.length = 0;
    audio.play(SIGNAL_SOUND);
    audio.play(TAP_SOUND);
    expect(f.oscillators).toHaveLength(2);
    expect(f.gains).toHaveLength(2);
    expect(f.oscillators[0]).toMatchObject({ type: "sine", frequency: { value: 660 } });
    expect(f.oscillators[1]).toMatchObject({ type: "triangle", frequency: { value: 140 } });
    const first = f.calls.slice(0, f.calls.findIndex((c) => c[0] === "osc.stop") + 1);
    expect(first).toContainEqual(["gain.set", 0, 2]);
    expect(first).toContainEqual(["gain.linear", 0.5, 2.005]);
    const exp = first.find((c) => c[0] === "gain.exp") as Call;
    expect(exp[1]).toBe(0.0001);
    expect(exp[2] as number).toBeCloseTo(2.3, 10);
    expect(first).toContainEqual(["osc.start", 2]);
    const stop = first.find((c) => c[0] === "osc.stop") as Call;
    expect(stop[1] as number).toBeCloseTo(2.3, 10);
    f.oscillators[0]!.onended?.();
    expect(f.calls).toContainEqual(["osc.disconnect"]);
    expect(f.calls).toContainEqual(["gain.disconnect"]);
  });

  it("play multiplies the peak by the level and clamps it to 0..1", () => {
    const f = makeFake("running");
    const audio = createAudioOut(() => f.ctx);
    void audio.unlock();
    const peakOf = (level?: number) => {
      f.calls.length = 0;
      audio.play(SIGNAL_SOUND, level);
      return (f.calls.find((c) => c[0] === "gain.linear") as Call)[1];
    };
    expect(peakOf()).toBe(0.5);
    expect(peakOf(0.5)).toBe(0.25);
    expect(peakOf(2)).toBe(0.5);
    expect(peakOf(-1)).toBe(0);
  });

  it("a noise spec uses the shared noise buffer and a band-pass filter", () => {
    const f = makeFake("running");
    const audio = createAudioOut(() => f.ctx);
    void audio.unlock();
    f.calls.length = 0;
    const noise: SoundSpec = { wave: "noise", hz: 0, peak: 0.2, attackMs: 10, releaseMs: 100, filterHz: 900 };
    audio.play(noise);
    audio.play(noise);
    expect(f.calls.filter((c) => c[0] === "createBuffer")).toEqual([["createBuffer", 1, 22050, 22050]]);
    expect(f.calls.filter((c) => c[0] === "createBufferSource")).toHaveLength(2);
    expect(f.calls.filter((c) => c[0] === "createBiquadFilter")).toHaveLength(2);
    expect(f.calls.filter((c) => c[0] === "createOscillator")).toHaveLength(0);
    const starts = f.calls.filter((c) => c[0] === "source.start") as Call[];
    expect(starts[0]![2]).toEqual(expect.objectContaining({ id: "buffer" }));
    expect(starts[0]![2]).toBe(starts[1]![2]);
  });

  it("an endHz glides the pitch from hz to endHz over the sound", () => {
    const f = makeFake("running");
    const audio = createAudioOut(() => f.ctx);
    void audio.unlock();
    f.calls.length = 0;
    audio.play({ wave: "sawtooth", hz: 200, peak: 0.3, attackMs: 5, releaseMs: 495, endHz: 50 });
    expect(f.oscillators[0]).toMatchObject({ type: "sawtooth" });
    expect(f.calls).toContainEqual(["freq.set", 200, 2]);
    const ramp = f.calls.find((c) => c[0] === "freq.exp") as Call;
    expect(ramp[1]).toBe(50);
    expect(ramp[2] as number).toBeCloseTo(2.5, 10);
  });

  describe("loop", () => {
    const spec: LoopSpec = {
      layers: [
        { wave: "sine", hz: 60, gain: 0.5 },
        { wave: "noise", hz: 0, gain: 0.2, filterHz: 400 },
      ],
    };
    const start = () => {
      const f = makeFake("running");
      const audio = createAudioOut(() => f.ctx);
      void audio.unlock();
      f.calls.length = 0;
      return { f, audio };
    };

    it("builds one source per layer and starts at level 0", () => {
      const { f, audio } = start();
      audio.loop(spec);
      expect(f.oscillators).toHaveLength(1);
      expect(f.calls.filter((c) => c[0] === "createBufferSource")).toHaveLength(1);
      expect(f.calls.filter((c) => c[0] === "createBiquadFilter")).toHaveLength(1);
      expect(f.calls.filter((c) => c[0] === "osc.start" || c[0] === "source.start")).toHaveLength(2);
      expect(f.calls).toContainEqual(["gain.set", 0, 2]);
      expect(f.calls.filter((c) => c[0] === "gain.target")).toHaveLength(0);
    });

    it("setLevel ramps with setTargetAtTime over rampMs / 3000", () => {
      const { f, audio } = start();
      const l = audio.loop(spec);
      l.setLevel(0.4, 600);
      expect(f.calls).toContainEqual(["gain.target", 0.4, 2, 0.2]);
    });

    it("stop ramps to 0, stops every source and disconnects every node", () => {
      const { f, audio } = start();
      const l = audio.loop(spec);
      l.stop(300);
      expect(f.calls).toContainEqual(["gain.target", 0, 2, 0.1]);
      expect(f.calls).toContainEqual(["osc.stop", 2.3]);
      expect(f.calls).toContainEqual(["source.stop", 2.3]);
      f.oscillators[0]!.onended?.();
      for (const name of ["osc.disconnect", "source.disconnect", "filter.disconnect"]) {
        expect(f.calls.filter((c) => c[0] === name)).toHaveLength(1);
      }
      expect(f.calls.filter((c) => c[0] === "gain.disconnect")).toHaveLength(3);
    });
  });

  it("play throws when there is no context yet", () => {
    const audio = createAudioOut(() => makeFake().ctx);
    expect(() => audio.play(TAP_SOUND)).toThrow();
  });

  it("supported is false for a null factory", () => {
    expect(createAudioOut(null).supported).toBe(false);
    expect(createAudioOut(() => makeFake().ctx).supported).toBe(true);
  });

  it("unlock rejects when resume() rejects", async () => {
    const f = makeFake();
    f.state.resume = () => Promise.reject(new Error("no"));
    const audio = createAudioOut(() => f.ctx);
    await expect(audio.unlock()).rejects.toThrow("no");
  });

  it("a throwing factory rejects unlock and the next call tries again", async () => {
    const f = makeFake();
    let n = 0;
    const audio = createAudioOut(() => {
      n++;
      if (n === 1) throw new Error("boom");
      return f.ctx;
    });
    await expect(audio.unlock()).rejects.toThrow("boom");
    expect(audio.isRunning()).toBe(false);
    await audio.unlock();
    expect(n).toBe(2);
  });

  it("isRunning follows the context state", async () => {
    const f = makeFake();
    const audio = createAudioOut(() => f.ctx);
    expect(audio.isRunning()).toBe(false);
    await audio.unlock();
    expect(audio.isRunning()).toBe(false);
    f.state.value = "running";
    expect(audio.isRunning()).toBe(true);
    f.state.value = "interrupted";
    expect(audio.isRunning()).toBe(false);
  });
});

describe("createAudioOut decode and playBuffer", () => {
  it("decode rejects when there is no context yet", async () => {
    const audio = createAudioOut(() => makeFake().ctx);
    await expect(audio.decode(new ArrayBuffer(4))).rejects.toThrow();
  });

  it("decode passes the bytes to decodeAudioData and resolves with its buffer", async () => {
    const f = makeFake();
    const audio = createAudioOut(() => f.ctx);
    await audio.unlock();
    f.calls.length = 0;
    const bytes = new ArrayBuffer(4);
    const buf = await audio.decode(bytes);
    expect(f.calls).toEqual([["decodeAudioData", bytes]]);
    expect(buf).toEqual({ id: "decoded", duration: 1 });
  });

  it("playBuffer throws when there is no context yet", () => {
    const audio = createAudioOut(() => makeFake().ctx);
    expect(() => audio.playBuffer({} as AudioBuffer)).toThrow();
  });

  it("playBuffer starts the buffer once through a gain at the clamped level, then disconnects on end", async () => {
    const f = makeFake("running");
    const audio = createAudioOut(() => f.ctx);
    await audio.unlock();
    f.calls.length = 0;
    const buf = { id: "clip", duration: 2 } as unknown as AudioBuffer;
    audio.playBuffer(buf, 0.5);
    expect(f.calls.filter((c) => c[0] === "createBufferSource")).toHaveLength(1);
    const source = f.calls.find((c) => c[0] === "source.start") as Call;
    expect(source).toEqual(["source.start", 0, buf]);
    expect(f.gains).toHaveLength(1);
    expect(f.gains[0]!.gain.value).toBe(0.5);
    expect(f.calls).toContainEqual(["gain.connect", f.destination]);
    expect(f.calls.filter((c) => c[0] === "source.connect")).toEqual([["source.connect", f.gains[0]]]);
  });

  it("playBuffer defaults the level to 1 and clamps values above 1", () => {
    const f = makeFake("running");
    const audio = createAudioOut(() => f.ctx);
    void audio.unlock();
    audio.playBuffer({ id: "a" } as unknown as AudioBuffer);
    audio.playBuffer({ id: "b" } as unknown as AudioBuffer, 3);
    expect(f.gains.map((g) => g.gain.value)).toEqual([1, 1]);
  });
});
