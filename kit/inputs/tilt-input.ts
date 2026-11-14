// Tilt_Input: tilt from the phone's orientation sensor, or a Drag_Pad when there is no sensor data.
// Non-pure: it gets the Document, Window, clock and timer as arguments and touches no global.
import type { Timer } from "../outputs/flash.ts";
import type { Cancel, Ms } from "../sync/messages.ts";
import { SENSOR_WAIT_MS, inputMode } from "./input-mode.ts";
import type { Grant, InputMode } from "./input-mode.ts";
import { dragToValue, tiltToValue } from "./tilt.ts";

/** Subscribes to one sensor event type. */
export type SensorSource<E> = (fn: (e: E) => void) => Cancel;
/** A fallback element that the core can show or hide. Both calls are idempotent. */
export type FallbackView = { show(): void; hide(): void };

export type OrientationLike = { beta: number | null; gamma: number | null };
export type PadTouch = { phase: "down" | "move" | "up"; x: number; y: number; width: number; height: number };

export type TiltInputDeps = {
  grant: Grant;
  now: () => Ms;
  setTimer: Timer;
  orientation: SensorSource<OrientationLike>; // only subscribed when grant is "granted"
  pad: FallbackView & { onTouch(fn: (t: PadTouch) => void): Cancel };
  setInput: (v: readonly number[]) => void; // Phone_Link.setInput
};
export type TiltInput = { readonly mode: InputMode; stop(): void };

export function createTiltInput(deps: TiltInputDeps): TiltInput {
  const { grant, now, setTimer, orientation, pad, setInput } = deps;
  const startedAt = now();
  let mode: InputMode = grant === "granted" ? "sensor" : "fallback-only";
  let firstReadingAt: Ms | null = null;
  let stopped = false;
  let cancelTimer: Cancel | null = null;
  let cancelOrientation: Cancel | null = null;
  let cancelPad: Cancel | null = null;

  const attachPad = () => {
    cancelPad?.();
    cancelPad = pad.onTouch(onPadTouch);
  };
  const detachPad = () => {
    cancelPad?.();
    cancelPad = null;
  };

  function onPadTouch(t: PadTouch) {
    if (stopped) return;
    if (t.phase === "up") return; // the last value stays in effect
    setInput(dragToValue(t.x, t.y, t.width, t.height));
  }

  function onOrientation(e: OrientationLike) {
    if (stopped) return;
    const { beta, gamma } = e;
    // A Real_Reading has a finite beta and gamma; anything else is ignored.
    if (typeof beta !== "number" || typeof gamma !== "number" || !Number.isFinite(beta) || !Number.isFinite(gamma)) {
      return;
    }
    if (firstReadingAt === null) {
      firstReadingAt = now() - startedAt;
      // Hide whenever the pad is showing. inputMode(grant, null, t) can say "sensor" for a first reading
      // at 999.5 ms after the timer fired at 999 ms, and the pad would stay visible.
      if (mode === "fallback-listening") {
        pad.hide();
        detachPad();
      }
    }
    mode = "sensor";
    setInput(tiltToValue(gamma, beta));
  }

  function onWaitEnd() {
    if (stopped) return;
    cancelTimer = null;
    if (firstReadingAt !== null) return; // a reading came first
    // The timer firing is the end of the wait. A real timer or a coarse clock can run this when the
    // clock still reads 999.x ms; without the clamp inputMode would say "sensor" and the pad would never show.
    const tEnd = Math.max(now() - startedAt, SENSOR_WAIT_MS);
    if (inputMode(grant, firstReadingAt, tEnd) === "fallback-listening") {
      mode = "fallback-listening";
      pad.show();
      attachPad();
    }
  }

  if (grant === "granted") {
    cancelOrientation = orientation(onOrientation);
    cancelTimer = setTimer(SENSOR_WAIT_MS, onWaitEnd);
  } else {
    pad.show();
    attachPad();
  }

  return {
    get mode() {
      return mode;
    },
    stop() {
      stopped = true;
      cancelTimer?.();
      cancelTimer = null;
      cancelOrientation?.();
      cancelOrientation = null;
      detachPad();
    },
  };
}

/** Builds the Drag_Pad element and the ports from the DOM, then calls createTiltInput. */
export function mountTiltInput(
  doc: Document,
  win: Window,
  opts: Pick<TiltInputDeps, "grant" | "now" | "setTimer" | "setInput">,
): { element: HTMLElement; input: TiltInput } {
  const element = doc.createElement("div");
  element.className = "drag-pad";
  element.textContent = "Drag to tilt";
  element.style.cssText =
    "touch-action:none;user-select:none;-webkit-user-select:none;min-height:200px;display:none;" +
    "align-items:center;justify-content:center;border:2px dashed currentColor;border-radius:8px;";

  let handler: ((t: PadTouch) => void) | null = null;
  let pointerId: number | null = null;

  const report = (phase: PadTouch["phase"], e: PointerEvent) => {
    if (!handler) return;
    const rect = element.getBoundingClientRect();
    handler({ phase, x: e.clientX - rect.left, y: e.clientY - rect.top, width: rect.width, height: rect.height });
  };
  const end = (e: PointerEvent) => {
    if (pointerId === null || e.pointerId !== pointerId) return;
    pointerId = null;
    report("up", e);
  };

  element.addEventListener("pointerdown", (e) => {
    if (!handler || pointerId !== null) return; // first pointer only
    pointerId = e.pointerId;
    try {
      element.setPointerCapture(e.pointerId);
    } catch {
      // Capture can fail for a pointer that is already gone; the drag still works without it.
    }
    report("down", e);
  });
  element.addEventListener("pointermove", (e) => {
    if (pointerId === null || e.pointerId !== pointerId) return;
    report("move", e);
  });
  element.addEventListener("pointerup", end);
  element.addEventListener("pointercancel", end);
  element.addEventListener("lostpointercapture", end);

  const pad: TiltInputDeps["pad"] = {
    show() {
      element.style.display = "flex";
    },
    hide() {
      element.style.display = "none";
    },
    onTouch(fn) {
      handler = fn;
      return () => {
        if (handler === fn) handler = null;
        pointerId = null;
      };
    },
  };

  const input = createTiltInput({
    ...opts,
    orientation: (fn) => {
      const listener = (e: Event) => fn(e as DeviceOrientationEvent);
      win.addEventListener("deviceorientation", listener);
      return () => win.removeEventListener("deviceorientation", listener);
    },
    pad,
  });
  return { element, input };
}
