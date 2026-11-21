import { describe, expect, it, vi } from "vitest";

import type { AudioOut } from "./audio.ts";
import { createFeedback, buzzTotalMs, soundTotalMs } from "./feedback.ts";
import type { SoundSpec } from "./sounds.ts";
import {
  CHIME_SOUND,
  HAPPY_BUZZ_PATTERN,
  LOW_BUZZ_PATTERN,
  MOAN_SOUND,
  SCARE_BUZZ_PATTERN,
  SNAG_BUZZ_PATTERN,
  SOUNDS,
  THUD_SOUND,
  TICK_SOUND,
} from "./feedback-sounds.ts";
import type { SoundName } from "./feedback-sounds.ts";

type FakeAudio = Pick<AudioOut, "isRunning" | "play"> & {
  running: boolean;
  plays: SoundSpec[];
  fail: boolean;
};

function makeAudio(running = true): FakeAudio {
  const audio: FakeAudio = {
    running,
    plays: [],
    fail: false,
    isRunning: () => audio.running,
    play(spec) {
      if (audio.fail) throw new Error("no context");
      audio.plays.push(spec);
    },
  };
  return audio;
}

describe("createFeedback buzz", () => {
  it("makes one vibrate call with the same pattern", () => {
    const vibrate = vi.fn();
    const feedback = createFeedback({ vibrate, audio: makeAudio(), muted: () => false });
    feedback.buzz(HAPPY_BUZZ_PATTERN);
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith([60, 60, 60, 60, 200]);
  });

  it("makes no vibrate call and no error for a pattern above 1000 ms", () => {
    const vibrate = vi.fn();
    const feedback = createFeedback({ vibrate, audio: makeAudio(), muted: () => false });
    expect(() => feedback.buzz([600, 401])).not.toThrow();
    expect(vibrate).not.toHaveBeenCalled();
  });

  it("gives no error when vibrate is missing", () => {
    const feedback = createFeedback({ vibrate: null, audio: makeAudio(), muted: () => false });
    expect(() => feedback.buzz(SNAG_BUZZ_PATTERN)).not.toThrow();
  });

  it("gives no error when vibrate throws", () => {
    const vibrate = vi.fn(() => {
      throw new Error("blocked");
    });
    const feedback = createFeedback({ vibrate, audio: makeAudio(), muted: () => false });
    expect(() => feedback.buzz(LOW_BUZZ_PATTERN)).not.toThrow();
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it("does nothing while muted", () => {
    const vibrate = vi.fn();
    const feedback = createFeedback({ vibrate, audio: makeAudio(), muted: () => true });
    feedback.buzz(SCARE_BUZZ_PATTERN);
    expect(vibrate).not.toHaveBeenCalled();
  });
});

describe("createFeedback sound", () => {
  it("plays the moan spec once, and its total is under 1000 ms", () => {
    const audio = makeAudio(true);
    const feedback = createFeedback({ vibrate: null, audio, muted: () => false });
    feedback.sound("moan");
    expect(audio.plays).toEqual([MOAN_SOUND]);
    expect(soundTotalMs(MOAN_SOUND)).toBeLessThan(1000);
  });

  it("makes no play call when audio is not running", () => {
    const audio = makeAudio(false);
    const feedback = createFeedback({ vibrate: null, audio, muted: () => false });
    feedback.sound("tick");
    expect(audio.plays).toEqual([]);
  });

  it("does nothing while muted", () => {
    const audio = makeAudio(true);
    const feedback = createFeedback({ vibrate: null, audio, muted: () => true });
    feedback.sound("chime");
    expect(audio.plays).toEqual([]);
  });

  it("gives no error when play throws", () => {
    const audio = makeAudio(true);
    audio.fail = true;
    const feedback = createFeedback({ vibrate: null, audio, muted: () => false });
    expect(() => feedback.sound("thud")).not.toThrow();
  });
});

describe("createFeedback with no vibrate and no audio", () => {
  it("runs buzz and sound as no-ops without a throw", () => {
    const audio = makeAudio(false);
    const feedback = createFeedback({ vibrate: null, audio, muted: () => false });
    expect(() => {
      feedback.buzz(SNAG_BUZZ_PATTERN);
      feedback.sound("thud");
    }).not.toThrow();
    expect(audio.plays).toEqual([]);
  });
});

describe("feedback sounds and patterns", () => {
  it("has the four sound names, each under 1000 ms", () => {
    const names: SoundName[] = ["thud", "tick", "chime", "moan"];
    for (const name of names) {
      expect(SOUNDS[name]).toBeDefined();
      expect(soundTotalMs(SOUNDS[name])).toBeLessThan(1000);
    }
    expect(soundTotalMs(THUD_SOUND)).toBe(223);
    expect(soundTotalMs(TICK_SOUND)).toBe(42);
    expect(soundTotalMs(CHIME_SOUND)).toBe(905);
  });

  it("has every buzz pattern under 1000 ms, with the scare pattern as given", () => {
    for (const pattern of [SNAG_BUZZ_PATTERN, HAPPY_BUZZ_PATTERN, LOW_BUZZ_PATTERN, SCARE_BUZZ_PATTERN]) {
      expect(buzzTotalMs(pattern)).toBeLessThan(1000);
    }
    expect(SCARE_BUZZ_PATTERN).toEqual([200, 100, 400]);
  });
});
