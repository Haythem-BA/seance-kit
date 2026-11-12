// Pure lobby state: rooms, players, tokens and connection links.
// Every function takes the state, the time and random bytes as arguments and
// returns a new state plus an ordered list of effects. No timers, clocks,
// Math.random, crypto, network or DOM here (Requirement 15.1).

import type { ConnId, Ms, PlayerId, ServerMsg } from "../sync/messages.ts";
import { tryJoin } from "./join-limit.ts";
import type { JoinTries } from "./join-limit.ts";
import { checkName } from "./player-name.ts";
import { makeRoomCode } from "./room-code.ts";
import { makeToken, TOKEN_BYTES } from "./token.ts";

// --- Constants ---------------------------------------------------------

export const GRACE_MS = 120_000;
export const MAX_ROOMS = 100;
export const MAX_PLAYERS = 8;
/** 16 bytes for a token + 4 for a Room_Code. Callers pass exactly this many. */
export const RANDOM_BYTES = 20;

// --- Data model --------------------------------------------------------

/** 4 letters from CODE_ALPHABET, stored uppercase. */
export type RoomCode = string;
export type Slot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

export type Link =
  | { st: "connected"; conn: ConnId }
  | { st: "dropped"; since: Ms }; // time the server detected the Drop

export type Player = {
  id: PlayerId; // from LobbyState.nextPlayerId, never reused
  name: string; // trimmed
  nameKey: string; // name.toLowerCase(), for uniqueness
  slot: Slot; // lowest free at join
  token: string; // Rejoin_Token, also a key in rejoinTokens
  link: Link;
};

export type Room = {
  code: RoomCode;
  screenToken: string; // also a key in screenTokens
  screen: Link; // dropped: the Room is in the Screen's Grace_Period
  state: "open" | "locked";
  players: readonly Player[]; // sorted by slot, length <= MAX_PLAYERS, dropped Players included
};

export type ConnRecord =
  | { kind: "screen"; room: RoomCode | null } // null: rejected "server-full" or Room closed
  | {
      kind: "phone";
      player: { room: RoomCode; id: PlayerId } | null;
      joinTries: JoinTries;
    };
// A connection with no record has kind "none".

export type LobbyState = {
  rooms: ReadonlyMap<RoomCode, Room>;
  screenTokens: ReadonlyMap<string, RoomCode>; // Screen_Token index
  rejoinTokens: ReadonlyMap<string, { room: RoomCode; id: PlayerId }>; // Rejoin_Token index
  conns: ReadonlyMap<ConnId, ConnRecord>;
  nextPlayerId: PlayerId; // starts at 1
  graceMs: Ms; // GRACE_MS unless a test sets it
};

// --- Results -----------------------------------------------------------

export type Effect =
  | { do: "send"; conn: ConnId; msg: ServerMsg }
  | { do: "close"; conn: ConnId };

export type Result = { state: LobbyState; effects: readonly Effect[] };

// --- Construction and queries -----------------------------------------

export function emptyLobby(config?: { graceMs?: Ms }): LobbyState {
  return {
    rooms: new Map(),
    screenTokens: new Map(),
    rejoinTokens: new Map(),
    conns: new Map(),
    nextPlayerId: 1,
    graceMs: config?.graceMs ?? GRACE_MS,
  };
}

/** Kind of a connection. A connection with no record is "none". */
export function connKind(s: LobbyState, conn: ConnId): "none" | "screen" | "phone" {
  return s.conns.get(conn)?.kind ?? "none";
}

// --- Shared helpers ----------------------------------------------------

/**
 * The `players` effect for a Room: the full Player list to the Room's screen.
 * Only `id`, `name`, `slot` and `st` per entry, so no tokens leave the lobby.
 * Returns no effect when the screen is not connected.
 */
