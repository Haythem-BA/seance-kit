import type { Grant } from "../../kit/inputs/input-mode.ts";

type PermissionEventCtor = { requestPermission?: () => Promise<string> };

// Set by startTap() when the wake lock was granted; read by keepWakeLock().
let wakeLockGranted = false;

function requestMotion(): Promise<Grant> {
  if (typeof DeviceOrientationEvent === "undefined") {
    return Promise.resolve("not supported");
  }
  const ctor = DeviceOrientationEvent as unknown as PermissionEventCtor;
  if (typeof ctor.requestPermission !== "function") {
    return Promise.resolve("granted");
  }
  try {
    return ctor.requestPermission().then(
      (result): Grant => (result === "granted" ? "granted" : "denied"),
      (): Grant => "denied",
    );
  } catch {
    return Promise.resolve("denied");
  }
}

function requestWakeLock(): Promise<Grant> {
  if (typeof navigator === "undefined" || !navigator.wakeLock) {
    return Promise.resolve("not supported");
  }
  try {
    return navigator.wakeLock.request("screen").then(
      (): Grant => "granted",
      (): Grant => "denied",
    );
  } catch {
    return Promise.resolve("denied");
  }
}

export const START_REQUEST_TIMEOUT_MS = 3000;

/** A request that has not settled after `ms` counts as "denied", so the join form is never blocked (Req 2.8). */
function withTimeout(p: Promise<Grant>, ms: number): Promise<Grant> {
  return new Promise<Grant>((resolve) => {
    const id = setTimeout(() => resolve("denied"), ms);
    p.then((g) => {
      clearTimeout(id);
      resolve(g);
    });
  });
}

/** Call directly in the tap handler: both requests start before any await. */
export function startTap(
  timeoutMs: number = START_REQUEST_TIMEOUT_MS,
): Promise<{ motion: Grant; wakeLock: Grant }> {
  const motion = withTimeout(requestMotion(), timeoutMs);
  const wakeLock = withTimeout(requestWakeLock(), timeoutMs);
  return Promise.all([motion, wakeLock]).then(([m, w]) => {
    wakeLockGranted = w === "granted";
    return { motion: m, wakeLock: w };
  });
}

/** Re-requests the wake lock when the page becomes visible again. */
export function keepWakeLock(onStatus: (g: Grant) => void): void {
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !wakeLockGranted) return;
    requestWakeLock().then((g) => {
      if (g !== "granted") onStatus("denied");
    });
  });
}
