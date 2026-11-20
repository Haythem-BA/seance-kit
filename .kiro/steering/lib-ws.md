---
inclusion: fileMatch
fileMatchPattern:
  - "server/**/*.ts"
  - "kit/sync/**/*.ts"
---

# ws

Version: `ws` 8.23.0, pinned in the root `package.json`. Server-only: `server/` uses it. `kit/` and `games/` never import it. The dependency rule in the test says `kit/` imports no packages.
The test "follows the dependency table and ends every relative import in .ts" in `tests/imports.test.ts` enforces this. `server/` may import only `ws`, `node:*`, `kit/lobby` and `kit/sync`.

Context7 check: library ID `/websockets/ws`. Checked with Context7 (`resolve-library-id`, then `query-docs`) before this file was written.

## APIs the repo uses

- `WebSocketServer` with `server`, `path` and `maxPayload`; event `connection`; method `close(cb)`. See `server/start-server.ts`.
- Server-side socket: `send(text, cb)`, `close()`, `ping(undefined, undefined, cb)`, `terminate()`; events `message`, `pong`, `error`, `close`. See `server/start-server.ts`.
- Client socket `new WebSocket(url)`: `send(text)`, `terminate()`, `once("open")`, `once("error")`, `on("message" | "error" | "close")`. See `tests/helpers/fake-screen.ts` and `tests/join.test.ts`.
- Type `RawData`. See `server/start-server.ts` and `tests/helpers/fake-screen.ts`.

## RawData

A `message` payload is either an array of buffers or one buffer. Check `Array.isArray(data)` first, then join the array with `Buffer.concat(data)`. See `tests/helpers/fake-screen.ts` and `toBytes` in `server/start-server.ts`.

## Rules

- Keep an `error` listener on every socket. An `error` event is followed by `close`, and with no listener it can crash the process.
- `ping` throws while a socket is still connecting. `terminate()` drops the connection with no close frame. Use `close()` for a clean close.
- Cap incoming messages with `maxPayload` (65 536 bytes in `server/start-server.ts`).