export function playersEffects(room: Room): readonly Effect[] {
  if (room.screen.st !== "connected") return [];
  return [
    {
      do: "send",
      conn: room.screen.conn,
      msg: {
        type: "players",
        list: room.players.map((p) => ({
          id: p.id,
          name: p.name,
          slot: p.slot,
          st: p.link.st,
        })),
      },
    },
  ];
}

// --- Screen requests ---------------------------------------------------

/**
 * Create a Room for a screen connection (Requirements 1.1, 1.3, 1.9, 1.10, 4.7).
 *
 * `rand` holds RANDOM_BYTES bytes: bytes 0..15 make the Screen_Token and
 * bytes 16..19 make the Room_Code. Throws RangeError if fewer are passed.
 *
 * - Success: a new Room in the open state with 0 Players, linked to `conn`.
 *   Effects: `room` (without `base`, the relay adds it when PUBLIC_URL is
 *   set) and an empty `players` list, both to `conn`.
 * - At MAX_ROOMS Rooms (Rooms whose screen is dropped count too): no Room,
 *   no token, `reject server-full` to `conn`. `conn` is still marked as a
 *   screen connection, linked to no Room, and rooms and token indexes are
 *   the same objects as in `s`.
 * - If `conn` is already the connected screen of an existing Room, nothing
 *   happens: a second Room would leave the first one linked to a connection
 *   that points elsewhere. Callers that replace a Room (`closeRoom`,
 *   `screenRejoin` with an expired token) delete it first.
 */
export function createRoom(s: LobbyState, conn: ConnId, _now: Ms, rand: Uint8Array): Result {
  if (rand.length < RANDOM_BYTES) {
    throw new RangeError(`createRoom needs ${RANDOM_BYTES} random bytes, got ${rand.length}`);
  }

  const current = s.conns.get(conn);
  if (current?.kind === "screen" && current.room !== null) {
    const linked = s.rooms.get(current.room);
    if (linked?.screen.st === "connected" && linked.screen.conn === conn) {
      return { state: s, effects: [] };
    }
  }

  if (s.rooms.size >= MAX_ROOMS) {
    const conns = new Map(s.conns);
    conns.set(conn, { kind: "screen", room: null });
    return {
      state: { ...s, conns },
      effects: [{ do: "send", conn, msg: { type: "reject", r: "server-full" } }],
    };
  }

  const screenToken = makeToken(rand.subarray(0, TOKEN_BYTES));
  const code = makeRoomCode(rand.subarray(TOKEN_BYTES, RANDOM_BYTES), (c) => s.rooms.has(c));
  const room: Room = {
    code,
    screenToken,
    screen: { st: "connected", conn },
    state: "open",
    players: [],
  };

  const rooms = new Map(s.rooms);
  rooms.set(code, room);
  const screenTokens = new Map(s.screenTokens);
  screenTokens.set(screenToken, code);
  const conns = new Map(s.conns);
  conns.set(conn, { kind: "screen", room: code });

  return {
    state: { ...s, rooms, screenTokens, conns },
    effects: [
      { do: "send", conn, msg: { type: "room", room: code, tok: screenToken } },
      ...playersEffects(room),
    ],
  };
}

// --- Phone requests ----------------------------------------------------

/**
 * Join a Room from a phone connection (Requirements 3.2 to 3.5, 3.10, 3.12 to
 * 3.14, 3.16, 3.17, 3.19, 3.20, 4.1).
 *
 * `rand` needs at least TOKEN_BYTES bytes; the first 16 make the Rejoin_Token.
 * Throws RangeError if fewer are passed.
 *
 * Checks run in this order and the first failure is the only reply:
 * `too-many-tries`, `no-such-room`, `room-locked`, `room-full`, `bad-name`,
 * `name-taken`. The Room_Code matches case-insensitively. Name uniqueness
 * counts connected and dropped Players. The Slot is the lowest free one from
 * 1 to MAX_PLAYERS; Slots of dropped Players count as taken.
 *
 * - The call marks `conn` as a phone, rejected or not, and records the try in
 *   its join list. That is the only state change on a rejection: `rooms`
 *   and `rejoinTokens` are the same objects as in `s`, no token is issued and
 *   the connection stays open.
 * - Success: a new connected Player, a token index entry, and the link on
 *   `conn`. Effects: `joined` to `conn`, then `players` to the screen (only
 *   when it is connected).
 * - A connection that is a screen, or a phone already linked to a Player,
 *   gets no reply and no state change (a second Player on one connection
 *   would leave the first one linked to a connection that points elsewhere).
 */
