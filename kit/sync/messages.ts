// Message schema for the lobby and sync layer.
// One table drives the Message_Checker, the sender-role check on the server,
// and the TypeScript message types, so they cannot drift apart.

// Shared small types.
export type Ms = number; // milliseconds on the caller's clock
export type ConnId = number; // server-assigned id of one WebSocket connection
export type PlayerId = number;
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Cancel = () => void;

export const MAX_MESSAGE_BYTES = 4096;

// Rejection reasons (the `r` field of `reject`).
// JoinReason is listed in the order the server checks them.
export type JoinReason =
  | "too-many-tries"
  | "no-such-room"
  | "room-locked"
  | "room-full"
  | "bad-name"
  | "name-taken";
export type RejoinReason = "bad-token";
export type ScreenReason = "server-full";
export type RejectReason = JoinReason | RejoinReason | ScreenReason;

// Notices (the `n` field of `notice`).
export type PhoneNotice =
  | "kicked" // then the server closes the connection, no Grace_Period
  | "replaced" // another connection took this Player; then closed
  | "room-closed" // Room deleted; then closed
  | "screen-away" // screen dropped, or sent right after a rejoin while the screen is away
  | "screen-back"; // screen rejoined
export type ScreenNotice =
  | "replaced" // another tab took this Room; then closed
  | "room-closed" // another tab closed this Room with close-room; then closed
  | "no-such-player" // kick or private to an unknown Player_Id; carries id
  | "player-away"; // private to a dropped Player; carries id

export type FieldKind =
  | "str"
  | "int"
  | "num"
  | "num[]"
  | "json"
  | "str?"
  | "int?"
  | "num?"
  | "num[]?"
  | "json?"
  | { arr: Record<string, FieldKind> };

export type MessageSpec = {
  by: "phone" | "screen" | "client" | "server";
  fields: Record<string, FieldKind>;
};

export const MESSAGES = {
  "join": { by: "phone", fields: { room: "str", name: "str" } },
  "rejoin": { by: "phone", fields: { room: "str", tok: "str" } },
  "leave": { by: "phone", fields: {} },
  "input": { by: "phone", fields: { seq: "int", t: "num", v: "num[]", d: "num[]?", from: "int?" } },
  "event": { by: "phone", fields: { seq: "int", t: "num", p: "json", from: "int?" } },
  "screen-create": { by: "screen", fields: {} },
  "screen-rejoin": { by: "screen", fields: { tok: "str" } },
  "close-room": { by: "screen", fields: { tok: "str" } },
  "lock": { by: "screen", fields: {} },
  "unlock": { by: "screen", fields: {} },
  "kick": { by: "screen", fields: { id: "int" } },
  "private": { by: "screen", fields: { to: "int", p: "json" } },
  "broadcast": { by: "screen", fields: { p: "json" } },
  "echo": { by: "screen", fields: { to: "int", seq: "int" } },
  "ping": { by: "client", fields: { n: "int" } },
  "pong": { by: "server", fields: { n: "int" } },
  "room": { by: "server", fields: { room: "str", tok: "str", base: "str?" } },
  "players": {
    by: "server",
    fields: { list: { arr: { id: "int", name: "str", slot: "int", st: "str" } } },
  },
  "joined": {
    by: "server",
    fields: { room: "str", id: "int", name: "str", slot: "int", tok: "str" },
  },
  "reject": { by: "server", fields: { r: "str" } },
  "notice": { by: "server", fields: { n: "str", id: "int?" } },
} as const satisfies Record<string, MessageSpec>;

// Field kind -> TypeScript type. A trailing "?" is handled by FieldsOf.
type BaseKindType<K> = K extends "str"
  ? string
  : K extends "int" | "num"
    ? number
    : K extends "num[]"
      ? number[]
      : K extends "json"
        ? Json
        : K extends { readonly arr: infer A extends Record<string, FieldKind> }
          ? FieldsOf<A>[]
          : never;

type KindType<K> = K extends `${infer B}?` ? BaseKindType<B> : BaseKindType<K>;

type OptionalKeys<F> = {
  [K in keyof F]: F[K] extends `${string}?` ? K : never;
}[keyof F];

export type FieldsOf<F extends Record<string, FieldKind>> = {
  -readonly [K in Exclude<keyof F, OptionalKeys<F>>]: KindType<F[K]>;
} & {
  -readonly [K in OptionalKeys<F>]?: KindType<F[K]>;
};

export type MsgType = keyof typeof MESSAGES;

export type Msg = {
  [T in MsgType]: { type: T } & FieldsOf<(typeof MESSAGES)[T]["fields"]>;
}[MsgType];

export type MsgOf<T extends MsgType> = Extract<Msg, { type: T }>;

// Messages the server sends to a screen or a phone.
export type ServerMsg = MsgOf<
  | "room"
  | "players"
  | "joined"
  | "reject"
  | "notice"
  | "input"
  | "event"
  | "private"
  | "broadcast"
  | "echo"
  | "pong"
>;

export function encode(msg: Msg): string {
  return JSON.stringify(msg);
}
