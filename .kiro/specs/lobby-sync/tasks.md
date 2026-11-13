# Implementation Plan: lobby-sync

## Overview

The plan builds the lobby and sync layer bottom-up in TypeScript, one small commit per task. It starts with the pure code in `kit/sync` and `kit/lobby`, then adds the phone-side and screen-side links, the server and the two Vite clients, and ends with Phantoms, the integration tests and the import-rules test.

There are no intermediate checkpoints: a hook runs `npx tsc --noEmit` and `npx vitest --run` after each task, so a task is done only when both pass. One final checkpoint also runs `npx vite build`.

All code follows the steering: relative imports end in `.ts`, type-only imports use `import type`, no enums, namespaces or parameter properties, unit tests sit next to the code, and tests run with `vitest --run`. fast-check is used only for Properties 1, 2, 3, 8, 13, 14, 19, 20 and 26, each with `{ numRuns: 100 }` and a `// Feature: lobby-sync, Property N: <title>` comment. Every other Property is a plain Vitest example test tagged `// Feature: lobby-sync, Property N (example test)`.

## Tasks

- [x] 1. Set up the project
  - [x] 1.1 Create the root `package.json`, `tsconfig.json`, `vitest.config.ts` and lockfile
    - Run `npm view <pkg> version` for `vite`, `vitest`, `fast-check`, `uqr`, `ws`, `@types/ws`, `typescript` (and `@types/node`, needed by `tsc` for `node:*` imports) and pin each real latest version exactly (no `^` or `~`)
    - `dependencies`: `ws`, `uqr`. `devDependencies`: `vite`, `vitest`, `fast-check`, `@types/ws`, `@types/node`, `typescript`
    - `"type": "module"`, `"license": "AGPL-3.0-only"`, scripts: `dev:server` = `node --watch server/main.ts`, `dev` = `vite`, `build` = `vite build`, `start` = `NODE_ENV=production node server/main.ts`, `test` = `vitest --run`, `typecheck` = `tsc --noEmit`
    - `tsconfig.json`: `strict`, `noEmit`, `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`, `module`/`moduleResolution` `nodenext`, `lib` with `ES2024` and `DOM`, exclude `spike/`, `node_modules/`, `dist/`
    - `vitest.config.ts`: environment `node`, exclude `spike/**`, `node_modules/**`, `dist/**`
    - Add `node_modules/` and `dist/` to `.gitignore` if missing; run `npm install` and commit `package-lock.json`
    - _Requirements: 16.10_

- [x] 2. Message schema, checker and encoder (`kit/sync`)
  - [x] 2.1 Write `kit/sync/messages.ts`
    - `MAX_MESSAGE_BYTES = 4096`, `FieldKind`, `MessageSpec`, the `MESSAGES` table with all 21 types and their `by` values, mapped types `FieldsOf`, `Msg`, `MsgOf`, `MsgType`, `ServerMsg`, `encode()`
    - Export the `JoinReason`, `RejoinReason`, `ScreenReason`, `RejectReason`, `PhoneNotice`, `ScreenNotice` string unions and the shared `Ms`, `ConnId`, `PlayerId`, `Json`, `Cancel` types
    - _Requirements: 14.1, 14.10_

  - [x] 2.2 Write `kit/sync/check.ts` with `checkMessage(text, maxBytes = MAX_MESSAGE_BYTES)`
    - Size check before parsing with the `text.length` / `3 * text.length` shortcut, then `JSON.parse`, `Object.hasOwn` type lookup, required / kind / unknown field checks, all inside one `try`/`catch`
    - Exact reasons: `"too big"`, `"not a message object"`, `"unknown type"`, `"missing field: <f>"`, `"bad field: <f>"`, `"unknown field: <f>"`
    - _Requirements: 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.13_

  - [x] 2.3 Write `kit/sync/test-arbitraries.ts` with fast-check generators for every message type
    - Valid messages per type (any JSON for `p`, finite numbers without `-0`, safe integers 0+), plus mutated messages (field removed, retyped, added, `type` set to `"__proto__"` / `"toString"`)
    - _Requirements: 14.11, 14.12_

  - [x] 2.4 Write the Message_Checker tests in `kit/sync/check.test.ts`
    - **Property 1: Encode then check is the identity**
    - **Validates: Requirements 14.7, 14.8, 14.10, 14.11, 14.12, 8.6**
    - **Property 2: The checker is total**
    - **Validates: Requirements 14.2, 14.3, 14.4, 14.13**
    - **Property 3: Size boundary**
    - **Validates: Requirements 14.5, 14.6, 14.9**
    - Example tests: one test per rejection reason; 4096 and 4097 bytes with multibyte text; `__proto__` type; `ping` / `pong` accepted, `ping` without `n` rejected
    - _Requirements: 8.6, 14.2, 14.3, 14.4, 14.5, 14.6, 14.7, 14.8, 14.9, 14.10, 14.11, 14.12, 14.13, 16.6_

- [x] 3. Lobby building blocks (`kit/lobby`)
  - [x] 3.1 Write `kit/lobby/room-code.ts` with `CODE_ALPHABET` and `makeRoomCode(rand4, taken)`, and its tests in `kit/lobby/room-code.test.ts`
    - uint32 mod 24⁴, 4 base-24 digits, +1 wrapping probe on collision
    - **Property 4: Room_Code shape and uniqueness** (example test, not property-based); include a wrap-around probe case
    - _Requirements: 1.2, 1.3, 15.7, 16.6_

  - [x] 3.2 Write `kit/lobby/token.ts` with `TOKEN_BYTES` and `makeToken(rand)`, and its tests in `kit/lobby/token.test.ts`
    - Hand-written base64url of bytes 0..15, no padding, 22 characters; `RangeError` below 16 bytes; no `Buffer`
    - **Property 5: Tokens carry 128 bits** (example test, not property-based)
    - _Requirements: 15.1, 15.9_

  - [x] 3.3 Write `kit/lobby/player-name.ts` with `checkName(raw)`, and its tests in `kit/lobby/player-name.test.ts`
    - Trim, `isWellFormed`, `\p{Cc}`, 64 UTF-8 bytes, 16 graphemes with one module-level `Intl.Segmenter`, `key = name.toLowerCase()`
    - **Property 6: Name validation matches a reference** (example test, not property-based)
    - Cases: family emoji = 1 grapheme, 16 emoji over 64 bytes, tab inside the name, lone surrogate, whitespace-only
    - _Requirements: 3.5, 3.6, 3.7, 3.8, 3.9, 3.10, 3.22_

  - [x] 3.4 Write `kit/lobby/join-limit.ts` with `JOIN_LIMIT`, `JOIN_WINDOW_MS` and `tryJoin(tries, now)`, and its tests in `kit/lobby/join-limit.test.ts`
    - **Property 7: Join rate limit counts only joins** (example test, not property-based)
    - Cases: 11th join at 59.9 s rejected, at 60 s allowed; rejected tries still count
    - _Requirements: 3.16, 3.17_

