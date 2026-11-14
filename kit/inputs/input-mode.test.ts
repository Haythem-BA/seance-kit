import { describe, expect, it } from "vitest";
import { inputMode, SENSOR_WAIT_MS } from "./input-mode.ts";
import type { Grant } from "./input-mode.ts";

describe.each(["tilt", "shake"])("inputMode (%s use)", () => {
  it("SENSOR_WAIT_MS is 1000", () => {
    expect(SENSOR_WAIT_MS).toBe(1000);
  });

  const notGranted: Grant[] = ["denied", "not supported"];
  for (const grant of notGranted) {
    it(`${grant} gives fallback-only at any time, with or without a reading`, () => {
      for (const now of [0, 1000, 1001, 5000, 60000]) {
        expect(inputMode(grant, null, now)).toBe("fallback-only");
        expect(inputMode(grant, 0, now)).toBe("fallback-only");
        expect(inputMode(grant, 500, now)).toBe("fallback-only");
      }
    });
  }

  it("first reading at 999 ms counts as sensor", () => {
    expect(inputMode("granted", 999, 1000)).toBe("sensor");
    expect(inputMode("granted", 999, 60000)).toBe("sensor");
  });

  it("no reading at 999 ms is still sensor, at 1000 ms is fallback-listening", () => {
    expect(inputMode("granted", null, 999)).toBe("sensor");
    expect(inputMode("granted", null, 1000)).toBe("fallback-listening");
  });

  it("first reading at exactly 1000 ms checked before it is recorded is fallback-listening", () => {
    expect(inputMode("granted", null, 1000)).toBe("fallback-listening");
  });

  it("first reading at 5000 ms: fallback-listening until a later check, then sensor", () => {
    expect(inputMode("granted", null, 1000)).toBe("fallback-listening");
    expect(inputMode("granted", 5000, 5000)).toBe("fallback-listening");
    expect(inputMode("granted", 5000, 5001)).toBe("sensor");
    expect(inputMode("granted", 5000, 60000)).toBe("sensor");
  });
});
