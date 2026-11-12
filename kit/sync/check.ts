// Message_Checker: validates one received text frame against the MESSAGES table.
// Never throws. Pure: no DOM, network or timers.

import { MAX_MESSAGE_BYTES, MESSAGES } from "./messages.ts";
import type { FieldKind, Msg } from "./messages.ts";

export type CheckResult = { ok: true; msg: Msg } | { ok: false; reason: string };

const NOT_OBJECT = "not a message object";

const encoder = new TextEncoder();

type Obj = Record<string, unknown>;

function isObject(x: unknown): x is Obj {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isValue(base: string, v: unknown): boolean {
  switch (base) {
    case "str":
      return typeof v === "string";
    case "int":
      return typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
    case "num":
      return typeof v === "number" && Number.isFinite(v);
    case "num[]":
      return Array.isArray(v) && v.every((x) => typeof x === "number" && Number.isFinite(x));
    case "json":
      return true; // JSON.parse only produces JSON values
    default:
      return false;
  }
}

function isKind(kind: FieldKind, v: unknown): boolean {
  if (typeof kind === "string") {
    return isValue(kind.endsWith("?") ? kind.slice(0, -1) : kind, v);
  }
  if (!Array.isArray(v)) return false;
  return v.every((item) => isObject(item) && checkFields(item, kind.arr, false) === null);
}

function isOptional(kind: FieldKind): boolean {
  return typeof kind === "string" && kind.endsWith("?");
}

// Returns a rejection reason, or null when `obj` matches `fields`.
// At the top level the `type` key is allowed in addition to the listed fields.
function checkFields(obj: Obj, fields: Record<string, FieldKind>, top: boolean): string | null {
  for (const name of Object.keys(fields)) {
    const kind = fields[name]!;
    if (!Object.hasOwn(obj, name)) {
      if (!isOptional(kind)) return `missing field: ${name}`;
      continue;
    }
    if (!isKind(kind, obj[name])) return `bad field: ${name}`;
  }
  for (const name of Object.keys(obj)) {
    if (top && name === "type") continue;
    if (!Object.hasOwn(fields, name)) return `unknown field: ${name}`;
  }
  return null;
}

function bytesOver(text: string, maxBytes: number): boolean {
  // UTF-8 length is at least text.length and at most 3 * text.length.
  if (text.length > maxBytes) return true;
  if (3 * text.length <= maxBytes) return false;
  return encoder.encode(text).length > maxBytes;
}

export function checkMessage(text: string, maxBytes: number = MAX_MESSAGE_BYTES): CheckResult {
  try {
    if (bytesOver(text, maxBytes)) return { ok: false, reason: "too big" };
    const parsed: unknown = JSON.parse(text);
    if (!isObject(parsed)) return { ok: false, reason: NOT_OBJECT };
    const type = parsed["type"];
    if (typeof type !== "string" || !Object.hasOwn(MESSAGES, type)) {
      return { ok: false, reason: "unknown type" };
    }
    const spec = MESSAGES[type as keyof typeof MESSAGES];
    const reason = checkFields(parsed, spec.fields as Record<string, FieldKind>, true);
    if (reason !== null) return { ok: false, reason };
    return { ok: true, msg: parsed as unknown as Msg };
  } catch {
    return { ok: false, reason: NOT_OBJECT };
  }
}