export function join(
  s: LobbyState,
  conn: ConnId,
  room: string,
  name: string,
  now: Ms,
  rand: Uint8Array,
): Result {
  if (rand.length < TOKEN_BYTES) {
    throw new RangeError(`join needs at least ${TOKEN_BYTES} random bytes, got ${rand.length}`);
  }

  const current = s.conns.get(conn);
  if (current?.kind === "screen") return { state: s, effects: [] };
  if (current?.kind === "phone" && current.player !== null) {
    const linked = s.rooms.get(current.player.room)?.players.find((p) => p.id === current.player?.id);
    if (linked?.link.st === "connected" && linked.link.conn === conn) {
      return { state: s, effects: [] };
    }
  }

  const limit = tryJoin(current?.kind === "phone" ? current.joinTries : [], now);

  const reject = (r: Extract<ServerMsg, { type: "reject" }>["r"]): Result => {
    const conns = new Map(s.conns);
    conns.set(conn, { kind: "phone", player: null, joinTries: limit.tries });
    return {
      state: { ...s, conns },
      effects: [{ do: "send", conn, msg: { type: "reject", r } }],
    };
  };

  if (!limit.allowed) return reject("too-many-tries");

  const target = s.rooms.get(room.toUpperCase());
  if (target === undefined) return reject("no-such-room");
  if (target.state === "locked") return reject("room-locked");
  if (target.players.length >= MAX_PLAYERS) return reject("room-full");

  const checked = checkName(name);
  if (!checked.ok) return reject("bad-name");
  if (target.players.some((p) => p.nameKey === checked.key)) return reject("name-taken");

  let slot = 1;
  while (target.players.some((p) => p.slot === slot)) slot += 1;

  const id = s.nextPlayerId;
  const token = makeToken(rand.subarray(0, TOKEN_BYTES));
  const player: Player = {
    id,
    name: checked.name,
    nameKey: checked.key,
    slot: slot as Slot,
    token,
    link: { st: "connected", conn },
  };
  const updated: Room = {
    ...target,
    players: [...target.players, player].sort((a, b) => a.slot - b.slot),
  };

  const rooms = new Map(s.rooms);
  rooms.set(updated.code, updated);
  const rejoinTokens = new Map(s.rejoinTokens);
  rejoinTokens.set(token, { room: updated.code, id });
  const conns = new Map(s.conns);
  conns.set(conn, {
    kind: "phone",
    player: { room: updated.code, id },
    joinTries: limit.tries,
  });

  return {
    state: { ...s, rooms, rejoinTokens, conns, nextPlayerId: id + 1 },
    effects: [
      {
        do: "send",
        conn,
        msg: { type: "joined", room: updated.code, id, name: player.name, slot: player.slot, tok: token },
      },
      ...playersEffects(updated),
    ],
  };
}

// --- Lock, unlock, kick and leave -------------------------------------

/** The Room whose connected screen is `conn`, or undefined. */
function roomOfScreen(s: LobbyState, conn: ConnId): Room | undefined {
  const rec = s.conns.get(conn);
  if (rec?.kind !== "screen" || rec.room === null) return undefined;
  const room = s.rooms.get(rec.room);
  if (room?.screen.st !== "connected" || room.screen.conn !== conn) return undefined;
  return room;
}