- [x] 4. Lobby state functions (`kit/lobby/lobby.ts`), one group at a time
  - [x] 4.1 Add the data model, constants and `emptyLobby`
    - `Link`, `Player`, `Room`, `ConnRecord`, `LobbyState`, `Effect`, `Result`; `GRACE_MS`, `MAX_ROOMS`, `MAX_PLAYERS`, `RANDOM_BYTES`; `emptyLobby({ graceMs? })`; `connKind()`; a shared helper that builds the `players` effect (only `id`, `name`, `slot`, `st`, only when the screen is connected)
    - No timers, clocks, `Math.random`, `crypto`, network or DOM
    - _Requirements: 4.2, 15.1_

  - [x] 4.2 Add `createRoom`
    - `room` and empty `players` effects; `reject server-full` at 100 Rooms (Grace_Period Rooms included) with no token issued
    - _Requirements: 1.1, 1.3, 1.9, 1.10, 4.7, 15.9_

  - [x] 4.3 Add `join`
    - Rejection order of 3.19 using `tryJoin`, case-insensitive Room_Code, `checkName`, lowest free Slot, `nextPlayerId`, token index entry; marks the connection as a phone even when rejected; rejected calls return the same `rooms` and token index objects
    - _Requirements: 3.2, 3.3, 3.4, 3.5, 3.10, 3.12, 3.13, 3.14, 3.16, 3.17, 3.19, 3.20, 4.1_

  - [x] 4.4 Write example tests for `join` in `kit/lobby/lobby.test.ts`
    - **Property 9: Join gives the lowest free Slot**, **Property 11: Rejection order**, **Property 12: Room_Codes match case-insensitively** (example tests, not property-based)
    - **Property 10: Rejected requests change nothing**, join case (example test): a rejected join leaves the state objects unchanged
    - One test per join rejection reason
    - _Requirements: 3.2, 3.3, 3.4, 3.12, 3.13, 3.14, 3.19, 3.20, 16.6_

  - [x] 4.5 Add `lock`, `unlock`, `kick` and `leave`
    - Idempotent lock/unlock; kick of connected or dropped Player cancels the token, frees Slot and name, `kicked` + `close` when connected, `notice no-such-player` with `id` otherwise; leave cancels the token and closes; both unlink the connection in the same call
    - _Requirements: 4.1, 5.1, 5.2, 5.3, 5.4, 5.7, 5.8, 5.9_

  - [x] 4.6 Write example tests for lock, kick and leave in `kit/lobby/lobby.test.ts`
    - **Property 15: Kick and leave cancel the token**, **Property 16: Lock blocks joins, not rejoins** (example tests, not property-based; the rejoin half of Property 16 is added in 4.7)
    - **Property 10: Rejected requests change nothing**, kick case (example test): kick of an unknown id returns `notice no-such-player` and changes no state
    - _Requirements: 5.1, 5.2, 5.3, 5.6, 5.7, 5.8_

  - [x] 4.7 Add `drop` and `rejoin`, with their tests in `kit/lobby/lobby.test.ts`
    - `drop`: `link = dropped since now`, `players` to the screen, forget unlinked records; `rejoin`: `bad-token` for unknown, foreign, cancelled or expired (`now - since >= graceMs`) tokens, same id/name/Slot/token, `replaced` + `close` to an open old connection, `screen-away` right after `joined` when the screen is away, accepted while locked, not rate-limited
    - **Property 10: Rejected requests change nothing**, bad-token rejoin case (example test): never-issued and foreign-Room tokens get `bad-token` and change no state
    - **Property 16: Lock blocks joins, not rejoins**, rejoin half (example test): a rejoin while the Room is locked succeeds
    - _Requirements: 4.1, 5.6, 10.1, 10.2, 10.3, 10.13, 10.15, 10.17, 11.14, 15.5, 15.6_

  - [x] 4.8 Add `screenDrop` and `screenRejoin`, with their tests in `kit/lobby/lobby.test.ts`
    - `screenDrop`: `screen-away` to connected Players, Room kept; `screenRejoin`: `room` + current `players`, `screen-back` to Players, or `replaced` + `close` to an open old screen connection with no away/back notices; unknown or expired token deletes the old Room and falls back to `createRoom`
    - Example tests: screen rejoin with a valid, an expired and a replaced connection; `screen-away` right after `joined` for a phone that rejoins while the screen is away
    - _Requirements: 4.6, 4.8, 11.2, 11.3, 11.5, 11.6, 11.10, 11.14_

  - [x] 4.9 Add `tick`, `closeRoom` and the read-only route queries, with their tests in `kit/lobby/lobby.test.ts`
    - `tick`: expire dropped Players (`players` to the screen) and Rooms whose screen dropped 120 s or more ago (`room-closed` + `close` to each connected Player, all tokens cancelled, Room_Code freed)
    - `closeRoom`: drop the request when the connection is linked to a Room with another token; otherwise delete the token's Room (`room-closed` + `close` to its Players and to another open screen connection of that Room), then run `createRoom`
    - `inputRoute` fails for unlinked phones and while the screen is away; `targetRoute` returns `no-such-player`, `player-away` or `not-linked`; `broadcastRoute`
    - **Property 17: Close_Room deletes only its Room** (example test, not property-based), including close-room from a duplicated tab
    - **Property 10: Rejected requests change nothing**, dropped close-room case (example test): a Close_Room_Request from a connection linked to a Room with another token changes no state
    - _Requirements: 6.2, 6.14, 7.6, 8.5, 9.1, 9.3, 9.4, 9.5, 10.4, 11.8, 12.1, 12.2, 12.3, 12.6, 12.7, 12.8, 12.9, 12.10, 12.11, 12.12, 13.2, 13.3_

  - [x] 4.10 Write `kit/lobby/test-arbitraries.ts` with the step-sequence generator and runner
    - Steps: `createRoom`, `screenRejoin`, `closeRoom`, `screenDrop`, `join`, `rejoin`, `leave`, `drop`, `kick`, `lock`, `unlock`, `tick`; small pools of ConnIds, Room_Codes, names and stored tokens; time moves forward 0–150 s; bytes from the generator
    - _Requirements: 15.2, 15.3, 15.4_

  - [x] 4.11 Write property test for room invariants and the determinism test in `kit/lobby/lobby.test.ts`
    - **Property 8: Room invariants hold after every step**
    - **Validates: Requirements 1.10, 4.2, 12.6, 12.7, 15.2, 15.3, 15.4**
    - **Property 18: Lobby is deterministic** (example test, not property-based): the same step sequence with the same times and bytes gives equal states and effects
    - _Requirements: 1.10, 4.2, 12.6, 12.7, 15.2, 15.3, 15.4, 15.8_

  - [x] 4.12 Write property test for drop then rejoin in `kit/lobby/lobby.test.ts`
    - **Property 13: Drop then rejoin restores the Player**
    - **Validates: Requirements 10.1, 10.2, 10.3, 15.5**

  - [x] 4.13 Write property test for Grace_Period expiry in `kit/lobby/lobby.test.ts`
    - **Property 14: Grace_Period expiry**
    - **Validates: Requirements 10.4, 12.1, 12.2, 15.6**

