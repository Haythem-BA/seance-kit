// Send_Loop: sends the latest input value on a fixed 30 Hz schedule.
// Scheduler and clock are passed in, so tests can use fakes.

import type { Cancel, Ms, MsgOf } from "./messages.ts";

export type Scheduler = { every(ms: Ms, fn: () => void): Cancel };

export type SendLoopDeps = {
  scheduler: Scheduler;
  now: () => Ms;
  canSend: () => boolean;
  write: (msg: MsgOf<"input">) => void;
  takeSamples: () => number[];
  onSent: (seq: number, t: Ms) => void;
};

export type SendLoop = {
  set(v: readonly number[]): void;
  start(): void;
  stop(): void;
  reset(): void;
};

export const SEND_INTERVAL_MS = 1000 / 30;
export const MAX_SENDS_PER_WINDOW = 31;
export const RATE_WINDOW_MS = 1000;

export function createSendLoop(deps: SendLoopDeps): SendLoop {
  let value: readonly number[] | null = null;
  let isNew = false;
  let seq = 0;
  let cancel: Cancel | null = null;
  // Ring buffer of the times of the last 31 sends.
  const times: Ms[] = new Array<Ms>(MAX_SENDS_PER_WINDOW).fill(0);
  let count = 0; // total sends recorded, capped use via modulo
  let head = 0; // index of the next slot to write

  function check(): void {
    if (!isNew || value === null) return;
    if (!deps.canSend()) return;
    const t = deps.now();
    // The slot at `head` holds the 31st most recent send once the ring is full.
    if (count >= MAX_SENDS_PER_WINDOW && t - times[head]! < RATE_WINDOW_MS) return;

    seq += 1;
    const samples = deps.takeSamples();
    const msg: MsgOf<"input"> =
      samples.length > 0
        ? { type: "input", seq, t, v: [...value], d: samples }
        : { type: "input", seq, t, v: [...value] };
    times[head] = t;
    head = (head + 1) % MAX_SENDS_PER_WINDOW;
    count = Math.min(count + 1, MAX_SENDS_PER_WINDOW);
    isNew = false;
    deps.write(msg);
    deps.onSent(seq, t);
  }

  return {
    set(v) {
      value = [...v];
      isNew = true;
    },
    start() {
      if (cancel === null) cancel = deps.scheduler.every(SEND_INTERVAL_MS, check);
    },
    stop() {
      if (cancel !== null) {
        cancel();
        cancel = null;
      }
    },
    reset() {
      seq = 0;
      value = null;
      isNew = false;
    },
  };
}
