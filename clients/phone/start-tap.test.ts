import { afterEach, describe, expect, it, vi } from "vitest";
import { startTap } from "./start-tap.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("startTap", () => {
  it("settles when one request never does, marking it denied (Req 2.8)", async () => {
    vi.useFakeTimers();
    // Motion never settles; wake lock is granted.
    vi.stubGlobal("DeviceOrientationEvent", { requestPermission: () => new Promise<string>(() => {}) });
    vi.stubGlobal("navigator", { wakeLock: { request: () => Promise.resolve({}) } });
    const p = startTap(3000);
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p).toEqual({ motion: "denied", wakeLock: "granted" });
  });

  it("does not wait for the timeout when both requests settle", async () => {
    vi.stubGlobal("DeviceOrientationEvent", { requestPermission: () => Promise.resolve("granted") });
    vi.stubGlobal("navigator", { wakeLock: { request: () => Promise.reject(new Error("no")) } });
    expect(await startTap(3000)).toEqual({ motion: "granted", wakeLock: "denied" });
  });
});
