// Entry point: reads the env, checks PUBLIC_URL, starts the server.
//   PORT        default 3000
//   PUBLIC_URL  base of the Join_URL, e.g. the tunnel URL (Requirements 1.5, 1.12)
//   NODE_ENV    "production" serves the built clients from dist/ (Requirement 6.9)

import { parsePublicUrl } from "./config.ts";
import { startServer } from "./start-server.ts";

const DEFAULT_PORT = 3000;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const rawPort = process.env.PORT;
const port = rawPort === undefined || rawPort === "" ? DEFAULT_PORT : Number(rawPort);
if (!Number.isInteger(port) || port < 0 || port > 65_535) {
  fail(`PORT must be an integer from 0 to 65535, got: ${rawPort}`);
}

const publicUrl = parsePublicUrl(process.env.PUBLIC_URL);
if (!publicUrl.ok) fail(publicUrl.error);

const staticDir = process.env.NODE_ENV === "production" ? "dist" : null;

try {
  const server = await startServer({ port, publicUrl: publicUrl.base, staticDir });
  console.log(
    `server: listening on port ${server.port}` +
      (staticDir === null ? " (no static files)" : ` (serving ${staticDir}/)`) +
      (publicUrl.base === null ? "" : `, PUBLIC_URL ${publicUrl.base}`),
  );
} catch (err) {
  fail(`server: could not start: ${err instanceof Error ? err.message : String(err)}`);
}
