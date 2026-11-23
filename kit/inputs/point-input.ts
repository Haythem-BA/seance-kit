// Point_Input: turns the phone into an air mouse. Gyro rates (deg/s) move a dot in 0..1.
// Non-pure: it gets the clock, the timer and the motion source as arguments and touches no global.
import type { Timer } from "../outputs/flash.ts";
import type { Cancel, Ms } from "../sync/messages.ts";
import { SENSOR_WAIT_MS, inputMode } from "./input-mode.ts";
import type { Grant, InputMode } from "./input-mode.ts";
import type { SensorSource } from "./tilt-input.ts";
import {
  CENTER_VALUE,
  SPEED_FACTORS,
  dragStep,
  isSpeedSetting,
  motionDt,
  pointStep,
  rateFilterStep,
} from "./point.ts";
import type { PointValue, RateFilterState, SpeedSetting } from "./point.ts";

/** The part of a devicemotion event that the Point_Input reads. */
export type RotationLike = {
  rotationRate: { beta: number | null; gamma: number | null } | null;
};

export type PointInputDeps = {
  grant: Grant; // the Motion_Grant: parts.grants.shake
  now: () => Ms; // page: () => win.performance.now()
  setTimer: Timer; // used once, for SENSOR_WAIT_MS
  motion: SensorSource<RotationLike>; // only subscribed when grant is "granted"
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
  const { grant, now, setTimer, motion, onPoint, onMode } = deps;
  const startedAt = now();
  let mode: InputMode = grant === "granted" ? "sensor" : "fallback-only";
  let value: PointValue = CENTER_VALUE;
  let speed: SpeedSetting = "normal";
  let prevMs: Ms | null = null;
  let filterGamma: RateFilterState = null;
  let filterBeta: RateFilterState = null;
  let firstReadingAt: Ms | null = null;
  let stopped = false;
  let cancelTimer: Cancel | null = null;
  let cancelMotion: Cancel | null = null;

  function onMotion(e: RotationLike) {
    if (stopped) return;
    const rate = e.rotationRate;
    if (!rate) return;
    const { beta, gamma } = rate;
    // A Rotation_Reading has a finite beta and gamma; anything else is ignored and keeps prevMs.
    if (typeof beta !== "number" || typeof gamma !== "number" || !Number.isFinite(beta) || !Number.isFinite(gamma)) {
      return;
    }
    const t = now();
    const dt = motionDt(prevMs, t);
    prevMs = t;
    if (firstReadingAt === null) firstReadingAt = t - startedAt;
    if (mode === "fallback-listening") {
      mode = "sensor";
      onMode?.(mode);
    }
    const fg = rateFilterStep(filterGamma, gamma, dt);
    const fb = rateFilterStep(filterBeta, beta, dt);
    filterGamma = fg.state;
    filterBeta = fb.state;
    const next = pointStep(value, fg.rate, fb.rate, dt, SPEED_FACTORS[speed]);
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
    cancelMotion = motion(onMotion);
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
      cancelMotion?.();
      cancelMotion = null;
    },
  };
}

/** Subscribes to window devicemotion, then calls createPointInput. */
export function mountPointInput(win: Window, opts: Omit<PointInputDeps, "motion">): PointInput {
  return createPointInput({
    ...opts,
    motion: (fn) => {
      const listener = (e: Event) => fn(e as DeviceMotionEvent);
      win.addEventListener("devicemotion", listener);
      return () => win.removeEventListener("devicemotion", listener);
    },
  });
}
