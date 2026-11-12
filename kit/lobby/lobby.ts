// Pure lobby state: rooms, players, tokens and connection links.
// Every function takes the state, the time and random bytes as arguments and
// returns a new state plus an ordered list of effects. No timers, clocks,
// Math.random, crypto, network or DOM here (Requirement 15.1).

import type { ConnId, Ms, PlayerId, ServerMsg } from "../sync/messages.ts";
import type { JoinTries } from "./join-limit.ts";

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