- [x] 5. Send_Loop and delay measurement (`kit/sync`)
  - [x] 5.1 Write `kit/sync/send-loop.ts` with `createSendLoop(deps)`, and its tests in `kit/sync/send-loop.test.ts`
    - `Scheduler` type; check every `1000 / 30` ms; skip without a new value or while `canSend()` is false (value kept); 31-per-1000 ms ring-buffer guard; `seq` + `t` + `d` (omitted when empty); `set`, `start`, `stop`, `reset`
    - **Property 19: Send_Loop rate cap**
    - **Validates: Requirements 7.1, 7.2**
    - **Property 20: Send_Loop sends the latest value with contiguous seq**
    - **Validates: Requirements 7.3, 7.4, 7.5, 7.7, 7.8**
    - Example test: the Send_Loop keeps sending in the Screen_Away_State
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.7, 7.8, 7.9_

  - [x] 5.2 Write `kit/sync/delay.ts` with `createDelayTracker()`, and its tests in `kit/sync/delay.test.ts`
    - Pending `Map<seq, t>` with 5 s expiry, one sample `(now - t) / 2` per pending echo, FIFO of unreported samples, `take()` returns at most 30 oldest, `resetPending()` keeps unreported samples
    - **Property 24: Pending entries and Delay_Samples**, **Property 25: At most 30 samples per message, none lost** (example tests, not property-based)
    - _Requirements: 10.12, 13.4, 13.5, 13.6, 13.7, 13.8_

  - [x] 5.3 Write `kit/sync/delay-stats.ts` with `rankStats` and `createDelayStatsTable()`, and its tests in `kit/sync/delay-stats.test.ts`
    - 10 s window on the screen clock, `rate = arrivals / 10`, integer p95 rank `Math.floor((95 * n + 99) / 100)`, `null` for no samples, `forget(id)`
    - **Property 22: Rank statistics**, **Property 23: Stats window and rate** (example tests, not property-based); ranks for n = 1, 2, 20, 21
    - _Requirements: 13.9, 13.10, 13.12, 13.13_

