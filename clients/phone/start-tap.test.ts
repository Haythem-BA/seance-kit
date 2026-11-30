import { afterEach, describe, expect, it, vi } from "vitest";
import type { AudioOut } from "../../kit/outputs/audio.ts";
import { PERMISSION_REQUEST_TIMEOUT_MS, START_REQUEST_TIMEOUT_MS, startTap } from "./start-tap.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type FakeAudio = AudioOut & { running: boolean };

function fakeAudio(opts: {
  supported?: boolean;
  running?: boolean;
  unlock?: () => Promise<void>;
  log?: string[];
} = {}): FakeAudio {
  const a = {
    supported: opts.supported ?? true,
    running: opts.running ?? true,
    unlock: () => {
      opts.log?.push("unlock");
      return opts.unlock ? opts.unlock() : Promise.resolve();
    },
    resume: () => Promise.resolve(),
    isRunning: () => a.running,
    play: () => {},
    decode: () => Promise.reject(new Error("no decode in this fake")),
    playBuffer: () => {},
    loop: () => ({ setLevel: () => {}, stop: () => {} }),
  };
  return a;
}

const granted = { requestPermission: () => Promise.resolve("granted") };
const wake = { wakeLock: { request: () => Promise.resolve({}) } };

function stubAll(): void {
  vi.stubGlobal("DeviceOrientationEvent", granted);
  vi.stubGlobal("DeviceMotionEvent", granted);
  vi.stubGlobal("navigator", wake);
}

