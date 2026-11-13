export type Grant = "granted" | "denied" | "not supported";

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

/** Call directly in the tap handler: both requests start before any await. */
export function startTap(): Promise<{ motion: Grant; wakeLock: Grant }> {
  const motion = requestMotion();
  const wakeLock = requestWakeLock();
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
