import { describe, expect, it } from "vitest";
import { createDelayTracker } from "./delay.ts";

// Feature: lobby-sync, Property 24 (example test)
// **Validates: Requirements 10.12, 13.4, 13.5, 13.6, 13.7**
describe("DelayTracker pending entries and samples", () => {
  it("echo of a pending seq gives one sample (now - t) / 2", () => {
    const d = createDelayTracker();
    d.sent(1, 100);
    d.echo(1, 140);
    expect(d.take()).toEqual([20]);
  });

  it("a second echo of the same seq gives nothing", () => {
    const d = createDelayTracker();
    d.sent(1, 0);
    d.echo(1, 40);
    d.echo(1, 50);
    expect(d.take()).toEqual([20]);
  });

  it("an unknown seq is ignored", () => {
    const d = createDelayTracker();
    d.echo(9, 10);
    expect(d.take()).toEqual([]);
  });

  it("an echo after 5 s gives nothing, 4999 ms still counts", () => {
    const d = createDelayTracker();
    d.sent(1, 0);
    d.sent(2, 0);
    d.echo(2, 4999);
    d.echo(1, 5000);
    expect(d.take()).toEqual([2499.5]);
  });

  it("sent expires old entries using its own t as now", () => {
    const d = createDelayTracker();
    d.sent(1, 0);
    d.sent(2, 5000);
    d.echo(1, 5010);
    expect(d.take()).toEqual([]);
  });

  it("resetPending drops pending entries but keeps unreported samples", () => {
    const d = createDelayTracker();
    d.sent(1, 0);
    d.echo(1, 20);
    d.sent(2, 30);
    d.resetPending();
    d.echo(2, 50);
    expect(d.take()).toEqual([10]);
  });
});

// Feature: lobby-sync, Property 25 (example test)
// **Validates: Requirements 13.8**
describe("DelayTracker take()", () => {
  it("returns at most 30 oldest samples and loses none", () => {
    const d = createDelayTracker();
    const produced: number[] = [];
    for (let i = 0; i < 75; i++) {
      d.sent(i, i * 10);
      d.echo(i, i * 10 + 2 * (i + 1));
      produced.push(i + 1);
    }
    const a = d.take();
    expect(a).toEqual(produced.slice(0, 30));
    // More samples arrive between takes.
    d.sent(100, 1000);
    d.echo(100, 1006);
    produced.push(3);
    const b = d.take();
    const c = d.take();
    const e = d.take();
    expect(b.length).toBe(30);
    expect(c.length).toBe(16);
    expect(e).toEqual([]);
    expect([...a, ...b, ...c]).toEqual(produced);
  });
});