/**
 * Remove `player` from `room`: frees its Slot and name, cancels its
 * Rejoin_Token and, when it is connected, unlinks its connection record in
 * the same call (so a later `drop` for that connection starts no
 * Grace_Period). The connection record stays a phone record with its join
 * list, so the phone can join again on the same connection.
 */
function removePlayer(s: LobbyState, room: Room, player: Player): { state: LobbyState; room: Room } {
  const updated: Room = { ...room, players: room.players.filter((p) => p.id !== player.id) };
  const rooms = new Map(s.rooms);
  rooms.set(updated.code, updated);
  const rejoinTokens = new Map(s.rejoinTokens);
  rejoinTokens.delete(player.token);

  let conns = s.conns;
  if (player.link.st === "connected") {
    const rec = s.conns.get(player.link.conn);
    if (rec?.kind === "phone" && rec.player?.room === room.code && rec.player.id === player.id) {
      const next = new Map(s.conns);
      next.set(player.link.conn, { kind: "phone", player: null, joinTries: rec.joinTries });
      conns = next;
    }
  }

  return { state: { ...s, rooms, rejoinTokens, conns }, room: updated };
}

function setRoomState(s: LobbyState, conn: ConnId, next: Room["state"]): Result {
  const room = roomOfScreen(s, conn);
  if (room === undefined || room.state === next) return { state: s, effects: [] };
  const rooms = new Map(s.rooms);
  rooms.set(room.code, { ...room, state: next });
  return { state: { ...s, rooms }, effects: [] };
}

/**
 * Put the screen's Room in the locked state (Requirements 5.1, 4.1).
 * Idempotent: on a locked Room, or from a connection that is not the
 * connected screen of a Room, the same state object comes back.
 */
export function lock(s: LobbyState, conn: ConnId): Result {
  return setRoomState(s, conn, "locked");
}

/** Put the screen's Room in the open state (Requirements 5.2, 4.1). Idempotent like `lock`. */
export function unlock(s: LobbyState, conn: ConnId): Result {
  return setRoomState(s, conn, "open");
}

/**
 * Remove a Player, connected or dropped (Requirements 5.3, 5.4, 5.8, 4.1).
 *
 * - Player in the Room: removed, Slot and name freed, token cancelled.
 *   Effects: `kicked` and `close` to the Player's connection when it is
 *   connected (no Grace_Period, the connection is unlinked in this call),
 *   then `players` to the screen.
 * - Id not in the Room: `notice no-such-player` with `id` to `conn`, and the
 *   same state object comes back.
 * - `conn` is not the connected screen of a Room: nothing happens.
 */
export function kick(s: LobbyState, conn: ConnId, id: PlayerId): Result {
  const room = roomOfScreen(s, conn);
  if (room === undefined) return { state: s, effects: [] };

  const player = room.players.find((p) => p.id === id);
  if (player === undefined) {
    return {
      state: s,
      effects: [{ do: "send", conn, msg: { type: "notice", n: "no-such-player", id } }],
    };
  }

  const removed = removePlayer(s, room, player);
  const effects: Effect[] = [];
  if (player.link.st === "connected") {
    effects.push({ do: "send", conn: player.link.conn, msg: { type: "notice", n: "kicked" } });
    effects.push({ do: "close", conn: player.link.conn });
  }
  effects.push(...playersEffects(removed.room));
  return { state: removed.state, effects };
}

/**
 * A Player leaves for good (Requirements 5.7, 5.9, 4.1). The Player is
 * removed, Slot and name freed, token cancelled, and the connection is
 * unlinked and closed with no Grace_Period. Effects: `players` to the screen,
 * then `close` to `conn`. A connection that is not linked to a connected
 * Player gets no reply and no state change.
 */
