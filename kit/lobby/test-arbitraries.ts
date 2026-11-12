// fast-check generator and runner for lobby "step sequences". Test-only: not
// imported by any client or server code. It reads no clock, no random source,
// no timers and no DOM: time and random bytes come from the generated data.
//
// A step sequence is a list of lobby calls (createRoom, screenRejoin,
// closeRoom, screenDrop, join, rejoin, leave, drop, kick, lock, unlock,
// tick). Arguments come from small pools so that collisions (same name, same
// Room, stale tokens, a connection used as screen and as phone) happen often:
//
// - ConnIds: 1..10. Screen calls mostly use 1..3 and phone calls mostly use
//   4..10, with an occasional call on any ConnId (a phone acting as a screen
//   and the other way round).
// - Room_Codes, tokens and Player ids: a few junk values, or one of the most
//   recent values that earlier steps really issued (from `room` and `joined`
//   effects). Issued tokens may be stale by then (kicked, left, expired).
// - Names: valid names (some equal ignoring case) and a few bad ones.
// - Time: each step moves the clock forward by 0 to 150 s, with extra weight
//   on the Grace_Period boundary (119 999, 120 000 ms).
// - Random bytes: RANDOM_BYTES per step. The runner overwrites bytes 0 and 1
//   with the step number, so no two steps of a sequence make the same token
//   (real tokens have 128 random bits, so a repeat never happens in
//   production). Bytes 16..19 (the Room_Code) often come from a small set so
//   that Room_Code collisions are exercised.
//
// `runSteps` resolves each step against the tokens issued so far, applies it
// with the lobby.ts functions and records, per step, the concrete call, the
// time, the state before and after, and the effects.
import fc from "fast-check";
import type { ConnId, Ms, PlayerId } from "../sync/messages.ts";
import {
  closeRoom,
  createRoom,
  drop,
  emptyLobby,
  join,
  kick,
  leave,
  lock,
  RANDOM_BYTES,
  rejoin,
  screenDrop,
  screenRejoin,
  tick,
  unlock,
} from "./lobby.ts";
import type { Effect, LobbyState, Result } from "./lobby.ts";

// --- Pools ---------------------------------------------------------------

