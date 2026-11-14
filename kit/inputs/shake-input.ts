// Shake_Input: shake from the phone's motion sensor, or a Shake_Button when there is no sensor data.
// Non-pure: it gets the Document, Window, clock and timer as arguments and touches no global.
import type { Timer } from "../outputs/flash.ts";
import type { TapFeedback } from "../outputs/tap-feedback.ts";
import type { Cancel, Ms } from "../sync/messages.ts";
import { SENSOR_WAIT_MS, inputMode } from "./input-mode.ts";
import type { Grant, InputMode } from "./input-mode.ts";
import { shakeEvent } from "./events.ts";
import type { ShakeEvent } from "./events.ts";
import { INITIAL_SHAKE, detectShake, motionSize } from "./shake.ts";
import type { MotionLike, ShakeState } from "./shake.ts";
import type { FallbackView, SensorSource } from "./tilt-input.ts";

export type ShakeInputDeps = {
  grant: Grant;
  now: () => Ms;
  setTimer: Timer;
  motion: SensorSource<MotionLike>; // only subscribed when grant is "granted"
  button: FallbackView & { onTap(fn: () => void): Cancel }; // the Shake_Button
  sendEvent: (p: ShakeEvent) => "sent" | "not sent";
  feedback: Pick<TapFeedback, "controllerTap">;
};
export type ShakeInput = { readonly mode: InputMode; stop(): void };

export function createShakeInput(deps: ShakeInputDeps): ShakeInput {
  const { grant, now, setTimer, motion, button, sendEvent, feedback } = deps;
  const startedAt = now();
  let mode: InputMode = grant === "granted" ? "sensor" : "fallback-only";
  let firstReadingAt: Ms | null = null;
  let detector: ShakeState = INITIAL_SHAKE;
  let stopped = false;
  let cancelTimer: Cancel | null = null;
  let cancelMotion: Cancel | null = null;
  let cancelButton: Cancel | null = null;

  const attachButton = () => {
    cancelButton?.();
    cancelButton = button.onTap(onButtonTap);
  };
  const detachButton = () => {
    cancelButton?.();
    cancelButton = null;
  };

  function send() {
    try {
      return sendEvent(shakeEvent());
    } catch {
      // A failing link must not skip the feedback or break the detector.
      return "not sent";
    }
  }

  function onButtonTap() {
    if (stopped) return;
    // No cooldown and no detector call: every tap is one Shake_Event.
    send();
    try {
      feedback.controllerTap(false);
    } catch {
      // Feedback errors are not the player's problem.
    }
  }

  function onMotion(e: MotionLike) {
    if (stopped) return;
    const size = motionSize(e);
    if (size === null) return; // not a Motion_Reading
    const t = now() - startedAt;
    if (firstReadingAt === null) {
      firstReadingAt = t;
      // Hide whenever the button is showing. inputMode(grant, null, t) can say "sensor" for a first reading
      // at 999.5 ms after the timer fired at 999 ms, and the button would stay visible.
      if (mode === "fallback-listening") {
        button.hide();
        detachButton();
      }
    }
    mode = "sensor";
    const r = detectShake(detector, t, size);
    detector = r.state; // updated whatever sendEvent returns
    if (r.shake) send(); // no haptic for a detected shake
  }

  function onWaitEnd() {
    if (stopped) return;
    cancelTimer = null;
    if (firstReadingAt !== null) return; // a reading came first
    // The timer firing is the end of the wait. A real timer or a coarse clock can run this when the
    // clock still reads 999.x ms; without the clamp inputMode would say "sensor" and the button would never show.
    const tEnd = Math.max(now() - startedAt, SENSOR_WAIT_MS);
    if (inputMode(grant, firstReadingAt, tEnd) === "fallback-listening") {
      mode = "fallback-listening";
      button.show();
      attachButton();
    }
  }

  if (grant === "granted") {
    cancelMotion = motion(onMotion);
    cancelTimer = setTimer(SENSOR_WAIT_MS, onWaitEnd);
  } else {
    button.show();
    attachButton();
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
      detachButton();
    },
  };
}

/** Builds the Shake_Button element and the ports from the DOM, then calls createShakeInput. */
export function mountShakeInput(
  doc: Document,
  win: Window,
  opts: Omit<ShakeInputDeps, "motion" | "button">,
): { element: HTMLElement; input: ShakeInput } {
  const element = doc.createElement("button");
  element.type = "button";
  element.className = "shake-button";
  element.textContent = "Shake";
  element.style.cssText = "touch-action:manipulation;min-height:64px;display:none;";

  const button: ShakeInputDeps["button"] = {
    show() {
      element.style.display = "block";
    },
    hide() {
      element.style.display = "none";
    },
    // The click listener exists only while the core holds the tap listener.
    onTap(fn) {
      const listener = () => fn();
      element.addEventListener("click", listener);
      return () => element.removeEventListener("click", listener);
    },
  };

  const input = createShakeInput({
    ...opts,
    motion: (fn) => {
      const listener = (e: Event) => fn(e as DeviceMotionEvent);
      win.addEventListener("devicemotion", listener);
      return () => win.removeEventListener("devicemotion", listener);
    },
    button,
  });
  return { element, input };
}
