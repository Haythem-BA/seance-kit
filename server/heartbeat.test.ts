import { describe, expect, it } from "vitest";
import { HEARTBEAT_MS, afterPong, heartbeatStep } from "./heartbeat.ts";

describe("heartbeatStep", () => {
  it("pings and counts a miss below 2", () => {
    expect(heartbeatStep(0)).toEqual({ action: "ping", missed: 1 });
    expect(heartbeatStep(1)).toEqual({ action: "ping", missed: 2 });
  });

  it("terminates at 2 or more missed pongs", () => {
    expect(heartbeatStep(2)).toEqual({ action: "terminate" });
    expect(heartbeatStep(5)).toEqual({ action: "terminate" });
  });

  it("resets to 0 after a pong, so a healthy connection is never terminated", () => {
    let missed = 0;
    for (let round = 0; round < 20; round += 1) {
      const step = heartbeatStep(missed);
      expect(step.action).toBe("ping");
      if (step.action === "ping") missed = step.missed;
      missed = afterPong();
    }
  });

  it("terminates on the third round without a pong (15 s with a 5 s round)", () => {
    expect(HEARTBEAT_MS).toBe(5000);
    let missed = 0;
    const actions: string[] = [];
    for (let round = 0; round < 3; round += 1) {
      const step = heartbeatStep(missed);
      actions.push(step.action);
      if (step.action === "ping") missed = step.missed;
    }
    expect(actions).toEqual(["ping", "ping", "terminate"]);
  });
});