- [x] 6. Phone-side link (`kit/sync/phone-link.ts`)
  - [x] 6.1 Write the core of `createPhoneLink(deps)`
    - `SocketLike`, `TokenStore`, `PhoneLinkDeps`, `LinkStatus`, `LinkEvent`, `PhoneLink` types; socket id counter with the current-socket guard in all four handlers and handler detach on replace; every received text through `checkMessage`
    - `join` / `rejoin(room)` sending on open, `reject` keeps the socket, `joined` stores the token and calls `resetPending()`; Send_Loop and DelayTracker wired in (`canSend`, `takeSamples`, `onSent`), `echo` → `DelayTracker.echo`; `private` / `broadcast` events
    - _Requirements: 3.15, 3.20, 7.7, 10.2, 10.12, 10.20, 13.4, 13.5, 16.1_

  - [x] 6.2 Add `sendEvent(p)` to the phone link
    - Writes during the call with its own `seq` counter (owned by the Player, reset on a new join), returns `"not sent"` without using a `seq` when not connected or in the Screen_Away_State
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.6, 8.7, 11.12_

  - [x] 6.3 Write example tests for events in `kit/sync/phone-link.test.ts`
    - **Property 21: Events are immediate, ordered and separate** (example test, not property-based), using a fake socket, scheduler and clock
    - _Requirements: 8.1, 8.2, 8.3, 8.4, 8.7, 11.12_

  - [x] 6.4 Add notices and endings to the phone link
    - `kicked` and `room-closed` delete the token and end; `replaced` ends and keeps the token; `leave()` sends `leave`, deletes the token and ends; `screen-away` / `screen-back` switch status
    - _Requirements: 5.5, 5.10, 10.14, 10.17, 11.9, 11.13, 12.4, 12.5_

  - [x] 6.5 Add reconnect to the phone link
    - Unexpected close while linked → `reconnecting`, `closedAt`; delays 250, 500, 1000, 2000, then 2000 ms; each try sends `rejoin`; `onWake` cancels the wait without resetting `closedAt`; give-up at 120 s (`"gave-up"`); `bad-token` deletes the token and ends; no input or events while reconnecting
    - _Requirements: 10.6, 10.7, 10.8, 10.9, 10.10, 10.11, 10.16_

  - [x] 6.6 Add the wake ping to the phone link
    - `onWake` while connected sends `ping { n }` once, 1 s `PING_TIMEOUT_MS` timer, matching `pong` cancels it, timeout closes the current socket and follows the reconnect path
    - _Requirements: 10.18, 10.19, 10.20_

  - [x] 6.7 Write example tests for reconnect, endings and wake in `kit/sync/phone-link.test.ts`
    - Backoff sequence; wake skips the wait; give-up at 120 s; kicked / replaced / room-closed / bad-token endings; token store set and delete; old-socket messages, errors and closes ignored; pong within 1 s → no change; no pong → reconnect; late pong on an old socket ignored
    - _Requirements: 5.5, 10.6, 10.7, 10.9, 10.10, 10.11, 10.14, 10.18, 10.19, 10.20, 12.5_

  - [x] 6.8 Add the per-try time limit to the phone link, and let a wake cancel a stuck try
    - `TRY_TIMEOUT_MS = 5000`; arm one try timer per reconnect try, `join()` and page-load `rejoin()`; `joined` (and `reject` for join/rejoin) cancels it; on fire for a reconnect try: discard the socket, `failTry`, normal backoff
    - `onWake` while reconnecting with a try in flight: discard the try, count it as failed, start a new try at once; `closedAt` not reset
    - _Requirements: 10.8, 10.9, 10.21_

  - [x] 6.9 Add the wake ping in the Screen_Away_State, `dispose()` and the join/rejoin failure reasons to the phone link
    - `onWake` in `connected` or `screen-away` sends the wake ping
    - `dispose()`: calls the `onWake` Cancel, cancels all timers, stops the Send_Loop, discards the socket without `leave`, keeps the token, emits nothing; later calls are no-ops
    - `join()` / page-load `rejoin()` socket close, error or try timer before a reply → `ended` with `"join-failed"` / `"rejoin-failed"` (token kept) instead of silent idle; add both to `EndReason`
    - _Requirements: 3.23, 10.18, 10.19, 10.22, 10.24, 10.25, 10.26, 10.27, 10.28_

  - [x] 6.10 Write the remaining phone-link tests in `kit/sync/phone-link.test.ts`
    - Fill the 2 `it.todo` tests: `sendEvent` returns `"not sent"` (writes nothing, queues nothing, uses no `seq`) in screen-away and while reconnecting
    - screen-away / screen-back notices switch status; no Input_Message sent while reconnecting; exactly one Input_Message with the latest value at the first check after rejoin
    - Try hangs (socket never opens), then wake starts a new try; try opens but no `joined` within 5 s → failed and next backoff; wake in screen-away sends a ping and no pong → reconnect
    - `join-failed` and `rejoin-failed` endings; dispose is silent and final
    - **Property 30: Every attempt ends within the Try_Time_Limit**, **Property 31: Dispose is silent and final** (example tests, not property-based)
    - _Requirements: 3.23, 7.7, 7.8, 8.7, 10.9, 10.16, 10.18, 10.19, 10.21, 10.22, 10.24, 10.25, 10.26, 10.27, 10.28, 11.9, 11.12, 11.13_

  - [x] 6.11 Add the liveness check to the phone link
    - `SILENCE_MS = 3000`; `lastRx` set on `joined` and on every text received on the current socket; one lazy silence timer while `connected` or `screen-away` (re-arm for the remaining time, no timer per message); after 3 s of silence send `ping { n }` through the shared `PendingPing` with the 1 s `PING_TIMEOUT_MS`; only a `pong` with the pending `n` clears it; timeout → same reconnect path as the wake ping; timer cancelled on `reconnecting`, `ended` and `dispose()`
    - _Requirements: 10.19, 10.25, 10.29, 10.30, 10.31_

  - [x] 6.12 Add the wake burst filter and the `openSocket` throw handling to the phone link
    - `WAKE_DEBOUNCE_MS = 500`, `lastWakeAt`: a wake less than 500 ms after the last acted-on wake returns at once; a wake while a ping is pending sends nothing and keeps its deadline
    - One `openCurrent()` helper with `try`/`catch` for all `openSocket` calls: throw on a reconnect try → `failTry` and normal backoff; on `join()` → ended `"join-failed"`; on page-load `rejoin()` → ended `"rejoin-failed"`, token kept; no `TryTimer` left armed
    - `reject` other than `"bad-token"` on a reconnect try → discard the socket, cancel the `TryTimer`, `failTry`, backoff, token kept; 120 s give-up while a try is in flight discards that try and emits `"gave-up"` with no later try
    - _Requirements: 10.32, 10.33, 10.34, 10.35, 10.36_

  - [x] 6.13 Write the liveness, wake burst and open failure tests in `kit/sync/phone-link.test.ts`
    - Silent dead socket while `connected` (and in `screen-away`): ping at 3 s, no pong → close and `reconnecting` at 4 s, then rejoin
    - Healthy link with no input: pongs answered, stays `connected` over many silence periods; a non-pong message during a pending ping does not clear it
    - Wake burst: `visibilitychange` + `online` within 500 ms → one ping when connected, one try when reconnecting; a wake 500 ms later acts again
    - `openSocket` throws on a reconnect try → next try after the backoff wait; throws on `join()` / page-load `rejoin()` → `join-failed` / `rejoin-failed`
    - Reject other than `"bad-token"` on a reconnect try → next try, token kept
    - Socket close in `screen-away` → `reconnecting` and rejoin
    - 120 s give-up while a try is in flight → that socket closed, `"gave-up"`, no later try
    - **Property 32: A silent dead socket is replaced**, **Property 33: Wake bursts count once**, **Property 34: Every failed open or reject on a reconnect try leads to the next try** (example tests, not property-based)
    - _Requirements: 6.16, 10.6, 10.19, 10.29, 10.30, 10.31, 10.32, 10.33, 10.34, 10.35, 10.36_

