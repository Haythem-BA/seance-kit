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
