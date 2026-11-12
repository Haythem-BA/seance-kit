// Per-phone delay statistics on the screen, over a sliding 10 s window.
// Uses only the screen's clock; sample values come from the phones.

import type { Ms, PlayerId } from "./messages.ts";

export const STATS_WINDOW_MS = 10_000;

export type DelayStats = { rate: number; median: number | null; p95: number | null };

export function rankStats(samples: readonly number[]): { median: number; p95: number } | null {
  const n = samples.length;
  if (n === 0) return null;
  const s = [...samples].sort((a, b) => a - b);
  return {
    median: s[Math.ceil(n / 2) - 1],
    p95: s[Math.floor((95 * n + 99) / 100) - 1],
  };
}

export type DelayStatsTable = {
  input(from: PlayerId, now: Ms, d: readonly number[] | undefined): void;
  stats(from: PlayerId, now: Ms): DelayStats;
  forget(from: PlayerId): void;
};

type Entry = { arrivals: Ms[]; samples: { time: Ms; value: number }[] };

export function createDelayStatsTable(): DelayStatsTable {
  const table = new Map<PlayerId, Entry>();

  function prune(e: Entry, now: Ms): void {
    // Entries are in arrival order, so expired ones are at the front.
    let a = 0;
    while (a < e.arrivals.length && now - e.arrivals[a] >= STATS_WINDOW_MS) a++;
    if (a > 0) e.arrivals.splice(0, a);
    let s = 0;
    while (s < e.samples.length && now - e.samples[s].time >= STATS_WINDOW_MS) s++;
    if (s > 0) e.samples.splice(0, s);
  }

  return {
    input(from, now, d) {
      let e = table.get(from);
      if (e === undefined) {
        e = { arrivals: [], samples: [] };
        table.set(from, e);
      }
      e.arrivals.push(now);
      if (d !== undefined) for (const value of d) e.samples.push({ time: now, value });
    },
    stats(from, now) {
      const e = table.get(from);
      if (e === undefined) return { rate: 0, median: null, p95: null };
      prune(e, now);
      const r = rankStats(e.samples.map((x) => x.value));
      return {
        rate: e.arrivals.length / (STATS_WINDOW_MS / 1000),
        median: r === null ? null : r.median,
        p95: r === null ? null : r.p95,
      };
    },
    forget(from) {
      table.delete(from);
    },
  };
}
