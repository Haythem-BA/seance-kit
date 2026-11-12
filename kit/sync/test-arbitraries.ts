// fast-check generators for the sync messages. Test-only: not imported by any
// client or server code. Generators are derived from the MESSAGES table.
//
// Valid messages: every field has the right kind, numbers are finite and never
// -0 (JSON turns -0 into 0), `int` fields are safe integers 0 or more, `p` is
// any JSON value, and the encoded size is at most MAX_MESSAGE_BYTES.
//
// Mutated messages: a valid message with one field removed, retyped or added,
// or with `type` set to a name that is not a message type. Every mutated
// message is invalid for the checker.

import fc from "fast-check";
import { MAX_MESSAGE_BYTES, MESSAGES, encode } from "./messages.ts";
import type { FieldKind, Json, Msg, MsgOf, MsgType } from "./messages.ts";

export const MSG_TYPES = Object.keys(MESSAGES) as MsgType[];

const textEncoder = new TextEncoder();

function encodedBytes(msg: unknown): number {
  return textEncoder.encode(JSON.stringify(msg)).length;
}

// Define an own enumerable property, so "__proto__" is a plain key and not the prototype setter.
function setOwn(obj: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(obj, key, { value, enumerable: true, writable: true, configurable: true });
}

// Copy of obj with its own keys, keeping "__proto__" as a plain key.
function copyOwn(obj: Record<string, unknown>): Record<string, unknown> {
  const copy: Record<string, unknown> = {};
  for (const key of Object.keys(obj)) setOwn(copy, key, obj[key]);
  return copy;
}

// --- Leaf arbitraries ------------------------------------------------------

/** Finite number that is never -0. */
export const finiteNumber: fc.Arbitrary<number> = fc
  .double({ noNaN: true, noDefaultInfinity: true })
  .map((n) => (Object.is(n, -0) ? 0 : n));

/** Safe integer, 0 or more. */
export const safeInt: fc.Arbitrary<number> = fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER });

// Any code unit, including lone surrogates. Short, so messages stay under the byte limit.
const shortString: fc.Arbitrary<string> = fc.string({ unit: "binary", maxLength: 16 });

/** Any JSON value, bounded in depth and width. No -0. */
export const jsonPayload: fc.Arbitrary<Json> = fc.letrec<{ value: Json }>((tie) => ({
  value: fc.oneof(
    { maxDepth: 2, depthIdentifier: "sync-json" },
    fc.constant(null),
    fc.boolean(),
    finiteNumber,
    shortString,
    fc.array(tie("value"), { maxLength: 4 }),
    fc.dictionary(shortString, tie("value"), { maxKeys: 4 }),
  ),
})).value;

// --- Valid messages --------------------------------------------------------

function baseKind(kind: FieldKind): Exclude<FieldKind, `${string}?`> {
  if (typeof kind === "string" && kind.endsWith("?")) {
    return kind.slice(0, -1) as Exclude<FieldKind, `${string}?`>;
  }
  return kind as Exclude<FieldKind, `${string}?`>;
}

function isOptional(kind: FieldKind): boolean {
  return typeof kind === "string" && kind.endsWith("?");
}

function recordOf(
  fields: Record<string, FieldKind>,
  extra: Record<string, fc.Arbitrary<unknown>> = {},
): fc.Arbitrary<Record<string, unknown>> {
  const model: Record<string, fc.Arbitrary<unknown>> = { ...extra };
  for (const [name, kind] of Object.entries(fields)) model[name] = valueOfKind(kind);
  const requiredKeys = [
    ...Object.keys(extra),
    ...Object.entries(fields)
      .filter(([, kind]) => !isOptional(kind))
      .map(([name]) => name),
  ];
  return fc.record(model, { requiredKeys });
}

/** A value that is valid for a field kind. For an optional kind, never `undefined`: the field is simply left out by the message arbitraries. */
export function valueOfKind(kind: FieldKind): fc.Arbitrary<unknown> {
  const base = baseKind(kind);
  if (typeof base !== "string") {
    return fc.array(recordOf(base.arr), { maxLength: 8 });
  }
  switch (base) {
    case "str":
      return shortString;
    case "int":
      return safeInt;
    case "num":
      return finiteNumber;
    case "num[]":
      return fc.array(finiteNumber, { maxLength: 8 });
    case "json":
      return jsonPayload;
    default:
      throw new Error(`unknown field kind: ${String(base)}`);
  }
}

/** A valid message of one type. Optional fields are present or absent. Encoded size is at most MAX_MESSAGE_BYTES. */
export function validMessageOfType<T extends MsgType>(type: T): fc.Arbitrary<MsgOf<T>> {
  return recordOf(MESSAGES[type].fields, { type: fc.constant(type) })
    .filter((m) => encodedBytes(m) <= MAX_MESSAGE_BYTES)
    .map((m) => m as unknown as MsgOf<T>);
}

