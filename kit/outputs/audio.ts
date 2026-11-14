import type { SoundSpec } from "./sounds.ts";

/** The parts of AudioContext that AudioOut uses, so tests can pass a fake. */
export type AudioContextLike = {
  readonly state: string; // "suspended" | "running" | "closed" | "interrupted"
  readonly currentTime: number;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  createBuffer(channels: number, length: number, rate: number): AudioBuffer;
  createBufferSource(): AudioBufferSourceNode;
};

export type AudioOut = {
  /** False when there is no AudioContext constructor. */
  readonly supported: boolean;
  /** Audio_Unlock. Creates the context if needed, calls resume(), plays a 1-sample silent buffer. Starts synchronously. */
  unlock(): Promise<void>;
  /** Audio_Resume. Same as unlock, without the silent buffer. Rejects when unsupported. */
  resume(): Promise<void>;
  /** Audio_Running: a context exists and its state is "running". */
  isRunning(): boolean;
  /** Starts one sound now. Throws when there is no context or a node call throws. */
  play(spec: SoundSpec): void;
};

const SILENT_BUFFER_RATE = 22050;

export function createAudioOut(makeContext: (() => AudioContextLike) | null): AudioOut {
  let ctx: AudioContextLike | null = null;

  // One context per page. A throwing factory leaves ctx null, so the next call tries again.
  function getContext(): AudioContextLike {
    if (ctx !== null) return ctx;
    if (makeContext === null) throw new Error("Web Audio is not supported");
    ctx = makeContext();
    return ctx;
  }

  function start(withSilentBuffer: boolean): Promise<void> {
    try {
      const c = getContext();
      const resumed = c.resume();
      if (withSilentBuffer) {
        try {
          const source = c.createBufferSource();
          source.buffer = c.createBuffer(1, 1, SILENT_BUFFER_RATE);
          source.connect(c.destination);
          source.start(0);
        } catch {
          // The resume call is what matters; a failed silent buffer does not stop it.
        }
      }
      return resumed;
    } catch (e) {
      return Promise.reject(e);
    }
  }

  return {
    supported: makeContext !== null,
    unlock: () => start(true),
    resume: () => start(false),
    isRunning: () => ctx !== null && ctx.state === "running",
    play(spec) {
      if (ctx === null) throw new Error("no audio context");
      const c = ctx;
      const t = c.currentTime;
      const attack = spec.attackMs / 1000;
      const end = t + attack + spec.releaseMs / 1000;
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = spec.wave;
      osc.frequency.value = spec.hz;
      osc.connect(gain);
      gain.connect(c.destination);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(spec.peak, t + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(t);
      osc.stop(end);
    },
  };
}
