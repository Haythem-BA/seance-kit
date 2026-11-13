import { describe, expect, it } from "vitest";
import { parsePublicUrl } from "./config.ts";

describe("parsePublicUrl", () => {
  it("unset gives base null", () => {
    expect(parsePublicUrl(undefined)).toEqual({ ok: true, base: null });
  });

  it("empty string counts as unset (base null)", () => {
    expect(parsePublicUrl("")).toEqual({ ok: true, base: null });
  });

  it("removes one trailing slash", () => {
    expect(parsePublicUrl("https://x/")).toEqual({ ok: true, base: "https://x" });
  });

  it("removes all trailing slashes", () => {
    expect(parsePublicUrl("https://x///")).toEqual({ ok: true, base: "https://x" });
  });

  it("keeps a URL without trailing slash, and http, port and path", () => {
    expect(parsePublicUrl("http://x:8080/a/b")).toEqual({ ok: true, base: "http://x:8080/a/b" });
  });

  it("rejects a non-http protocol and names PUBLIC_URL", () => {
    const r = parsePublicUrl("ftp://x");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("PUBLIC_URL");
  });

  it("rejects a value that is not an absolute URL and names PUBLIC_URL", () => {
    const r = parsePublicUrl("x.com");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("PUBLIC_URL");
  });

  it("rejects host:port without a scheme", () => {
    expect(parsePublicUrl("localhost:3000").ok).toBe(false);
  });
});