- [x] 7. Screen-side link (`kit/sync/screen-link.ts`)
  - [x] 7.1 Write the core of `createScreenLink(deps)`
    - `ScreenStore`, `ScreenStatus`, `PlayerEntry`, `ScreenLink` and `ScreenApi` types; socket id guard as in the phone link; `start("auto" | "new")` and `newRoom()` sending `screen-rejoin`, `close-room` or `screen-create`; `room` → `store.set` and `ready`; `players` → replace list and `forget` removed ids; `input` → `echo` first, then stats, then `onInput`; `event` → `onEvent`; `sendPrivate`, `broadcast`, `lock`, `unlock`, `kick`; sends dropped while not `ready`
    - _Requirements: 1.1, 4.3, 11.1, 11.4, 11.7, 11.16, 11.17, 11.18, 11.21, 13.1_

  - [x] 7.2 Add notices and reconnect to the screen link
    - `reject server-full`, `replaced` (no more rejoins), `room-closed` (`store.clear()`), `no-such-player` / `player-away` to `onNotice`; other closes → `reconnecting` with the 250/500/1000/2000/2000 ms backoff and no give-up, until the server answers a `screen-rejoin` or a Room creation request
    - Liveness while `ready`: `lastRx` set on `room` and on every text received on the current socket; one lazy `SILENCE_MS` timer; after 3 s of silence one `PendingPing` with `PING_TIMEOUT_MS` (both imported from `phone-link.ts`); only a `pong` with the same `n` clears it; timeout → `reconnecting` with the backoff; timer and pending ping cancelled on `replaced`, `room-closed`, `server-full` and `reconnecting`
    - One `openCurrent()` helper with `try`/`catch`: an `openSocket` throw is handled like a close; the next try sends `screen-rejoin` if a token is stored, else `screen-create`
    - _Requirements: 1.11, 5.8, 9.4, 9.5, 11.11, 11.19, 11.20, 11.21, 11.22, 11.23, 11.24_

  - [x] 7.3 Write example tests for the screen link in `kit/sync/screen-link.test.ts`
    - Echo sent before `onInput`; start modes with and without a stored token; old-socket `replaced` / `room-closed` / messages / closes change nothing; backoff without give-up
    - Silent dead socket while `ready` → ping at 3 s, close and reconnect at 4 s; healthy `ready` link with no input stays `ready`; `openSocket` throw → next try after the backoff wait
    - **Property 35: The screen link replaces a silent dead socket** (example test, not property-based)
    - _Requirements: 11.4, 11.11, 11.17, 11.18, 11.19, 11.20, 11.21, 11.22, 11.23, 11.24, 13.1_

  - [x] 7.4 Add the per-try time limit, the give-up and reject handling to the screen link
    - Import `TRY_TIMEOUT_MS`, `RECONNECT_DELAYS_MS` and `GIVE_UP_MS` from `phone-link.ts`; one `TryTimer` bound to the socket id, armed by `start()`, each reconnect try, `newRoom()` on an already open socket and the give-up request; a `room` reply or any `reject` cancels it; on fire with a current socket id: discard the socket (`current = null` before `close()`) and `failTry()`
    - `mode` (`"new"` from `start("new")` / `newRoom()` until a `room` reply, else `"auto"`) kept across every failed try; one request helper: `"new"` → `close-room { tok }` or `screen-create`, `"auto"` → `screen-rejoin { tok }` or `screen-create`
    - One `failTry()` path for close or error before a reply, `openSocket` throw, `TryTimer` fire and a `reject` other than `"server-full"` while connecting or reconnecting: cancel the `TryTimer`, status `reconnecting`, next try after `RECONNECT_DELAYS_MS[min(tries, 3)]`, `tries += 1`; `tries` reset by a `room` reply and by `start()` / `newRoom()`
    - One `GIVE_UP_MS` clock: restarted by `start()` / `newRoom()` and by the loss of a linked socket, cancelled by a `room` reply, never moved by failed tries or wakes; at 120 s discard any try in flight and the backoff wait, then with a token stored send one give-up `close-room { tok }` on a new socket (`req = "give-up"`, own `TryTimer`), failing → status `room-lost` with `lostReason = "gave-up"`, `"server-full"` → `server-full`; with no token stored → `room-lost` with `lostReason = "unreachable"` and no socket opened
    - `start("auto")` works from `room-lost` (the retry button); `notice room-closed` → `store.clear()`, stop, status `room-closed`, no reconnect try
    - _Requirements: 11.19, 11.20, 11.24, 11.25, 11.26, 11.27, 11.28, 11.29, 11.30, 11.31, 11.32, 11.35, 11.51, 11.52_

  - [x] 7.5 Add wake, the wake burst filter and `dispose()` to the screen link
    - `onWake(fn): Cancel` dep (browser: `visibilitychange` to visible and `online`); import `WAKE_DEBOUNCE_MS`; `lastWakeAt`: a wake less than 500 ms after the last acted-on wake returns at once and does not move the window
    - While `reconnecting` and the give-up request is not in flight: discard any try in flight and count it as failed (`tries += 1`, `TryTimer` cancelled), cancel the backoff wait, start the next try in the same call; the give-up clock keeps running
    - While `ready`: send `ping { n }` through the one shared `PendingPing` with `PING_TIMEOUT_MS` if none is pending, else send nothing and keep its deadline; timeout → close, give-up clock started, `failTry()`; any other status → nothing more
    - `dispose()`: `disposed = true`, call the `onWake` Cancel, cancel every timer (backoff wait, give-up clock, ping timeout, `TryTimer`, silence timer), detach and close the current socket without `close-room`, keep the store, call no listener; later `start`, `newRoom` and `dispose` do nothing, sends return `"not sent"`, late timer and socket callbacks check `disposed` first
    - _Requirements: 11.23, 11.38, 11.39, 11.40, 11.41, 11.42, 11.43, 11.44, 11.45, 11.46_

  - [x] 7.6 Add the player list rules and the `"sent"` / `"not sent"` returns to the screen link
    - Every change out of `ready` other than `dispose()` (close, ping timeout, `replaced`, `room-closed`, `newRoom()` on the open socket) maps every entry to `st: "unknown"` and notifies `onPlayers` once (skipped when the list is empty); Delay_Stats kept
    - `room` reply: read `old = store.get()` first; `isNew = old === null || old.tok !== msg.tok`; if `isNew`, `stats.forget(id)` for every entry, `players = []`, notify once with `[]`; `room = { code, base, lost }` with `lost = isNew && (req === "rejoin" || req === "give-up") && mode === "auto"`
    - `sendPrivate`, `broadcast`, `lock`, `unlock`, `kick` return `SendResult`: write during the call and return `"sent"` only when `!disposed && status === "ready" && current?.opened`, else write nothing, queue nothing and return `"not sent"`
    - _Requirements: 4.3, 11.7, 11.36, 11.37, 11.47, 11.48, 11.49, 11.50_

  - [x] 7.7 Write the tests for 7.4–7.6 in `kit/sync/screen-link.test.ts`
    - Hung try: socket never opens, opens with no reply, `start()` hangs, `newRoom()` on an open socket hangs; each closed at 5 s, next try after 250/500/1000/2000/2000 ms with the mode's request
    - Give-up: token stored and the give-up `close-room` fails (timeout, close, throw, other reject) → `room-lost` / `"gave-up"`; `"server-full"` → `server-full`; no token → `room-lost` / `"unreachable"` with no socket opened; a try in flight at 120 s is closed; failed tries and wakes do not move the 120 s; a late try or the give-up request that gets a `room` reply with a new token in mode `"auto"` sets `room.lost`, in mode `"new"` does not; `start("auto")` after `room-lost` starts again
    - Reject other than `"server-full"` (`"bad-token"`, an unknown reason) → socket closed, next try after the backoff wait
    - Wake: reconnecting with a try in flight → try closed and counted failed, new try in the same call; reconnecting while waiting → wait skipped; `ready` → one `ping`, a second wake with a ping pending sends nothing and keeps the deadline; burst filter at 499 ms ignored without moving the window, 500 ms acted on
    - Dispose in each status: no `close-room`, store kept, no listener calls, wake Cancel called, no timer left, later calls are no-ops and sends return `"not sent"`
    - Players: lists after a join, a leave and a kick replace the shown list; while away all entries `"unknown"` with one notify, replaced by the next list; a `room` reply with a new token (or no stored token) notifies once with `[]`; `stats.forget` for removed Players and for every Player on a new Room
    - Game API: `onEvent` gets `from`, `p` and `seq`; `no-such-player` and `player-away` reach `onNotice` with the id; exact messages written by `sendPrivate`, `broadcast`, `lock`, `unlock` and `kick` with `"sent"` when `ready`, nothing written and `"not sent"` while `connecting`, `reconnecting` or in an end state
    - End notices: `replaced` and `room-closed` stop the link, `room-closed` clears the store, no socket opens afterwards; the same notices on an old socket change nothing
    - **Property 35: The screen link replaces a silent dead socket** (extended: `openSocket` throw retries with the mode's request)
    - **Property 36: Every screen try ends within the Try_Time_Limit**, **Property 37: The mode picks every try's request**, **Property 38: The give-up clock ends the tries**, **Property 39: Screen wakes**, **Property 40: Screen dispose is silent and final**, **Property 41: The player list follows the link**, **Property 42: Game API sends and deliveries**, **Property 43: End notices stop the screen link** (example tests, not property-based)
    - _Requirements: 4.3, 9.4, 9.5, 11.7, 11.11, 11.19, 11.20, 11.21, 11.23, 11.24, 11.25, 11.26, 11.27, 11.28, 11.29, 11.30, 11.31, 11.32, 11.35, 11.36, 11.37, 11.38, 11.39, 11.40, 11.41, 11.42, 11.43, 11.44, 11.45, 11.46, 11.47, 11.48, 11.49, 11.50, 11.51, 11.52_

  - [x] 7.8 Fix: set `lostReason` before the `"room-lost"` status change fires in `endLost()` (`kit/sync/screen-link.ts` ~261), so `onStatus` listeners can read it
    - Add tests where a status listener reads `link.lostReason` inside the callback, for both `"gave-up"` and `"unreachable"`
    - _Requirements: 11.30, 11.31, 11.33, 11.34_

- [x] 8. Server (`server/`)
  - [x] 8.1 Write `server/config.ts` with `parsePublicUrl(raw)`, and its tests in `server/config.test.ts`
    - Cases: unset, empty, `https://x/`, `https://x///`, `ftp://x`, `x.com`
    - _Requirements: 1.5, 1.12_

  - [x] 8.2 Write `server/static-files.ts` with `serveStatic(root, req, res)`
    - GET/HEAD only (405 otherwise), `/` → `screen/index.html`, `/phone` → 301, path safety (400 on bad encoding, 404 on `\0`, `..` or outside root), fixed MIME table, `nosniff`, cache headers, streamed file
    - _Requirements: 6.9_

  - [x] 8.3 Write example tests in `server/static-files.test.ts`
    - `/`, `/phone`, `/phone/`, `..`, `%00`, bad `%`, POST, MIME and cache headers, using a temp directory
    - _Requirements: 6.9_

  - [x] 8.4 Write `server/relay.ts` with `createRelay(deps)`: message pipeline and lobby dispatch
    - Connection records, `open`, synchronous `message()` with no `await`: ignore `closing` or binary, size check, `checkMessage`, sender-role check (`by` vs `connKind`, `client` for `ping`), `ping` → `pong` on the same connection only
    - Lobby calls with `now()` and `random(RANDOM_BYTES)`, effects applied in order (`base` added to `room` messages, `close` sets `closing`), per-message `try`/`catch` logging only the type
    - _Requirements: 1.1, 1.5, 4.1, 6.1, 6.3, 6.4, 6.5, 6.6, 6.13, 6.15, 14.9_

  - [x] 8.5 Add relay routing to `server/relay.ts`
    - `input` / `event` re-encoded with server-set `from` to the screen via `inputRoute`; `private` and `echo` forwarded as the received text via `targetRoute` (notices only for `private`); `broadcast` text to every connection in `broadcastRoute`
    - _Requirements: 6.1, 6.2, 6.7, 6.8, 6.14, 7.6, 8.5, 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 11.8, 13.2, 13.3_

  - [x] 8.6 Add connection end, heartbeat and tick to the relay
    - `server/heartbeat.ts` with the missed-pong rule (terminate at `missed >= 2`, otherwise `missed += 1` and ping); relay `heartbeat()`, `pong()`, `closed()` (calls `drop` or `screenDrop`), `tick()`, `closeAll()`
    - _Requirements: 6.11, 6.12, 10.1, 11.2, 11.3, 12.3_

  - [x] 8.7 Write property test for the sender id in `server/relay.test.ts`
    - **Property 26: The sender id is always the server's**
    - **Validates: Requirements 6.2, 7.6, 8.5, 11.8**

  - [x] 8.8 Write relay example tests in `server/relay.test.ts`
    - **Property 27: Private and broadcast reach only their targets**, **Property 28: Bad and wrong-role messages are ignored**, **Property 29: Per-sender order is kept** (example tests, not property-based), with fake outlets
    - Terminate after 2 missed pongs; notice arrives before close; `ping` from `none`, phone and screen connections gets `pong` with the same `n`, changes no state and adds no join-limit entry
    - **Property 44: Screen replace and list order on the server** (example test, not property-based): a `join` followed by an `input` gives the screen outlet `players` before the `input`; a `screen-rejoin` while the old screen socket is open gives the old outlet `replaced` + close and no Player a `screen-away` or `screen-back`, also after the old socket's close event
    - _Requirements: 4.1, 11.10, 6.3, 6.4, 6.5, 6.7, 6.8, 6.12, 6.13, 6.14, 6.15, 9.1, 9.2, 9.3, 9.4, 9.5, 9.7, 9.8, 13.2, 13.3_

  - [x] 8.9 Write `server/start-server.ts` with `startServer(opts)`
    - `ServerOptions` and `RunningServer`; one `node:http` server, `WebSocketServer({ server, path: "/ws", maxPayload: 65_536 })`, static handler or 404; defaults `performance.now`, `crypto.getRandomValues`, `GRACE_MS`, 5000 ms ping, 1000 ms tick; `tickNow()`; `close()` clears timers, terminates sockets and closes http
    - _Requirements: 6.9, 6.11, 6.12, 12.3, 16.3, 16.8, 16.9_

  - [x] 8.10 Write `server/main.ts`
    - Read `PORT` (default 3000), `PUBLIC_URL` and `NODE_ENV`; on a bad `PUBLIC_URL` print the error and exit with code 1; `staticDir = "dist"` only in production
    - _Requirements: 1.5, 1.12, 6.9_

- [x] 9. Screen client (`clients/screen`)
  - [x] 9.1 Write `vite.config.ts` and the two page shells `clients/screen/index.html` and `clients/phone/index.html`
    - Root `clients`, `build.rolldownOptions.input` for both pages, `outDir: "../dist"`, `host: true`, `allowedHosts: [".trycloudflare.com"]`, `/ws` proxy to `ws://localhost:3000`, dev middleware serving the screen at `/` with the query string kept
    - _Requirements: 6.9, 6.10_

  - [x] 9.2 Write `clients/screen/room-view.ts`
    - Exported pure `joinUrl(base, origin, code)` and `warnings(base, location)`; Room_Code text; QR code from `uqr` `encode(joinUrl, { ecc: "M", border: 4 })` drawn on a canvas at an integer scale; localhost and HTTPS warnings; "server full" view with no code and no QR code
    - _Requirements: 1.4, 1.6, 1.7, 1.8, 1.11_

  - [x] 9.3 Write `clients/screen/player-list-view.ts`
    - `<ol>` sorted by Slot, names via `textContent` only, "reconnecting" marker for dropped Players, "No players yet" when empty
    - _Requirements: 4.3, 4.4, 4.5, 4.9, 4.10_

  - [x] 9.4 Write `clients/screen/delay-panel.ts`
    - Hidden unless `debug=1`; exported pure `isToggleKey(e)` for `d` / `D` without Ctrl, Alt, Meta or repeat; 500 ms refresh while shown with name, rate (one decimal), median and p95 in whole ms or "no data"; interval cleared when hidden
    - _Requirements: 13.11, 13.13, 13.14, 13.15, 13.16_

  - [x] 9.5 Write `clients/screen/main.ts` and wire the screen together
    - sessionStorage `ScreenStore` (key `seance-screen`, broken value = none); `new=1` → `start("new")` then `history.replaceState`; otherwise `start("auto")`; "New room" button → `newRoom()`; `ws`/`wss` URL from `location`; status views for `replaced` and `room-closed`; connect room-view, player-list-view and delay-panel
    - _Requirements: 1.4, 1.11, 11.1, 11.4, 11.7, 11.11, 11.15, 11.16, 11.17, 11.18_

  - [x] 9.6 Write example tests for the pure screen helpers in `clients/screen/room-view.test.ts` and `clients/screen/delay-panel.test.ts`
    - `joinUrl` with and without `base`; warning choices for localhost, 127.0.0.1, http and https; `isToggleKey` cases
    - _Requirements: 1.4, 1.5, 1.6, 1.7, 1.8, 13.16_

  - [x] 9.7 Fix two screen client issues in `clients/screen/main.ts`
    - Back/forward cache: on `pageshow` with `event.persisted` true, call `location.reload()`, because `pagehide` disposed the link and a disposed link cannot restart
    - Read `sessionStorage` inside a `try`; if it throws (storage blocked), use an in-memory store so the page still works
    - _Requirements: 11.1, 11.42_

- [x] 10. Phone client (`clients/phone`)
  - [x] 10.1 Write `clients/phone/start-tap.ts` with `startTap()` and `keepWakeLock(onStatus)`
    - Both requests started synchronously before any `await`; "granted" / "denied" / "not supported" rules; wake lock requested again on `visibilitychange` to visible
    - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.9, 2.10_

  - [x] 10.2 Write `clients/phone/join-form.ts`
    - Room code field (`autocapitalize="characters"`, filled from `?room=` uppercased, editable) and name field without `maxlength`; rejection texts from the design table, keeping the room code or the name as listed
    - _Requirements: 3.1, 3.11, 3.18, 3.21_

  - [x] 10.3 Write `clients/phone/test-pad.ts` (placeholder until `kit/inputs` exists)
    - Tilt via `deviceorientation` when motion is granted, else a drag pad mapped to `[-90..90, -90..90]`; "A" / "B" buttons calling `sendEvent({ k: "tap", b })`; latest local Delay_Sample shown
    - _Requirements: 7.1, 8.1_

  - [x] 10.4 Write `clients/phone/main.ts`: start tap, join or rejoin, and the joining and joined views
    - "Touch to start" view first; after the tap show both statuses, then rejoin from `localStorage` key `seance-tok-<ROOM>` or show the join form; `try`/`catch` token store; `onWake` from `visibilitychange` and `online`; joining and joined views
    - Read and write `localStorage` inside a `try`; if it throws (storage blocked), use an in-memory store so the page still works (rejoin after a reload is then not possible)
    - Disable the Join button from the tap until the reply (`joined`, a rejection or `ended`), so a double tap sends one `join`
    - `pagehide` → `link.dispose()`; `pageshow` with `event.persisted` true → `location.reload()`, as on the screen (9.7), because `pagehide` disposed the link and a disposed link cannot restart
    - _Requirements: 2.1, 2.4, 2.8, 3.15, 10.5, 10.9, 10.18, 10.24_

  - [x] 10.5 Add the reconnecting, screen-away and ending views to `clients/phone/main.ts`
    - Reconnecting view; screen-away overlay that blocks `pointerdown` and `click`; kicked, replaced and room-closed views; join form with the room code after `gave-up` or `bad-token`
    - `join-failed`: join form with the typed room code and name plus "could not reach the room, try again"; `rejoin-failed`: join form with the room code filled in
    - _Requirements: 3.24, 5.5, 10.10, 10.11, 10.14, 10.16, 10.23, 11.9, 11.12, 11.13, 12.4_

- [x] 11. Phantoms
  - [x] 11.1 Write `phantoms/phantom.ts` with the `Phantom` class
    - Thin wrapper around `createPhoneLink` with Node's global `WebSocket`, `setTimeout` / `setInterval`, a `Map` token store and an `onWake` triggered by `goOnline`; `goOffline` / `goOnline`; `waitFor(pred, timeoutMs = 2000)`; `close()` calls `link.dispose()`; read-only `status`, `id`, `name`, `slot`, `token`, `rejects`, `notices`, `privates`, `broadcasts`, `samples`; no Phantom marker field
    - _Requirements: 10.24, 16.1, 16.2, 16.3, 16.4, 16.5_

- [ ] 12. Integration tests (`tests/`)
  - [x] 12.1 Write `tests/helpers/test-server.ts` and `tests/helpers/fake-screen.ts`
    - `startServer({ port: 0, publicUrl: null, now: clock.now })` with a manual clock, returns `{ url, clock, tickNow, close }`; `afterEach` closes every Phantom and fake screen and awaits `server.close()`; the fake screen sends only screen message types and records what it receives
    - _Requirements: 16.7, 16.8, 16.9_

  - [x] 12.2 Write `tests/join.test.ts`
    - Join and player list; "bad name"; "name taken"; lock then join → "room locked" while rejoin still works; kick → "kicked" and close; each test with `{ timeout: 10_000 }`
    - _Requirements: 3.3, 3.6, 3.10, 3.13, 4.1, 5.1, 5.4, 10.3, 16.7, 16.8_

  - [ ] 12.3 Write `tests/rejoin.test.ts`
    - Phone drop → rejoin with same id, name and Slot; manual clock +120 s and `tickNow()` → "bad token"; screen reconnect → same Room, "screen-away" then "screen-back"; screen expiry → "room-closed"
    - _Requirements: 10.1, 10.2, 10.4, 11.3, 11.5, 12.1, 12.3, 16.7, 16.8_

  - [ ] 12.4 Write `tests/relay.test.ts`
    - Private to one of 3 Phantoms reaches only it (Property 27 end to end); broadcast to all connected; echo reaches the sender and produces a Delay_Sample; input and event arrive with server-set `from`
    - _Requirements: 6.2, 9.1, 9.3, 13.1, 13.2, 13.5, 16.7_

- [ ] 13. Import rules
  - [ ] 13.1 Write `tests/imports.test.ts`
    - Parse the import lines of every `.ts` file outside `node_modules/`, `dist/` and `spike/`; fail on any break of the design's dependency table (`kit/` never imports `games/`, nothing imports `spike/`, `phantoms/` only `kit/sync/`, and so on); `kit/lobby` uses none of `Date.now`, `performance.now`, `Math.random`, `crypto`, `setTimeout`, `setInterval`, `document`, `window`; every relative import ends in `.ts`
    - _Requirements: 6.1, 15.1_

- [ ] 14. Final checkpoint
  - Run `npx tsc --noEmit`, `npx vitest --run` and `npx vite build`. Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP. Three remain: 6.3 (phone-link event tests, Property 21), 8.3 (static file tests) and 9.6 (pure screen helper tests). Every other test task is required, including all tests that Requirements 15.1, 16.6 and 16.7 ask for by name.
- A hook runs `npx tsc --noEmit` and `npx vitest --run` after each task, so there are no intermediate checkpoints. Task 14 is the only checkpoint and also runs `npx vite build`.
- fast-check runs only for Properties 1, 2, 3 (task 2.4), 8 (4.11), 13 (4.12), 14 (4.13), 19, 20 (5.1) and 26 (8.7), with `{ numRuns: 100 }`. A failing seed should be pasted into a regression example test.
- The examples for Property 10 are spread over the tasks that add each request: join in 4.4, kick of an unknown id in 4.6, bad-token rejoin in 4.7, dropped close-room in 4.9.
- Token tests go in `kit/lobby/token.test.ts` next to `token.ts` (task 3.2), instead of `lobby.test.ts` as the design's table lists, to follow the "tests next to the code" rule.
- `@types/node` is added in task 1.1 because `tsc --noEmit` needs it for `node:*` imports in `server/`.
- Manual real-phone checklist (not a coding task): after task 14, run the 10-step checklist in the design's "Manual checklist: real phones over cloudflared" section with an iPhone, an Android phone and two more phones, and record the 4-phone delay numbers (target median < 50 ms, p95 < 100 ms) in the PR.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "3.2", "3.3", "3.4", "8.1", "8.2", "9.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "4.1", "5.1", "5.2", "5.3", "8.3", "9.2", "10.1", "10.2"] },
    { "id": 3, "tasks": ["2.4", "4.2", "6.1", "7.1"] },
    { "id": 4, "tasks": ["4.3", "6.2", "7.2", "9.3", "9.4"] },
    { "id": 5, "tasks": ["4.4", "4.5", "6.3", "6.4", "7.3", "9.6"] },
    { "id": 6, "tasks": ["4.6", "6.5", "9.5", "10.3", "7.4"] },
    { "id": 7, "tasks": ["4.7", "6.6", "7.5"] },
    { "id": 8, "tasks": ["4.8", "6.7", "7.6"] },
    { "id": 9, "tasks": ["4.9", "6.8", "7.7"] },
    { "id": 10, "tasks": ["4.10", "6.9", "8.4"] },
    { "id": 11, "tasks": ["4.11", "6.10", "8.5"] },
    { "id": 12, "tasks": ["4.12", "8.6", "10.4", "11.1", "6.11"] },
    { "id": 13, "tasks": ["4.13", "8.7", "8.9", "10.5", "6.12"] },
    { "id": 14, "tasks": ["8.8", "8.10", "12.1", "6.13"] },
    { "id": 15, "tasks": ["12.2", "12.3", "12.4"] },
    { "id": 16, "tasks": ["13.1"] }
  ]
}
```