export function leave(s: LobbyState, conn: ConnId): Result {
  const rec = s.conns.get(conn);
  if (rec?.kind !== "phone" || rec.player === null) return { state: s, effects: [] };

  const room = s.rooms.get(rec.player.room);
  const id = rec.player.id;
  const player = room?.players.find((p) => p.id === id);
  if (room === undefined || player === undefined) return { state: s, effects: [] };
  if (player.link.st !== "connected" || player.link.conn !== conn) return { state: s, effects: [] };

  const removed = removePlayer(s, room, player);
  return {
    state: removed.state,
    effects: [...playersEffects(removed.room), { do: "close", conn }],
  };
}

// --- Drop and rejoin ---------------------------------------------------

/**
 * A phone connection (or a connection with no kind) closed (Requirements
 * 10.1, 4.1, 15.5).
 *
 * - The connection record is always forgotten.
 * - When the record is linked to a Player whose link is still this
 *   connection, the Player becomes `dropped since now`. Slot, name and token
 *   stay. Effect: `players` to the screen (only when it is connected).
 * - An unlinked record (after `kick`, `leave` or a `replaced` rejoin) starts
 *   no Grace_Period and sends nothing.
 * - A screen connection or an unknown connection: nothing happens (screens
 *   use `screenDrop`).
 */
export function drop(s: LobbyState, conn: ConnId, now: Ms): Result {
  const rec = s.conns.get(conn);
  if (rec === undefined || rec.kind === "screen") return { state: s, effects: [] };

  const conns = new Map(s.conns);
  conns.delete(conn);

  if (rec.kind === "phone" && rec.player !== null) {
    const id = rec.player.id;
    const room = s.rooms.get(rec.player.room);
    const player = room?.players.find((p) => p.id === id);
    if (room !== undefined && player?.link.st === "connected" && player.link.conn === conn) {
      const updated: Room = {
        ...room,
        players: room.players.map((p) =>
          p.id === id ? { ...p, link: { st: "dropped" as const, since: now } } : p,
        ),
      };
      const rooms = new Map(s.rooms);
      rooms.set(updated.code, updated);
      return { state: { ...s, rooms, conns }, effects: playersEffects(updated) };
    }
  }

  return { state: { ...s, conns }, effects: [] };
}

/**
 * Rejoin a Room with a Rejoin_Token (Requirements 10.1 to 10.3, 10.13, 10.15,
 * 10.17, 11.14, 15.5, 15.6, 5.6, 4.1).
 *
 * Not rate-limited and accepted while the Room is locked. The Room_Code
 * matches case-insensitively.
 *
 * - `reject bad-token` when the token was never issued, is cancelled (kick,
 *   leave, expiry), belongs to another Room, or its Player is dropped and
 *   `now - since >= graceMs`. A Room_Code with no Room gives `bad-token` too.
 *   `conn` is marked as a phone and keeps its join list; nothing else
 *   changes (`rooms` and `rejoinTokens` are the same objects as in `s`).
 * - Success: the same Player (id, name, Slot, token) is linked to `conn`.
 *   Effects: `joined` to `conn`; `screen-away` to `conn` when the screen is
 *   not connected; `players` to the screen (only when it is connected); then,
 *   when the Player was connected on another connection, `replaced` and
 *   `close` to that connection. The old connection is unlinked in this call,
 *   so its later `drop` starts no Grace_Period.
 * - A screen connection, or a phone already linked to a connected Player on
 *   this connection, gets no reply and no state change.
 */
