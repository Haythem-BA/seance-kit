import { describe, expect, it } from "vitest";
import { createDelayStatsTable, rankStats } from "./delay-stats.ts";

// Feature: lobby-sync, Property 22 (example test)
describe("rankStats", () => {
  const seq = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

  it("returns null for no samples", () => {
    expect(rankStats([])).toBeNull();
  });

  it("n = 1: both ranks pick the only sample", () => {
    expect(rankStats([7])).toEqual({ median: 7, p95: 7 });
  });

  it("n = 2: median is the lower, p95 the upper", () => {
    expect(rankStats([9, 3])).toEqual({ median: 3, p95: 9 });
  });

  it("n = 20: p95 is rank 19", () => {
    expect(rankStats(seq(20))).toEqual({ median: 10, p95: 19 });
  });

  it("n = 21: p95 is rank 20, median rank 11", () => {
    expect(rankStats(seq(21))).toEqual({ median: 11, p95: 20 });
  });

  it("sorts a copy and does not change the input", () => {
    const input = [5, 1, 3];
    expect(rankStats(input)).toEqual({ median: 3, p95: 5 });
    expect(input).toEqual([5, 1, 3]);
  });
});

// Feature: lobby-sync, Property 23 (example test)
describe("createDelayStatsTable", () => {
  it("reports zero rate and null stats for an unknown player", () => {
    expect(createDelayStatsTable().stats(1, 0)).toEqual({ rate: 0, median: null, p95: null });
  });

  it("rate is arrivals in the window divided by 10", () => {
    const t = createDelayStatsTable();
    for (let i = 0; i < 300; i++) t.input(1, i * 30, undefined);
    expect(t.stats(1, 9000).rate).toBe(30);
  });

  it("drops entries exactly 10 s old and keeps those at 9.999 s", () => {
    const t = createDelayStatsTable();
    t.input(1, 0, [10]);
    t.input(1, 1, [20]);
    expect(t.stats(1, 9999)).toEqual({ rate: 0.2, median: 10, p95: 20 });
    expect(t.stats(1, 10_000)).toEqual({ rate: 0.1, median: 20, p95: 20 });
    expect(t.stats(1, 10_001)).toEqual({ rate: 0, median: null, p95: null });
  });

  it("samples are stamped with the arrival time of their message", () => {
    const t = createDelayStatsTable();
    t.input(1, 0, [1, 2, 3]);
    t.input(1, 5000, [100]);
    expect(t.stats(1, 12_000)).toEqual({ rate: 0.1, median: 100, p95: 100 });
  });

  it("keeps rate when messages carry no samples", () => {
    const t = createDelayStatsTable();
    t.input(1, 0, undefined);
    t.input(1, 10, []);
    expect(t.stats(1, 20)).toEqual({ rate: 0.2, median: null, p95: null });
  });

  it("keeps players separate and forget removes one", () => {
    const t = createDelayStatsTable();
    t.input(1, 0, [4]);
    t.input(2, 0, [8]);
    t.forget(1);
    expect(t.stats(1, 1)).toEqual({ rate: 0, median: null, p95: null });
    expect(t.stats(2, 1)).toEqual({ rate: 0.1, median: 8, p95: 8 });
  });
});
