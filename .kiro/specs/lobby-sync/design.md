# Design Document: lobby-sync

## Overview

This design covers the lobby and sync layer of Séance Kit: rooms, joining, the player list, rejoin after a drop, room cleanup, the message relay, the 30 Hz input loop, discrete events, screen → phone messages, and delay stats. It also covers a minimal Phantom and the tests that use it.

The design keeps what worked in `spike/` and adds rooms, tokens, checks and rejoin:

- One Node process (`server/`) with `ws`. It holds rooms and relays messages. It runs no game logic and reads no payloads.
- All room rules live in `kit/lobby/` as pure functions. They take time and random bytes as arguments, so tests can run 120 s Grace_Periods without waiting.
- All message shapes live in one schema table in `kit/sync/messages.ts`. The same table drives the Message_Checker, the "who may send this" check on the server, and the TypeScript message types.
- Phones send the latest input value on a fixed 30 Hz schedule and send events right away. Delay is measured as round trip / 2 on the phone, from the screen's Echo, and reported to the screen inside later Input_Messages.
- Phantoms use the same phone-side sync code as the Phone_Client, over Node's built-in `WebSocket` client, so the server cannot tell them apart.

## Architecture

### Runtime view

```mermaid
flowchart LR
  subgraph Screen["Screen (browser tab)"]
    SC[Screen_Client<br/>clients/screen]
  end
  subgraph Server["Server (Node 25 + ws)"]
    WS["/ws relay<br/>server/relay.ts"]
    LB[Lobby state<br/>kit/lobby]
    ST[Static files<br/>dist/ in production]
  end
  subgraph Phones
    P1[Phone_Client<br/>clients/phone]
    P2[Phone_Client]
  end
  subgraph Phantoms["Phantoms (Node, tests and solo mode)"]
    F1[Phantom<br/>phantoms/]
  end

  SC <-- "screen-create, lock, kick,<br/>private, broadcast, echo /<br/>room, players, input, event, notice" --> WS
  P1 <-- "join, rejoin, leave, input, event /<br/>joined, reject, notice, echo,<br/>private, broadcast" --> WS
  P2 <--> WS
  F1 <--> WS
  WS -- "pure calls with now and random bytes" --> LB
  ST -. "GET / and /phone/" .-> SC
  ST -.-> P1
```

Relay paths (from `realtime.md`): phone → screen (`input`, `event`), screen → all phones (`broadcast`), screen → one phone (`private`, `echo`). The server sends lobby replies and notices itself.

### Delay measurement flow

```mermaid
sequenceDiagram
  participant P as Phone (Sync_Module)
  participant S as Server
  participant C as Screen_Client
  P->>P: record pending seq=41, t0 = performance.now()
  P->>S: input {seq:41, t, v, d:[samples]}
  S->>C: input {seq:41, t, v, d, from:3}
  C->>C: add d to Player 3's Delay_Stats (screen clock)
  C->>S: echo {to:3, seq:41}
  S->>P: echo {to:3, seq:41}
  P->>P: sample = (now - t0) / 2, delete pending 41
  Note over P: the sample rides on a later input's d field
```

### File layout

One `package.json` and one `vite.config.ts` at the repo root.

```
kit/
  sync/
    messages.ts          schema table, message types, encode()
    check.ts             Message_Checker: checkMessage(text, maxBytes)
    check.test.ts
    send-loop.ts         Send_Loop: fixed 1000/30 ms schedule, latest value only
    send-loop.test.ts
    delay.ts             phone side: pending seq map, 5 s expiry, unreported Delay_Samples (max 30 per message)
    delay.test.ts
    delay-stats.ts       screen side: 10 s window, median/p95 ranks, input rate
    delay-stats.test.ts
    phone-link.ts        phone-side connection: join/rejoin, input/event seq, reconnect backoff
    phone-link.test.ts
    screen-link.ts       screen-side connection: create/rejoin/close-room, echo on input
    screen-link.test.ts
  lobby/
    lobby.ts             pure room state: createRoom, closeRoom, join, rejoin, leave, kick, lock, drop, tick, ...
    lobby.test.ts        examples + room invariant properties
    room-code.ts         4 letters from the 24-letter alphabet, collision retry
    room-code.test.ts
    player-name.ts       trim, grapheme count (Intl.Segmenter), Cc check, case-insensitive key
    player-name.test.ts
    token.ts             tokens from >= 16 passed-in random bytes, base64url
    join-limit.ts        sliding 60 s window, 10 joins per connection, time passed in
    join-limit.test.ts
server/
  main.ts                entry: reads env, calls startServer()
  start-server.ts        startServer({ port, publicUrl, staticDir, now, random, graceMs }) for main and tests
  config.ts              PUBLIC_URL check (absolute http/https, trailing slashes removed)
  config.test.ts
  relay.ts               per-connection handling: check, sender rules, routing, lobby calls
  heartbeat.ts           ping every 5 s, Drop after 2 missed pongs
  static-files.ts        serves dist/screen at /, dist/phone at /phone/
clients/
  screen/
    index.html
    main.ts              start, sessionStorage token, "New room", new=1, debug=1, D key
    room-view.ts         Room_Code text, QR code, localhost/https warnings, "server full"
    player-list-view.ts  list by Slot, "reconnecting" marker, "no players yet", textContent only
    delay-panel.ts       Delay_Stats_Panel, refresh every 500 ms
  phone/
    index.html
    main.ts              start tap, join form, rejoin from localStorage, status screens
    start-tap.ts         motion permission + wake lock, "granted" / "denied" / "not supported"
    join-form.ts         room code and name, rejection messages
    test-pad.ts          placeholder input until kit/inputs exists
phantoms/
  phantom.ts             Phantom: phone-link.ts over Node's global WebSocket
tests/
  helpers/
    test-server.ts       starts the server on port 0 with a manual clock, stops it after each test
    fake-screen.ts       sends only screen message types
  join.test.ts           join, "bad name", "name taken", lock, kick
  rejoin.test.ts         phone rejoin, screen rejoin, Grace_Period expiry via the manual clock
  relay.test.ts          private to one Phantom only, echo delivery, input and event relay
  imports.test.ts        checks the dependency rules below
```

In dev mode, Vite serves `clients/screen/` and `clients/phone/` as two pages and proxies `/ws` to the server. Vite serves the screen at `/screen/` by default, so `vite.config.ts` adds a small dev middleware that serves the screen page at `/`. In production, `vite build` writes `dist/screen/` and `dist/phone/`, and the server serves them and `/ws` on one port.

### Dependency rules

| Folder | May import | Must not import |
|---|---|---|
| `kit/sync/` | nothing outside `kit/sync/` | `games/`, `server/`, `clients/`, `phantoms/`, `spike/`, `ws`, DOM-only APIs in `messages.ts`, `check.ts`, `send-loop.ts`, `delay.ts`, `delay-stats.ts` |
| `kit/lobby/` | `import type` from `kit/sync/` | anything with side effects: no timers, `Date.now`, `performance.now`, `Math.random`, `crypto`, network, file access, DOM (Requirement 15.1) |
| `server/` | `kit/lobby/`, `kit/sync/`, `ws`, `node:*` | `games/`, `clients/`, `phantoms/`, `spike/` |
| `clients/*` | `kit/`, the QR code library | `server/`, `phantoms/`, `games/` rules, `spike/` |
| `phantoms/` | `kit/sync/` | `server/`, `clients/`, `kit/lobby/` |
| `tests/` | everything above | `spike/` |

Notes:

- `phone-link.ts` and `screen-link.ts` take a WebSocket factory and a clock as arguments. The browser passes `new WebSocket(url)`, Phantoms pass Node 25's global `WebSocket` (same API), and unit tests pass a fake. This is how Phantoms and phones share one code path (Requirement 16.1, 16.3).
- The Send_Loop takes a scheduler (`setInterval` / `clearInterval`) and `now()` as arguments, so its tests use fake timers.
- `tests/imports.test.ts` reads the import lines of every `.ts` file and fails on a rule break. This is cheap and catches `kit/` → `games/` mistakes early.
- All relative imports end in `.ts`. Type-only imports use `import type`. No enums or namespaces: every set of names below is a string union.

## Message Protocol

All messages are JSON objects sent as WebSocket text frames on `/ws`. Every message has a kebab-case `type`. Keys are short, high-rate fields are numbers, and only the player list uses nested objects.

### Field kinds

| Kind | Meaning |
|---|---|
| `str` | string |
| `int` | safe integer (`Number.isSafeInteger`), 0 or more |
| `num` | finite number |
| `num[]` | array of finite numbers |
| `json` | any JSON value (opaque payload, never read) |
| `<kind>?` | optional field of that kind |
| `{ arr: { … } }` | array of objects, each with the listed fields |

Common fields: `seq` sequence number, `t` sender's `performance.now()` at send time, `v` latest input value, `d` reported Delay_Samples in ms, `p` opaque payload, `from` sender Player_Id (set by the server), `to` target Player_Id, `tok` token, `r` rejection reason, `n` notice name.

Player_Ids are integers, unique for the life of the server process, never reused. Player_Ids need no secrecy because the server sets `from` and only the screen can address a phone.

### Sender rules

Each connection starts with kind `none`. Its kind is set by the first lobby message it sends and never changes:

- `screen-create`, `screen-rejoin` or `close-room` makes it a `screen` connection.
- `join` or `rejoin` makes it a `phone` connection, whether accepted or rejected, so a rejected phone can retry on the same connection.

`ping` is allowed from every connection kind (`none`, `screen`, `phone`, linked or not). It does not set the kind, and it does not count toward the join limit or any other limit.

The server drops a message, changes no state and keeps the connection open when:

- a `by: "screen"` message comes from a `phone` connection (Requirement 6.5), or a `by: "phone"` message comes from a `screen` connection (Requirement 6.13);
- `lock`, `unlock`, `kick`, `private`, `broadcast` or `echo` comes from a screen connection that is not linked to a Room;
- `input`, `event` or `leave` comes from a phone connection not linked to a Player (Requirement 6.14);
- any `by: "server"` message comes from a client.

### Phone → server

| `type` | Fields | Meaning |
|---|---|---|
| `join` | `room: str`, `name: str` | Join a Room. The server matches `room` case-insensitively. |
| `rejoin` | `room: str`, `tok: str` | Rejoin with a Rejoin_Token. Not rate-limited. |
| `leave` | none | Leave for good. The server cancels the token and closes the connection. |
| `input` | `seq: int`, `t: num`, `v: num[]`, `d: num[]?`, `from: int?` | Latest input value from the Send_Loop. `d` holds at most 30 Delay_Samples. Any client `from` is overwritten. |
| `event` | `seq: int`, `t: num`, `p: json`, `from: int?` | One discrete event. Separate `seq` counter from `input`. Any client `from` is overwritten. |
| `ping` | `n: int` | App-level liveness check (browsers cannot send WebSocket protocol pings). The server answers `pong` with the same `n`. |

`v` is a number array (for example `[beta, gamma]` for tilt) so that the high-rate message stays small and numeric. `kit/inputs` decides what the numbers mean.

### Screen → server

| `type` | Fields | Meaning |
|---|---|---|
| `screen-create` | none | Create a Room (no Screen_Token stored). |
| `screen-rejoin` | `tok: str` | Rejoin a Room with the Screen_Token. Unknown or expired token → new Room (Requirement 11.6). |
| `close-room` | `tok: str` | Delete the token's Room, then create a new Room. Dropped if this connection is linked to a Room with a different token (Requirement 12.12). |
| `lock` | none | Put the Room in the Locked_State. |
| `unlock` | none | Put the Room in the Open_State. |
| `kick` | `id: int` | Remove a Player, connected or dropped. |
| `private` | `to: int`, `p: json` | Send `p` to one phone. |
| `broadcast` | `p: json` | Send `p` to every connected phone in the Room. |
| `echo` | `to: int`, `seq: int` | Echo an Input_Message's `seq` back to its phone. |
| `ping` | `n: int` | Same as the phone `ping`. Used by `screen-link` for the silence check (11.22). |

### Server → screen

| `type` | Fields | Meaning |
|---|---|---|
| `room` | `room: str`, `tok: str`, `base: str?` | Sent on Room creation and screen rejoin. `base` is present only when `PUBLIC_URL` is set. |
| `players` | `list: { arr: { id: int, name: str, slot: int, st: str } }` | Full Player list. `st` is `"connected"` or `"dropped"`. No tokens. |
| `input` | as phone → server, with `from: int` set | Relayed Input_Message. |
| `event` | as phone → server, with `from: int` set | Relayed Event_Message. |
| `notice` | `n: str`, `id: int?` | Screen notice (see below). |
| `reject` | `r: str` | Only `"server-full"` for the screen. |
| `pong` | `n: int` | Reply to this connection's `ping`, same `n`. |

### Server → phone

| `type` | Fields | Meaning |
|---|---|---|
| `joined` | `room: str`, `id: int`, `name: str`, `slot: int`, `tok: str` | Reply to an accepted `join` or `rejoin`. A rejoin returns the same `id`, `name` and `slot`. |
| `reject` | `r: str` | Join or rejoin rejected. The connection stays open. |
| `notice` | `n: str` | Phone notice (see below). |
| `echo` | `to: int`, `seq: int` | Relayed Echo. |
| `private` | `to: int`, `p: json` | Relayed Private_Message. |
| `broadcast` | `p: json` | Relayed Broadcast_Message. |
| `pong` | `n: int` | Reply to this connection's `ping`, same `n`. |

The server forwards `private`, `broadcast` and `echo` as the exact text it received, without re-encoding. This keeps payloads unchanged (Requirements 6.1, 9.7) and saves work. For `input` and `event` the server must set `from`, so it re-encodes the checked object with `from` replaced.

### Rejection reasons

```ts
type JoinReason =
  | "too-many-tries" | "no-such-room" | "room-locked"
  | "room-full" | "bad-name" | "name-taken";      // checked in this order (Req 3.19)
type RejoinReason = "bad-token";
type ScreenReason = "server-full";
type RejectReason = JoinReason | RejoinReason | ScreenReason;
```

### Notices

```ts
type PhoneNotice =
  | "kicked"        // then the server closes the connection, no Grace_Period
  | "replaced"      // another connection took this Player; then closed
  | "room-closed"   // Room deleted; then closed
  | "screen-away"   // screen dropped, or sent right after a rejoin while the screen is away
  | "screen-back";  // screen rejoined
type ScreenNotice =
  | "replaced"        // another tab took this Room; then closed
  | "room-closed"     // another tab closed this Room with close-room; then closed
  | "no-such-player"  // kick or private to an unknown Player_Id; carries id
  | "player-away";    // private to a dropped Player; carries id
type NoticeName = PhoneNotice | ScreenNotice;
```

The schema table types `r` and `n` as `str`. The Message_Checker checks that they are strings, and the clients compare them against these unions. The values are rare lobby messages, so readable strings are worth a few bytes.

### How the Message_Checker schema is expressed

The schema is a plain TypeScript object in `kit/sync/messages.ts`. It has no dependency.

```ts
export const MESSAGES = {
  "join":          { by: "phone",  fields: { room: "str", name: "str" } },
  "rejoin":        { by: "phone",  fields: { room: "str", tok: "str" } },
  "leave":         { by: "phone",  fields: {} },
  "input":         { by: "phone",  fields: { seq: "int", t: "num", v: "num[]", d: "num[]?", from: "int?" } },
  "event":         { by: "phone",  fields: { seq: "int", t: "num", p: "json", from: "int?" } },
  "screen-create": { by: "screen", fields: {} },
  "screen-rejoin": { by: "screen", fields: { tok: "str" } },
  "close-room":    { by: "screen", fields: { tok: "str" } },
  "lock":          { by: "screen", fields: {} },
  "unlock":        { by: "screen", fields: {} },
  "kick":          { by: "screen", fields: { id: "int" } },
  "private":       { by: "screen", fields: { to: "int", p: "json" } },
  "broadcast":     { by: "screen", fields: { p: "json" } },
  "echo":          { by: "screen", fields: { to: "int", seq: "int" } },
  "ping":          { by: "client", fields: { n: "int" } },
  "pong":          { by: "server", fields: { n: "int" } },
  "room":          { by: "server", fields: { room: "str", tok: "str", base: "str?" } },
  "players":       { by: "server", fields: { list: { arr: { id: "int", name: "str", slot: "int", st: "str" } } } },
  "joined":        { by: "server", fields: { room: "str", id: "int", name: "str", slot: "int", tok: "str" } },
  "reject":        { by: "server", fields: { r: "str" } },
  "notice":        { by: "server", fields: { n: "str", id: "int?" } },
} as const satisfies Record<string, MessageSpec>;
```

