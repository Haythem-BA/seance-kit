import { createReadStream } from "node:fs";
import { realpath, stat } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extname, resolve, sep } from "node:path";
import { PICKER_DIR } from "./root-path.ts";

// Serves the built clients (Requirement 6.9). `root` is the `dist/` directory:
// `dist/picker/` is served at `/`, `dist/screen/` at `/screen/`, `dist/phone/` at `/phone/`, `dist/assets/` at `/assets/`,
// `dist/spirit-board/` at `/spirit-board/` (its phone page at `/spirit-board/phone/`).
// The file is streamed, and this is async on purpose: it is not on the relay path.

const MIME: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".mp3": "audio/mpeg",
  ".json": "application/json",
  ".map": "application/json",
};

// Exact paths that get a 301 to the same path plus "/" (query string unchanged):
// "/phone", "/spirit-board", "/spirit-board/phone", "/ghost-run", "/ghost-run/phone",
// "/haunted-canvas" and "/haunted-canvas/phone".
const REDIRECTED_PATHS: ReadonlySet<string> = new Set([
  "/phone",
  "/spirit-board",
  "/spirit-board/phone",
  "/ghost-run",
  "/ghost-run/phone",
  "/haunted-canvas",
  "/haunted-canvas/phone",
]);

const ASSET_CACHE = "public, max-age=31536000, immutable";
const REVALIDATE = "no-cache";

function fail(res: ServerResponse, status: number, message: string, extra?: Record<string, string>): void {
  if (res.headersSent) {
    res.destroy();
    return;
  }
  const body = `${message}\n`;
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "X-Content-Type-Options": "nosniff",
    ...extra,
  });
  res.end(body);
}

function isInside(dir: string, file: string): boolean {
  return file.startsWith(dir.endsWith(sep) ? dir : dir + sep);
}

async function handle(root: string, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const head = req.method === "HEAD";
  if (req.method !== "GET" && !head) {
    fail(res, 405, "Method Not Allowed", { Allow: "GET, HEAD" });
    return;
  }

  // Split the raw URL before decoding, so an encoded "?" or "#" stays part of the path.
  const url = req.url ?? "/";
  const cut = url.search(/[?#]/);
  const rawPath = cut === -1 ? url : url.slice(0, cut);
  const query = url[cut] === "?" ? url.slice(cut).split("#")[0] : "";
  if (!rawPath.startsWith("/")) {
    fail(res, 400, "Bad Request");
    return;
  }

  let pathname: string;
  try {
    pathname = decodeURIComponent(rawPath);
  } catch {
    fail(res, 400, "Bad Request");
    return;
  }
  if (pathname.includes("\0") || pathname.split("/").includes("..")) {
    fail(res, 404, "Not Found");
    return;
  }

  if (REDIRECTED_PATHS.has(pathname)) {
    res.writeHead(301, {
      Location: `${pathname}/${query}`,
      "Content-Length": 0,
      "X-Content-Type-Options": "nosniff",
    });
    res.end();
    return;
  }

  const relative = pathname === "/" ? `${PICKER_DIR}index.html` : pathname.endsWith("/") ? `${pathname}index.html` : pathname;
  const rootDir = resolve(root);
  const full = resolve(rootDir, "." + relative);
  if (!isInside(rootDir, full)) {
    fail(res, 404, "Not Found");
    return;
  }

  // Follow symlinks, then check again that the real file is still inside the real root.
  let realFile: string;
  let size: number;
  try {
    const realRoot = await realpath(rootDir);
    realFile = await realpath(full);
    if (!isInside(realRoot, realFile)) {
      fail(res, 404, "Not Found");
      return;
    }
    const info = await stat(realFile);
    if (!info.isFile()) {
      fail(res, 404, "Not Found");
      return;
    }
    size = info.size;
  } catch {
    fail(res, 404, "Not Found");
    return;
  }

  const ext = extname(realFile).toLowerCase();
  const headers = {
    "Content-Type": MIME[ext] ?? "application/octet-stream",
    "Content-Length": size,
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": pathname.startsWith("/assets/") ? ASSET_CACHE : REVALIDATE,
  };

  if (head) {
    res.writeHead(200, headers);
    res.end();
    return;
  }

  const stream = createReadStream(realFile);
  res.once("close", () => stream.destroy());
  stream.once("error", () => fail(res, 500, "Internal Server Error"));
  stream.once("open", () => {
    res.writeHead(200, headers);
    stream.pipe(res);
  });
}

export function serveStatic(root: string, req: IncomingMessage, res: ServerResponse): void {
  handle(root, req, res).catch(() => fail(res, 500, "Internal Server Error"));
}
