import { describe, expect, it } from "vitest";

import { flickDue } from "./phone-fx.ts";

describe("flickDue", () => {
  it("18.7: flicks are due 1300 ms apart, two in every 2.6 s", () => {
    expect(flickDue(1000, null, 2300)).toBe(2300);
    expect(flickDue(1000, 2300, 3599)).toBeNull();
    expect(flickDue(1000, 2300, 3600)).toBe(3600);
    expect(flickDue(1000, 3600, 6200)).toBe(6200);
  });

  it("4.9: several overdue flicks give one due time", () => {
    expect(flickDue(0, null, 5000)).toBe(3900);
    expect(flickDue(0, 1300, 5000)).toBe(3900);
    expect(flickDue(0, 3900, 5000)).toBeNull();
  });

  it("4.9: nothing is due before the first 1300 ms", () => {
    expect(flickDue(500, null, 500)).toBeNull();
    expect(flickDue(500, null, 1799)).toBeNull();
    expect(flickDue(500, null, 1800)).toBe(1800);
  });
});
