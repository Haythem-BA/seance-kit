import type { Grant } from "../../kit/inputs/input-mode.ts";
import type { AudioOut } from "../../kit/outputs/audio.ts";

export type StartGrants = { tilt: Grant; shake: Grant; wakeLock: Grant; sound: Grant };

type PermissionEventCtor = { requestPermission?: () => Promise<string> };

// Set by startTap() when the wake lock was granted; read by keepWakeLock().
let wakeLockGranted = false;

/** Shared by the tilt and shake requests: both sensors use the same permission shape. */
function requestPermissionGrant(ctor: PermissionEventCtor | undefined): Promise<Grant> {
  if (ctor === undefined) return Promise.resolve("not supported");
  if (typeof ctor.requestPermission !== "function") return Promise.resolve("granted");
  try {
    return ctor.requestPermission().then(
      (result): Grant => (result === "granted" ? "granted" : "denied"),
      (): Grant => "denied",
    );
  } catch {
    return Promise.resolve("denied");
  }
}

function requestTilt(): Promise<Grant> {
  return requestPermissionGrant(
    typeof DeviceOrientationEvent === "undefined"
      ? undefined
      : (DeviceOrientationEvent as unknown as PermissionEventCtor),
  );
}

function requestShake(): Promise<Grant> {
  return requestPermissionGrant(
    typeof DeviceMotionEvent === "undefined"
      ? undefined
      : (DeviceMotionEvent as unknown as PermissionEventCtor),
  );
}

/** "granted" only when the audio context is running once unlock settles. */
function requestSound(audio: AudioOut): Promise<Grant> {
  if (!audio.supported) return Promise.resolve("not supported");
  try {
    return audio.unlock().then(
      (): Grant => (audio.isRunning() ? "granted" : "denied"),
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

/** Limit for the wake lock request and the Audio_Unlock (Start_Timeout). */
export const START_REQUEST_TIMEOUT_MS = 3000;

/** Limit for the two permission prompts, which wait for the player to answer (Permission_Timeout). */
export const PERMISSION_REQUEST_TIMEOUT_MS = 30000;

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

/** Call directly in the tap handler: all four requests start before any await. */
export function startTap(
  audio: AudioOut,
  startTimeoutMs: number = START_REQUEST_TIMEOUT_MS,
  permissionTimeoutMs: number = PERMISSION_REQUEST_TIMEOUT_MS,
): Promise<StartGrants> {
  // Order matters: audio first, then the two permission calls, then the wake lock.
  const sound = withTimeout(requestSound(audio), startTimeoutMs);
  const tilt = withTimeout(requestTilt(), permissionTimeoutMs);
  const shake = withTimeout(requestShake(), permissionTimeoutMs);
  const wakeLock = withTimeout(requestWakeLock(), startTimeoutMs);
  return Promise.all([tilt, shake, wakeLock, sound]).then(([t, sh, w, so]) => {
    wakeLockGranted = w === "granted";
    return { tilt: t, shake: sh, wakeLock: w, sound: so };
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
