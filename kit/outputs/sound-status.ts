import type { Grant } from "../inputs/input-mode.ts";
import type { Cancel } from "../sync/messages.ts";

export type SoundStep = { k: "signal-not-running" } | { k: "resume-settled"; running: boolean };

/** Requirements 7.4 and 7.10. "not supported" never changes. */
export function nextSoundStatus(current: Grant, step: SoundStep): Grant {
  if (current === "not supported") return current;
  if (step.k === "signal-not-running") return "denied";
  return step.running ? "granted" : current;
}

export type SoundStatus = {
  get(): Grant;
  apply(step: SoundStep): void;
  onChange(fn: (g: Grant) => void): Cancel; // called only when the value changes
};

export function createSoundStatus(initial: Grant): SoundStatus {
  let value = initial;
  const listeners = new Set<(g: Grant) => void>();
  return {
    get: () => value,
    apply(step) {
      const next = nextSoundStatus(value, step);
      if (next === value) return;
      value = next;
      for (const fn of [...listeners]) fn(next);
    },
    onChange(fn) {
      // A wrapper makes each subscription distinct, even for the same function.
      const entry = (g: Grant) => fn(g);
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
  };
}