export function rejoin(s: LobbyState, conn: ConnId, room: string, tok: string, now: Ms): Result {
  const current = s.conns.get(conn);
  if (current?.kind === "screen") return { state: s, effects: [] };
  if (current?.kind === "phone" && current.player !== null) {
    const linked = s.rooms.get(current.player.room)?.players.find((p) => p.id === current.player?.id);
    if (linked?.link.st === "connected" && linked.link.conn === conn) {
      return { state: s, effects: [] };
    }
  }

  const joinTries = current?.kind === "phone" ? current.joinTries : [];

  const refuse = (): Result => {
    const conns = new Map(s.conns);
    conns.set(conn, { kind: "phone", player: null, joinTries });
    return {
      state: { ...s, conns },
      effects: [{ do: "send", conn, msg: { type: "reject", r: "bad-token" } }],
    };
  };

  const entry = s.rejoinTokens.get(tok);
  if (entry === undefined || entry.room !== room.toUpperCase()) return refuse();
  const target = s.rooms.get(entry.room);
  const player = target?.players.find((p) => p.id === entry.id);
  if (target === undefined || player === undefined || player.token !== tok) return refuse();
  if (player.link.st === "dropped" && now - player.link.since >= s.graceMs) return refuse();

  const oldConn = player.link.st === "connected" && player.link.conn !== conn ? player.link.conn : null;

  const updated: Room = {
    ...target,
    players: target.players.map((p) =>
      p.id === player.id ? { ...p, link: { st: "connected" as const, conn } } : p,
    ),
  };
  const rooms = new Map(s.rooms);
  rooms.set(updated.code, updated);

  const conns = new Map(s.conns);
  if (oldConn !== null) {
    const old = s.conns.get(oldConn);
    if (old?.kind === "phone" && old.player?.room === target.code && old.player.id === player.id) {
      conns.set(oldConn, { kind: "phone", player: null, joinTries: old.joinTries });
    }
  }
  conns.set(conn, { kind: "phone", player: { room: target.code, id: player.id }, joinTries });

  const effects: Effect[] = [
    {
      do: "send",
      conn,
      msg: { type: "joined", room: target.code, id: player.id, name: player.name, slot: player.slot, tok: player.token },
    },
  ];
  if (updated.screen.st !== "connected") {
    effects.push({ do: "send", conn, msg: { type: "notice", n: "screen-away" } });
  }
  effects.push(...playersEffects(updated));
  if (oldConn !== null) {
    effects.push({ do: "send", conn: oldConn, msg: { type: "notice", n: "replaced" } });
    effects.push({ do: "close", conn: oldConn });
  }

  return { state: { ...s, rooms, conns }, effects };
}

// --- Screen drop and rejoin --------------------------------------------

/**
 * Delete a Room whose screen is not connected: the Room, its Screen_Token and
 * every Rejoin_Token are cancelled, and every connected Player's connection is
 * unlinked in the same call. Effects: `room-closed` then `close` to each
 * connected Player, in slot order (Requirements 12.1, 12.3).
 */
function deleteAwayRoom(s: LobbyState, room: Room): Result {
  const rooms = new Map(s.rooms);
  rooms.delete(room.code);
  const screenTokens = new Map(s.screenTokens);
  screenTokens.delete(room.screenToken);
  const rejoinTokens = new Map(s.rejoinTokens);
  const conns = new Map(s.conns);
  const effects: Effect[] = [];

  for (const player of room.players) {
    rejoinTokens.delete(player.token);
    if (player.link.st !== "connected") continue;
    const rec = s.conns.get(player.link.conn);
    if (rec?.kind === "phone" && rec.player?.room === room.code && rec.player.id === player.id) {
      conns.set(player.link.conn, { kind: "phone", player: null, joinTries: rec.joinTries });
    }
    effects.push({ do: "send", conn: player.link.conn, msg: { type: "notice", n: "room-closed" } });
    effects.push({ do: "close", conn: player.link.conn });
  }

  return { state: { ...s, rooms, screenTokens, rejoinTokens, conns }, effects };
}

/**
 * A screen connection closed (Requirements 11.2, 11.3, 4.6).
 *
 * - The connection record is always forgotten.
 * - When `conn` is the connected screen of a Room, the Room's screen becomes
 *   `dropped since now`. The Room keeps its Players, state, tokens and the
 *   Players' connections. Effects: `screen-away` to each connected Player.
 * - An unlinked screen record (after a `replaced` rejoin, a closed Room or a
 *   `server-full` rejection) starts no Grace_Period and sends nothing.
 * - A phone connection or an unknown connection: nothing happens (phones use
 *   `drop`).
 */