describe("startTap", () => {
  it("returns four Grants", async () => {
    stubAll();
    expect(await startTap(fakeAudio())).toEqual({
      tilt: "granted",
      shake: "granted",
      wakeLock: "granted",
      sound: "granted",
    });
  });

  it("starts all four requests in order before the first await (Req 9.1, 9.2)", () => {
    const log: string[] = [];
    vi.stubGlobal("DeviceOrientationEvent", {
      requestPermission: () => (log.push("orientation"), Promise.resolve("granted")),
    });
    vi.stubGlobal("DeviceMotionEvent", {
      requestPermission: () => (log.push("motion"), Promise.resolve("granted")),
    });
    vi.stubGlobal("navigator", {
      wakeLock: { request: () => (log.push("wake"), Promise.resolve({})) },
    });
    void startTap(fakeAudio({ log }));
    // No await yet: everything must already have been called.
    expect(log).toEqual(["unlock", "orientation", "motion", "wake"]);
  });

  it("settles when one request never does, marking it denied (Req 9.3, 9.7)", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("DeviceOrientationEvent", { requestPermission: () => new Promise<string>(() => {}) });
    vi.stubGlobal("DeviceMotionEvent", granted);
    vi.stubGlobal("navigator", wake);
    const p = startTap(fakeAudio());
    await vi.advanceTimersByTimeAsync(PERMISSION_REQUEST_TIMEOUT_MS);
    expect(await p).toEqual({ tilt: "denied", shake: "granted", wakeLock: "granted", sound: "granted" });
  });

  it("ignores a request that settles after the Permission_Timeout (Req 9.7)", async () => {
    vi.useFakeTimers();
    let late: (v: string) => void = () => {};
    vi.stubGlobal("DeviceOrientationEvent", granted);
    vi.stubGlobal("DeviceMotionEvent", {
      requestPermission: () => new Promise<string>((r) => (late = r)),
    });
    vi.stubGlobal("navigator", wake);
    const p = startTap(fakeAudio());
    await vi.advanceTimersByTimeAsync(PERMISSION_REQUEST_TIMEOUT_MS);
    late("granted");
    expect((await p).shake).toBe("denied");
  });

  it.each(["tilt", "shake"] as const)(
    "a %s permission request settling at 5000 ms gives \"granted\" (Req 9.3)",
    async (which) => {
      vi.useFakeTimers();
      stubAll();
      const slow = {
        requestPermission: () => new Promise<string>((r) => setTimeout(() => r("granted"), 5000)),
      };
      vi.stubGlobal(which === "tilt" ? "DeviceOrientationEvent" : "DeviceMotionEvent", slow);
      const p = startTap(fakeAudio());
      await vi.advanceTimersByTimeAsync(5000);
      expect(await p).toEqual({ tilt: "granted", shake: "granted", wakeLock: "granted", sound: "granted" });
    },
  );

  it.each(["tilt", "shake"] as const)(
    "a %s permission request settling at 30000 ms, after the timer fired, gives \"denied\" (Req 9.7)",
    async (which) => {
      vi.useFakeTimers();
      stubAll();
      let settle: (v: string) => void = () => {};
      const late = { requestPermission: () => new Promise<string>((r) => (settle = r)) };
      vi.stubGlobal(which === "tilt" ? "DeviceOrientationEvent" : "DeviceMotionEvent", late);
      const p = startTap(fakeAudio());
      await vi.advanceTimersByTimeAsync(30000);
      settle("granted"); // settles at 30000 ms, after the timer fired
      const grants = await p;
      expect(grants[which]).toBe("denied");
      expect(grants[which === "tilt" ? "shake" : "tilt"]).toBe("granted");
    },
  );

  it("a hanging wake lock is denied at 3000 ms while a permission request is still open (Req 9.3, 9.8)", async () => {
    vi.useFakeTimers();
    let answer: (v: string) => void = () => {};
    vi.stubGlobal("DeviceOrientationEvent", {
      requestPermission: () => new Promise<string>((r) => (answer = r)),
    });
    vi.stubGlobal("DeviceMotionEvent", granted);
    vi.stubGlobal("navigator", { wakeLock: { request: () => new Promise(() => {}) } });
    let done = false;
    const p = startTap(fakeAudio()).then((g) => {
      done = true;
      return g;
    });
    await vi.advanceTimersByTimeAsync(START_REQUEST_TIMEOUT_MS);
    expect(done).toBe(false);
    answer("granted");
    expect(await p).toEqual({ tilt: "granted", shake: "granted", wakeLock: "denied", sound: "granted" });
  });

  it("a hanging Audio_Unlock is denied at 3000 ms while a permission request is still open (Req 9.10)", async () => {
    vi.useFakeTimers();
    let answer: (v: string) => void = () => {};
    vi.stubGlobal("DeviceOrientationEvent", granted);
    vi.stubGlobal("DeviceMotionEvent", {
      requestPermission: () => new Promise<string>((r) => (answer = r)),
    });
    vi.stubGlobal("navigator", wake);
    let done = false;
    const p = startTap(fakeAudio({ unlock: () => new Promise<void>(() => {}) })).then((g) => {
      done = true;
      return g;
    });
    await vi.advanceTimersByTimeAsync(START_REQUEST_TIMEOUT_MS);
    expect(done).toBe(false);
    answer("granted");
    expect(await p).toEqual({ tilt: "granted", shake: "granted", wakeLock: "granted", sound: "denied" });
  });

  it("with the default limits and every request hanging, resolves at 30000 ms at the latest (Req 9.8)", async () => {
    vi.useFakeTimers();
    const hang = { requestPermission: () => new Promise<string>(() => {}) };
    vi.stubGlobal("DeviceOrientationEvent", hang);
    vi.stubGlobal("DeviceMotionEvent", hang);
    vi.stubGlobal("navigator", { wakeLock: { request: () => new Promise(() => {}) } });
    let done = false;
    const p = startTap(fakeAudio({ unlock: () => new Promise<void>(() => {}) })).then((g) => {
      done = true;
      return g;
    });
    await vi.advanceTimersByTimeAsync(PERMISSION_REQUEST_TIMEOUT_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
    expect(await p).toEqual({ tilt: "denied", shake: "denied", wakeLock: "denied", sound: "denied" });
  });

  it("does not wait for the timeout when all requests settle", async () => {
    vi.stubGlobal("DeviceOrientationEvent", granted);
    vi.stubGlobal("DeviceMotionEvent", { requestPermission: () => Promise.resolve("denied") });
    vi.stubGlobal("navigator", { wakeLock: { request: () => Promise.reject(new Error("no")) } });
    expect(await startTap(fakeAudio())).toEqual({
      tilt: "granted",
      shake: "denied",
      wakeLock: "denied",
      sound: "granted",
    });
  });

  it("no DeviceMotionEvent gives shake \"not supported\" (Req 9.5)", async () => {
    vi.stubGlobal("DeviceOrientationEvent", granted);
    vi.stubGlobal("DeviceMotionEvent", undefined);
    vi.stubGlobal("navigator", wake);
    expect((await startTap(fakeAudio())).shake).toBe("not supported");
  });

  it("no requestPermission gives \"granted\" (Req 9.4)", async () => {
    vi.stubGlobal("DeviceOrientationEvent", {});
    vi.stubGlobal("DeviceMotionEvent", {});
    vi.stubGlobal("navigator", wake);
    const g = await startTap(fakeAudio());
    expect(g.tilt).toBe("granted");
    expect(g.shake).toBe("granted");
  });

  it("no Web Audio gives sound \"not supported\" (Req 9.6)", async () => {
    stubAll();
    expect((await startTap(fakeAudio({ supported: false }))).sound).toBe("not supported");
  });

  it("unlock settling while not running gives sound \"denied\" (Req 9.2)", async () => {
    stubAll();
    expect((await startTap(fakeAudio({ running: false }))).sound).toBe("denied");
  });

  it("a rejected or throwing unlock gives sound \"denied\" (Req 9.10)", async () => {
    stubAll();
    expect((await startTap(fakeAudio({ unlock: () => Promise.reject(new Error("x")) }))).sound).toBe("denied");
    const throwing = fakeAudio({
      unlock: () => {
        throw new Error("x");
      },
    });
    expect((await startTap(throwing)).sound).toBe("denied");
  });
});