export const CONN_POOL: readonly ConnId[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
/** Connections that mostly act as screens (1..3) and as phones (4..10). */
export const SCREEN_CONNS: readonly ConnId[] = [1, 2, 3];
export const PHONE_CONNS: readonly ConnId[] = [4, 5, 6, 7, 8, 9, 10];

/** Never issued by the lobby, so they only ever give "bad-token" / "no-such-room". */
export const JUNK_TOKENS: readonly string[] = ["junk-token-0", "junk-token-1", "AAAAAAAAAAAAAAAAAAAAAA"];
/** Valid shape; "AAAA" is also the code made by all-zero bytes. */
export const JUNK_CODES: readonly string[] = ["AAAA", "BBBB", "ZZZZ"];
export const JUNK_IDS: readonly PlayerId[] = [0, 999];

/** Valid names. "Ann", "ann" and "ANN" are the same name for uniqueness. */
export const VALID_NAMES: readonly string[] = [
  "Ann",
  "ann",
  "ANN",
  "Bob",
  "Cy",
  "Dee",
  "Eve",
  "Fay",
  "Gus",
  "Hal",
  "Ivy",
  "Jo",
];
/** Names `checkName` rejects: empty, whitespace only, control character, too long. */
export const BAD_NAMES: readonly string[] = ["", "   ", "a\tb", "x".repeat(40)];

/** How many of the most recent issued values a step can pick from. */
export const ISSUED_POOL_SIZE = 6;

export const MAX_STEP_MS = 150_000;

// --- Step types ------------------------------------------------------------

/** A pool pick. `issued` falls back to a junk value while nothing is issued yet. */
export type Ref = { from: "junk" | "issued"; i: number };
export type CodeRef = Ref & { lower: boolean };

export type Action =
  | { op: "createRoom"; conn: ConnId }
  | { op: "screenRejoin"; conn: ConnId; tok: Ref }
  | { op: "closeRoom"; conn: ConnId; tok: Ref }
  | { op: "screenDrop"; conn: ConnId }
  | { op: "join"; conn: ConnId; room: CodeRef; name: string }
  | { op: "rejoin"; conn: ConnId; room: CodeRef; tok: Ref }
  | { op: "leave"; conn: ConnId }
  | { op: "drop"; conn: ConnId }
  | { op: "kick"; conn: ConnId; id: Ref }
  | { op: "lock"; conn: ConnId }
  | { op: "unlock"; conn: ConnId }
  | { op: "tick" };

/** One generated step: wait `dt` ms, then make the call with `rand`. */
export type Step = Action & { dt: Ms; rand: Uint8Array };

/** A step with every pool pick replaced by the value used. */
export type Call =
  | { op: "createRoom"; conn: ConnId }
  | { op: "screenRejoin"; conn: ConnId; tok: string }
  | { op: "closeRoom"; conn: ConnId; tok: string }
  | { op: "screenDrop"; conn: ConnId }
  | { op: "join"; conn: ConnId; room: string; name: string }
  | { op: "rejoin"; conn: ConnId; room: string; tok: string }
  | { op: "leave"; conn: ConnId }
  | { op: "drop"; conn: ConnId }
  | { op: "kick"; conn: ConnId; id: PlayerId }
  | { op: "lock"; conn: ConnId }
  | { op: "unlock"; conn: ConnId }
  | { op: "tick" };

/** Values issued so far, oldest first. */
export type Issued = {
  tokens: readonly string[];
  codes: readonly string[];
  ids: readonly PlayerId[];
};

// --- Generators ------------------------------------------------------------

const anyConnArb: fc.Arbitrary<ConnId> = fc.constantFrom(...CONN_POOL);
const screenConnArb: fc.Arbitrary<ConnId> = fc.oneof(
  { weight: 9, arbitrary: fc.constantFrom(...SCREEN_CONNS) },
  { weight: 1, arbitrary: anyConnArb },
);
const phoneConnArb: fc.Arbitrary<ConnId> = fc.oneof(
  { weight: 9, arbitrary: fc.constantFrom(...PHONE_CONNS) },
  { weight: 1, arbitrary: anyConnArb },
);

const refArb: fc.Arbitrary<Ref> = fc.record({
  from: fc.constantFrom<"junk" | "issued">("junk", "issued", "issued", "issued"),
  i: fc.nat({ max: ISSUED_POOL_SIZE - 1 }),
});

const codeRefArb: fc.Arbitrary<CodeRef> = fc.record({
  from: fc.constantFrom<"junk" | "issued">("junk", "issued", "issued", "issued"),
  i: fc.nat({ max: ISSUED_POOL_SIZE - 1 }),
  lower: fc.boolean(),
});

const nameArb: fc.Arbitrary<string> = fc.oneof(
  { weight: 9, arbitrary: fc.constantFrom(...VALID_NAMES) },
  { weight: 1, arbitrary: fc.constantFrom(...BAD_NAMES) },
);

/** Milliseconds to move forward: 0 to 150 s, with weight on the Grace_Period edge. */
export const dtArb: fc.Arbitrary<Ms> = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: MAX_STEP_MS }) },
  { weight: 6, arbitrary: fc.integer({ min: 0, max: 5_000 }) },
  { weight: 2, arbitrary: fc.constantFrom(0, 59_999, 60_000, 119_999, 120_000, 120_001, MAX_STEP_MS) },
);

const SMALL_CODE_BYTES: readonly (readonly number[])[] = [
  [0, 0, 0, 0],
  [0, 0, 0, 1],
  [0, 0, 0, 2],
  [0, 5, 0, 0],
];

