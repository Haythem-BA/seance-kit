import { describe, expect, it } from "vitest";
import { HTTPS_WARNING, LOCALHOST_WARNING, joinUrl, warnings } from "./room-view.ts";

describe("joinUrl", () => {
  it("uses the server base when present", () => {
    expect(joinUrl("https://x.example", "http://localhost:3000", "ABCD")).toBe(
      "https://x.example/phone/?room=ABCD",
    );
  });
  it("falls back to the page origin", () => {
    expect(joinUrl(undefined, "http://192.168.1.5:3000", "ABCD")).toBe(
      "http://192.168.1.5:3000/phone/?room=ABCD",
    );
  });
});

describe("warnings", () => {
  it("warns about localhost and http without a base", () => {
    expect(warnings(undefined, { protocol: "http:", hostname: "localhost" })).toEqual([
      LOCALHOST_WARNING,
      HTTPS_WARNING,
    ]);
    expect(warnings(undefined, { protocol: "https:", hostname: "127.0.0.1" })).toEqual([
      LOCALHOST_WARNING,
    ]);
  });
  it("skips the localhost warning when a base is set, keeps the https one", () => {
    expect(warnings("https://x.example", { protocol: "http:", hostname: "localhost" })).toEqual([
      HTTPS_WARNING,
    ]);
  });
  it("shows nothing for https on a public host", () => {
    expect(warnings(undefined, { protocol: "https:", hostname: "a.trycloudflare.com" })).toEqual([]);
  });
});
