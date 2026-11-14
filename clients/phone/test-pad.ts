// Placeholder input view, used until `kit/inputs` exists. It feeds the Send_Loop
// with the latest [x, y] angle pair and sends "A" / "B" taps as events.
import type { Grant } from "../../kit/inputs/input-mode.ts";

const MAX_ANGLE = 90;

/** Clamps an angle to [-90, 90]. Non-finite values become 0. */
export function clampAngle(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, v));
}

/** Maps a point inside a pad of `width` x `height` to [x, y] in [-90, 90]. The centre is [0, 0]. */
export function dragToAngles(
  px: number,
  py: number,
  width: number,
  height: number,
): [number, number] {
  if (!(width > 0) || !(height > 0)) return [0, 0];
  const x = (px / width) * 2 * MAX_ANGLE - MAX_ANGLE;
  const y = (py / height) * 2 * MAX_ANGLE - MAX_ANGLE;
  return [Math.round(clampAngle(x)), Math.round(clampAngle(y))];
}

/** Maps a deviceorientation reading to [x, y]: gamma is left/right, beta is front/back. */
export function tiltToAngles(gamma: number | null, beta: number | null): [number, number] {
  return [Math.round(clampAngle(gamma ?? 0)), Math.round(clampAngle(beta ?? 0))];
}

/** Text for the latest Delay_Sample. */
export function delayText(sample: number | null): string {
  return sample === null ? "Delay: –" : `Delay: ${Math.round(sample)} ms`;
}

export type TestPadOptions = {
  motion: Grant;
  setInput: (v: readonly number[]) => void;
  sendEvent: (p: { k: "tap"; b: "A" | "B" }) => "sent" | "not sent";
};

export type TestPad = {
  readonly element: HTMLElement;
  /** Shows the latest local Delay_Sample in ms, or "–" for null. */
  showDelay(sample: number | null): void;
  /** Removes the window listener. */
  dispose(): void;
};

export function createTestPad(doc: Document, opts: TestPadOptions): TestPad {
  const root = doc.createElement("div");
  root.className = "test-pad";

  const delay = doc.createElement("p");
  delay.className = "test-pad-delay";
  delay.textContent = delayText(null);
  root.append(delay);

  const useTilt = opts.motion === "granted";
  let onOrientation: ((e: DeviceOrientationEvent) => void) | null = null;
  const win = doc.defaultView;

  if (useTilt && win) {
    onOrientation = (e) => opts.setInput(tiltToAngles(e.gamma, e.beta));
    win.addEventListener("deviceorientation", onOrientation);
  } else {
    const pad = doc.createElement("div");
    pad.className = "test-pad-drag";
    pad.style.touchAction = "none";
    const move = (e: PointerEvent): void => {
      const r = pad.getBoundingClientRect();
      const [x, y] = dragToAngles(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
      opts.setInput([x, y]);
    };
    pad.addEventListener("pointerdown", (e) => {
      pad.setPointerCapture?.(e.pointerId);
      move(e);
    });
    pad.addEventListener("pointermove", (e) => {
      if (e.buttons !== 0 || e.pressure > 0) move(e);
    });
    root.append(pad);
  }

  for (const b of ["A", "B"] as const) {
    const button = doc.createElement("button");
    button.type = "button";
    button.textContent = b;
    button.addEventListener("click", () => {
      opts.sendEvent({ k: "tap", b });
    });
    root.append(button);
  }

  return {
    element: root,
    showDelay(sample) {
      delay.textContent = delayText(sample);
    },
    dispose() {
      if (onOrientation && win) win.removeEventListener("deviceorientation", onOrientation);
      onOrientation = null;
    },
  };
}