export function screenDrop(s: LobbyState, conn: ConnId, now: Ms): Result {
  if (s.conns.get(conn)?.kind !== "screen") return { state: s, effects: [] };

  const conns = new Map(s.conns);
  conns.delete(conn);

  const room = roomOfScreen(s, conn);
  if (room === undefined) return { state: { ...s, conns }, effects: [] };

  const updated: Room = { ...room, screen: { st: "dropped", since: now } };
  const rooms = new Map(s.rooms);
  rooms.set(updated.code, updated);

  const effects: Effect[] = [];
  for (const player of updated.players) {
    if (player.link.st === "connected") {
      effects.push({ do: "send", conn: player.link.conn, msg: { type: "notice", n: "screen-away" } });
    }
  }
  return { state: { ...s, rooms, conns }, effects };
}

/**
 * Rejoin a Room with a Screen_Token (Requirements 11.5, 11.6, 11.10, 4.8).
 * `rand` is passed to `createRoom` on the fallback path (RANDOM_BYTES bytes).
 *
 * - Valid token (known, and the screen is connected or dropped for less than
 *   `graceMs`): `conn` becomes the Room's screen. Effects: `room` and the
 *   current `players` to `conn`; then, when the screen was away, `screen-back`
 *   to each connected Player; or, when the previous screen connection was
 *   still open, `replaced` and `close` to it and no away/back notices. The
 *   old connection is unlinked in this call, so its later `screenDrop` starts
 *   no Grace_Period.
 * - Unknown token, or a dropped screen with `now - since >= graceMs`: an
 *   expired Room is deleted (`room-closed` + `close` to its connected
 *   Players, tokens cancelled, as in `tick`), then `createRoom` runs for
 *   `conn` (a new Room, or `reject server-full`).
 * - A phone connection, or a connection that is already the connected screen
 *   of a Room, gets no reply and no state change (it would stay linked to
 *   two Rooms).
 */
export function screenRejoin(s: LobbyState, conn: ConnId, tok: string, now: Ms, rand: Uint8Array): Result {
  if (s.conns.get(conn)?.kind === "phone") return { state: s, effects: [] };
  if (roomOfScreen(s, conn) !== undefined) return { state: s, effects: [] };

  const code = s.screenTokens.get(tok);
  const room = code === undefined ? undefined : s.rooms.get(code);

  if (room === undefined || room.screenToken !== tok) return createRoom(s, conn, now, rand);

  if (room.screen.st === "dropped" && now - room.screen.since >= s.graceMs) {
    const deleted = deleteAwayRoom(s, room);
    const created = createRoom(deleted.state, conn, now, rand);
    return { state: created.state, effects: [...deleted.effects, ...created.effects] };
  }

  const oldConn = room.screen.st === "connected" ? room.screen.conn : null;
  const updated: Room = { ...room, screen: { st: "connected", conn } };
  const rooms = new Map(s.rooms);
  rooms.set(updated.code, updated);

  const conns = new Map(s.conns);
  if (oldConn !== null) {
    const old = s.conns.get(oldConn);
    if (old?.kind === "screen" && old.room === updated.code) {
      conns.set(oldConn, { kind: "screen", room: null });
    }
  }
  conns.set(conn, { kind: "screen", room: updated.code });

  const effects: Effect[] = [
    { do: "send", conn, msg: { type: "room", room: updated.code, tok: updated.screenToken } },
    ...playersEffects(updated),
  ];
  if (oldConn === null) {
    for (const player of updated.players) {
      if (player.link.st === "connected") {
        effects.push({ do: "send", conn: player.link.conn, msg: { type: "notice", n: "screen-back" } });
      }
    }
  } else {
    effects.push({ do: "send", conn: oldConn, msg: { type: "notice", n: "replaced" } });
    effects.push({ do: "close", conn: oldConn });
  }

  return { state: { ...s, rooms, conns }, effects };
}
