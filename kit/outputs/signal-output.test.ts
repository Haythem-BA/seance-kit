import { describe, expect, it } from "vitest";
import { createSignalOutput } from "./signal-output.ts";
import { SIGNAL_SOUND } from "./sounds.ts";
import type { SoundSpec } from "./sounds.ts";

function setup(running: boolean, throws = false) {
  const calls: string[] = [];
  const played: SoundSpec[] = [];
  const out = createSignalOutput({
    audio: {
      isRunning: () => running,
      play(spec) {
        calls.push("play");
        if (throws) throw new Error("boom");
        played.push(spec);
      },
    },
    flash: { show: () => void calls.push("flash") },
  });
  return { out, calls, played };
}

describe("createSignalOutput", () => {
  it("running: Flash first, then one SIGNAL_SOUND, played", () => {
    const { out, calls, played } = setup(true);
    expect(out.signal()).toBe("played");
    expect(calls).toEqual(["flash", "play"]);
    expect(played).toEqual([SIGNAL_SOUND]);
  });

  it("a chosen sound is played instead of SIGNAL_SOUND (20.2)", () => {
    const { out, played } = setup(true);
    const mine: SoundSpec = { wave: "square", hz: 300, peak: 0.2, attackMs: 5, releaseMs: 100 };
    expect(out.signal(mine)).toBe("played");
    expect(played).toEqual([mine]);
  });
  it("not running: Flash, no sound, not running", () => {
    const { out, calls } = setup(false);
    expect(out.signal()).toBe("not running");
    expect(calls).toEqual(["flash"]);
  });

  it("throwing play: Flash, failed", () => {
    const { out, calls } = setup(true, true);
    expect(out.signal()).toBe("failed");
    expect(calls).toEqual(["flash", "play"]);
  });

  it("deps type has no haptic or vibrate member", () => {
    type Deps = Parameters<typeof createSignalOutput>[0];
    type Keys = keyof Deps;
    const keys: Keys[] = ["audio", "flash"];
    const _exact: Exclude<Keys, "audio" | "flash"> extends never ? true : false = true;
    expect(_exact).toBe(true);
    expect(keys).toEqual(["audio", "flash"]);
  });
});