`input` and `event` are listed once with `by: "phone"`. The server is also allowed to send them to the screen, with `from` set. `by: "client"` means any client connection, of any kind; only `ping` uses it.

The Message_Checker (`checkMessage(text, maxBytes = 4096)`) works in this order and never throws:

1. Size: UTF-8 byte length of `text` (`TextEncoder`) above `maxBytes` → `"too big"`. Checked before parsing (Requirement 14.5, 14.6).
2. `JSON.parse` inside `try`. Failure, `null`, an array or a non-object → `"not a message object"`.
3. `type` missing, not a string, or not an own key of `MESSAGES` (checked with `Object.hasOwn`, so `"__proto__"` and `"toString"` fail) → `"unknown type"`.
4. Each listed field: missing and not optional → `"missing field: <name>"`. Wrong kind → `"bad field: <name>"`.
5. Any field not listed → `"unknown field: <name>"`. Strict fields keep the encode-then-check round trip exact.
6. Accept: `{ ok: true, msg }`. The result type is `{ ok: true; msg: Msg } | { ok: false; reason: string }`.

The `Msg` union type is derived from `MESSAGES` with mapped types (`"str"` → `string`, `"int?"` → optional `number`, and so on), so the table and the types cannot drift apart. `encode(msg)` is `JSON.stringify(msg)`.

Why not a schema library (zod, valibot): the table has 21 small types, the phone bundle should stay small, the rejection reasons must be exact strings set by Requirement 14, and the checker must never throw. A 60-line checker meets all four with no dependency.