/** RANDOM_BYTES bytes: 16 free token bytes, then 4 Room_Code bytes that often repeat. */
export const randArb: fc.Arbitrary<Uint8Array> = fc
  .tuple(
    fc.uint8Array({ minLength: 16, maxLength: 16 }),
    fc.oneof(
      { weight: 1, arbitrary: fc.uint8Array({ minLength: 4, maxLength: 4 }) },
      { weight: 2, arbitrary: fc.constantFrom(...SMALL_CODE_BYTES).map((b) => Uint8Array.from(b)) },
    ),
  )
  .map(([token, code]) => {
    const out = new Uint8Array(RANDOM_BYTES);
    out.set(token, 0);
    out.set(code, 16);
    return out;
  });

const actionArb: fc.Arbitrary<Action> = fc.oneof(
  { weight: 3, arbitrary: screenConnArb.map((conn): Action => ({ op: "createRoom", conn })) },
  {
    weight: 2,
    arbitrary: fc.record({ op: fc.constant("screenRejoin" as const), conn: screenConnArb, tok: refArb }),
  },
  { weight: 1, arbitrary: fc.record({ op: fc.constant("closeRoom" as const), conn: screenConnArb, tok: refArb }) },
  { weight: 1, arbitrary: screenConnArb.map((conn): Action => ({ op: "screenDrop", conn })) },
  {
    weight: 12,
    arbitrary: fc.record({ op: fc.constant("join" as const), conn: phoneConnArb, room: codeRefArb, name: nameArb }),
  },
  {
    weight: 5,
    arbitrary: fc.record({ op: fc.constant("rejoin" as const), conn: phoneConnArb, room: codeRefArb, tok: refArb }),
  },
  { weight: 2, arbitrary: phoneConnArb.map((conn): Action => ({ op: "leave", conn })) },
  { weight: 4, arbitrary: phoneConnArb.map((conn): Action => ({ op: "drop", conn })) },
  { weight: 3, arbitrary: fc.record({ op: fc.constant("kick" as const), conn: screenConnArb, id: refArb }) },
  { weight: 1, arbitrary: screenConnArb.map((conn): Action => ({ op: "lock", conn })) },
  { weight: 1, arbitrary: screenConnArb.map((conn): Action => ({ op: "unlock", conn })) },
  { weight: 3, arbitrary: fc.constant<Action>({ op: "tick" }) },
);

/** One step: an action, a time increment and random bytes. */
export const stepArb: fc.Arbitrary<Step> = fc
  .tuple(actionArb, dtArb, randArb)
  .map(([action, dt, rand]): Step => ({ ...action, dt, rand }));

/** A step sequence of 0 to `maxLength` steps (default 60). */
export function stepSequenceArb(options?: { minLength?: number; maxLength?: number }): fc.Arbitrary<Step[]> {
  return fc.array(stepArb, { minLength: options?.minLength ?? 0, maxLength: options?.maxLength ?? 60, size: "max" });
}

// --- Runner ----------------------------------------------------------------

function pick<T>(issued: readonly T[], junk: readonly T[], ref: Ref): T {
  const recent = issued.slice(-ISSUED_POOL_SIZE);
  if (ref.from === "issued" && recent.length > 0) return recent[ref.i % recent.length]!;
  return junk[ref.i % junk.length]!;
}

/** Replace every pool pick of `step` with a concrete value, given what was issued so far. */
export function resolveStep(step: Step, issued: Issued): Call {
  switch (step.op) {
    case "createRoom":
    case "screenDrop":
    case "leave":
    case "drop":
    case "lock":
    case "unlock":
      return { op: step.op, conn: step.conn };
    case "tick":
      return { op: "tick" };
    case "screenRejoin":
    case "closeRoom":
      return { op: step.op, conn: step.conn, tok: pick(issued.tokens, JUNK_TOKENS, step.tok) };
    case "join":
    case "rejoin": {
      const code = pick(issued.codes, JUNK_CODES, step.room);
      const room = step.room.lower ? code.toLowerCase() : code;
      return step.op === "join"
        ? { op: "join", conn: step.conn, room, name: step.name }
        : { op: "rejoin", conn: step.conn, room, tok: pick(issued.tokens, JUNK_TOKENS, step.tok) };
    }
    case "kick":
      return { op: "kick", conn: step.conn, id: pick(issued.ids, JUNK_IDS, step.id) };
  }
}

