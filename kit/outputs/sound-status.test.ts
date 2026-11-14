import { describe, expect, it } from "vitest";
import type { Grant } from "../inputs/input-mode.ts";
import { createSoundStatus, nextSoundStatus } from "./sound-status.ts";

describe("nextSoundStatus", () => {
  const steps = [
    { k: "signal-not-running" },
    { k: "resume-settled", running: true },
    { k: "resume-settled", running: false },
  ] as const;

  it("keeps 'not supported' for any step", () => {
    for (const s of steps) expect(nextSoundStatus("not supported", s)).toBe("not supported");
  });

  it("signal-not-running gives 'denied'", () => {
    expect(nextSoundStatus("granted", { k: "signal-not-running" })).toBe("denied");
    expect(nextSoundStatus("denied", { k: "signal-not-running" })).toBe("denied");
  });

  it("resume-settled running gives 'granted'", () => {
    expect(nextSoundStatus("denied", { k: "resume-settled", running: true })).toBe("granted");
    expect(nextSoundStatus("granted", { k: "resume-settled", running: true })).toBe("granted");
  });

  it("resume-settled not running leaves the value unchanged", () => {
    for (const g of ["granted", "denied"] as Grant[]) {
      expect(nextSoundStatus(g, { k: "resume-settled", running: false })).toBe(g);
    }
  });
});

describe("createSoundStatus", () => {
  it("starts with the initial value and applies steps", () => {
    const s = createSoundStatus("granted");
    expect(s.get()).toBe("granted");
    s.apply({ k: "signal-not-running" });
    expect(s.get()).toBe("denied");
    s.apply({ k: "resume-settled", running: true });
    expect(s.get()).toBe("granted");
  });

  it("calls onChange only on a real change", () => {
    const s = createSoundStatus("granted");
    const seen: Grant[] = [];
    s.onChange((g) => seen.push(g));
    s.apply({ k: "resume-settled", running: true }); // no change
    s.apply({ k: "resume-settled", running: false }); // no change
    s.apply({ k: "signal-not-running" }); // -> denied
    s.apply({ k: "signal-not-running" }); // no change
    s.apply({ k: "resume-settled", running: true }); // -> granted
    expect(seen).toEqual(["denied", "granted"]);
  });

  it("never calls onChange for 'not supported'", () => {
    const s = createSoundStatus("not supported");
    let calls = 0;
    s.onChange(() => calls++);
    s.apply({ k: "signal-not-running" });
    s.apply({ k: "resume-settled", running: true });
    expect(calls).toBe(0);
    expect(s.get()).toBe("not supported");
  });

  it("stops calling after Cancel, and only for that subscription", () => {
    const s = createSoundStatus("granted");
    let a = 0;
    let b = 0;
    const cancel = s.onChange(() => a++);
    s.onChange(() => b++);
    s.apply({ k: "signal-not-running" });
    cancel();
    s.apply({ k: "resume-settled", running: true });
    expect(a).toBe(1);
    expect(b).toBe(2);
  });
});