Every message stays under the Max_Message_Size, so the server and both clients run the same `checkMessage(text)` with the default 4096-byte limit. The largest server message is `players`. A Player_Name is at most 64 UTF-8 bytes (Requirement 3.7), and JSON escaping at most doubles that (`"` and `\` become 2 bytes, a lone surrogate becomes a 6-byte `\uXXXX` in place of 3 bytes). One list entry is then at most about 190 bytes, and 8 entries plus the wrapper are about 1.6 KB.

## Components and Interfaces

Shared small types used below:

```ts
type Ms = number;          // milliseconds on the caller's clock
type ConnId = number;      // server-assigned id of one WebSocket connection
type PlayerId = number;
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Cancel = () => void;
```

### kit/sync

#### messages.ts: schema, types, encoder

```ts
export const MAX_MESSAGE_BYTES = 4096;
export const MESSAGES = { /* table in "Message Protocol" */ } as const satisfies Record<string, MessageSpec>;

type FieldKind = "str" | "int" | "num" | "num[]" | "json"
               | "str?" | "int?" | "num?" | "num[]?" | "json?"
               | { arr: Record<string, FieldKind> };
type MessageSpec = { by: "phone" | "screen" | "client" | "server"; fields: Record<string, FieldKind> };

export type MsgType = keyof typeof MESSAGES;
export type Msg = { [T in MsgType]: { type: T } & FieldsOf<(typeof MESSAGES)[T]["fields"]> }[MsgType];
export type MsgOf<T extends MsgType> = Extract<Msg, { type: T }>;
export type ServerMsg = MsgOf<"room" | "players" | "joined" | "reject" | "notice" | "input" | "event"
                            | "private" | "broadcast" | "echo" | "pong">;

export function encode(msg: Msg): string;   // JSON.stringify(msg)
```

`FieldsOf` is a mapped type: a `"…?"` kind becomes an optional property, `{ arr }` becomes an array of objects. Requirement 14.1 lists booleans and objects as field types. No message needs a boolean field, and `json` covers opaque objects, so the table has no `bool` kind until a message needs one.

#### check.ts: Message_Checker

```ts
export type CheckResult = { ok: true; msg: Msg } | { ok: false; reason: string };
export function checkMessage(text: string, maxBytes: number = MAX_MESSAGE_BYTES): CheckResult;
```

The steps are listed in "How the Message_Checker schema is expressed". One cheap shortcut before `TextEncoder`: a string's UTF-8 length is at least `text.length` and at most `3 * text.length`. So `text.length > maxBytes` rejects at once, `3 * text.length <= maxBytes` accepts the size at once, and only the range in between pays for encoding. The checker is a single function wrapped in `try`/`catch`, and any unexpected throw becomes `{ ok: false, reason: "not a message object" }` (Requirement 14.13).

#### send-loop.ts: Send_Loop

```ts
export type Scheduler = { every(ms: Ms, fn: () => void): Cancel };   // browser/Node: setInterval
export type SendLoopDeps = {
  scheduler: Scheduler;
  now: () => Ms;                                    // performance.now
  canSend: () => boolean;                            // linked to a Player (also true in Screen_Away_State)
  write: (msg: MsgOf<"input">) => void;              // phone-link writes to the socket
  takeSamples: () => number[];                       // from the DelayTracker, max 30
  onSent: (seq: number, t: Ms) => void;              // DelayTracker.sent
};
export type SendLoop = {
  set(v: readonly number[]): void;   // store latest value, mark it new
  start(): void;                     // input source active
  stop(): void;
  reset(): void;                     // new Player: seq back to 0, value cleared
};
export function createSendLoop(deps: SendLoopDeps): SendLoop;
```

Per check, every `1000 / 30` ms:

1. No new value since the last send → skip, no `seq` used (Requirement 7.4).
2. `canSend()` is false → skip and keep the value marked new, queue nothing (7.7). The first check after a reconnect then sends the latest value once (7.8).
3. Guard: if 31 sends already happened within the last 1000 ms (ring buffer of the last 31 send times), skip. Timers can bunch after a stalled tab, and this guard makes Requirement 7.2 hold whatever the timer does.
4. Otherwise `seq += 1`, `t = now()`, `d = takeSamples()` (omitted when empty), `write(...)`, `onSent(seq, t)`, mark the value as sent.

`seq` belongs to the Player, so it continues across reconnects and resets only on a new `join`. Tests pass a fake scheduler and clock.

#### Event sender (in phone-link.ts)

```ts
sendEvent(p: Json): "sent" | "not sent";
```

Writes `{ type: "event", seq, t: now(), p }` to the socket inside the call (Requirement 8.1). Returns `"not sent"` and leaves `seq` unchanged when the link is not connected or is in the Screen_Away_State (8.7, 11.12). The event `seq` counter is separate from the input `seq` and, like it, belongs to the Player (8.2, 8.4). The payload is passed to `encode` as is, never read (8.6).

#### delay.ts: delay tracking on the phone

```ts
export const PENDING_MAX_AGE_MS = 5000;
export const SAMPLES_PER_MESSAGE = 30;
export type DelayTracker = {
  sent(seq: number, t: Ms): void;      // add pending entry
  echo(seq: number, now: Ms): void;    // pending → one sample (now - t) / 2; unknown seq ignored
  take(): number[];                    // up to 30 oldest unreported samples, removed from the queue
  resetPending(): void;                // on every accepted join or rejoin (Req 10.12)
};
export function createDelayTracker(): DelayTracker;
```

Pending entries are a `Map<seq, t>` in insertion order. `sent` and `echo` first remove entries with `now - t >= 5000` (13.7), so the map holds at most about 155 entries (5 s × 31/s). Unreported samples sit in a FIFO queue. `resetPending` clears the pending map only and keeps unreported samples, because they are valid measurements. The queue cannot grow without bound: each Echo adds at most one sample, and each Input_Message removes up to 30.

#### delay-stats.ts: Delay_Stats on the screen

```ts
export const STATS_WINDOW_MS = 10_000;
export type DelayStats = { rate: number; median: number | null; p95: number | null };
export function rankStats(samples: readonly number[]): { median: number; p95: number } | null;
export type DelayStatsTable = {
  input(from: PlayerId, now: Ms, d: readonly number[] | undefined): void;
  stats(from: PlayerId, now: Ms): DelayStats;
  forget(from: PlayerId): void;        // Player removed from the list
};
export function createDelayStatsTable(): DelayStatsTable;
```

- Every Input_Message adds one arrival time, and each value in `d` adds a sample stamped with the arrival time. Both use the screen's own clock only (13.9).
- `stats` first drops entries with `now - time >= 10_000`. `rate = arrivals / 10` (13.10).
- `rankStats` sorts a copy ascending and returns `s[ceil(n/2) - 1]` and `s[ceil(95n/100) - 1]`. The p95 rank uses integer maths, `Math.floor((95 * n + 99) / 100)`, because `Math.ceil(0.95 * n)` can be off by one from floating-point error. Empty list → `null`, shown as "no data" (13.12, 13.13).

#### phone-link.ts: phone-side connection (Phone_Client and Phantoms)

```ts
export type SocketLike = {
  send(text: string): void;
  close(): void;
  onopen: (() => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
};
export const PING_TIMEOUT_MS = 1000;
export const TRY_TIMEOUT_MS = 5000;              // Try_Time_Limit: join, page-load rejoin, each reconnect try
export const SILENCE_MS = 3000;                  // Silence_Limit (10.29); also used by screen-link.ts
export const WAKE_DEBOUNCE_MS = 500;             // Wake_Events closer than this count once (10.32)
export type TokenStore = { get(room: string): string | null; set(room: string, tok: string): void; delete(room: string): void };
export type PhoneLinkDeps = {
  url: string;                                   // ".../ws"
  openSocket: (url: string) => SocketLike;       // browser and Node 25: (u) => new WebSocket(u)
  now: () => Ms;
  setTimer: (ms: Ms, fn: () => void) => Cancel;  // backoff, 120 s give-up, 1 s ping timeout, 5 s try timer, 3 s silence timer
  scheduler: Scheduler;                          // for the Send_Loop
  onWake: (fn: () => void) => Cancel;            // browser: visibilitychange→visible + online; Phantom: goOnline; the Cancel is called by dispose()
  tokens: TokenStore;                            // browser: localStorage key "seance-tok-<ROOM>"; Phantom: Map
};
export type LinkStatus = "idle" | "joining" | "connected" | "screen-away" | "reconnecting" | "ended";
export type EndReason = "kicked" | "replaced" | "room-closed" | "left" | "bad-token" | "gave-up"
                      | "join-failed" | "rejoin-failed";
export type LinkEvent =
  | { e: "status"; status: LinkStatus }
  | { e: "joined"; room: string; id: PlayerId; name: string; slot: number }
  | { e: "reject"; r: string }
  | { e: "ended"; why: EndReason }
  | { e: "private"; p: Json }
  | { e: "broadcast"; p: Json };
export type PhoneLink = {
  join(room: string, name: string): void;
  rejoin(room: string): boolean;                 // false when no token is stored for that room
  leave(): void;
  setInput(v: readonly number[]): void;          // feeds the Send_Loop
  sendEvent(p: Json): "sent" | "not sent";
  on(fn: (ev: LinkEvent) => void): Cancel;
  dispose(): void;                               // tear down silently; every later call is a no-op (10.24–10.28)
  readonly status: LinkStatus;
  readonly player: { room: string; id: PlayerId; name: string; slot: number } | null;
  readonly rejects: readonly string[];          // for Phantom tests (16.5)
  readonly notices: readonly string[];
};
export function createPhoneLink(deps: PhoneLinkDeps): PhoneLink;

// internal state, not exported
type CurrentSocket = { id: number; sock: SocketLike } | null;   // id from a counter that only goes up
type PendingPing = { n: number; sockId: number; cancel: Cancel } | null;
type TryTimer = { sockId: number; cancel: Cancel } | null;      // the 5 s Try_Time_Limit of the attempt in flight
let lastRx: Ms;                     // time the last text of any type arrived on the current socket
let silence: Cancel | null = null;  // the one lazy Silence_Limit timer (connected / screen-away only)
let lastWakeAt: Ms | null = null;   // time of the last Wake_Event the link acted on
let disposed = false;
```

`lastRx` counts any text that arrives on the current socket, before and whatever the result of `checkMessage`. An invalid or unexpected message still proves the socket is alive, which is all the silence check needs to know. Events from old sockets do not touch it (socket id guard).

Socket ids:

- Every socket the link opens gets the next value of an incrementing counter as its id. The link keeps one `CurrentSocket`.
- The `onopen`, `onmessage`, `onclose` and `onerror` handlers of each socket capture its id. Each handler first checks `id === current?.id` and returns at once when it does not match. So a `replaced` notice, any other message, or a close arriving on an old socket does not end or change the link.
- Before opening a new socket, the link closes the old one, sets its four handlers to `null`, and replaces `current`. The id guard still covers events already queued for the old socket.
- When the link closes its own current socket (ping timeout, try timeout, a wake during a try, `leave()`, `dispose()`), it sets `current = null` first, so that socket's later `close` event is ignored.

Behaviour:

- Every received text goes through `checkMessage`. Invalid messages and messages of an unexpected type are ignored.
- `join` opens a socket if none is open and sends `join` on open. A `reject` keeps the socket open for the next try (3.20).
- **Try_Time_Limit.** `join()`, page-load `rejoin()` and every reconnect try arm one `TryTimer` of `TRY_TIMEOUT_MS` (5 s), bound to the attempt's socket id, when the attempt starts. `joined` cancels it, and for `join()` and page-load `rejoin()` so does `reject`. At most one `TryTimer` exists; starting a new attempt cancels the old one. A timer callback whose socket id is no longer current does nothing.
- **Opening a socket (10.33, 10.34).** All three call sites (`join()`, page-load `rejoin()`, each reconnect try) open their socket through one helper, `openCurrent(): SocketLike | null`. It closes and detaches the old socket as described under "Socket ids", then calls `deps.openSocket(url)` inside `try`/`catch`. On success it sets `current`, attaches the four handlers and returns the socket; the caller then arms the `TryTimer`. On a throw it leaves `current = null`, arms no `TryTimer` (and cancels any one still set), and returns `null`. The caller treats `null` exactly like that socket closing before a reply: a reconnect try goes through `failTry` and the normal backoff wait; `join()` ends with `"join-failed"`; page-load `rejoin()` ends with `"rejoin-failed"` and keeps the stored token.
- **Join and page-load rejoin failure (3.23, 10.22).** If the attempt's socket closes or errors, or its `TryTimer` fires, before `joined` or `reject`, the link discards the socket (handlers detached, `current = null` before `close()`, so its close event is ignored), cancels the `TryTimer`, and ends: `ended` with `"join-failed"` after `join()` (token store untouched) or `"rejoin-failed"` after `rejoin()` (stored token kept). This replaces the old silent `joining → idle` on close. A `reject` behaves as before: status `idle`, socket kept; `bad-token` on a rejoin deletes the token and ends with `"bad-token"`.
- `joined` → store the token under the Room_Code (3.15), `resetPending()`, status `connected`. A `screen-away` notice that follows moves the status to `screen-away` (10.17). `screen-back` moves it back (11.13).
- `echo` → `DelayTracker.echo(seq, now())`.
- `kicked` and `room-closed` → delete the token, status `ended`, no reconnect (5.5, 12.4, 12.5). `replaced` → status `ended`, keep the token, no reconnect (10.14). `leave()` → send `leave`, delete the token, status `ended` (5.10).
- A close without one of those notices, while linked to a Player → status `reconnecting`, `closedAt = now()` (10.6). This holds in `screen-away` exactly as in `connected`: an unexpected close in `screen-away` takes the same reconnect path, and the rejoin reply (followed by `screen-away` again if the Screen is still away) sets the status. Delays before tries: 250, 500, 1000, 2000 ms, then 2000 ms (10.7). Each try opens a socket, arms its `TryTimer`, and sends `rejoin { room, tok }`. The try fails when the socket fails to open (including `openSocket` throwing, see "Opening a socket"), closes or errors before `joined`, or its `TryTimer` fires first, whether the socket is still opening or open with no reply (10.8, 10.21, 10.33). On a timeout the link discards the socket (handlers detached, `current = null` before `close()`) and takes the same `failTry` path: `tries += 1`, then the next try after the normal backoff wait.
- **Reject on a reconnect try (10.35).** A `reject` with any reason other than `"bad-token"` during a reconnect try (for example a future reason, or one the server sends by mistake) discards the try's socket (`current = null` before `close()`), cancels its `TryTimer`, keeps the stored token and takes `failTry`, then the normal backoff wait. The 120 s give-up still applies. `"bad-token"` keeps its own rule below.
- **Wake filter (10.32).** The `onWake` handler starts with: if `lastWakeAt !== null && now() - lastWakeAt < WAKE_DEBOUNCE_MS`, return without doing anything and without changing `lastWakeAt`. Otherwise set `lastWakeAt = now()` and continue with the wake rules below. So `visibilitychange` and `online` fired together on unlock count as one wake. A wake that passes the filter counts as acted on even when it ends up sending nothing (pending ping, below).
- `onWake` while reconnecting and no try is in flight → cancel the waiting timer and try now (10.9). `closedAt` is not reset.
- `onWake` while reconnecting and a try is in flight → discard that try's socket, cancel its `TryTimer`, count it as failed (`tries += 1`, so the backoff index moves on), and start a new try at once instead of after the backoff wait (10.9). `closedAt` is not reset, and the 120 s check runs before the new try as usual.
- `onWake` while status is `connected` or `screen-away` → wake check (10.18, 10.19). If no ping is pending, send `ping { n }` (`n` from its own counter) on the current socket at once, and start `setTimer(PING_TIMEOUT_MS)`. A `pong` with the pending `n` on the current socket cancels the timer and changes nothing else. A pong with another `n`, or from an old socket (id guard), is ignored. If the timer fires first, the link sets `current = null`, closes that socket, and takes the same path as an unexpected close: status `reconnecting`, `closedAt = now()`, then the normal backoff, rejoin and 120 s rules. This catches a socket that died while the phone slept but has not reported a close yet. If a ping is already pending (from the wake check or the silence check), the wake sends no new ping and keeps the pending ping's 1 s deadline (10.31).
- **Liveness while linked (10.29–10.31).** On `joined`, and on every text received on the current socket, the link sets `lastRx = now()`. It does not re-arm a timer per message, because Echoes arrive at 30 Hz. Instead it keeps one lazy timer:
  - Entering `connected` or `screen-away` from any other status arms `silence = setTimer(SILENCE_MS, check)`. Moving between `connected` and `screen-away` keeps the running timer.
  - `check`: if `now() - lastRx < SILENCE_MS`, re-arm for the remaining `SILENCE_MS - (now() - lastRx)`. Otherwise, if no ping is pending, send `ping { n }` on the current socket and start the pending ping's `PING_TIMEOUT_MS` timer, the same `PendingPing` the wake check uses (at most one ping is ever pending, 10.31). Then re-arm the silence timer for `SILENCE_MS`.
  - Only a `pong` with the pending `n` on the current socket clears the pending ping. Any other message updates `lastRx` but does not clear it, and does not stop its 1 s deadline (10.30).
  - Ping timeout → the same path as the wake-ping timeout: `current = null`, close that socket, status `reconnecting`, `closedAt = now()`, normal backoff, rejoin and 120 s rules.
  - The silence timer runs only in `connected` and `screen-away`. It is cancelled on every change to `reconnecting` or `ended`, and by `dispose()`. In `idle`, `joining` and `reconnecting` the Try_Time_Limit covers a hanging socket instead.
  - A healthy idle link (no input, no Echoes) therefore sends one `ping` every 3 s, gets its `pong` well within 1 s, and stays connected indefinitely.
- Before each try and on a timer at `closedAt + 120_000`: if `now() - closedAt >= 120_000`, stop and emit `ended` with `"gave-up"` (10.10). If that timer fires while a try is in flight, the link first discards that try's socket (`current = null` before `close()`) and cancels its `TryTimer`, then emits `ended` with `"gave-up"`. No later try starts (10.36). The Phone_Client then shows the join form with the room code filled in.
- `reject "bad-token"` on a rejoin → delete the token, `ended` with `"bad-token"` (10.11).
- While `reconnecting`, `canSend()` is false and `sendEvent` returns `"not sent"` (10.16).
- **`dispose()` (10.24–10.28).** Sets `disposed = true`, calls the `Cancel` returned by `deps.onWake` (kept from creation instead of ignored), cancels every timer (reconnect wait, 120 s give-up, ping timeout, `TryTimer`, silence timer), stops the Send_Loop, and discards the current socket without sending `leave`. The stored token is kept, and no listener gets a `status` or `ended` event. After that, every method returns at once: `join`, `leave` and `setInput` do nothing, `rejoin` returns `false`, `sendEvent` returns `"not sent"`. Every timer callback and socket handler also checks `disposed` first, so a late callback sends nothing, opens no socket and starts no timer. A second `dispose()` does nothing. The Phone_Client calls `dispose()` on `pagehide`; the Phantom's `close()` calls it.

#### screen-link.ts

Same `SocketLike`, `checkMessage` and `encode`, and the same socket id rule as `phone-link`: each socket gets an id from an incrementing counter, every handler (`onopen`, `onmessage`, `onclose`, `onerror`) ignores events from a socket that is not the current one, and the old socket is closed and its handlers detached before a new one opens. It sends `screen-create`, `screen-rejoin` or `close-room` on open, and answers every relayed `input` with one `echo { to: from, seq }` before handing the message to the game (13.1). The interface is in "clients/screen" below.

`screen-link.ts` imports its timing constants from `phone-link.ts` instead of defining its own: `PING_TIMEOUT_MS` (1 s), `TRY_TIMEOUT_MS` (5 s, the Try_Time_Limit), `RECONNECT_DELAYS_MS` (250, 500, 1000, 2000), `GIVE_UP_MS` (120 s), `SILENCE_MS` (3 s) and `WAKE_DEBOUNCE_MS` (500 ms). Both files are in `kit/sync/`, so the dependency rules hold, and one source for each number keeps the two links in step. The Screen_Link uses the same liveness rule, the same `openCurrent()` pattern, the same per-try timer, the same wake filter and the same `dispose()` rule as `phone-link`; the screen-specific parts are described under "ScreenLink" below. The table "Phone_Link rules and the Screen_Link" in the requirements lists which Phone_Link rule maps to which Screen_Link rule.

### kit/lobby

All functions are pure. They take the state, the acting connection, the time and random bytes, and return a new state plus an ordered list of effects. They never mutate the old state, and on any rejection the returned rooms and token indexes are the same objects as the input.

```ts
export type Effect =
  | { do: "send"; conn: ConnId; msg: ServerMsg }
  | { do: "close"; conn: ConnId };
export type Result = { state: LobbyState; effects: readonly Effect[] };

export const GRACE_MS = 120_000;
export const MAX_ROOMS = 100;
export const MAX_PLAYERS = 8;
export const RANDOM_BYTES = 20;     // 16 for a token + 4 for a Room_Code; callers pass exactly this many

export function emptyLobby(config?: { graceMs?: Ms }): LobbyState;   // graceMs defaults to GRACE_MS

// screen
export function createRoom(s: LobbyState, conn: ConnId, now: Ms, rand: Uint8Array): Result;
export function screenRejoin(s: LobbyState, conn: ConnId, tok: string, now: Ms, rand: Uint8Array): Result;
export function closeRoom(s: LobbyState, conn: ConnId, tok: string, now: Ms, rand: Uint8Array): Result;
export function lock(s: LobbyState, conn: ConnId): Result;
export function unlock(s: LobbyState, conn: ConnId): Result;
export function kick(s: LobbyState, conn: ConnId, id: PlayerId): Result;
export function screenDrop(s: LobbyState, conn: ConnId, now: Ms): Result;

// phone
export function join(s: LobbyState, conn: ConnId, room: string, name: string, now: Ms, rand: Uint8Array): Result;
export function rejoin(s: LobbyState, conn: ConnId, room: string, tok: string, now: Ms): Result;
export function leave(s: LobbyState, conn: ConnId): Result;
export function drop(s: LobbyState, conn: ConnId, now: Ms): Result;    // phone or kind "none" connection closed

// time
export function tick(s: LobbyState, now: Ms): Result;                  // server calls it every 1000 ms

// read-only queries for the relay path (no state change, no effects)
export function connKind(s: LobbyState, conn: ConnId): "none" | "screen" | "phone";
export function inputRoute(s: LobbyState, conn: ConnId):
  { ok: true; screen: ConnId; from: PlayerId } | { ok: false };       // false: unlinked or Screen away (11.8)
export function targetRoute(s: LobbyState, conn: ConnId, to: PlayerId):
  { ok: true; conn: ConnId } | { ok: false; why: "no-such-player" | "player-away" | "not-linked" };
export function broadcastRoute(s: LobbyState, conn: ConnId): readonly ConnId[];
```

What each function does, beyond the requirement it implements:

| Function | Main effects | Notes |
|---|---|---|
| `createRoom` | `room`, `players []` to `conn`; or `reject server-full` | Marks `conn` as a screen. 100 Rooms, Grace_Period ones included → reject (1.10). |
| `screenRejoin` | `room`, `players` to `conn`; then, if the Screen was away, `screen-back` to connected Players (11.5); or, if the old screen connection is still open, `replaced` + `close` to it and no `screen-away` or `screen-back` to anyone (11.10) | Token unknown, or `now - since >= GRACE_MS` → that Room is deleted (as in `tick`) and `createRoom` runs (11.6). The old connection is unlinked in the same call, so its later close reaches `screenDrop` unlinked and sends no `screen-away`. |
| `closeRoom` | `room-closed` + `close` to each connected Player, then the `createRoom` effects | Dropped if `conn` is linked to a Room with another token (12.12). If the Room's screen is open on another connection (for example a duplicated tab, which copies sessionStorage), that connection gets `notice room-closed` + `close`, like the phones. |
| `lock` / `unlock` | none | Idempotent (5.1, 5.2). |
| `kick` | `kicked` + `close` to the Player if connected; `players` to the screen; or `notice no-such-player` | Cancels the token and frees Slot and name (5.3, 5.4, 5.8). |
| `screenDrop` | `screen-away` to connected Players | Room keeps everything; `screen.since = now` (11.2, 11.3). |
| `join` | `joined` to `conn`, `players` to the screen; or `reject <reason>` | Checks in the Req 3.19 order. Marks `conn` as a phone even when rejected. |
| `rejoin` | `joined` (same id, name, Slot, token) to `conn`, `screen-away` to `conn` if the Screen is away, `players` to the screen; `replaced` + `close` to the old connection if it was open | `reject bad-token` when the token is unknown, belongs to another Room, or `now - since >= GRACE_MS` (10.2, 10.15, 15.6). Not rate-limited. |
| `leave` | `players` to the screen, `close` to `conn` | Cancels the token (5.7, 5.9). |
| `drop` | `players` to the screen | `link = dropped since now`. Unlinked connection → only forgets the connection record. |
| `tick` | expired Players: `players` to the screen; expired Rooms: `room-closed` + `close` to each connected Player | Players: `now - since >= GRACE_MS` (10.4). Rooms: screen `now - since >= GRACE_MS` (12.1). |

Server-initiated closes (`kick`, `replaced`, `leave`, `room-closed`) unlink the connection inside the same call. When the socket's `close` event later reaches `drop` or `screenDrop`, the connection is no longer linked, so no Grace_Period starts. `rejoin` and `screenRejoin` check the time themselves, so a token is refused at exactly 120 s even if `tick` has not run yet. `tick` running every 1000 ms gives the "room closed" notice within 1 s of the deadline (12.3).

Every `GRACE_MS` comparison above reads `s.graceMs`. Production always uses 120 000 ms. Only tests pass a shorter value through `startServer({ graceMs })`.

`players` effects are added only when the Screen is connected. A rejoining screen gets the current list, which reflects everything that happened while it was away (4.8). Every lobby call that changes the Player list (join, rejoin, drop, leave, kick, `tick` expiry) puts the `players` effect in its own effect list, and the relay applies that list in full before it handles the next message (see "relay.ts"). So the screen always gets the updated list before any later relayed message from that Room (4.1). Each entry holds exactly `id`, `name`, `slot` and `st`, and the server only ever sends `st` as `"connected"` or `"dropped"`; `"unknown"` exists only inside the Screen_Link (4.2, 11.47).

#### room-code.ts

```ts
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";   // 24 letters, no I, no O
export function makeRoomCode(rand4: Uint8Array, taken: (code: string) => boolean): string;
```

Reads the 4 bytes as an unsigned 32-bit integer, takes it modulo 24⁴ = 331,776 (bias below 0.01 %), and writes the result as 4 base-24 digits over the alphabet. If the code is taken, it steps the index by +1 (wrapping) until a free code is found. With at most 100 Rooms this ends within 101 steps, needs no extra random bytes, and keeps the function deterministic (1.3, 15.7, 15.8). Room_Codes are public, so the slight bias toward codes after a taken one does not matter.

#### token.ts

```ts
export const TOKEN_BYTES = 16;                       // 128 bits (15.9)
export function makeToken(rand: Uint8Array): string; // base64url of bytes 0..15, no padding, 22 chars
```

A small hand-written base64url encoder, so `kit/lobby` does not depend on Node's `Buffer`. Called with fewer than 16 bytes, it throws a `RangeError`, because that is a programming error. The server passes `crypto.getRandomValues(new Uint8Array(RANDOM_BYTES))` to every call that may create a token or a code; tests pass bytes from a seeded generator.

#### player-name.ts

```ts
export const NAME_MAX_GRAPHEMES = 16;
export const NAME_MAX_BYTES = 64;
export type NameCheck = { ok: true; name: string; key: string } | { ok: false };
export function checkName(raw: string): NameCheck;
```

Order, cheapest first, so that the grapheme count runs on at most 64 bytes:

1. `name = raw.trim()`. Empty → bad (3.5, 3.6).
2. Not `name.isWellFormed()` (lone surrogate) → bad.
3. `/\p{Cc}/u.test(name)` → bad (3.8).
4. UTF-8 length (`TextEncoder`) > 64 → bad (3.7).
5. Grapheme count with `new Intl.Segmenter(undefined, { granularity: "grapheme" })` > 16 → bad (3.6, 3.9). The segmenter is created once per module.

`key = name.toLowerCase()` is the case-insensitive comparison key (3.10). No Unicode normalisation is applied.

#### join-limit.ts

```ts
export const JOIN_LIMIT = 10;
export const JOIN_WINDOW_MS = 60_000;
export type JoinTries = readonly Ms[];     // times of the last ≤ 10 join requests, oldest first
export function tryJoin(tries: JoinTries, now: Ms): { allowed: boolean; tries: JoinTries };
```

`allowed` is false when 10 entries satisfy `now - t < 60_000` (3.16). The new list keeps entries inside the window, appends `now`, and keeps the last 10, so each connection stores at most 10 numbers. Every join request is appended, including ones rejected with "too many tries". A client that keeps retrying stays blocked, and one that waits a minute gets through. Rejoins never call `tryJoin` (3.17).

### server/

#### start-server.ts and main.ts

```ts
export type ServerOptions = {
  port: number;                              // 0 = pick a free port (tests)
  publicUrl: string | null;                  // already checked by parsePublicUrl
  staticDir?: string | null;                 // "dist" in production; null in dev and tests
  now?: () => Ms;                            // default: performance.now
  random?: (n: number) => Uint8Array;        // default: crypto.getRandomValues(new Uint8Array(n))
  graceMs?: Ms;                              // default: GRACE_MS (120 000)
  pingMs?: Ms;                               // default: 5000
  tickMs?: Ms;                               // default: 1000
};
export type RunningServer = {
  port: number;                              // the real port, also when 0 was passed
  tickNow(): void;                           // test hook: run lobby tick() at once
  close(): Promise<void>;                    // terminate sockets, clear timers, close http
};
export function startServer(opts: ServerOptions): Promise<RunningServer>;
```

- One `node:http` server. `new WebSocketServer({ server, path: "/ws", maxPayload: 65_536 })` handles upgrades on `/ws`. Every other request goes to the static handler, or gets 404 when `staticDir` is null.
- The clock is monotonic (`performance.now`), so a wall-clock change cannot shorten or lengthen a Grace_Period. `random` is the only source of random bytes. Each lobby call that may create a token or a Room_Code gets `random(RANDOM_BYTES)`.
- Tests pass a manual clock as `now` and call `tickNow()` after moving it forward 120 s. That checks Grace_Period expiry without waiting (Requirement 16.8). `graceMs`, `pingMs` and `tickMs` let a test use real time with short values instead.
- `main.ts` reads `PORT` (default 3000), `PUBLIC_URL` and `NODE_ENV`. It calls `parsePublicUrl`. On error it prints the message and exits with code 1 (Requirement 1.12). It sets `staticDir` to `dist` only when `NODE_ENV=production`.

#### config.ts

```ts
export function parsePublicUrl(raw: string | undefined):
  { ok: true; base: string | null } | { ok: false; error: string };
```

Unset or empty → `{ ok: true, base: null }`. Otherwise `new URL(raw)` inside `try`. A parse failure, or a protocol other than `http:` or `https:`, gives `error: "PUBLIC_URL must be an absolute http or https URL, got: <raw>"`. Valid → `base = raw.replace(/\/+$/, "")` (Requirement 1.5).

#### relay.ts: connections and the message handler

`relay.ts` holds the lobby state and has no `ws` import, so unit tests can drive it with fake sockets:

```ts
export type Outlet = { send(text: string): void; close(): void };
export type Relay = {
  open(out: Outlet): ConnId;
  message(conn: ConnId, data: Uint8Array | string, isBinary: boolean): void;
  closed(conn: ConnId): void;               // socket "close" event: Drop or end of a server close
  tick(): void;
  heartbeat(): void;                         // called every pingMs by start-server.ts
  pong(conn: ConnId): void;
  closeAll(): void;
};
export function createRelay(deps: {
  now: () => Ms; random: (n: number) => Uint8Array; base: string | null; graceMs: Ms;
  ping: (conn: ConnId) => void; terminate: (conn: ConnId) => void;
}): Relay;
```

The server-side connection record is `{ out: Outlet; missed: number; closing: boolean }` in a `Map<ConnId, …>`. `ConnId` is a counter. The lobby's `ConnRecord` (Part 2) holds the logical link. This record holds only the socket side.

`message()` is synchronous and has no `await` (Requirement 6.6):

1. Ignore the message if the record is `closing` or `isBinary` is true.
2. Size: byte length above `MAX_MESSAGE_BYTES` → drop (14.9). `ws` has already checked the UTF-8. `maxPayload` (64 KB) is only a memory guard. Above it, `ws` closes the socket, and the close counts as a Drop.
3. `checkMessage(text)`. On rejection, drop. The connection stays open (6.3, 6.4).
4. Role: `MESSAGES[type].by` must match `connKind(state, conn)`, except that `by: "client"` (`ping`) matches every kind. Kind `none` may send only `join`, `rejoin`, `screen-create`, `screen-rejoin`, `close-room` or `ping`. A `by: "server"` type is always dropped (6.5, 6.13).
5. Dispatch:

| `type` | Action |
|---|---|
| `ping` | `out.send(encode({ type: "pong", n }))` to the same connection, synchronously in this step, with no timer and no `await` (6.15, 6.16). No lobby call, no state change, no relay, no rate-limit entry. |
| `join`, `rejoin`, `leave`, `screen-create`, `screen-rejoin`, `close-room`, `lock`, `unlock`, `kick` | Call the lobby function with `now()` and, where needed, `random(RANDOM_BYTES)`. Store the new state. Apply the effects. |
| `input`, `event` | `inputRoute`. If ok, `send(screen, encode({ ...msg, from }))`. Otherwise drop (6.2, 6.14, 11.8). |
| `private` | `targetRoute`. If ok, forward the received `text`. On `no-such-player` or `player-away`, send `notice { n, id: to }` to the screen (9.3–9.5). |
| `echo` | `targetRoute`. If ok, forward `text`. Otherwise drop without a notice (13.2, 13.3). |
| `broadcast` | Forward `text` to every conn in `broadcastRoute`. An empty list sends nothing (9.1, 9.2). |

Applying effects: go through the list in order. For `send`, `encode(msg)` and `out.send` if the record exists. If `PUBLIC_URL` is set, `room` messages get `base` added here, so the lobby does not need to know the URL. For `close`, set `closing = true` and call `out.close()`. `ws` sends queued frames before the close frame, so a notice always arrives before its close. Each message is handled to the end before the next one starts, and every effect is sent in list order. This gives the ordering in Requirements 4.1, 6.8 and 9.8.

`closed(conn)` calls `screenDrop` or `drop` based on `connKind`, applies the effects, and deletes the record. After a server close the connection is already unlinked, so no Grace_Period starts (5.4, 5.9, 10.13).

There is no Origin check on `/ws`. The protocol has no cookies or other ambient credentials. Rights come only from tokens that a client holds.

#### heartbeat and tick timers

Each of these is one `setInterval` for the whole server, not one per connection:

- **Ping**, every `pingMs`: for each record, if `missed >= 2`, call `terminate(conn)` (`ws.terminate()`). Its `close` event becomes a Drop. Otherwise do `missed += 1` and `ws.ping()`. A `pong` sets `missed = 0`. In the worst case, the last pong arrives just after a ping at time T. The pings at T+5 and T+10 go unanswered, and the check at T+15 terminates the connection, so the Drop comes no later than 15 s after the last pong (6.11, 6.12).
  Protocol pings from `ws.ping()` are answered by the browser or by Node's WebSocket client itself and never reach page JS, and they come only every 5 s. So they do not feed the client silence check (10.29, 11.22). Clients keep an idle healthy link alive with app-level `ping`/`pong` instead: after 3 s of silence they send `ping`, and the relay answers it synchronously in `message()` (6.15, 6.16). The heartbeat (6.11, 6.12, task 8.6) therefore needs no change. Cost: at most one `ping` and one `pong` per idle connection every 3 s.
- **Tick**, every `tickMs`: `tick(state, now())`, then apply the effects. This expires Players and Rooms and sends "room closed" within 1 s of the deadline (10.4, 12.1, 12.3).

`close()` clears both intervals, terminates every socket, and closes the http server.

#### static-files.ts

```ts
export function serveStatic(root: string, req: IncomingMessage, res: ServerResponse): void;
```

- Only `GET` and `HEAD` are allowed. Other methods get 405.
- Path mapping: `/` → `screen/index.html`, `/phone` → 301 to `/phone/`, a path ending in `/` → `<path>index.html`, anything else as is.
- Path safety: `decodeURIComponent` inside `try` (a failure gives 400), then reject `\0`. Build `full = path.resolve(root, "." + pathname)` and require `full.startsWith(root + path.sep)`. Anything else, `..` included, gets 404. Only regular files are served (`fs.stat`), and symlinks are not followed out of `root` because `vite build` writes none.
- Content type from a fixed table: `.html` `text/html; charset=utf-8`, `.js` `text/javascript; charset=utf-8`, `.css` `text/css; charset=utf-8`, `.svg` `image/svg+xml`, `.png`, `.ico`, `.webmanifest`, `.woff2`, `.json`, `.map`. Any other file → `application/octet-stream`. Every response sets `X-Content-Type-Options: nosniff`.
- Caching: `/assets/*` (hashed names) gets `public, max-age=31536000, immutable`. HTML gets `no-cache`.
- The file is streamed with `fs.createReadStream`. This is async, which is fine because it is not on the relay path.

### clients/screen

#### ScreenLink (kit/sync/screen-link.ts)

```ts
import { GIVE_UP_MS, PING_TIMEOUT_MS, RECONNECT_DELAYS_MS, SILENCE_MS, TRY_TIMEOUT_MS, WAKE_DEBOUNCE_MS }
  from "./phone-link.ts";

export type ScreenStore = { get(): { tok: string; room: string } | null; set(v: { tok: string; room: string }): void; clear(): void };
export type ScreenStatus =
  | "connecting" | "ready" | "reconnecting"
  | "server-full" | "replaced" | "room-closed" | "room-lost";       // the last four are end states
export type LostReason = "gave-up" | "unreachable";                // 11.30 / 11.33 vs 11.31 / 11.34
export type PlayerEntry = { id: PlayerId; name: string; slot: number; st: "connected" | "dropped" | "unknown" };
export type SendResult = "sent" | "not sent";
export type ScreenLink = {
  start(mode: "auto" | "new"): void;      // auto: rejoin if stored; new: close-room if stored, else create.
                                           // The retry button of 11.35 calls start("auto").
  newRoom(): void;                         // start("new"), on the open socket if there is one
  dispose(): void;                         // tear down silently; every later call is a no-op (11.42–11.46)
  readonly status: ScreenStatus;
  readonly lostReason: LostReason | null;  // set only while status is "room-lost"
  readonly room: { code: string; base: string | null; lost: boolean } | null;
                                           // lost: this Room replaced a lost one (11.37)
  readonly players: readonly PlayerEntry[];
  stats(id: PlayerId): DelayStats;         // from the DelayStatsTable at now()
  // game API (used by games later)
  onInput(fn: (from: PlayerId, v: readonly number[], t: Ms) => void): Cancel;
  onEvent(fn: (from: PlayerId, p: Json, seq: number) => void): Cancel;
  onPlayers(fn: (list: readonly PlayerEntry[]) => void): Cancel;
  onStatus(fn: (s: ScreenStatus) => void): Cancel;
  onNotice(fn: (n: "no-such-player" | "player-away", id: PlayerId) => void): Cancel;
  sendPrivate(to: PlayerId, p: Json): SendResult;
  broadcast(p: Json): SendResult;
  lock(): SendResult; unlock(): SendResult; kick(id: PlayerId): SendResult;
};
export type ScreenLinkDeps = {
  url: string;                                   // ".../ws"
  openSocket: (url: string) => SocketLike;
  now: () => Ms;
  setTimer: (ms: Ms, fn: () => void) => Cancel;  // backoff, try timer, give-up clock, silence, ping timeout
  store: ScreenStore;                            // browser: sessionStorage "seance-screen"
  onWake: (fn: () => void) => Cancel;            // browser: visibilitychange→visible + online; tests: a fake
};
export function createScreenLink(deps: ScreenLinkDeps): ScreenLink;

// internal state, not exported
type CurrentSocket = { id: number; sock: SocketLike; opened: boolean; outbox: string | null } | null;
type Req = "create" | "rejoin" | "close" | "give-up";   // what the current try sent (or will send on open)
type PendingPing = { n: number; sockId: number; cancel: Cancel } | null;   // at most one
type TryTimer = { sockId: number; cancel: Cancel } | null;               // Try_Time_Limit of the try in flight
let mode: "auto" | "new";           // "new" from start("new")/newRoom() until a `room` reply, else "auto"
let req: Req | null;                // request of the try in flight; null when none is in flight
let tries = 0;                      // failed tries since the last `room` reply or start()
let retryWait: Cancel | null;       // backoff wait before the next try
let giveUp: Cancel | null;          // the one GIVE_UP_MS clock (11.28)
let lastRx: Ms;                     // any text received on the current socket, checked or not
let silence: Cancel | null = null;  // lazy SILENCE_MS timer, runs only while status is "ready"
let lastWakeAt: Ms | null = null;   // last Wake_Event the link acted on (11.41)
let disposed = false;
```

`ScreenApi` keeps the same members (`onInput`, `onEvent`, `onPlayers`, `players`, `sendPrivate`, `broadcast`, `lock`, `unlock`, `kick`), now with the `SendResult` return values. A game receives only this object (`type ScreenApi = Pick<ScreenLink, …>`).

Choices made for the Screen_Client signals, to keep the API small:

- **Room lost after a reconnect (11.37).** `room.lost` is a flag on the room object, not a separate event. The Screen_Client already re-renders on every status change to `ready`, and shows "Room lost — everyone scan the new code" for 10 s when `room.lost` is true.
- **The two room-lost endings (11.33, 11.34).** One status `"room-lost"` plus `lostReason`: `"gave-up"` (a token was stored and the give-up request failed) or `"unreachable"` (no token was stored).
- **Retry (11.35).** The retry button calls `start("auto")`. No extra method.

Behaviour:

- **Requests (11.4, 11.17, 11.18, 11.26, 11.27).** One helper picks what a try sends: in mode `"auto"`, `screen-rejoin { tok }` if a token is stored, else `screen-create`; in mode `"new"`, `close-room { tok }` if a token is stored, else `screen-create`. `start(mode)` sets `mode`, resets `tries`, restarts the give-up clock and opens a socket. `newRoom()` sets `mode = "new"` and does the same, except that when the current socket is open it sends `close-room` (or `screen-create`) on that socket instead of opening a new one. Every reconnect try uses the same helper, so the mode survives every failed try: a "New room" request keeps sending `close-room` until a `room` reply arrives, and never rejoins the old Room. A `room` reply sets `mode = "auto"`.
- **Per-try timer (11.25).** Each try arms one `TryTimer` of `TRY_TIMEOUT_MS` (5 s), bound to its socket id, when the try starts: in `start()`, in each reconnect try, in `newRoom()` on an already open socket (bound to that socket's id), and for the give-up request. A `room` reply or any `reject` cancels it. At most one exists; starting a new try cancels the old one. When it fires and its socket id is still current, the link discards that socket (`current = null` before `close()`) and takes `failTry()`, whether the socket was still opening or open without a reply. A callback whose socket id is no longer current does nothing.
- **Failed try (11.19, 11.20, 11.24, 11.25, 11.51).** `failTry()` is the one path for every failure of a try that is not the give-up request: the socket closes or errors before a reply, `openSocket` throws (`openCurrent()` returns `null`), the `TryTimer` fires, or a `reject` other than `"server-full"` arrives (the link closes that socket first). It cancels the `TryTimer`, sets status `reconnecting`, and schedules the next try after `RECONNECT_DELAYS_MS[min(tries, 3)]`, then `tries += 1`. There is no limit on the count; only the give-up clock ends the tries. A connect started by `start()` that fails therefore retries exactly like a reconnect.
- **`room` reply (11.1, 11.7, 11.36, 11.37).** In this order: read `old = store.get()` before anything changes; `isNew = old === null || old.tok !== msg.tok`; `store.set({ tok, room })`; cancel the `TryTimer`, the backoff wait and the give-up clock; `tries = 0`. If `isNew`: call `stats.forget(id)` for every current entry, set `players = []`, and notify the `onPlayers` listeners once with `[]`, without waiting for the server's `players` message. `room = { code, base, lost }` with `lost = isNew && (req === "rejoin" || req === "give-up") && mode === "auto"`; for a rejoin answer that keeps the token, `lost = false`. Then `mode = "auto"`, `req = null`, status `ready`. A `close-room` sent by "New room" always gets a new token, so its Room clears the list but never sets `lost`.
- **`players` (4.3, 11.48).** Only while `ready`. Replace the list with the received one (every `"unknown"` entry goes), call `stats.forget` for each id not in the new list, and notify once.
- **Leaving `ready` (11.47).** Every change from `ready` to another status, except through `dispose()`, maps every entry to `st: "unknown"` and notifies the `onPlayers` listeners once (skipped when the list is empty). This includes a socket close, a ping timeout, `replaced`, `room-closed`, and `newRoom()` on the open socket (status `connecting`). Delay_Stats are kept, because a rejoin to the same Room continues them.
- **`input`, `event`, notices (13.1, 9.4, 9.5).** Only while `ready`. `input` → first `echo { to: from, seq }`, then `stats.input(from, now(), d)`, then `onInput`. `event` → `onEvent(from, p, seq)`. `notice no-such-player` / `player-away` with an `id` → `onNotice(n, id)`.
- **End states.** `reject server-full` while `connecting` or `reconnecting` (also for the give-up request) → stop: cancel every timer, discard the socket, status `server-full` (1.10, 1.11). `notice replaced` → stop, status `replaced`, no more rejoins until reload (11.11). `notice room-closed` → `store.clear()`, stop, status `room-closed`, no reconnect try (11.52). "Stop" cancels the backoff wait, the `TryTimer`, the give-up clock, the silence timer and any pending ping, and discards the socket. The wake listener stays, but wakes do nothing in an end state. `start()` and `newRoom()` work from every end state.
- **Give-up clock (11.28).** One `GIVE_UP_MS` timer. `start()` and `newRoom()` restart it at the moment they start their request. When the socket of a linked Room is lost (close, error, or ping timeout while `ready`), it starts at that moment. A `room` reply cancels it. Failed tries and wakes never restart it. So it always counts from the later of "start of the latest page-load, New room or retry request with no reply yet" and "close of the socket that last got a `room` reply".
- **Give-up (11.29–11.32).** When the give-up clock fires: discard any try in flight (`current = null` before `close()`), cancel its `TryTimer` and the backoff wait. Then:
  - token stored → send the give-up request: a `close-room { tok }` on a new socket, `req = "give-up"`, with its own `TryTimer`. Status stays `reconnecting`. A `room` reply is handled as above (a new token, so the list is cleared, and `lost` is set when `mode` was `"auto"`). A `TryTimer` fire, a close or error before the reply, an `openSocket` throw, or a `reject` other than `"server-full"` → discard the socket, no later try, status `room-lost` with `lostReason = "gave-up"`. `"server-full"` → status `server-full`.
  - no token stored → no later try, status `room-lost` with `lostReason = "unreachable"`.
- **Wake (11.38–11.41).** The `onWake` handler first applies the filter: if `disposed`, return; if `lastWakeAt !== null && now() - lastWakeAt < WAKE_DEBOUNCE_MS`, return without changing `lastWakeAt`. Otherwise `lastWakeAt = now()` (the wake counts as acted on), then:
  - `reconnecting` and the give-up request is not in flight → if a try is in flight, discard its socket and count it as failed (`tries += 1`, `TryTimer` cancelled); cancel the backoff wait; start the next try at once, in the same call, which is well within 100 ms. The give-up clock keeps running.
  - `ready` → if no ping is pending, send `ping { n }` and start the `PING_TIMEOUT_MS` timer of the one `PendingPing` shared with the silence check; if one is pending, send nothing and keep its deadline.
  - any other status (`connecting`, an end state, or the give-up request in flight) → nothing more.
- **Liveness while `ready` (11.22, 11.23).** Same rule as `phone-link`: on `room` and on every text received on the current socket, set `lastRx = now()`. Entering `ready` arms one lazy `setTimer(SILENCE_MS)`. When it fires, if `now() - lastRx < SILENCE_MS`, re-arm for the remaining time; otherwise, if no ping is pending, send `ping { n }` and start the `PING_TIMEOUT_MS` timer of the one `PendingPing`, then re-arm the silence timer. Only a `pong` with the pending `n` on the current socket clears it; other messages update `lastRx` only. Timeout → `current = null`, close that socket, start the give-up clock, `failTry()` (one reconnect, normal backoff). The silence timer and any pending ping are cancelled whenever the status leaves `ready`, including `newRoom()` on the open socket.
- **Open throws (11.24).** Every `openSocket` call goes through one `openCurrent()` helper with `try`/`catch`, as in `phone-link`. A throw for `screen-create`, `close-room`, `screen-rejoin` or a reconnect try is a failed try (`failTry()`), and the next try sends the request the mode picks. A throw for the give-up request ends with `room-lost` / `"gave-up"`.
- **Current_Connection only (11.21).** Unchanged: every socket handler and every timer bound to a socket id checks that id against `current` first.
- **Sends (11.49, 11.50).** `sendPrivate`, `broadcast`, `lock`, `unlock` and `kick` check `!disposed && status === "ready" && current?.opened`. If true, they write `private { to, p }`, `broadcast { p }`, `lock`, `unlock` or `kick { id }` to the socket in the same call and return `"sent"`. Otherwise they write nothing, queue nothing and return `"not sent"`.
- **`dispose()` (11.42–11.46).** Sets `disposed = true`, calls the `Cancel` returned by `deps.onWake`, cancels every timer (backoff wait, give-up clock, ping timeout, `TryTimer`, silence timer), detaches the current socket's handlers and closes it without sending `close-room`, and leaves the store as it is. It calls no listener: no status change, no `onPlayers` (so no `"unknown"` mapping), no notice. After that, `start`, `newRoom` and `dispose` do nothing, every send returns `"not sent"`, and every timer callback and socket handler checks `disposed` first, so a late callback sends nothing, opens no socket and starts no timer.

Server side: the Screen_Link needs no server change. The relay already sends the updated `players` list before handling any later message (4.1), and a screen rejoin on a Room whose old screen socket is still open sends `replaced` + `close` to the old socket and no `screen-away` / `screen-back` to the Players (11.10, see `screenRejoin` above).

#### main.ts

- Reads `new=1` and `debug=1` from `location.search`. If `new=1` is present, it calls `start("new")` and then removes `new` with `history.replaceState`, so a later reload rejoins the new Room instead of making another (11.16). Otherwise it calls `start("auto")`.
- The store is sessionStorage key `seance-screen` holding JSON `{ tok, room }`. A broken or missing value counts as "none".
- The "New room" button calls `link.newRoom()` (11.15). It is also the way out of `server-full`, `replaced`, `room-closed` and `room-lost`.
- WebSocket URL: `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws`.
- `onWake` is the same browser wiring as the phone: `visibilitychange` (to visible) and `online`, and its `Cancel` removes both listeners.
- On `pagehide`, `main.ts` calls `link.dispose()` (11.42). The token stays in sessionStorage, so a reload rejoins.
- Status views: `replaced` → "This room is now shown in another tab or window." (11.11); `room-closed` → "This room was closed from another tab or window." (11.52); `room-lost` with `lostReason = "gave-up"` → "Room lost — start a new room" next to the "New room" button (11.33); `room-lost` with `lostReason = "unreachable"` → "Could not reach the server — try again" with a retry button that calls `link.start("auto")` (11.34, 11.35).

#### room-view.ts

- Join_URL = `${room.base ?? location.origin}/phone/?room=${code}` (1.4–1.6).
- QR code: `encode(joinUrl, { ecc: "M", border: 4 })` from `uqr` gives a `boolean[][]`. It is drawn on a `<canvas>` as black modules on white, scaled by an integer so the modules stay sharp. Contrast wins over the spooky theme here. No SVG string is put into `innerHTML`.
- Warnings, shown next to the code and the QR code: if `room.base` is null and `location.hostname` is `localhost` or `127.0.0.1`, "Phones can't reach this address. Set PUBLIC_URL or open the screen through the tunnel URL." (1.7). If `location.protocol !== "https:"`, "Motion sensors on phones need HTTPS." (1.8).
- `server-full`: hide the code and the QR code, and show "No free rooms on the server. Try again later." (1.11).
- On each change to `ready` with a Room_Code different from the shown one, it redraws the code and the QR code (11.7). If `room.lost` is true, it also shows "Room lost — everyone scan the new code" for 10 s (11.37).

#### player-list-view.ts

Rebuilds a `<ol>` from `players` sorted by `slot` on every `onPlayers` call, whatever the source (a server list, the empty list of 11.36, or the `"unknown"` list of 11.47) (4.3). Each Player_Name goes into `li.textContent`, never `innerHTML` (4.10). The marker follows `st` only, so a full rebuild sets and removes it: `"dropped"` → a `<span>` with "reconnecting" (4.4); `"connected"` → no marker; `"unknown"` → a `<span>` with "away" and no "reconnecting" marker, and the entry is not styled as connected (4.5, 4.11). An empty list shows "No players yet" (4.9).

#### delay-panel.ts

- Hidden unless `debug=1` is set (13.14, 13.15).
- `keydown` with `e.key === "d" || e.key === "D"`, no Ctrl, Alt or Meta, and `!e.repeat` toggles the panel (13.16).
- While shown, a 500 ms `setInterval` rebuilds a table with one row per connected Player: name (as `textContent`), rate with one decimal, and median and p95 rounded to whole ms or "no data" (13.11, 13.13). Hiding the panel clears the interval.

### clients/phone

#### start-tap.ts

```ts
export type Grant = "granted" | "denied" | "not supported";
export function startTap(): Promise<{ motion: Grant; wakeLock: Grant }>;   // call directly in the click handler
export function keepWakeLock(onStatus: (g: Grant) => void): void;
```

`startTap()` starts both requests synchronously, before any `await` (2.2), and then joins them with `Promise.all`:

- Motion: if `typeof DeviceOrientationEvent === "undefined"`, "not supported". If `typeof DeviceOrientationEvent.requestPermission === "function"`, call it now. The result is `"granted"` → granted, and any other result or a rejection → denied. Otherwise, granted (2.5–2.7). `kit/inputs` may later add `DeviceMotionEvent.requestPermission()` for shake in the same synchronous block.
- Wake lock: if `navigator.wakeLock` is missing (it is also missing on plain http), "not supported". Otherwise `navigator.wakeLock.request("screen")` gives granted, and a rejection gives denied (2.3).
- `keepWakeLock`: on `visibilitychange` to visible, if the start tap got the lock, request it again. A failure reports "denied" (2.9, 2.10).

#### main.ts and states

The views are plain `<section>` elements. Exactly one is shown at a time. `main.ts` maps `PhoneLink` events to views:

| View | Shown when | Content |
|---|---|---|
| `start` | page load | "Touch to start" button (2.1) |
| `join` | after the start tap with no stored token; after ended `gave-up`, `bad-token` or `rejoin-failed` (room code filled in, 10.10, 10.11, 10.23); after ended `join-failed` (typed room code and name kept, message "Could not reach the room, try again.", 3.24) | Join form, then the two Grant statuses |
| `joining` | join or rejoin sent | "Joining…" |
| `joined` | status `connected` | Name, Slot, test pad |
| `reconnecting` | status `reconnecting` | "Reconnecting…", test pad hidden (10.16) |
| `screen-away` | status `screen-away` | Full-page overlay: "The screen is reconnecting. Input is not counted." (11.9) |
| `kicked` | ended `kicked` | "You were removed by the screen." (5.5) |
| `replaced` | ended `replaced` | "You're now playing from another tab or device." (10.14) |
| `room-closed` | ended `room-closed` | "This room has closed." (12.4) |

- `?room=` is read once and uppercased into the room code field, which stays editable (3.1). If a token is stored under `seance-tok-<ROOM>`, the phone calls `link.rejoin(room)` after the start tap instead of showing the form (10.5).
- The token store wraps `localStorage` in `try`/`catch`. If storage fails, rejoin is not possible and the phone still plays.
- The phone uses the same WebSocket URL rule as the screen. `onWake` listens to `visibilitychange` (visible) and `online`, and its `Cancel` removes both listeners.
- On `pagehide`, `main.ts` calls `link.dispose()` (10.24). The token stays stored, so a reload or a return from the back/forward cache rejoins through the page-load rejoin.
- After ended `join-failed` or `rejoin-failed`, a new Join press calls `link.join` again, which opens a new socket and arms a new `TryTimer`.
- Blocking taps in `screen-away`: the overlay covers the page and stops `pointerdown` and `click`. Separately, `sendEvent` returns "not sent" in that state, so no event is kept for later (11.12). Leaving the state removes the overlay (11.13).

#### join-form.ts

Two inputs (room code with `autocapitalize="characters"`, and name without `maxlength`, because `maxlength` counts UTF-16 units and the server checks graphemes), plus a Join button. Rejections are shown as text:

| Reason | Text | Keeps |
|---|---|---|
| `bad-name` | "That name can't be used. Use 1–16 characters." | room code (3.11) |
| `name-taken` | "Someone already has that name." | room code (3.11) |
| `no-such-room`, `room-locked`, `room-full` | "No room with that code." / "That room has started." / "That room is full." + "Check the code or ask the host." | name (3.21) |
| `too-many-tries` | "Too many tries. Wait one minute." (3.18) | both |
| ended `join-failed` (not a server reason) | "Could not reach the room, try again." (3.24) | both |

#### test-pad.ts (placeholder, replaced by kit/inputs)

- If motion was granted, it reads `deviceorientation` and calls `link.setInput([beta, gamma])`. Otherwise it shows a drag pad, and the touch position maps to `[-90..90, -90..90]`. Both start and stop the Send_Loop with the `joined` view.
- Buttons "A" and "B" call `link.sendEvent({ k: "tap", b: "A" })`.
- It shows the latest local Delay_Sample, which helps with checks on a real phone.

This file holds only test controls and is deleted when `kit/inputs` lands.

### phantoms/

```ts
export class Phantom {
  constructor(opts: { url: string; now?: () => Ms });   // url: "ws://127.0.0.1:<port>/ws"
  join(room: string, name: string): void;
  rejoin(): boolean;                     // uses the token stored on this Phantom
  leave(): void;
  setInput(v: readonly number[]): void;  // Send_Loop on real setInterval
  sendEvent(p: Json): "sent" | "not sent";
  goOffline(): void;                     // close the socket; reconnect tries fail until goOnline
  goOnline(): void;                      // next reconnect try succeeds (wakes the link)
  waitFor(pred: (ph: Phantom) => boolean, timeoutMs?: number): Promise<void>;   // default 2000
  close(): void;                         // link.dispose(): stop the loop and all timers, close the socket, no leave, no reconnect
  readonly status: LinkStatus;
  readonly id: PlayerId | null; readonly name: string | null; readonly slot: number | null;
  readonly token: string | null;
  readonly rejects: readonly string[]; readonly notices: readonly string[];
  readonly privates: readonly Json[]; readonly broadcasts: readonly Json[];
  readonly samples: readonly number[];   // Delay_Samples computed from Echoes
}
```

- The Phantom is a thin class around `createPhoneLink`. It passes `openSocket: (u) => new WebSocket(u)` (Node 25 global), `setTimeout` and `setInterval`, a `Map` as the token store, and an `onWake` that `goOnline` triggers (16.1, 16.2).
- `goOffline` sets a flag that makes `openSocket` return a socket that closes at once, and then closes the current socket. The server sees a real Drop. This is how tests make a Grace_Period run out.
- It sends only what `phone-link` sends, so it sends no Phantom marker (16.3, 16.4). The fields are read from the link and its events (16.5).
- `waitFor` checks `pred` after each link event and rejects on timeout, so tests stay within 10 s (16.8).
- `close()` calls `link.dispose()` (10.24), so no reconnect wait, give-up, ping or try timer outlives the test, and the Phantom's `onWake` listener is removed.

### QR code library

| Option | Version | Size / deps | Notes |
|---|---|---|---|
| **`uqr`** (recommended) | `0.1.3` | Zero dependencies, ESM, tree-shakable, MIT | `encode()` returns a boolean matrix. Can also render Unicode, which is handy for printing the Join_URL in the server terminal later. |
| `qrcode` + `@types/qrcode` | `1.5.4`, `1.5.6` | Pulls `pngjs`, `yargs`, `dijkstrajs` | Mature, has `toCanvas`. Larger and needs separate types. |
| Hand-written encoder | none | none | Weeks of edge cases (masking, versions). Not worth it. |

Pinned: `"uqr": "0.1.3"` in `dependencies` (placeholder, confirmed by the first setup task). Both libraries are MIT, which is compatible with AGPL-3.0. Sources: [uqr README](https://github.com/unjs/uqr), npm registry metadata.

### vite.config.ts and scripts

```ts
export default defineConfig({
  root: "clients",
  build: {
    outDir: "../dist", emptyOutDir: true,
    rolldownOptions: { input: { screen: "clients/screen/index.html", phone: "clients/phone/index.html" } },
  },
  server: {
    host: true,
    allowedHosts: [".trycloudflare.com"],
    proxy: { "/ws": { target: "ws://localhost:3000", ws: true } },
  },
  plugins: [{ name: "screen-at-root", configureServer(s) {
    s.middlewares.use((req, _res, next) => { if (req.url === "/" || req.url?.startsWith("/?")) req.url = "/screen/" + req.url.slice(1); next(); });
  } }],
});
```

- The output is `dist/screen/index.html`, `dist/phone/index.html` and `dist/assets/*`, which matches the static path mapping above (6.9).
- In Vite 8, `build.rollupOptions` is a deprecated alias of `build.rolldownOptions` ([Vite discussion #22820](https://github.com/vitejs/vite/discussions/22820)).
- `allowedHosts` is needed because Vite's dev server rejects unknown `Host` headers, and the cloudflared tunnel uses a `*.trycloudflare.com` host.
- The dev middleware serves the screen at `/` and keeps `?new=1` and `?debug=1` (6.10).
- Pinned: `"vite": "8.3.8"`, `"ws": "8.22.2"`, `"@types/ws": "8.18.2"`. These are placeholders, confirmed by the first setup task (see "Tools and configuration").
- Scripts: `dev:server` = `node --watch server/main.ts`, `dev` = `vite` (run both in two terminals), `build` = `vite build`, `start` = `NODE_ENV=production node server/main.ts`, `test` = `vitest --run`, `typecheck` = `tsc --noEmit`.

## Data Models

All records are plain readonly objects and `ReadonlyMap`s, owned by `kit/lobby`. Updates copy the changed Room and the changed maps. With at most 100 Rooms and lobby changes happening at human speed, the copies cost little. The relay path (`input`, `event`, `echo`, `private`, `broadcast`) only reads state.

```ts
type RoomCode = string;                     // 4 letters from CODE_ALPHABET, stored uppercase
type Slot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

type Link =
  | { st: "connected"; conn: ConnId }
  | { st: "dropped"; since: Ms };           // time the server detected the Drop

type Player = {
  id: PlayerId;                             // from LobbyState.nextPlayerId, never reused
  name: string;                             // trimmed (3.5)
  nameKey: string;                          // name.toLowerCase(), for uniqueness (3.10)
  slot: Slot;                               // lowest free at join (3.4)
  token: string;                            // Rejoin_Token, also a key in rejoinTokens
  link: Link;
};

type Room = {
  code: RoomCode;
  screenToken: string;                      // also a key in screenTokens
  screen: Link;                             // dropped → Room is in the Screen's Grace_Period
  state: "open" | "locked";
  players: readonly Player[];               // sorted by slot, length ≤ 8, dropped Players included
};

type ConnRecord =
  | { kind: "screen"; room: RoomCode | null }                       // null: rejected "server-full" or Room closed
  | { kind: "phone"; player: { room: RoomCode; id: PlayerId } | null; joinTries: JoinTries };
// A connection with no record has kind "none".

type LobbyState = {
  rooms: ReadonlyMap<RoomCode, Room>;
  screenTokens: ReadonlyMap<string, RoomCode>;                      // Screen_Token index
  rejoinTokens: ReadonlyMap<string, { room: RoomCode; id: PlayerId }>; // Rejoin_Token index
  conns: ReadonlyMap<ConnId, ConnRecord>;
  nextPlayerId: PlayerId;                                           // starts at 1
  graceMs: Ms;                                                      // GRACE_MS unless a test sets it
};
```

Token index rules:

- "Cancel a token" means delete it from its index (and the Player or Room that held it is removed at the same time). A token that is not in an index is invalid, whether it was never issued or was cancelled.
- `rejoinTokens` maps to the Room as well as the Player, so `rejoin` can refuse a token from another Room without scanning all Rooms (10.15).
- Every Player and Room in `rooms` has exactly one index entry, and every index entry points to an existing Player or Room. The room invariant properties check this together with the limits in Requirement 15.

Rate-limit records live in `ConnRecord.joinTries` for phone connections only. They are deleted when the connection's record is deleted on `drop`, so they need no separate cleanup.

Connection links point both ways: `ConnRecord.player` / `ConnRecord.room` from the connection, and `Link.conn` from the Player or Room. Every function that changes one side changes the other in the same call.

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system-essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

Only Properties 1, 2, 3, 8, 13, 14, 19, 20 and 26 are fast-check property tests (100 runs each). Every other entry is marked **Example test, not property-based**: it states the rule, and the rule is checked with hand-picked examples in the same test file. All run in Node against pure code (`kit/sync`, `kit/lobby`, `server/relay.ts` with fake outlets). Property 27 is also checked end to end by an integration test with Phantoms. "Step sequence" below means a generated list of lobby calls (`createRoom`, `screenRejoin`, `closeRoom`, `screenDrop`, `join`, `rejoin`, `leave`, `drop`, `kick`, `lock`, `unlock`, `tick`) with arguments drawn from small pools (a few ConnIds, Room_Codes, names, stored tokens), times that only move forward by 0–150 s, and random bytes from the generator.

### Message checks

### Property 1: Encode then check is the identity

*For any* valid message object `m` of any type in `MESSAGES` (any JSON payload in `p`, finite numbers without `-0`, safe integers), if `encode(m)` is at most 4096 UTF-8 bytes, then `checkMessage(encode(m))` is `{ ok: true, msg }` with `msg` deeply equal to `m`.

**Validates: Requirements 14.7, 14.8, 14.10, 14.11, 14.12, 8.6**

### Property 2: The checker is total

*For any* string (arbitrary unicode, lone surrogates, valid JSON of any shape, valid messages with one field removed, retyped or added, and `type` set to keys like `"__proto__"`), `checkMessage` returns without throwing, and every rejection has one of the reasons `"too big"`, `"not a message object"`, `"unknown type"`, or `"missing field: <f>"` / `"bad field: <f>"` / `"unknown field: <f>"` naming a real key of the input.

**Validates: Requirements 14.2, 14.3, 14.4, 14.13**

### Property 3: Size boundary

*For any* valid message padded (through a string payload made of 1-, 2-, 3- and 4-byte characters) to exactly `n` UTF-8 bytes with `n` in 4000–4200, `checkMessage` accepts it if and only if `n ≤ 4096`, and *for any* string over 4096 bytes the reason is `"too big"` whatever its content, including text that is not JSON.

**Validates: Requirements 14.5, 14.6, 14.9**

### Lobby building blocks

### Property 4: Room_Code shape and uniqueness

**Example test, not property-based.**

*For any* 4 random bytes and any set of up to 99 taken codes, `makeRoomCode` returns exactly 4 characters from `CODE_ALPHABET` (no I, no O) that are not in the taken set.

**Validates: Requirements 1.2, 1.3, 15.7**

### Property 5: Tokens carry 128 bits

**Example test, not property-based.**

*For any* byte array of length ≥ 16, `makeToken` returns a 22-character base64url string that decodes back to the first 16 bytes. *For any* two arrays that differ in their first 16 bytes, the tokens differ. Arrays shorter than 16 bytes throw `RangeError`.

**Validates: Requirements 15.9**

### Property 6: Name validation matches a reference

**Example test, not property-based.**

*For any* string (whitespace padding, emoji and ZWJ sequences, combining marks, Cc characters, lone surrogates, lengths up to 100 code points), `checkName` accepts it if and only if the trimmed string is non-empty, well-formed, has no `\p{Cc}`, is at most 64 UTF-8 bytes and at most 16 graphemes; when accepted, `name` equals the trimmed input and `key` equals `name.toLowerCase()`.

**Validates: Requirements 3.5, 3.6, 3.7, 3.8, 3.9**

### Property 7: Join rate limit counts only joins

**Example test, not property-based.**

*For any* sequence of timed join and rejoin requests on one connection, the n-th join gets `"too-many-tries"` if and only if at least 10 earlier join requests (accepted or rejected) lie in the preceding 60 s, and no rejoin ever gets `"too-many-tries"`.

**Validates: Requirements 3.16, 3.17**

### Lobby state

### Property 8: Room invariants hold after every step

*For any* step sequence, after every step: the lobby has at most 100 Rooms; every Room has at most 8 Players (dropped ones included); Slots in a Room are unique and in 1–8; `nameKey`s in a Room are unique; every Room's `screenToken` and every Player's `token` has exactly one matching index entry, and every index entry points to an existing Room or Player; connection links match in both directions; and every `players` effect has entries with exactly the keys `id`, `name`, `slot`, `st`, with `st` either `"connected"` or `"dropped"`.

**Validates: Requirements 1.10, 4.2, 12.6, 12.7, 15.2, 15.3, 15.4**

### Property 9: Join gives the lowest free Slot

**Example test, not property-based.**

*For any* step sequence followed by an accepted `join`, the new Player's Slot is the smallest number in 1–8 not held by another Player of that Room, connected or dropped.

**Validates: Requirements 3.3, 3.4**

### Property 10: Rejected requests change nothing

**Example test, not property-based.**

*For any* lobby state and any `join` that is rejected, `rejoin` with `"bad-token"`, `kick` of an unknown id, or `closeRoom` dropped under Requirement 12.12, the returned `rooms`, `screenTokens` and `rejoinTokens` are the same objects as the input and the effects hold no token.

**Validates: Requirements 3.20, 5.8, 10.15, 12.12**

### Property 11: Rejection order

**Example test, not property-based.**

*For any* state built so that any subset of the conditions {rate limit hit, no such room, room locked, room full, bad name, name taken} holds for a join request, the rejection reason is the first true condition in the order of Requirement 3.19, and a request with none true is accepted.

**Validates: Requirements 3.12, 3.13, 3.14, 3.19**

### Property 12: Room_Codes match case-insensitively

**Example test, not property-based.**

*For any* existing Room and any upper/lower-case variant of its code, `join` and `rejoin` treat the variant exactly as the stored code.

**Validates: Requirements 3.2**

### Property 13: Drop then rejoin restores the Player

*For any* step sequence, any Player in it, and any drop→rejoin pairs for that Player where each rejoin happens less than 120 s after its drop, every rejoin is accepted and returns the same Player_Id, Player_Name, Slot and token, also while the Room is locked.

**Validates: Requirements 10.1, 10.2, 10.3, 15.5**

### Property 14: Grace_Period expiry

*For any* dropped Player and any time `now ≥ since + 120 000`, `rejoin` with that Player's token returns `"bad-token"`, and after `tick(now)` the Player, its Slot and its token are gone. *For any* Room whose Screen dropped at `since`, the Room and all its tokens exist after `tick(now)` if and only if `now − since < 120 000`.

**Validates: Requirements 10.4, 12.1, 12.2, 15.6**

### Property 15: Kick and leave cancel the token

**Example test, not property-based.**

*For any* step sequence and any Player removed by `kick` (connected or dropped) or `leave`, a later `rejoin` with that Player's token returns `"bad-token"`, and a later `join` with the same name into the same Room is not rejected for `"name-taken"` or `"room-full"` caused by that Player.

**Validates: Requirements 5.3, 5.6, 5.7**

### Property 16: Lock blocks joins, not rejoins

**Example test, not property-based.**

*For any* Room and any number of `lock`/`unlock` calls, the Players are unchanged; while the last call was `lock`, every new `join` gets `"room-locked"` (unless an earlier reason applies) and every valid `rejoin` is accepted.

**Validates: Requirements 3.13, 5.1, 5.2, 10.3**

### Property 17: Close_Room deletes only its Room

**Example test, not property-based.**

*For any* state and any `closeRoom` with the token of Room A, the result has no Room A and none of A's tokens, every other Room is the same object as before, and the sending connection is linked to a new Room or got `"server-full"`.

**Validates: Requirements 12.9, 12.10, 12.11**

### Property 18: Lobby is deterministic

**Example test, not property-based.**

*For any* step sequence, running it twice from `emptyLobby()` with the same times and bytes gives deeply equal states and effect lists.

**Validates: Requirements 15.8**

### Sync

### Property 19: Send_Loop rate cap

*For any* schedule of fake timer callbacks (regular, bunched after a stall, or many per ms) and any `set` calls, no 1000 ms window of `now()` contains more than 31 writes, and each callback writes at most once.

**Validates: Requirements 7.1, 7.2**

### Property 20: Send_Loop sends the latest value with contiguous seq

*For any* interleaving of `set(v)`, checks and `canSend` toggles, the written `seq`s are 1, 2, 3, … with no gaps; each write carries the last value set before that check; a check with no new value since the last write writes nothing; checks while `canSend()` is false write nothing; and the first check after `canSend()` becomes true writes at most once.

**Validates: Requirements 7.3, 7.4, 7.5, 7.7, 7.8**

### Property 21: Events are immediate, ordered and separate

**Example test, not property-based.**

*For any* interleaving of `sendEvent(p)`, `setInput` and loop checks on a connected link, each `sendEvent` writes one `event` message during the call, event `seq`s are 1, 2, 3, … in call order, payloads are deep-equal to the arguments, and the input `seq` sequence is the same as in a run without the events. While not connected or screen-away, `sendEvent` returns `"not sent"`, writes nothing and uses no `seq`.

**Validates: Requirements 8.1, 8.2, 8.3, 8.4, 8.7, 11.12**

### Property 22: Rank statistics

**Example test, not property-based.**

*For any* non-empty list of finite numbers, `rankStats` returns `median = sorted[⌈n/2⌉ − 1]` and `p95 = sorted[⌈95n/100⌉ − 1]` (computed with integer maths), both are members of the list, and `median ≤ p95`. The empty list returns `null`.

**Validates: Requirements 13.12, 13.13**

### Property 23: Stats window and rate

**Example test, not property-based.**

*For any* sequence of timed `input(from, now, d)` calls for several Players, `stats(id, now)` equals a reference that keeps only that Player's entries with `now − time < 10 000`: `rate` = arrivals / 10, and median/p95 from that Player's samples only.

**Validates: Requirements 13.9, 13.10**

### Property 24: Pending entries and Delay_Samples

**Example test, not property-based.**

*For any* sequence of `sent(seq, t)` and `echo(seq, now)` calls with non-decreasing times, an echo produces exactly one sample `(now − t) / 2` if and only if that `seq` is pending and `now − t < 5000`; any other echo, including a second echo of the same `seq` or an echo after `resetPending`, produces nothing.

**Validates: Requirements 10.12, 13.4, 13.5, 13.6, 13.7**

### Property 25: At most 30 samples per message, none lost

**Example test, not property-based.**

*For any* interleaving of sample-producing echoes and `take()` calls, every `take()` returns at most 30 samples, and the concatenation of all `take()` results followed by the remaining queue equals all produced samples in production order.

**Validates: Requirements 13.8**

### Relay

### Property 26: The sender id is always the server's

*For any* room with Players and any `input` or `event` from a linked Player with any client-supplied `from` (missing, own id, another Player's id, huge), the screen receives exactly one message whose `from` is the sender's Player_Id and whose other fields equal the sent ones; no other connection receives it; while the Screen is away nothing is sent.

**Validates: Requirements 6.2, 7.6, 8.5, 11.8**

### Property 27: Private and broadcast reach only their targets

**Example test, not property-based.**

*For any* lobby with several Rooms and connected, dropped and removed Players, a `private` to id X is received, as the exact sent text, only by X's open connection, or produces one `no-such-player` / `player-away` notice to the sending screen; a `broadcast` is received exactly once by each connected Player of the sender's Room and by no one else; an `echo` reaches only its target or nothing.

**Validates: Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.7, 13.2, 13.3**

### Property 28: Bad and wrong-role messages are ignored

**Example test, not property-based.**

*For any* relay state and any text that the checker rejects, any `by: "server"` type, any screen type from a phone connection, any phone type from a screen connection, or any `input`/`event`/`leave` from an unlinked connection, the relay sends nothing, closes nothing, and the lobby state is the same object.

**Validates: Requirements 6.3, 6.4, 6.5, 6.13, 6.14**

### Property 29: Per-sender order is kept

**Example test, not property-based.**

*For any* sequence of `input` and `event` messages from one Player, and any sequence of `private`/`broadcast` messages from the screen, each recipient receives its messages exactly once and in the order the relay received them.

**Validates: Requirements 6.7, 6.8, 9.8**

### Phone_Link attempts and teardown

### Property 30: Every attempt ends within the Try_Time_Limit

**Example test, not property-based.**

*For any* join, page-load rejoin or reconnect try whose socket never opens, opens but gets no reply, closes, or errors before `joined` (or, for join and page-load rejoin, before `reject`), the link discards that socket within `TRY_TIMEOUT_MS` (5 s) of the attempt's start. A join then ends with `"join-failed"` and leaves the token store untouched; a page-load rejoin ends with `"rejoin-failed"` and keeps the stored token; a reconnect try counts as failed and the next try starts after the next backoff wait. A wake while a reconnect try is in flight discards that try, counts it as failed, and starts a new try at once without resetting `closedAt`. A wake in `connected` or `screen-away` sends one `ping`, and a missing `pong` after 1 s starts the reconnect.

**Validates: Requirements 3.23, 10.8, 10.9, 10.18, 10.19, 10.21, 10.22**

### Property 31: Dispose is silent and final

**Example test, not property-based.**

*For any* link status (idle, joining, connected, screen-away, reconnecting with a try in flight or waiting, ended) at which `dispose()` is called, the link closes its current socket without sending `leave`, keeps the stored token, emits no event, removes its wake listener, and leaves no pending timer; and *for any* later call or late timer or socket callback, the link sends nothing, opens no socket, starts no timer, `rejoin` returns `false` and `sendEvent` returns `"not sent"`.

**Validates: Requirements 10.24, 10.25, 10.26, 10.27, 10.28**

### Link liveness and open failures

### Property 32: A silent dead socket is replaced

**Example test, not property-based.**

*For any* phone link in `connected` or `screen-away` on whose current socket nothing arrives after the last message at time T, the link sends exactly one `ping` at T + 3 s and, with no matching `pong`, closes that socket and enters `reconnecting` at T + 4 s. *For any* healthy link that answers each `ping` with a `pong` of the same `n` and gets no other input, the link stays connected indefinitely. *For any* message other than a `pong` with the pending `n` that arrives while a ping is pending, the pending ping is not cleared and its 1 s deadline still applies. A Wake_Event while a ping is pending sends no second ping.

**Validates: Requirements 10.29, 10.30, 10.31, 6.16**

### Property 33: Wake bursts count once

**Example test, not property-based.**

*For any* sequence of Wake_Events, a Wake_Event less than 500 ms after the last acted-on Wake_Event does nothing and does not move the 500 ms window, and a Wake_Event 500 ms or more after it acts (one `ping` when connected or screen-away, one reconnect try when reconnecting).

**Validates: Requirements 10.32**

### Property 34: Every failed open or reject on a reconnect try leads to the next try

**Example test, not property-based.**

*For any* reconnect try whose `openSocket` throws, the try counts as failed and the next try starts after the next backoff wait. *For any* `join()` or page-load `rejoin()` whose `openSocket` throws, the link ends with `"join-failed"` or `"rejoin-failed"` (token kept). *For any* reject other than `"bad-token"` on a reconnect try, the link closes that try's socket, keeps the token and starts the next try after the backoff wait. *For any* reconnect in which the 120 s limit passes while a try is in flight, the link closes that try's socket, ends with `"gave-up"` and starts no later try. An unexpected close in `screen-away` starts the same reconnect as one in `connected`.

**Validates: Requirements 10.33, 10.34, 10.35, 10.36, 10.6**

### Property 35: The screen link replaces a silent dead socket

**Example test, not property-based.**

*For any* screen link in `ready` on whose current socket nothing arrives after time T, the link sends one `ping` at T + 3 s and, with no matching `pong`, closes that socket at T + 4 s and reconnects with the normal backoff. *For any* `openSocket` call that throws, the link treats it as a failed try and makes the next try after the backoff wait, sending the request its mode picks (Property 37): in mode `"auto"`, `screen-rejoin` when a token is stored and `screen-create` when none is; in mode `"new"`, `close-room` when a token is stored and `screen-create` when none is.

**Validates: Requirements 11.22, 11.23, 11.24**

### Screen_Link tries, give-up and teardown

### Property 36: Every screen try ends within the Try_Time_Limit

**Example test, not property-based.**

*For any* screen try (the request of `start("auto")` or `start("new")`, a reconnect try, or the `close-room` that `newRoom()` sends on an already open socket) whose socket never opens, opens but gets no reply, closes or errors before a reply, or gets a `reject` other than `"server-full"`, the link discards that socket within `TRY_TIMEOUT_MS` (5 s) of the try's start, counts the try as failed, shows `reconnecting`, and starts the next try after the next wait in 250, 500, 1000, 2000, 2000, … ms. The count of failed tries restarts at a `room` reply and at every `start()` or `newRoom()`, and tries go on until a `room` reply, a `"server-full"` rejection or the give-up clock.

**Validates: Requirements 11.19, 11.20, 11.25, 11.51**

### Property 37: The mode picks every try's request

**Example test, not property-based.**

*For any* sequence of failed tries after `start(mode)` or `newRoom()`, every try sends, until a `room` reply arrives: in mode `"new"`, `close-room` with the stored token, or `screen-create` if none is stored; in mode `"auto"`, `screen-rejoin` with the stored token, or `screen-create` if none is stored. *For any* linked Room whose socket is lost, the reconnect tries are in mode `"auto"`. No try in mode `"new"` ever sends `screen-rejoin`.

**Validates: Requirements 11.4, 11.16, 11.17, 11.18, 11.26, 11.27**

### Property 38: The give-up clock ends the tries

**Example test, not property-based.**

*For any* run of failed tries and wakes, the link stops trying exactly `GIVE_UP_MS` (120 s) after the later of the start of the latest `start()`/`newRoom()` request that got no `room` reply and the close of the socket that last got a `room` reply; failed tries and wakes do not move that time. At that moment any try in flight is closed and no later reconnect try starts. With a token stored, the link sends one `close-room` on a new socket: a `room` reply makes it `ready`; a timeout, close, error, `openSocket` throw or `reject` other than `"server-full"` ends with status `room-lost` and `lostReason = "gave-up"`; `"server-full"` ends with status `server-full`. With no token stored, it ends with status `room-lost` and `lostReason = "unreachable"` and opens no socket. After `room-lost`, `start("auto")` starts again as on a page load.

**Validates: Requirements 11.28, 11.29, 11.30, 11.31, 11.32, 11.35**

### Property 39: Screen wakes

**Example test, not property-based.**

*For any* sequence of Wake_Events with times, a Wake_Event less than 500 ms after the last acted-on one does nothing and does not move the window. An acted-on Wake_Event while `reconnecting` closes any try in flight, counts it as failed, and starts a new try in the same call, with the give-up clock unchanged; while `ready` it sends one `ping` if none is pending, and sends nothing and keeps the 1 s deadline if one is pending.

**Validates: Requirements 11.38, 11.39, 11.40, 11.41**

### Property 40: Screen dispose is silent and final

**Example test, not property-based.**

*For any* screen link status (connecting, ready, reconnecting with a try in flight or waiting, the give-up request in flight, or an end state) at which `dispose()` is called, the link closes its current socket without sending `close-room`, keeps the stored token and Room_Code, calls no `onStatus`, `onPlayers` or `onNotice` listener, removes its wake listener and leaves no pending timer; and *for any* later call or late timer or socket callback, the link sends nothing, opens no socket, starts no timer, and every send method returns `"not sent"`.

**Validates: Requirements 11.42, 11.43, 11.44, 11.45, 11.46**

### Property 41: The player list follows the link

**Example test, not property-based.**

*For any* sequence of server `players` lists, link losses and `room` replies: every server list while `ready` replaces the whole list, and `stats.forget` is called for each id that left it; every change out of `ready` other than `dispose()` (close, ping timeout, `replaced`, `room-closed`, `newRoom()` on the open socket) sets every entry to `"unknown"` and notifies once, until the next server list replaces them; a `room` reply whose token differs from the token stored before it, or that arrives with no token stored, clears the list and every Delay_Stats entry and notifies once with `[]`, and stores the new token and Room_Code; `room.lost` is true only when that new Room answered a `screen-rejoin` or the give-up request in mode `"auto"`.

**Validates: Requirements 4.3, 11.1, 11.7, 11.36, 11.37, 11.47, 11.48**

### Property 42: Game API sends and deliveries

**Example test, not property-based.**

*For any* game call of `sendPrivate(to, p)`, `broadcast(p)`, `lock()`, `unlock()` or `kick(id)`: while `ready` with the socket open, the link writes exactly `private { to, p }`, `broadcast { p }`, `lock`, `unlock` or `kick { id }` during the call and returns `"sent"`; in every other status, or with the socket not open, it writes nothing, queues nothing and returns `"not sent"`. While `ready`, every relayed `event` reaches `onEvent` with its `from`, `p` and `seq`, and every `no-such-player` or `player-away` notice reaches `onNotice` with its id.

**Validates: Requirements 11.49, 11.50, 9.4, 9.5**

### Property 43: End notices stop the screen link

**Example test, not property-based.**

*For any* screen link status, a `replaced` notice on the current socket ends with status `replaced` and a `room-closed` notice ends with status `room-closed` and an empty store; in both cases, *for any* later time and wakes, the link opens no socket until `start()` or `newRoom()` is called. The same notices on an old socket change nothing.

**Validates: Requirements 11.11, 11.21, 11.52**

### Property 44: Screen replace and list order on the server

**Example test, not property-based.**

*For any* Room whose screen socket is still open, a valid `screen-rejoin` from a second connection gives the new connection `room` and `players`, gives the old one `replaced` and `close`, and gives no Player a `screen-away` or `screen-back` notice, also after the old socket's close event. *For any* lobby call that changes the Player list, the screen receives the new `players` list before any message the relay handles after that call.

**Validates: Requirements 4.1, 11.10**

## Error Handling

| Failure | Server does | Client shows |
|---|---|---|
| Message fails the checker (bad JSON, unknown type, bad field, over 4096 B) | Drops it, no state change, keeps the connection (6.4, 14.9) | Nothing |
| Binary frame | Drops it | Nothing |
| Frame over 64 KB (`maxPayload`) | `ws` closes the socket; counted as a Drop | Phone: "Reconnecting…"; screen: reconnects |
| Wrong-role or unlinked message | Drops it, no state change (6.5, 6.13, 6.14) | Nothing |
| Join rejected | `reject` with the first reason in 3.19 order, connection stays open | Join form text from the `join-form.ts` table |
| Rejoin with unknown, foreign, cancelled or expired token | `reject bad-token`, no state change | Phone: join form, room code filled in, token deleted (10.11) |
| 100 Rooms reached | `reject server-full`, no token | Screen: "No free rooms on the server. Try again later." (1.11) |
| Screen token unknown or expired on rejoin | Creates a new Room (11.6) | Screen: new code and QR code |
| `close-room` with a token not matching the linked Room | Drops it (12.12) | Nothing |
| Kick of unknown id | `notice no-such-player` with id (5.8) | Game decides; shell logs it |
| Private to unknown / dropped Player | `notice no-such-player` / `player-away` with id (9.4, 9.5) | Game decides |
| Echo to unknown or dropped Player | Drops it, no notice (13.3) | Nothing |
| Broadcast with no connected Players | Sends nothing, no notice (9.2) | Nothing |
| Phone Drop (closed tab, sleep, network) | Marks dropped, starts 120 s Grace_Period, sends `players` | Screen: "reconnecting" marker; phone: "Reconnecting…", backoff tries |
| Two missed pongs | Terminates the socket; Drop within 15 s of last pong (6.12) | As phone Drop |
| App-level `ping` from any connection | Replies `pong` with the same `n` at once; no state change | Nothing |
| Wake check (connected or screen-away): no `pong` within 1 s | Sees a close, counted as a Drop | Phone closes the socket itself, shows "Reconnecting…", normal backoff and rejoin |
| Silence_Limit (3 s) on a linked phone or screen link, then no `pong` within 1 s | Sees a close, counted as a Drop (if the socket was still open on the server side) | Link closes the socket itself and reconnects with the normal backoff (10.29, 10.30, 11.22, 11.23) |
| `openSocket` throws (bad or blocked URL) | n/a | Phone: reconnect try counts as failed, next try after backoff; join → `join-failed`, page-load rejoin → `rejoin-failed`. Screen: a failed try, next try after backoff with the mode's request; for the give-up request, `room-lost` (10.33, 10.34, 11.24, 11.30) |
| Reconnect try rejected with a reason other than `bad-token` | Sent the `reject` | Phone discards the try, keeps the token, next try after backoff (10.35) |
| Several Wake_Events within 500 ms | n/a | Phone acts on the first only (10.32) |
| Reconnect try hangs (socket opening, or open with no `joined`) for 5 s | Sees a close if the socket had opened | Phone discards the try, counts it as failed, next try after the backoff wait (10.21) |
| Wake while a reconnect try is in flight | Sees a close if the socket had opened | Phone discards the try, counts it as failed, tries again at once (10.9) |
| Join: socket closes, errors or no reply within 5 s | Sees a close if the socket had opened | Phone: join form with room code and name kept, "Could not reach the room, try again." (3.23, 3.24) |
| Page-load rejoin: socket closes, errors or no reply within 5 s | Sees a close if the socket had opened | Phone: join form with the room code filled in; token kept (10.22, 10.23) |
| Phone page torn down (`pagehide`) or Phantom closed | Sees a close, counted as a Drop (Grace_Period starts) | Link disposed: no events, no timers, token kept (10.24–10.28) |
| Event (message, close, error, late `pong`) on an old socket of a link | n/a | Ignored by the socket id guard; the link does not change |
| Phone Grace_Period ends | Removes Player, cancels token, sends `players` | Phone (if still trying): join form after 120 s on its own clock (10.10) |
| Same token used from a second device | Links the new connection, `notice replaced` + close to the old one | Old phone: "You're now playing from another tab or device." |
| Screen Drop | `screen-away` to Players; drops their input and events (11.8) | Phone: screen-away overlay, taps blocked |
| Screen opened in a second tab with the same token | `notice replaced` + close to the old tab, no `screen-away` / `screen-back` to Players (11.10) | Old tab: "shown in another tab", no more rejoins (11.11) |
| Screen try hangs (socket opening, or open with no `room` reply) for 5 s, including `newRoom()` on an open socket | Sees a close if the socket had opened | Screen_Link discards the try, counts it as failed, next try after the backoff wait, same mode (11.25, 11.26) |
| Screen try rejected with a reason other than `server-full` | Sent the `reject` | Screen_Link closes the socket, next try after the backoff wait (11.51) |
| Screen_Link reaches the 120 s give-up with a token stored | Gets one `close-room`; deletes the old Room if it still exists and creates a new one | `room` reply → new code and QR code, plus "Room lost — everyone scan the new code" for 10 s when the mode was `"auto"` (11.37); request fails → "Room lost — start a new room" (11.30, 11.33) |
| Screen_Link reaches the 120 s give-up with no token stored | n/a | "Could not reach the server — try again" with a retry button (11.31, 11.34, 11.35) |
| Wake on the screen while reconnecting or ready | Sees a close if a try in flight had opened | Reconnecting: new try at once; ready: one `ping` (11.38, 11.39) |
| Screen link loses `ready` | n/a | Player list entries show "away" until the next server list (4.11, 11.47) |
| Screen page torn down (`pagehide`) | Sees a close, counted as a Screen Drop (Grace_Period starts) | Screen_Link disposed: no events, no timers, token kept (11.42–11.46) |
| Game sends while the Screen_Link is not `ready` | n/a | Send method returns `"not sent"`, nothing queued (11.50) |
| Screen Grace_Period ends | Deletes the Room, `room-closed` + close to Players within 1 s | Phone: "This room has closed.", token deleted |
| Kicked | `notice kicked` + close, no Grace_Period | Phone: "You were removed by the screen.", token deleted |
| Motion permission refused / API missing | n/a | Phone: "denied" / "not supported", join continues (2.8) |
| Wake lock refused or lost on re-request | n/a | Phone: "denied" for wake lock |
| localStorage / sessionStorage unavailable or broken | n/a | Plays normally; rejoin after reload is not possible |
| `PUBLIC_URL` invalid | Prints an error naming `PUBLIC_URL`, exits with code 1 (1.12) | n/a |
| Static path with `..`, `\0` or bad encoding | 404 / 400; non-GET/HEAD → 405 | Browser error page |
| Unexpected throw inside a lobby call or relay step | Caught per message in `relay.message`, logged once with the type (never the payload or tokens), message dropped, state unchanged | Nothing |

## Testing Strategy

PBT is used where it pays most: the Message_Checker (Properties 1–3), lobby state over step sequences (8, 13, 14), the Send_Loop under timer schedules (19, 20) and the relay's `from` rule (26). Their inputs are large spaces. All other Properties are example tests. UI rendering and real-phone behaviour are covered by example tests and the manual checklist.

### Tools and configuration

- **Versions are placeholders.** The versions in this design (vite, vitest, fast-check, uqr, ws, @types/ws) are not confirmed. The first setup task runs `npm view <pkg> version` for vite, vitest, fast-check, uqr, ws, @types/ws and typescript, and pins the real latest version of each exactly.
- Vitest (placeholder `5.1.0`), run with `vitest --run` (`npm test`). Exit code 0 only when all tests pass (16.10).
- fast-check (placeholder `4.10.2`), pinned exactly in `devDependencies`.
- fast-check runs only for Properties 1, 2, 3, 8, 13, 14, 19, 20 and 26, each with `fc.assert(prop, { numRuns: 100 })`. A failing seed is printed by fast-check and pasted into a regression example.
- Each of those properties is one test, tagged with a comment: `// Feature: lobby-sync, Property 8: Room invariants hold after every step`.
- The other Properties are plain Vitest example tests, named after the Property (`// Feature: lobby-sync, Property 9 (example test)`).
- `tsc --noEmit` runs alongside the tests in CI and before commits.

### Unit and property tests (next to the code)

| File | fast-check properties | Example tests (Properties as examples, plus extra cases) |
|---|---|---|
| `kit/sync/check.test.ts` | 1, 2, 3 | Each rejection reason; 4096/4097 B with multibyte text; `__proto__` type; `ping`/`pong` accepted, `ping` without `n` rejected |
| `kit/sync/send-loop.test.ts` | 19, 20 | Screen-away keeps sending (7.9) |
| `kit/sync/phone-link.test.ts` | none | Properties 21, 30, 31, 32, 33, 34; **silence**: in `connected` and in `screen-away`, nothing arrives → one `ping` at 3 s, close and `reconnecting` at 4 s; a link that answers each `ping` with a `pong` stays connected over 60 s of fake time; an Echo or other message while a ping is pending does not clear it; a wake while a ping is pending sends no second ping and keeps the deadline; no silence timer in `idle`, `joining` or `reconnecting`; **wake filter**: `visibilitychange` + `online` together → one ping / one try; a wake at 499 ms ignored, at 500 ms acted on; **open throws**: reconnect try → next try after backoff; `join()` → `join-failed`; page-load `rejoin()` → `rejoin-failed` with token kept; no `TryTimer` left after a throw; **non-bad-token reject on a reconnect try** → socket closed, token kept, next try after backoff; **give-up with a try in flight** → try socket closed, `ended "gave-up"`, no later try; **close in `screen-away`** → reconnect as from `connected`; dispose cancels the silence timer; `sendEvent` returns "not sent" in `screen-away` and while `reconnecting`; `screen-away` / `screen-back` notices switch the status; no `input` written while `reconnecting`; exactly one `input` with the latest value at the first check after a rejoin; **try hangs then wake**: a try whose socket never opens is discarded by the wake, counted as failed, and a new try starts at once; **try opens but no `joined`**: discarded after 5 s, next try after the next backoff wait; **wake in screen-away** sends a `ping`, no `pong` in 1 s → reconnect; **join/rejoin failure**: close, error and 5 s timeout end with `join-failed` (token store untouched) or `rejoin-failed` (token kept), and a `reject` still keeps the socket; **dispose** in each status: no `leave`, token kept, no events, wake `Cancel` called, no timer left, later calls are no-ops; backoff 250/500/1000/2000/2000; wake skips the wait; give-up at 120 s; kicked / replaced / room-closed / bad-token endings; token store set and delete; **old socket**: a `replaced` notice, any message, an error or a close arriving on an old socket does not end or change the link; **wake check**: pong within 1 s → nothing happens; no pong within 1 s → the link closes that socket and starts the normal reconnect and rejoin; a late pong on an old socket is ignored |
| `kit/sync/screen-link.test.ts` | none | Properties 35–43. **Silence while `ready`**: nothing arrives → `ping` at 3 s, close and `reconnecting` at 4 s, then `screen-rejoin` after backoff; `pong` with the same `n` keeps it `ready`; another message does not clear a pending ping; silence timer cancelled on `replaced`, `room-closed`, `server-full`, `reconnecting` and `newRoom()` on the open socket. **Open throws** for create, close-room, rejoin and a reconnect try → next try after backoff with the mode's request; for the give-up request → `room-lost` / `"gave-up"`. **Hung try** (Property 36): a socket that never opens; a socket that opens with no reply; a `start()` that hangs; a `newRoom()` on an open socket that hangs; each is closed at 5 s and the next try follows the backoff 250/500/1000/2000/2000. **Mode** (Property 37): after `newRoom()` every retry sends `close-room` (or `screen-create` with no token) until a `room` reply; after a linked socket is lost every retry sends `screen-rejoin`. **Give-up** (Property 38): token stored and the `close-room` fails (timeout, close, throw, other reject) → `room-lost` / `"gave-up"`; `server-full` → `server-full`; no token → `room-lost` / `"unreachable"` with no socket opened; a try in flight at 120 s is closed; failed tries and wakes do not move the 120 s; a late try (or the give-up request) that gets a `room` reply with a new token in mode `"auto"` sets `room.lost`, and in mode `"new"` does not; `start("auto")` after `room-lost` starts again. **Other reject** (Property 36): `reject "bad-token"` or an unknown reason on a try → socket closed, next try after backoff. **Wake** (Property 39): while reconnecting with a try in flight → try closed and counted failed, new try in the same call; while waiting → wait skipped; while `ready` → one `ping`, a second wake with a ping pending sends nothing and keeps the deadline; `visibilitychange` + `online` together act once; a wake at 499 ms is ignored and does not move the window, at 500 ms it acts. **Dispose** (Property 40) in each status: no `close-room`, store kept, no listener calls, wake `Cancel` called, no timer left, later calls are no-ops and sends return `"not sent"`. **Players** (Property 41): lists after a join, a leave, a kick and a drop replace the shown list; while away all entries are `"unknown"` with one notify, replaced by the next list; a `room` reply with a new token (or no stored token) notifies once with `[]`; `stats.forget` is called for removed Players and for every Player on a new Room. **Game API** (Property 42): `onEvent` gets `from`, `p` and `seq`; `no-such-player` and `player-away` reach `onNotice` with the id; `sendPrivate`, `broadcast`, `lock`, `unlock` and `kick` write the exact message text and return `"sent"` when `ready`, and write nothing and return `"not sent"` while `connecting`, `reconnecting` or in an end state. **End notices** (Property 43): `replaced` and `room-closed` stop the link, `room-closed` clears the store, no socket opens afterwards. **Old socket**: a `replaced` or `room-closed` notice, any message, or a close arriving on an old socket does not change the status, store or player list; echo sent before `onInput` |
| `kit/sync/delay.test.ts` | none | Properties 24, 25; `resetPending` keeps unreported samples |
| `kit/sync/delay-stats.test.ts` | none | Properties 22, 23; n = 1, 2, 20, 21 ranks |
| `kit/lobby/room-code.test.ts` | none | Property 4; wrap-around probe |
| `kit/lobby/player-name.test.ts` | none | Property 6; "👨‍👩‍👧" = 1 grapheme; 16 emoji over 64 bytes; tab inside name; lone surrogate |
| `kit/lobby/join-limit.test.ts` | none | Property 7; 11th join at 59.9 s rejected, at 60 s allowed |
| `kit/lobby/lobby.test.ts` | 8, 13, 14 | Properties 5, 9, 10, 11, 12, 15, 16, 17, 18, and the lobby half of 44 (screen rejoin with the old screen socket open: `replaced` + `close` to it, no `screen-away` / `screen-back`, and its later `screenDrop` sends nothing); each join reason; kick connected vs dropped; screen rejoin valid / expired / replaced; screen-away after phone rejoin; close-room from a duplicated tab |
| `server/relay.test.ts` | 26 | Properties 27, 28, 29, and the relay half of 44 (a `join` followed by an `input`: the screen outlet gets `players` before the `input`); heartbeat: terminate after 2 missed pongs; effects order (notice before close); `ping` from `none`, phone and screen connections gets `pong` with the same `n`, changes no state and adds no join-limit entry; the `pong` is sent inside the same `message()` call, before it returns (6.16) |
| `server/config.test.ts` | none | `PUBLIC_URL` table: unset, `https://x/`, `https://x///`, `ftp://x`, `x.com` |
| `server/static-files.test.ts` | none | `/`, `/phone`, `/phone/`, `..`, `%00`, bad `%`, POST, MIME and cache headers |

fast-check generators live in `kit/lobby/test-arbitraries.ts` and `kit/sync/test-arbitraries.ts` (test-only files, excluded from the client bundles). Number generators exclude `-0`, `NaN` and infinities for valid messages. Lobby step generators use small pools so that collisions (same name, same Room, stale tokens) happen often.

### Integration tests (`tests/`)

- `tests/helpers/test-server.ts` calls `startServer({ port: 0, publicUrl: null, now: clock.now })` with a manual clock, and returns `{ url, clock, tickNow, close }`. `afterEach` closes every Phantom and fake screen and awaits `server.close()`, whether the test passed or failed (16.9).
- Grace_Period expiry: advance the manual clock by 120 s, call `tickNow()`, then assert. No real waiting (16.8).
- `tests/helpers/fake-screen.ts` speaks only screen message types and records what it receives.
- Every test sets `{ timeout: 10_000 }`; `Phantom.waitFor` defaults to 2 s.

| File | Covers |
|---|---|
| `join.test.ts` | Join and player list; "bad name"; "name taken"; lock then join → "room locked", rejoin still works; kick → "kicked" and close |
| `rejoin.test.ts` | Phone drop → rejoin same id/name/slot; expiry → "bad token"; screen reload → same Room, "screen-away" then "screen-back"; screen expiry → "room-closed" |
| `relay.test.ts` | Private to one of 3 Phantoms reaches only it (Property 27 end to end); broadcast to all connected; echo reaches the sender and produces a Delay_Sample; input/event arrive with server-set `from` |
| `imports.test.ts` | Parses every `.ts` import outside `node_modules` and `dist`: no `kit/` → `games/`; nothing outside `spike/` → `spike/`; `kit/lobby` has no side-effect globals (`Date.now`, `performance.now`, `Math.random`, `crypto`, `setTimeout`, `setInterval`, `document`, `window`); the full dependency table in "Dependency rules"; relative imports end in `.ts` |

### Manual checklist: real phones over cloudflared

Run `npm run build && npm start`, then `cloudflared tunnel --url http://localhost:3000`, and open the tunnel URL on the screen. Use one iPhone (Safari) and one Android phone (Chrome), plus two more phones of any kind for the 4-phone check.

1. Screen shows the Room_Code, a QR code, no localhost or HTTPS warning, and "No players yet".
2. Scan the QR code on each phone. The room code is filled in.
3. "Touch to start": iPhone shows the motion permission prompt; both phones show "granted" for motion and wake lock. Deny on a second try → "denied", join still works.
4. Join with names including an emoji. Names appear in Slot order. A duplicate name in other case → "Someone already has that name."
5. Lock the iPhone screen for 30 s, unlock. Phone shows "Reconnecting…" then returns with the same name and Slot; the screen marker appears and goes away.
6. Same on Android with the app switched away for 30 s.
7. Reload the screen tab. Phones show the screen-away overlay, then it clears; same Room_Code.
8. Kick one phone → "You were removed by the screen."; reload that phone → join form.
9. Delay check with 4 phones joined and moving the test pad for 60 s, `?debug=1` on the screen: every phone shows about 30 msg/s, **median < 50 ms and p95 < 100 ms**. Record the numbers in the PR.
10. Phone screen stays on for 2 minutes without touching it (wake lock).
11. Turn the screen laptop's Wi-Fi off for 10 s and on again. The player list shows "away" markers, then the same Room_Code returns with the real statuses.
12. Stop the server for over 2 minutes with the screen open. The screen shows "Room lost — start a new room" (a token was stored). Start the server, press "New room": a new code and QR code appear.

## Decisions

The user confirmed all 27 decisions below. Items 1 and 2 are not in the requirements yet; the requirements update for them is handled separately.

1. **Names with lone surrogates** are rejected as "bad name" (not stated in the requirements).
2. **Screen auto-reconnects** after a network blip with `screen-rejoin`, same backoff as phones. Now in the requirements (11.19–11.20). The earlier "no give-up" is replaced by the 120 s give-up of Decision 29.
3. **Name comparison** uses `toLowerCase()` with no Unicode normalisation, so composed and decomposed "é" are different names.
4. **"too many tries" rejections count** toward the join limit, so a client that keeps retrying stays blocked.
5. **Rejoin returns the same Rejoin_Token** (no rotation).
6. **Input and event `seq` counters belong to the Player**: kept across reconnects, reset only on a new join.
7. **A second `join`/`rejoin` on a linked phone connection, or a second `screen-create`/`screen-rejoin` on a linked screen connection, is dropped.**
8. **`close-room` from a duplicated tab**: the other tab gets `notice room-closed`, is closed, and clears its stored token.
9. **QR library**: `uqr` 0.1.3 (zero deps, MIT), drawn on a canvas. `qrcode` 1.5.4 was the alternative.
10. **Grace_Period override**: `emptyLobby({ graceMs })` and `startServer({ graceMs })` for tests only; production is always 120 s. Tests prefer the manual clock.
11. **Server clock** is `performance.now` (monotonic), not `Date.now`.
12. **Oversize frames**: 4097 B–64 KB are dropped with the connection kept open; over 64 KB `ws` closes the socket.
13. **No Origin check on `/ws`**, since there are no cookies or ambient credentials.
14. **`?new=1` is removed** with `history.replaceState` after use, so a reload rejoins the new Room.
15. **`clients/phone/test-pad.ts`** (tilt or drag pad, A/B buttons) is a placeholder, deleted when `kit/inputs` lands.
16. **Vite setup**: root `clients`, `build.rolldownOptions`, `allowedHosts: [".trycloudflare.com"]`, dev middleware serving the screen at `/`. Pinned `vite`, `ws` and `@types/ws` versions are placeholders (see "Tools and configuration").
17. **Send_Loop guard** of 31 sends per 1000 ms on top of the 1000/30 ms timer.
18. **`resetPending` keeps unreported Delay_Samples**; only pending `seq` entries are cleared.
19. **Room_Code generation**: uint32 mod 24⁴, then +1 linear probe on collision (pure, no extra random bytes).
20. **No `bool` field kind** in the schema until a message needs one (Requirement 14.1 lists boolean).
21. **Per-message catch in `relay.message`**: an unexpected throw drops that message, keeps the state, and logs only the type.
22. **Test tooling**: Vitest and fast-check, pinned exactly at the versions found by the first setup task; property generators exclude `-0` (JSON turns it into `0`).
23. **Try_Time_Limit**: `TRY_TIMEOUT_MS = 5000` in `phone-link.ts`. Each join, page-load rejoin and reconnect try arms it when it opens its socket; `joined` (or `reject` for join and page-load rejoin) cancels it. A timed-out reconnect try goes through the normal `failTry` path and backoff.
24. **Wake during a reconnect try**: the try in flight is discarded and counted as failed (backoff index moves on), and a new try starts at once. `closedAt` is not reset.
25. **Wake ping in `screen-away`** as well as `connected`, with the same 1 s timeout and reconnect path.
26. **Join and page-load rejoin failures end the link** with `"join-failed"` (token store untouched) or `"rejoin-failed"` (token kept), replacing the silent `joining → idle`. The Phone_Client shows the join form: with room code and name kept and "Could not reach the room, try again." after `join-failed`, with the room code filled in after `rejoin-failed`.
27. **`PhoneLink.dispose()`**: removes the wake listener, cancels all timers, stops the Send_Loop, closes the socket without `leave`, keeps the token, emits nothing, and makes every later call a no-op. Called on `pagehide` by the Phone_Client and by `Phantom.close()`.

The decisions below come with the Screen_Link update (Requirements 4.1–4.11, 11.7–11.52) and are proposed for confirmation:

28. **Screen_Link reuses the phone link's constants** (`TRY_TIMEOUT_MS`, `RECONNECT_DELAYS_MS`, `GIVE_UP_MS`, `SILENCE_MS`, `PING_TIMEOUT_MS`, `WAKE_DEBOUNCE_MS`) by importing them from `phone-link.ts`, and gets wakes through an `onWake(fn): Cancel` dep with the same browser wiring as the phone.
29. **One give-up clock** (`GIVE_UP_MS`) restarted only by `start()` / `newRoom()` and by the loss of a linked socket, cancelled by a `room` reply. At 120 s: one `close-room` give-up request if a token is stored, else `room-lost` / `"unreachable"`. A failed give-up request ends with `room-lost` / `"gave-up"`.
30. **The mode lives on the link.** `"new"` from `start("new")` / `newRoom()` until a `room` reply, otherwise `"auto"`. Every try asks the same helper for its request, so a New room request never rejoins the old Room on a retry.
31. **Room-lost signals are fields, not events**: `room.lost` (for the 10 s "everyone scan the new code" message), `status: "room-lost"` with `lostReason: "gave-up" | "unreachable"`, and the retry button calls `start("auto")`.
32. **`"unknown"` is a Screen_Link-only status.** The server never sends it. Leaving `ready` keeps Delay_Stats (a rejoin to the same Room continues them); a new Room clears them.
33. **Send methods return `"sent" | "not sent"`**, matching `PhoneLink.sendEvent`. Nothing is queued while not `ready`.
34. **Wakes during the give-up request or while `connecting` do nothing** beyond passing the 500 ms filter, so the give-up request gets its full Try_Time_Limit.
