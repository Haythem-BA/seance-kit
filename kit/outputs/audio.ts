import type { LoopSpec, SoundSpec } from "./sounds.ts";

/** The parts of AudioContext that AudioOut uses, so tests can pass a fake. */
export type AudioContextLike = {
  readonly state: string; // "suspended" | "running" | "closed" | "interrupted"
  readonly currentTime: number;
  readonly destination: AudioNode;
  resume(): Promise<void>;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  createBiquadFilter(): BiquadFilterNode;
  createBuffer(channels: number, length: number, rate: number): AudioBuffer;
  createBufferSource(): AudioBufferSourceNode;
  decodeAudioData(bytes: ArrayBuffer): Promise<AudioBuffer>;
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
  play(spec: SoundSpec, level?: number): void;
  /** Starts a looping sound at level 0. Throws when there is no context or a node call throws. */
  loop(spec: LoopSpec): SoundLoop;
  /** Decodes an audio file (mp3 bytes) into a buffer. Rejects when there is no context. */
  decode(bytes: ArrayBuffer): Promise<AudioBuffer>;
  /** Starts one decoded buffer now at `level` (0..1). Throws when there is no context or a node call throws. */
  playBuffer(buffer: AudioBuffer, level?: number): void;
};

export type SoundLoop = {
  /** Ramps the loudness (0..1) toward `level`, reaching about 95 % within rampMs. */
  setLevel(level: number, rampMs: number): void;
  /** Ramps to 0, then stops and disconnects every node. */
  stop(rampMs: number): void;
};

const SILENT_BUFFER_RATE = 22050;
const NOISE_RATE = 22050;

function clamp01(x: number): number {
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
}

export function createAudioOut(makeContext: (() => AudioContextLike) | null): AudioOut {
  let ctx: AudioContextLike | null = null;
  let noise: AudioBuffer | null = null; // one 1-second noise buffer per context

  function getNoiseBuffer(c: AudioContextLike): AudioBuffer {
    if (noise !== null) return noise;
    const buf = c.createBuffer(1, NOISE_RATE, NOISE_RATE);
    const data = buf.getChannelData(0);
    // Fixed linear congruential generator, so the noise is the same every run.
    let s = 12345;
    for (let i = 0; i < data.length; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      data[i] = (s / 0xffffffff) * 2 - 1;
    }
    noise = buf;
    return buf;
  }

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
    play(spec, level = 1) {
      if (ctx === null) throw new Error("no audio context");
      const c = ctx;
      const t = c.currentTime;
      const attack = spec.attackMs / 1000;
      const end = t + attack + spec.releaseMs / 1000;
      const peak = spec.peak * clamp01(level);
      const gain = c.createGain();
      // The source is an oscillator, or the shared noise buffer for "noise".
      let source: OscillatorNode | AudioBufferSourceNode;
      if (spec.wave === "noise") {
        const src = c.createBufferSource();
        src.buffer = getNoiseBuffer(c);
        src.loop = true;
        source = src;
      } else {
        const osc = c.createOscillator();
        osc.type = spec.wave;
        osc.frequency.value = spec.hz;
        if (spec.endHz !== undefined) {
          osc.frequency.setValueAtTime(spec.hz, t);
          osc.frequency.exponentialRampToValueAtTime(spec.endHz, end);
        }
        source = osc;
      }
      let last: AudioNode = source;
      const filter = spec.filterHz === undefined ? null : c.createBiquadFilter();
      if (filter !== null) {
        filter.type = "bandpass";
        filter.frequency.value = spec.filterHz as number;
        source.connect(filter);
        last = filter;
      }
      last.connect(gain);
      gain.connect(c.destination);
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(peak, t + attack);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      source.onended = () => {
        source.disconnect();
        filter?.disconnect();
        gain.disconnect();
      };
      source.start(t);
      source.stop(end);
    },
    decode(bytes) {
      if (ctx === null) return Promise.reject(new Error("no audio context"));
      try {
        return ctx.decodeAudioData(bytes);
      } catch (e) {
        return Promise.reject(e);
      }
    },
    playBuffer(buffer, level = 1) {
      if (ctx === null) throw new Error("no audio context");
      const c = ctx;
      const source = c.createBufferSource();
      source.buffer = buffer;
      const gain = c.createGain();
      gain.gain.value = clamp01(level);
      source.connect(gain);
      gain.connect(c.destination);
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
      };
      source.start(0);
    },
    loop(spec) {
      if (ctx === null) throw new Error("no audio context");
      const c = ctx;
      const t = c.currentTime;
      const master = c.createGain();
      master.gain.setValueAtTime(0, t);
      master.connect(c.destination);
      const sources: (OscillatorNode | AudioBufferSourceNode)[] = [];
      const nodes: AudioNode[] = [master];
      for (const layer of spec.layers) {
        let source: OscillatorNode | AudioBufferSourceNode;
        if (layer.wave === "noise") {
          const src = c.createBufferSource();
          src.buffer = getNoiseBuffer(c);
          src.loop = true;
          source = src;
        } else {
          const osc = c.createOscillator();
          osc.type = layer.wave;
          osc.frequency.value = layer.hz;
          source = osc;
        }
        const layerGain = c.createGain();
        layerGain.gain.value = layer.gain;
        if (layer.filterHz !== undefined) {
          const filter = c.createBiquadFilter();
          filter.type = "bandpass";
          filter.frequency.value = layer.filterHz;
          source.connect(filter);
          filter.connect(layerGain);
          nodes.push(filter);
        } else {
          source.connect(layerGain);
        }
        layerGain.connect(master);
        sources.push(source);
        nodes.push(source, layerGain);
        if (layer.wobbleHz !== undefined && layer.wobble !== undefined) {
          const lfo = c.createOscillator();
          lfo.frequency.value = layer.wobbleHz;
          const lfoGain = c.createGain();
          lfoGain.gain.value = layer.wobble;
          lfo.connect(lfoGain);
          lfoGain.connect(layerGain.gain);
          sources.push(lfo);
          nodes.push(lfo, lfoGain);
        }
      }
      for (const s of sources) s.start(t);
      let stopped = false;

      let released = false;
      const release = () => {
        if (released) return;
        released = true;
        for (const n of nodes) n.disconnect();
      };
      return {
        setLevel(level, rampMs) {
          if (stopped) return;
          master.gain.setTargetAtTime(clamp01(level), c.currentTime, rampMs / 3000);
        },
        stop(rampMs) {
          if (stopped) return;
          stopped = true;
          const now = c.currentTime;
          master.gain.setTargetAtTime(0, now, rampMs / 3000);
          for (const s of sources) {
            s.onended = release;
            s.stop(now + rampMs / 1000);
          }
        },
      };
    },
  };
}
