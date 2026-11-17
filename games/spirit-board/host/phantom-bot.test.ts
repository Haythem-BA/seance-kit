import { describe, expect, it } from "vitest";
import type { Json } from "../../../kit/sync/messages.ts";
import { BOT_KEEPER, BOT_MEDIUM } from "../constants.ts";
import { NEW_BOT, botDue, botReceive, createBotDriver } from "./phantom-bot.ts";
import type { BotState } from "./phantom-bot.ts";
import { rolesMsg } from "../rules/wire.ts";

const HIT = 0.5; // any r1 at or above the miss chance
const holding = (...r: Parameters<typeof rolesMsg>[0]): BotState =>
  botReceive(NEW_BOT, rolesMsg(r) as unknown as Json, 0, HIT, HIT);

describe("botReceive", () => {
  it("schedules one shake 300-1500 ms after a signal while holding Medium (12.4)", () => {
    const s = holding("medium");
    const lo = botReceive(s, { k: "signal" }, 1000, HIT, 0);
    const hi = botReceive(s, { k: "signal" }, 1000, HIT, 0.999999);
    expect(lo.due).toEqual([{ at: 1000 + BOT_MEDIUM.delay.min, act: "shake" }]);
    expect(hi.due).toHaveLength(1);
    const at = hi.due[0]?.at ?? 0;
    expect(at).toBeGreaterThanOrEqual(1300);
    expect(at).toBeLessThan(2500);
  });

  it("schedules nothing for a signal on a miss draw (12.4)", () => {
    const s = holding("medium");
    expect(botReceive(s, { k: "signal" }, 1000, BOT_MEDIUM.miss - 0.01, HIT).due).toEqual([]);
    expect(botReceive(s, { k: "signal" }, 1000, BOT_MEDIUM.miss, HIT).due).toHaveLength(1);
  });

  it("schedules one tap 30-150 ms after a beat while holding Keeper (12.5)", () => {
    const s = holding("keeper");
    const lo = botReceive(s, { k: "beat" }, 2000, HIT, 0);
    const hi = botReceive(s, { k: "beat" }, 2000, HIT, 0.999999);
    expect(lo.due).toEqual([{ at: 2000 + BOT_KEEPER.delay.min, act: "tap" }]);
    expect(hi.due).toHaveLength(1);
    const at = hi.due[0]?.at ?? 0;
    expect(at).toBeGreaterThanOrEqual(2030);
    expect(at).toBeLessThan(2150);
  });

  it("schedules nothing for a beat on a miss draw (12.5)", () => {
    const s = holding("keeper");
    expect(botReceive(s, { k: "beat" }, 2000, BOT_KEEPER.miss - 0.01, HIT).due).toEqual([]);
    expect(botReceive(s, { k: "beat" }, 2000, BOT_KEEPER.miss, HIT).due).toHaveLength(1);
  });

  it("answers a signal without Medium and a beat without Keeper with nothing (12.8)", () => {
    const s = holding("guide", "seer");
    expect(botReceive(s, { k: "signal" }, 0, HIT, HIT).due).toEqual([]);
    expect(botReceive(s, { k: "beat" }, 0, HIT, HIT).due).toEqual([]);
    expect(botReceive(holding("keeper"), { k: "signal" }, 0, HIT, HIT).due).toEqual([]);
    expect(botReceive(holding("medium"), { k: "beat" }, 0, HIT, HIT).due).toEqual([]);
    expect(botReceive(NEW_BOT, { k: "signal" }, 0, HIT, HIT).due).toEqual([]);
  });

  it("clears pending acts on a phase message", () => {
    let s = botReceive(holding("medium", "keeper"), { k: "signal" }, 0, HIT, HIT);
    s = botReceive(s, { k: "beat" }, 0, HIT, HIT);
    expect(s.due).toHaveLength(2);
    s = botReceive(s, { k: "phase", ph: "won", name: "OTTO" }, 10, HIT, HIT);
    expect(s.due).toEqual([]);
    expect(botDue(s, 10_000).acts).toEqual([]);
  });

  it("ignores payloads that are not host messages", () => {
    const s = holding("medium");
    expect(botReceive(s, { k: "signal", x: 1 }, 0, HIT, HIT)).toBe(s);
    expect(botReceive(s, "signal", 0, HIT, HIT)).toBe(s);
    expect(botReceive(s, null, 0, HIT, HIT)).toBe(s);
  });
});

