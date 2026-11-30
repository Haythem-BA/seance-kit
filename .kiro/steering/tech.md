---
inclusion: always
---

# Tech

## Stack

- TypeScript everywhere. The only exception is `spike/`, which is plain JS
  and will be deleted.
- Server: Node.js 25 with the `ws` package. Node runs the `.ts` files
  directly with its built-in type stripping. No build step for the server.
- Browser clients (screen and phone): built with Vite.
- Tests: Vitest.
- No UI framework unless a real need shows up. Plain DOM and canvas first.

## TypeScript rules

- `tsconfig.json` sets `"erasableSyntaxOnly": true`. Node can only strip
  types, so no enums, namespaces, or parameter properties. Use union types
  and plain objects instead.
- Set `"verbatimModuleSyntax": true` and write `import type` for type-only
  imports, because Node does not remove unused imports.
- Relative imports include the `.ts` extension (`./send-loop.ts`).
- Node does not type-check. Run `tsc --noEmit` to check types.

## Dependencies and license

- License: AGPL-3.0 (see `LICENSE`).
- Pin exact dependency versions (`"ws": "8.22.2"`, not `"^8.22.2"`).
- Commit the lockfile.
- The MCP server for the Kiro Tools lives in `tools/mcp/`; its only allowed new dependency is `@modelcontextprotocol/sdk`, whose required peer is `zod`.

## Spike results (`spike/`)

Measured with an iPhone and an Android phone over a cloudflared tunnel:

- 2 phones, 30 messages/s per phone.
- One-way delay (round-trip / 2): median about 18 ms, p95 about 60 ms.

## Phone limits (measured in the spike)

- Motion sensors need HTTPS and a user tap. On iOS, call
  `DeviceOrientationEvent.requestPermission()` inside the tap handler.
- iPhone has no `navigator.vibrate`.
- The iOS haptic trick (clicking a `<label>` for a hidden
  `<input type="checkbox" switch>`) works only inside a tap on the phone.
  It does NOT work when the screen triggers it.
- Android `navigator.vibrate` works both from a tap and when the screen
  triggers it.
- Use the Screen Wake Lock API so phones don't sleep during a game.

Rules that follow from these limits:

- An alert sent by the screen to a phone (for example the Medium's flash
  signal) = sound + screen flash on the phone. Never rely on haptics for it.
- A rhythm cue sent by the screen to a phone (for example the Keeper's
  heartbeat cue) = a visual pulse only. Never haptics.
- Haptics are only feedback for the player's own tap. One exception: the
  Android jump-scare buzz (spirit-board-look Requirement 21.7). It adds to
  the screen's scare; nothing depends on it.
- A Sound_Clip (a recorded ghost voice or wind from `kit/outputs/clips.ts`,
  phone-whisper spec) is ambience, not an alert: sound only, no flash, no
  haptics.
- Every phone starts with one "Touch to start" tap that asks for motion
  permission and the wake lock, and shows what was granted or denied.

## Hosting

- Host: Fly.io, one machine that never stops (rooms live in memory; judging 4 Dec 2026 to 29 Jan 2027).
- Files: `Dockerfile` and `fly.toml`.
- Deploy: push to branch `live` (GitHub Action, secret `FLY_API_TOKEN`).
- A deploy or restart ends all rooms.
- Local play can still use the cloudflared tunnel.
