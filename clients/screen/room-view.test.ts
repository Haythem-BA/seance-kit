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

describe("joinUrl details", () => {
  // Feature: lobby-sync, Requirements 1.4, 1.5 (example test)
  it("drops trailing slashes from the base", () => {
    expect(joinUrl("https://x.example//", "http://o", "ABCD")).toBe(
      "https://x.example/phone/?room=ABCD",
    );
  });
  // Feature: lobby-sync, Requirement 1.5 (example test)
  it("treats a null base like an absent one", () => {
    expect(joinUrl(null, "http://o:1", "ABCD")).toBe("http://o:1/phone/?room=ABCD");
  });
});

describe("joinUrl phone path", () => {
  // Feature: spirit-board, Requirements 1.3, 1.5 (example test)
  it("uses a given phone path", () => {
    expect(joinUrl("https://x.example/", "http://o", "ABCD", "/spirit-board/phone/")).toBe(
      "https://x.example/spirit-board/phone/?room=ABCD",
    );
    expect(joinUrl(undefined, "http://o:1", "ABCD", "/spirit-board/phone/")).toBe(
      "http://o:1/spirit-board/phone/?room=ABCD",
    );
  });
});

describe("warnings matrix", () => {
  // Feature: lobby-sync, Requirements 1.6, 1.7, 1.8 (example test)
  it("localhost over https: localhost warning only", () => {
    expect(warnings(undefined, { protocol: "https:", hostname: "localhost" })).toEqual([
      LOCALHOST_WARNING,
    ]);
  });
  // Feature: lobby-sync, Requirements 1.6, 1.7 (example test)
  it("127.0.0.1 over http: both warnings", () => {
    expect(warnings(null, { protocol: "http:", hostname: "127.0.0.1" })).toEqual([
      LOCALHOST_WARNING,
      HTTPS_WARNING,
    ]);
  });
  // Feature: lobby-sync, Requirement 1.7 (example test)
  it("http on a LAN address: https warning only", () => {
    expect(warnings(undefined, { protocol: "http:", hostname: "192.168.1.5" })).toEqual([
      HTTPS_WARNING,
    ]);
  });
  // Feature: lobby-sync, Requirement 1.8 (example test)
  it("a base hides the localhost warning even over https", () => {
    expect(warnings("https://x.example", { protocol: "https:", hostname: "localhost" })).toEqual(
      [],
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
