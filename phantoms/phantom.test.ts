import { afterEach, describe, expect, it } from "vitest";
import { Phantom } from "./phantom.ts";

const made: Phantom[] = [];
function make(): Phantom {
  const ph = new Phantom({ url: "ws://127.0.0.1:1" });
  made.push(ph);
  return ph;
}
afterEach(() => {
  for (const ph of made.splice(0)) ph.close();
});

describe("Phantom.waitFor", () => {
  it("resolves at once when pred is already true", async () => {
    await expect(make().waitFor(() => true, 100)).resolves.toBeUndefined();
  });

  it("resolves on a later change that emits no link event", async () => {
    let flag = false;
    setTimeout(() => {
      flag = true;
    }, 50);
    await expect(make().waitFor(() => flag, 1000)).resolves.toBeUndefined();
  });

  it("times out when pred never becomes true", async () => {
    await expect(make().waitFor(() => false, 80)).rejects.toThrow(/timed out/);
  });

  it("rejects with the pred's error when pred throws on the first check", async () => {
    await expect(
      make().waitFor(() => {
        throw new Error("boom");
      }, 1000),
    ).rejects.toThrow("boom");
  });

  it("rejects with the pred's error when pred throws on a later check", async () => {
    let armed = false;
    setTimeout(() => {
      armed = true;
    }, 50);
    await expect(
      make().waitFor(() => {
        if (armed) throw new Error("late boom");
        return false;
      }, 1000),
    ).rejects.toThrow("late boom");
  });

  it("rejects a pending wait when the phantom closes", async () => {
    const ph = make();
    const p = ph.waitFor(() => false, 1000);
    ph.close();
    await expect(p).rejects.toThrow(/closed/);
  });
});
