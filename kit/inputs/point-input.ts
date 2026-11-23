// Point_Input: the phone's orientation aims a dot in 0..1, like a TV remote. A finger drag moves it too.
// Non-pure: it gets the clock, the timer and the orientation source as arguments and touches no global.
import type { Timer } from "../outputs/flash.ts";
import type { Cancel, Ms } from "../sync/messages.ts";
import { SENSOR_WAIT_MS, inputMode } from "./input-mode.ts";
import type { Grant, InputMode } from "./input-mode.ts";
import type { SensorSource } from "./tilt-input.ts";
import {
  CENTER_VALUE,
  SPAN_SCALES,
  SPEED_FACTORS,
  aimAngles,
  aimReference,
  aimTarget,
  dragStep,
  isSpeedSetting,
  smoothStep,
} from "./point.ts";
import type { AimPair, AimReference, PointValue, SpeedSetting } from "./point.ts";

/** The part of a deviceorientation event that the Point_Input reads. Angles are in degrees. */
export type AimLike = { alpha: number | null; beta: number | null; gamma: number | null };

export type PointInputDeps = {
  grant: Grant; // the Orientation_Grant: parts.grants.tilt
  now: () => Ms; // page: () => win.performance.now()
  setTimer: Timer; // used once, for SENSOR_WAIT_MS
  orientation: SensorSource<AimLike>; // only subscribed when grant is "granted"
  onPoint: (p: PointValue) => void;
  onMode?: (m: InputMode) => void;
};

export type PointInput = {
  readonly mode: InputMode;
  readonly value: PointValue;
  readonly speed: SpeedSetting;
  setSpeed(s: SpeedSetting): void; // ignores a value that is not a Speed_Setting
  center(): void; // Center_Value, then onPoint
  drag(dx: number, dy: number, width: number, height: number): void; // onPoint only if the dot moved
  stop(): void;
};

export function createPointInput(deps: PointInputDeps): PointInput {
  const { grant, now, setTimer, orientation, onPoint, onMode } = deps;
  const startedAt = now();
  let mode: InputMode = grant === "granted" ? "sensor" : "fallback-only";
  let value: PointValue = CENTER_VALUE;
  let speed: SpeedSetting = "normal";
  let last: AimPair | null = null; // the latest Orientation_Reading
  let ref: AimReference | null = null; // set on the first reading and on center()
  let firstReadingAt: Ms | null = null;
  let stopped = false;
  let cancelTimer: Cancel | null = null;
  let cancelOrientation: Cancel | null = null;

  function onOrientation(e: AimLike) {
    if (stopped) return;
    const { alpha, beta, gamma } = e;
    // An Orientation_Reading has finite alpha, beta and gamma. Anything else is ignored and changes nothing.
    if (
      typeof alpha !== "number" ||
      typeof beta !== "number" ||
      typeof gamma !== "number" ||
      !Number.isFinite(alpha) ||
      !Number.isFinite(beta) ||
      !Number.isFinite(gamma)
    ) {
      return;
    }
    last = aimAngles(alpha, beta, gamma);
    if (firstReadingAt === null) firstReadingAt = now() - startedAt;
    if (ref === null) ref = aimReference(last);
    if (mode === "fallback-listening") {
      mode = "sensor";
      onMode?.(mode);
    }
    const next = smoothStep(value, aimTarget(last, ref, SPAN_SCALES[speed]));
    if (next !== value) {
      value = next;
      onPoint(value);
    }
  }

  function onWaitEnd() {
    if (stopped) return;
    cancelTimer = null;
    if (firstReadingAt !== null) return; // a reading came first
    // The timer firing is the end of the wait. A coarse clock can still read 999.x ms here,
    // so the elapsed time is clamped as in tilt-input.ts.
    const tEnd = Math.max(now() - startedAt, SENSOR_WAIT_MS);
    if (inputMode(grant, firstReadingAt, tEnd) === "fallback-listening") {
      mode = "fallback-listening";
      onMode?.(mode);
    }
  }

  if (grant === "granted") {
    cancelOrientation = orientation(onOrientation);
    cancelTimer = setTimer(SENSOR_WAIT_MS, onWaitEnd);
  } else {
    onMode?.(mode);
  }

  return {
    get mode() {
      return mode;
    },
    get value() {
      return value;
    },
    get speed() {
      return speed;
    },
    setSpeed(s: SpeedSetting) {
      if (stopped) return;
      if (isSpeedSetting(s)) speed = s;
    },
    center() {
      if (stopped) return;
      value = CENTER_VALUE;
      onPoint(value);
      ref = last ? aimReference(last) : null;
    },
    drag(dx: number, dy: number, width: number, height: number) {
      if (stopped) return;
      const next = dragStep(value, dx, dy, width, height, SPEED_FACTORS[speed]);
      if (next !== value) {
        value = next;
        onPoint(value);
      }
    },
    stop() {
      stopped = true;
      cancelTimer?.();
      cancelTimer = null;
      cancelOrientation?.();
      cancelOrientation = null;
    },
  };
}

/** Subscribes to window deviceorientation, then calls createPointInput. */
export function mountPointInput(win: Window, opts: Omit<PointInputDeps, "orientation">): PointInput {
  return createPointInput({
    ...opts,
    orientation: (fn) => {
      const listener = (e: Event) => fn(e as DeviceOrientationEvent);
      win.addEventListener("deviceorientation", listener);
      return () => win.removeEventListener("deviceorientation", listener);
    },
  });
}
