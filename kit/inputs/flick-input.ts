// Flick_Input: counts Jumps from quick upward flicks of the phone, or from taps on the page when the
// phone gives no usable motion. Non-pure: it gets the clock, timer, listeners and Phone_Link as arguments
// and touches no global. The detector itself is in flick.ts.
import type { Timer } from "../outputs/flash.ts";
import type { Cancel, Ms } from "../sync/messages.ts";
import { FLICK_SENSOR_WAIT_MS } from "./flick-constants.ts";
import { INITIAL_FLICK, detectFlick } from "./flick.ts";
import type { FlickState, Vec3 } from "./flick.ts";
import type { Grant } from "./input-mode.ts";
import type { MotionLike } from "./shake.ts";
import type { SensorSource } from "./tilt-input.ts";

export type FlickMode = "flick" | "tap";

export type FlickInputDeps = {
  grant: Grant;
  now: () => Ms;
  setTimer: Timer;
  motion: SensorSource<MotionLike>; // only subscribed when grant is "granted"
  pageTap: (fn: () => void) => Cancel; // pointerdown on the page
  setInput: (v: readonly number[]) => void; // Phone_Link.setInput
  onMode?: (mode: FlickMode) => void; // called with the new mode only when the mode changes, never after stop()
  countTaps?: () => boolean; // a page tap counts only while this returns true; default () => true
  onFlick?: () => void; // called once per counted Jump, after the Jump is added and send() has run
};
export type FlickInput = { readonly mode: FlickMode; stop(): void };

function modeCode(mode: FlickMode): number {
  return mode === "flick" ? 0 : 1;
}

function isFiniteNumber(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** The acceleration including gravity, or null when any of x, y, z is missing or not finite. */
function readVec(e: MotionLike): Vec3 | null {
  const a = e.accelerationIncludingGravity;
  if (a === null || a === undefined) return null;
  const { x, y, z } = a;
  if (!isFiniteNumber(x) || !isFiniteNumber(y) || !isFiniteNumber(z)) return null;
  return { x, y, z };
}

export function createFlickInput(deps: FlickInputDeps): FlickInput {
  const { grant, now, setTimer, motion, pageTap, setInput } = deps;
  const onMode = deps.onMode ?? (() => {});
  const countTaps = deps.countTaps ?? (() => true);
  const onFlick = deps.onFlick;
  let mode: FlickMode = grant === "granted" ? "flick" : "tap";
  let jump = 0;
  // The Flick_Value last sent successfully. A throw leaves it unchanged, so the next send carries the full total.
  let sent: { jump: number; mode: FlickMode } | null = null;
  let seenValid = false;
  let detector: FlickState = INITIAL_FLICK;
  let stopped = false;
  let cancelTimer: Cancel | null = null;
  let cancelMotion: Cancel | null = null;
  let cancelTap: Cancel | null = null;

  function send() {
    if (sent !== null && sent.jump === jump && sent.mode === mode) return;
    try {
      setInput([jump, modeCode(mode)]);
      sent = { jump, mode };
    } catch {
      // Keep the count. The next send includes every Jump counted so far.
    }
  }

  // Changes the mode and reports the change. Callers check `stopped` first, so onMode never runs after stop().
  function setMode(next: FlickMode) {
    if (next === mode) return;
    mode = next;
    onMode(next);
  }

  function onWaitEnd() {
    if (stopped) return;
    cancelTimer = null;
    if (seenValid) return; // a valid reading came first
    setMode("tap");
    send();
  }

  function onPageTap() {
    if (stopped) return;
    if (mode !== "tap") return; // page taps count only in tap mode
    if (!countTaps()) return; // taps on Join, the name field and similar do not count
    jump += 1;
    send();
    onFlick?.();
  }

  function onMotion(e: MotionLike) {
    if (stopped) return;
    const v = readVec(e);
    if (v === null) return; // not a valid Motion_Reading: it does not reach the detector
    seenValid = true;
    // A valid reading ends tap mode for good. This happens before the detector runs, so a Flick on this reading counts.
    setMode("flick");
    const r = detectFlick(detector, now(), v);
    detector = r.state;
    // The detector runs only in flick mode, so a Flick always counts here.
    if (r.flick) jump += 1;
    send();
    if (r.flick) onFlick?.();
  }

  // Start: Jump_Counter is 0, and the starting mode is sent right away.
  send();

  cancelTap = pageTap(onPageTap);
  if (grant === "granted") {
    cancelMotion = motion(onMotion);
    cancelTimer = setTimer(FLICK_SENSOR_WAIT_MS, onWaitEnd);
  }

  return {
    get mode() {
      return mode;
    },
    stop() {
      stopped = true;
      cancelTimer?.();
      cancelTimer = null;
      cancelMotion?.();
      cancelMotion = null;
      cancelTap?.();
      cancelTap = null;
    },
  };
}

/**
 * Builds the Flick_Input from the DOM: `devicemotion` on the window and `pointerdown` on the document.
 * Creates no element, shows no button and makes no permission request.
 */
export function mountFlickInput(
  doc: Document,
  win: Window,
  opts: Omit<FlickInputDeps, "motion" | "pageTap">,
): FlickInput {
  const hasMotion = "DeviceMotionEvent" in win;
  return createFlickInput({
    ...opts,
    grant: hasMotion ? opts.grant : "not supported",
    motion: (fn) => {
      const listener = (e: Event) => fn(e as DeviceMotionEvent);
      win.addEventListener("devicemotion", listener);
      return () => win.removeEventListener("devicemotion", listener);
    },
    pageTap: (fn) => {
      const listener = () => fn();
      doc.addEventListener("pointerdown", listener);
      return () => doc.removeEventListener("pointerdown", listener);
    },
  });
}