/** A valid message of any type in MESSAGES. */
export const validMessage: fc.Arbitrary<Msg> = fc.oneof(
  ...MSG_TYPES.map((type) => validMessageOfType(type) as fc.Arbitrary<Msg>),
);

// --- Mutated messages ------------------------------------------------------

export type MutationKind = "removed" | "retyped" | "added" | "bad-type";

export type MutatedMessage = {
  kind: MutationKind;
  /** Type of the valid message the mutation started from. */
  from: MsgType;
  /** The mutated object. */
  value: Record<string, unknown>;
  /** `JSON.stringify(value)`. */
  text: string;
};

/** Names that are not message types. Includes names that exist on Object.prototype. */
export const badTypeNames: fc.Arbitrary<string> = fc.constantFrom(
  "__proto__",
  "toString",
  "constructor",
  "hasOwnProperty",
  "valueOf",
  "",
  "Join",
  "no-such-type",
);

const extraFieldNames = ["extra", "x", "__proto__", "constructor", "toString", "type2"];

// A value that is never valid for the kind. Undefined for `json` kinds, which accept everything.
function invalidValueOfKind(kind: FieldKind): fc.Arbitrary<unknown> | undefined {
  const base = baseKind(kind);
  if (typeof base !== "string") {
    return fc.constantFrom<unknown[]>("x", 1, null, {}, [1], ["x"], [null], [{}]);
  }
  switch (base) {
    case "str":
      return fc.constantFrom<unknown[]>(0, 1, null, true, [], {}, ["a"]);
    case "int":
      return fc.constantFrom<unknown[]>(-1, 0.5, 2 ** 53, "1", null, true, [], {});
    case "num":
      return fc.constantFrom<unknown[]>("1", null, true, [], {}, [1]);
    case "num[]":
      return fc.constantFrom<unknown[]>("1", 1, null, {}, ["a"], [null], [true], [[1]]);
    default:
      return undefined;
  }
}

function toMutated(
  kind: MutationKind,
  from: MsgType,
  value: Record<string, unknown>,
): MutatedMessage {
  return { kind, from, value, text: JSON.stringify(value) };
}

function mutateType(msg: Msg): fc.Arbitrary<MutatedMessage> {
  return badTypeNames.map((name) => {
    const value = copyOwn(msg as Record<string, unknown>);
    setOwn(value, "type", name);
    return toMutated("bad-type", msg.type, value);
  });
}

function mutateAdd(msg: Msg): fc.Arbitrary<MutatedMessage> {
  const fields = MESSAGES[msg.type].fields as Record<string, FieldKind>;
  const names = extraFieldNames.filter((n) => n !== "type" && !(n in fields));
  return fc.tuple(fc.constantFrom(...names), jsonPayload).map(([name, payload]) => {
    const value = copyOwn(msg as Record<string, unknown>);
    setOwn(value, name, payload);
    return toMutated("added", msg.type, value);
  });
}

function mutateRemove(msg: Msg): fc.Arbitrary<MutatedMessage> {
  const fields = MESSAGES[msg.type].fields as Record<string, FieldKind>;
  const required = Object.keys(fields).filter((name) => !isOptional(fields[name]!));
  if (required.length === 0) return mutateAdd(msg);
  return fc.constantFrom(...required).map((name) => {
    const value = copyOwn(msg as Record<string, unknown>);
    delete value[name];
    return toMutated("removed", msg.type, value);
  });
}

function mutateRetype(msg: Msg): fc.Arbitrary<MutatedMessage> {
  const fields = MESSAGES[msg.type].fields as Record<string, FieldKind>;
  const retypable = Object.keys(fields).filter((name) => invalidValueOfKind(fields[name]!));
  if (retypable.length === 0) return mutateAdd(msg);
  return fc
    .constantFrom(...retypable)
    .chain((name) =>
      invalidValueOfKind(fields[name]!)!.map((bad) => {
        const value = copyOwn(msg as Record<string, unknown>);
        setOwn(value, name, bad);
        return toMutated("retyped", msg.type, value);
      }),
    );
}

/** A valid message of one type with one mutation applied. */
export function mutatedMessageOfType(type: MsgType): fc.Arbitrary<MutatedMessage> {
  return validMessageOfType(type).chain((msg) =>
    fc.oneof(mutateRemove(msg), mutateRetype(msg), mutateAdd(msg), mutateType(msg)),
  );
}

/** A valid message of any type with one mutation applied. */
export const mutatedMessage: fc.Arbitrary<MutatedMessage> = validMessage.chain((msg) =>
  fc.oneof(mutateRemove(msg), mutateRetype(msg), mutateAdd(msg), mutateType(msg)),
);

/** Encoded text of a valid message. */
export const validMessageText: fc.Arbitrary<string> = validMessage.map((m) => encode(m));

/** Text of a mutated message. */
export const mutatedMessageText: fc.Arbitrary<string> = mutatedMessage.map((m) => m.text);
