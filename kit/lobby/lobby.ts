// Pure lobby state: rooms, players, tokens and connection links.
// Every function takes the state, the time and random bytes as arguments and
// returns a new state plus an ordered list of effects. No timers, clocks,
// Math.random, crypto, network or DOM here (Requirement 15.1).

import type { ConnId, Ms, PlayerId, ServerMsg } from "../sync/messages.ts";
import type { JoinTries } from "./join-limit.ts";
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
