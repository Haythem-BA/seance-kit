import { describe, expect, it } from "vitest";
import type { Grant } from "../inputs/input-mode.ts";
import { createSoundStatus } from "./sound-status.ts";
import { TAP_SOUND } from "./sounds.ts";
import type { SoundSpec } from "./sounds.ts";
import { createTapFeedback } from "./tap-feedback.ts";

function setup(opts: { supported?: boolean; running?: boolean; initial?: Grant; hapticThrows?: boolean; playThrows?: boolean }) {
  const calls: string[] = [];
  const played: SoundSpec[] = [];
  const status = createSoundStatus(opts.initial ?? "denied");
  const audio = {
    supported: opts.supported ?? true,
    resume: () => {
      calls.push("resume");
      return Promise.resolve();
    },
    isRunning: () => opts.running ?? true,
    play: (s: SoundSpec) => {
      calls.push("play");
      if (opts.playThrows) throw new Error("play");
      played.push(s);
    },
  };
  const haptic = {
    run: () => {
      calls.push("haptic");
      if (opts.hapticThrows) throw new Error("haptic");
    },
  };
  return { fb: createTapFeedback({ haptic, audio, soundStatus: status }), calls, played, status };
}

const flush = () => new Promise<void>((r) => setTimeout(r, 0));

describe("createTapFeedback", () => {
  it("runs haptic, then resume, then the Tap_Sound when granted", () => {
    const { fb, calls, played } = setup({ initial: "granted" });
    fb.controllerTap(true);
    expect(calls).toEqual(["haptic", "resume", "play"]);
    expect(played).toEqual([TAP_SOUND]);
  });

  it("a chosen sound is played instead of TAP_SOUND (20.1)", () => {
    const { fb, played } = setup({ initial: "granted" });
    const mine: SoundSpec = { wave: "sine", hz: 200, peak: 0.2, attackMs: 5, releaseMs: 50 };
    fb.controllerTap(true, mine);
    expect(played).toEqual([mine]);
  });
  it("a settled resume with a running context sets 'granted'", async () => {
    const { fb, status } = setup({ initial: "denied", running: true });
    fb.controllerTap(false);
    await flush();
    expect(status.get()).toBe("granted");
  });

  it("a settled resume while not running leaves the status", async () => {
    const { fb, status } = setup({ initial: "denied", running: false });
    fb.controllerTap(false);
    await flush();
    expect(status.get()).toBe("denied");
  });

  it("does not resume when audio is not supported", () => {
    const { fb, calls } = setup({ supported: false, initial: "not supported" });
    fb.controllerTap(true);
    expect(calls).toEqual(["haptic"]);
  });

  it("withSound false never plays", () => {
    const { fb, played } = setup({ initial: "granted" });
    fb.controllerTap(false);
    expect(played).toEqual([]);
  });

  it("does not play when the status is not 'granted'", () => {
    const { fb, played } = setup({ initial: "denied" });
    fb.controllerTap(true);
    expect(played).toEqual([]);
  });

  it("a throwing haptic does not stop resume and sound", () => {
    const { fb, calls } = setup({ initial: "granted", hapticThrows: true });
    expect(() => fb.controllerTap(true)).not.toThrow();
    expect(calls).toEqual(["haptic", "resume", "play"]);
  });

  it("a throwing play does not stop the earlier steps or throw", () => {
    const { fb, calls } = setup({ initial: "granted", playThrows: true });
    expect(() => fb.controllerTap(true)).not.toThrow();
    expect(calls).toEqual(["haptic", "resume", "play"]);
  });
});
