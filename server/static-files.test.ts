import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer, request } from "node:http";
import type { IncomingHttpHeaders, Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serveStatic } from "./static-files.ts";

type Reply = { status: number; headers: IncomingHttpHeaders; body: string };

let tmp: string;
let root: string;
let server: Server;
let port: number;

// Sends the path as is (fetch would normalize "..").
function send(path: string, method = "GET"): Promise<Reply> {
  return new Promise((resolveReply, reject) => {
    const req = request({ host: "127.0.0.1", port, path, method }, (res) => {
      const chunks: Buffer[] = [];
      res.on("data", (c: Buffer) => chunks.push(c));
      res.on("end", () =>
        resolveReply({ status: res.statusCode ?? 0, headers: res.headers, body: Buffer.concat(chunks).toString() }),
      );
    });
    req.on("error", reject);
    req.end();
  });
}

beforeAll(async () => {
  tmp = mkdtempSync(join(tmpdir(), "static-files-"));
  root = join(tmp, "dist");
  for (const dir of ["picker", "screen", "phone", "assets", "spirit-board/phone"]) mkdirSync(join(root, dir), { recursive: true });
  writeFileSync(join(root, "picker", "index.html"), "PICKER");
  writeFileSync(join(root, "screen", "index.html"), "SCREEN");
  writeFileSync(join(root, "spirit-board", "index.html"), "BOARD-SCREEN");
  writeFileSync(join(root, "spirit-board", "phone", "index.html"), "BOARD-PHONE");
  mkdirSync(join(root, "ghost-run", "phone"), { recursive: true });
  writeFileSync(join(root, "ghost-run", "index.html"), "GHOST-SCREEN");
  writeFileSync(join(root, "ghost-run", "phone", "index.html"), "GHOST-PHONE");
  writeFileSync(join(root, "phone", "index.html"), "PHONE");
  writeFileSync(join(root, "favicon.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"></svg>");
  writeFileSync(join(root, "phone", "app.js"), "console.log(1)");
  writeFileSync(join(root, "assets", "main-abc123.js"), "ASSET");
  writeFileSync(join(root, "assets", "style.css"), "body{}");
  writeFileSync(join(root, "assets", "data.xyz"), "RAW");
  writeFileSync(join(tmp, "secret.txt"), "SECRET");
  symlinkSync(join(tmp, "secret.txt"), join(root, "assets", "link.txt"));
  server = createServer((req, res) => serveStatic(root, req, res));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise((r) => server.close(r));
  rmSync(tmp, { recursive: true, force: true });
});

describe("serveStatic", () => {
  it("serves picker/index.html at / (Requirement 5.5)", async () => {
    const r = await send("/");
    expect(r.status).toBe(200);
    expect(r.body).toBe("PICKER");
    expect(r.headers["content-type"]).toBe("text/html; charset=utf-8");
  });

  it("ignores the query string at / (Requirement 5.5)", async () => {
    expect((await send("/?room=ABCD")).body).toBe("PICKER");
  });

  it("serves screen/index.html at /screen/ and phone/index.html at /phone/ (Requirement 5.6)", async () => {
    const screen = await send("/screen/");
    expect(screen.status).toBe(200);
    expect(screen.body).toBe("SCREEN");
    const phone = await send("/phone/");
    expect(phone.status).toBe(200);
    expect(phone.body).toBe("PHONE");
  });

  it("redirects /phone to /phone/ with 301", async () => {
    const r = await send("/phone");
    expect(r.status).toBe(301);
    expect(r.headers.location).toBe("/phone/");
    expect((await send("/phone?x=1")).headers.location).toBe("/phone/?x=1");
  });

  it("serves the Spirit Board pages at /spirit-board/ and /spirit-board/phone/", async () => {
    const screen = await send("/spirit-board/");
    expect(screen.status).toBe(200);
    expect(screen.body).toBe("BOARD-SCREEN");
    const phone = await send("/spirit-board/phone/");
    expect(phone.status).toBe(200);
    expect(phone.body).toBe("BOARD-PHONE");
  });

  it.each(["GET", "HEAD"])("redirects /spirit-board and /spirit-board/phone with 301 for %s", async (method) => {
    const a = await send("/spirit-board", method);
    expect(a.status).toBe(301);
    expect(a.headers.location).toBe("/spirit-board/");
    const b = await send("/spirit-board/phone?room=ABCD", method);
    expect(b.status).toBe(301);
    expect(b.headers.location).toBe("/spirit-board/phone/?room=ABCD");
    const c = await send("/phone?room=ABCD", method);
    expect(c.status).toBe(301);
    expect(c.headers.location).toBe("/phone/?room=ABCD");
  });

  it("redirects /ghost-run to /ghost-run/ with 301 (Requirement 2.1)", async () => {
    const r = await send("/ghost-run");
    expect(r.status).toBe(301);
    expect(r.headers.location).toBe("/ghost-run/");
  });

  it("redirects /ghost-run/phone to /ghost-run/phone/ with 301 (Requirement 2.2)", async () => {
    const r = await send("/ghost-run/phone");
    expect(r.status).toBe(301);
    expect(r.headers.location).toBe("/ghost-run/phone/");
  });

  it("keeps the query string on the /ghost-run redirect (Requirement 2.3)", async () => {
    const r = await send("/ghost-run?room=ABCD");
    expect(r.status).toBe(301);
    expect(r.headers.location).toBe("/ghost-run/?room=ABCD");
  });

  it("redirects /haunted-canvas and /haunted-canvas/phone with 301", async () => {
    const a = await send("/haunted-canvas");
    expect(a.status).toBe(301);
    expect(a.headers.location).toBe("/haunted-canvas/");
    const b = await send("/haunted-canvas/phone");
    expect(b.status).toBe(301);
    expect(b.headers.location).toBe("/haunted-canvas/phone/");
  });

  it("serves /ghost-run/ and /ghost-run/phone/ without redirecting (Requirement 2.5)", async () => {
    const screen = await send("/ghost-run/");
    expect(screen.status).toBe(200);
    expect(screen.body).toBe("GHOST-SCREEN");
    expect(screen.headers.location).toBeUndefined();
    const phone = await send("/ghost-run/phone/");
    expect(phone.status).toBe(200);
    expect(phone.body).toBe("GHOST-PHONE");
    expect(phone.headers.location).toBeUndefined();
  });

  it("does not redirect other paths under /spirit-board", async () => {
    const r = await send("/spirit-board/x");
    expect(r.status).toBe(404);
    expect(r.headers.location).toBeUndefined();
  });

  it("serves phone/index.html at /phone/", async () => {
    const r = await send("/phone/");
    expect(r.status).toBe(200);
    expect(r.body).toBe("PHONE");
  });

  it("serves other files under phone/ and assets/", async () => {
    expect((await send("/phone/app.js")).body).toBe("console.log(1)");
    expect((await send("/assets/main-abc123.js")).body).toBe("ASSET");
  });

  it("answers HEAD with headers and no body", async () => {
    const r = await send("/phone/", "HEAD");
    expect(r.status).toBe(200);
    expect(r.body).toBe("");
    expect(r.headers["content-length"]).toBe("5");
  });

  it.each(["POST", "PUT", "DELETE"])("rejects %s with 405", async (method) => {
    const r = await send("/", method);
    expect(r.status).toBe(405);
    expect(r.headers.allow).toBe("GET, HEAD");
  });

  it("returns 404 for missing files and directories", async () => {
    expect((await send("/nope.js")).status).toBe(404);
    expect((await send("/assets")).status).toBe(404);
    expect((await send("/assets/")).status).toBe(404);
  });

  it("returns 404 for .. in any form", async () => {
    expect((await send("/../secret.txt")).status).toBe(404);
    expect((await send("/phone/../screen/index.html")).status).toBe(404);
    expect((await send("/%2e%2e/secret.txt")).status).toBe(404);
    expect((await send("/assets/..%2f..%2fsecret.txt")).status).toBe(404);
  });

  it("returns 404 for an encoded NUL", async () => {
    expect((await send("/phone/app.js%00.png")).status).toBe(404);
  });

  it("returns 400 for bad percent encoding", async () => {
    expect((await send("/%")).status).toBe(400);
    expect((await send("/%E0%A4%A")).status).toBe(400);
  });

  it("does not follow a symlink out of the root", async () => {
    expect((await send("/assets/link.txt")).status).toBe(404);
  });

  it("sets the content type from a fixed table", async () => {
    expect((await send("/phone/app.js")).headers["content-type"]).toBe("text/javascript; charset=utf-8");
    expect((await send("/assets/style.css")).headers["content-type"]).toBe("text/css; charset=utf-8");
    expect((await send("/assets/data.xyz")).headers["content-type"]).toBe("application/octet-stream");
  });

  it("serves .mp3 files as audio/mpeg (Requirement 2.3)", async () => {
    mkdirSync(join(root, "sounds"), { recursive: true });
    writeFileSync(join(root, "sounds", "boo.mp3"), "MP3");
    const reply = await send("/sounds/boo.mp3");
    expect(reply.status).toBe(200);
    expect(reply.headers["content-type"]).toBe("audio/mpeg");
    expect(reply.body).toBe("MP3");
  });

  it("serves /favicon.svg as image/svg+xml (Requirement 5.4)", async () => {
    const r = await send("/favicon.svg");
    expect(r.status).toBe(200);
    expect(r.headers["content-type"]).toBe("image/svg+xml");
  });

  it("sets nosniff on every response", async () => {
    for (const p of ["/", "/phone", "/nope", "/%"]) {
      expect((await send(p)).headers["x-content-type-options"]).toBe("nosniff");
    }
    expect((await send("/", "POST")).headers["x-content-type-options"]).toBe("nosniff");
  });

  it("caches /assets/* as immutable and revalidates HTML", async () => {
    expect((await send("/assets/main-abc123.js")).headers["cache-control"]).toBe(
      "public, max-age=31536000, immutable",
    );
    expect((await send("/")).headers["cache-control"]).toBe("no-cache");
    expect((await send("/phone/")).headers["cache-control"]).toBe("no-cache");
  });
});
