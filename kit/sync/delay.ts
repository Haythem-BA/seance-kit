// Delay tracker for one phone: turns echoes into Delay_Samples.
// Sample = (now - t) / 2, where t and now are both on the phone's clock.

import type { Ms } from "./messages.ts";

export const PENDING_MAX_AGE_MS = 5000;
export const SAMPLES_PER_MESSAGE = 30;

export type DelayTracker = {
  sent(seq: number, t: Ms): void;
  echo(seq: number, now: Ms): number | null; // pending -> one sample (now - t) / 2, returned; unknown seq gives null
  take(): number[]; // up to 30 oldest unreported samples, removed from the queue
  resetPending(): void; // clears pending only, keeps unreported samples
};

export function createDelayTracker(): DelayTracker {
  // Map keeps insertion order, so the oldest entries come first.
  const pending = new Map<number, Ms>();
  const samples: number[] = [];

  function expire(now: Ms): void {
    for (const [seq, t] of pending) {
      if (now - t >= PENDING_MAX_AGE_MS) pending.delete(seq);
      else break;
    }
  }

  return {
    sent(seq, t) {
      expire(t);
      pending.set(seq, t);
    },
    echo(seq, now) {
      expire(now);
      const t = pending.get(seq);
      if (t === undefined) return null;
      pending.delete(seq);
      const sample = (now - t) / 2;
      samples.push(sample);
      return sample;
    },
    take() {
      return samples.splice(0, SAMPLES_PER_MESSAGE);
    },
    resetPending() {
      pending.clear();
    },
  };
}