describe("botDue", () => {
  it("returns and removes only the entries that are due", () => {
    const s: BotState = {
      roles: ["medium"],
      due: [
        { at: 100, act: "tap" },
        { at: 200, act: "shake" },
        { at: 300, act: "tap" },
      ],
    };
    const first = botDue(s, 200);
    expect(first.acts).toEqual(["tap", "shake"]);
    expect(first.state.due).toEqual([{ at: 300, act: "tap" }]);
    expect(botDue(first.state, 299).acts).toEqual([]);
    expect(botDue(first.state, 300).acts).toEqual(["tap"]);
  });
});

describe("createBotDriver", () => {
  function fake(): {
    ph: { privates: Json[]; shake: () => "sent"; tap: () => "sent" };
    calls: string[];
  } {
    const calls: string[] = [];
    return {
      calls,
      ph: {
        privates: [],
        shake: () => {
          calls.push("shake");
          return "sent";
        },
        tap: () => {
          calls.push("tap");
          return "sent";
        },
      },
    };
  }

  function run(times: number[], values: number[]): string[] {
    const { ph, calls } = fake();
    let i = 0;
    const driver = createBotDriver(ph, () => values[i++ % values.length] as number);
    ph.privates.push(rolesMsg(["medium", "keeper"]) as unknown as Json);
    driver.poll(0);
    ph.privates.push({ k: "signal" }, { k: "beat" });
    for (const t of times) driver.poll(t);
    return calls;
  }

  it("answers a beat and a signal at their due times (12.4, 12.5)", () => {
    const { ph, calls } = fake();
    const driver = createBotDriver(ph, () => 0.5);
    ph.privates.push(rolesMsg(["medium", "keeper"]) as unknown as Json);
    driver.poll(0);
    ph.privates.push({ k: "beat" }, { k: "signal" });
    driver.poll(1000);
    expect(calls).toEqual([]);
    driver.poll(1090); // 1000 + 30 + 0.5 * 120 = 1090
    expect(calls).toEqual(["tap"]);
    driver.poll(1900); // 1000 + 300 + 0.5 * 1200 = 1900
    expect(calls).toEqual(["tap", "shake"]);
    driver.poll(5000);
    expect(calls).toEqual(["tap", "shake"]);
  });

  it("gives the same acts for the same times and random values (12.6)", () => {
    const times = [20, 40, 60, 100, 200, 400, 800, 1600, 3200];
    const values = [0.9, 0.1, 0.3, 0.7, 0.01, 0.6, 0.99, 0.2];
    const a = run(times, values);
    expect(a.length).toBeGreaterThan(0);
    expect(run(times, values)).toEqual(a);
  });

  it("reads each private once, takes two random values per entry and sends no sync (12.9)", () => {
    const { ph } = fake();
    const sent: Json[] = [];
    const spy = {
      get privates(): readonly Json[] {
        return ph.privates;
      },
      shake: ph.shake,
      tap: ph.tap,
      sendEvent: (p: Json): void => {
        sent.push(p);
      },
    };
    let draws = 0;
    const driver = createBotDriver(spy, () => {
      draws += 1;
      return 0.5;
    });
    ph.privates.push(rolesMsg(["keeper"]) as unknown as Json);
    driver.poll(0);
    driver.poll(10);
    expect(draws).toBe(2);
    ph.privates.push({ k: "beat" }, { k: "beat" });
    driver.poll(20);
    driver.poll(30);
    expect(draws).toBe(6);
    expect(sent).toEqual([]);
  });

  it("does nothing while no private has arrived", () => {
    const { ph, calls } = fake();
    const driver = createBotDriver(ph, () => 0.5);
    driver.poll(0);
    driver.poll(5000);
    expect(calls).toEqual([]);
  });
});