/** Apply one concrete call to the lobby. `rand` is passed to the calls that take bytes. */
export function applyCall(state: LobbyState, call: Call, now: Ms, rand: Uint8Array): Result {
  switch (call.op) {
    case "createRoom":
      return createRoom(state, call.conn, now, rand);
    case "screenRejoin":
      return screenRejoin(state, call.conn, call.tok, now, rand);
    case "closeRoom":
      return closeRoom(state, call.conn, call.tok, now, rand);
    case "screenDrop":
      return screenDrop(state, call.conn, now);
    case "join":
      return join(state, call.conn, call.room, call.name, now, rand);
    case "rejoin":
      return rejoin(state, call.conn, call.room, call.tok, now);
    case "leave":
      return leave(state, call.conn);
    case "drop":
      return drop(state, call.conn, now);
    case "kick":
      return kick(state, call.conn, call.id);
    case "lock":
      return lock(state, call.conn);
    case "unlock":
      return unlock(state, call.conn);
    case "tick":
      return tick(state, now);
  }
}

/** What one step did. */
export type StepRecord = {
  index: number; // position in the whole run, also stamped into the random bytes
  step: Step;
  call: Call;
  now: Ms; // time the call was made at
  before: LobbyState;
  after: LobbyState;
  effects: readonly Effect[];
};

export type RunResult = {
  state: LobbyState; // state after the last step
  now: Ms; // time of the last step
  issued: Issued; // tokens, codes and ids issued by the whole run
  trace: readonly StepRecord[]; // one record per step, in order
  count: number; // steps run so far, including those of earlier runs
};

export type RunOptions = {
  /** Grace_Period of a new lobby. Ignored when `from` is set. */
  graceMs?: Ms;
  /** Time of the first step's clock, before its `dt`. Ignored when `from` is set. Default 0. */
  startAt?: Ms;
  /** Continue a previous run: same state, clock, issued values and step numbering. */
  from?: RunResult;
};

function addUnique<T>(list: readonly T[], value: T): readonly T[] {
  return list.includes(value) ? list : [...list, value];
}

function collectIssued(issued: Issued, effects: readonly Effect[]): Issued {
  let { tokens, codes, ids } = issued;
  for (const effect of effects) {
    if (effect.do !== "send") continue;
    const msg = effect.msg;
    if (msg.type === "room") {
      tokens = addUnique(tokens, msg.tok);
      codes = addUnique(codes, msg.room);
    } else if (msg.type === "joined") {
      tokens = addUnique(tokens, msg.tok);
      codes = addUnique(codes, msg.room);
      ids = addUnique(ids, msg.id);
    }
  }
  return { tokens, codes, ids };
}

/** Copy of `rand` with bytes 0 and 1 set to the step number (big-endian, 16 bits). */
function stampStep(rand: Uint8Array, index: number): Uint8Array {
  const out = Uint8Array.from(rand);
  out[0] = (index >> 8) & 255;
  out[1] = index & 255;
  return out;
}

/**
 * Run a step sequence from an empty lobby (or continue a previous run).
 * Each step moves the clock forward by its `dt`, resolves its pool picks
 * against what was issued before it, and applies the call. Same steps and
 * options always give the same result.
 */
export function runSteps(steps: readonly Step[], options?: RunOptions): RunResult {
  const from = options?.from;
  let state = from?.state ?? emptyLobby(options?.graceMs === undefined ? undefined : { graceMs: options.graceMs });
  let now = from?.now ?? options?.startAt ?? 0;
  let issued: Issued = from?.issued ?? { tokens: [], codes: [], ids: [] };
  const trace: StepRecord[] = [...(from?.trace ?? [])];
  let index = from?.count ?? 0;

  for (const step of steps) {
    now += step.dt;
    const call = resolveStep(step, issued);
    const before = state;
    const result = applyCall(state, call, now, stampStep(step.rand, index));
    state = result.state;
    issued = collectIssued(issued, result.effects);
    trace.push({ index, step, call, now, before, after: state, effects: result.effects });
    index += 1;
  }

  return { state, now, issued, trace, count: index };
}
