// Payloads between the Round_Host and the Game_Phones (pure). Parsers never throw
// and accept only the exact shapes below: no missing, extra or retyped fields.
import { ROLES } from "./rules.ts";
import type { LetterNumber, Role, ShownClue } from "./rules.ts";

export type WireClue = { t: string; f?: 1 }; // f: 1 marks a Fake_Clue (Requirement 6.3)
export type HostMsg =
  | { k: "roles"; r: Role[]; c?: WireClue[]; n?: number; m?: number } // c, n and m together, only for a Seer
  | { k: "watch" }
  | { k: "clues"; c: WireClue[]; n: number; m: number } // n, m: the Letter_Number
  | { k: "beat" } // Beat_Cue
  | { k: "signal" } // Medium_Signal = kit signalCommand()
  | { k: "phase"; ph: "lobby" }
  | { k: "phase"; ph: "won" | "lost"; name: string };
export type PhoneMsg = { k: "sync" }; // State_Request

function toWire(c: readonly ShownClue[]): WireClue[] {
  return c.map((x): WireClue => (x.fake ? { t: x.text, f: 1 } : { t: x.text }));
}

export function rolesMsg(
  r: readonly Role[],
  seer?: { clues: readonly ShownClue[]; ln: LetterNumber },
): HostMsg {
  return seer === undefined
    ? { k: "roles", r: [...r] }
    : { k: "roles", r: [...r], c: toWire(seer.clues), n: seer.ln.n, m: seer.ln.m };
}

export function cluesMsg(clues: readonly ShownClue[], ln: LetterNumber): HostMsg {
  return { k: "clues", c: toWire(clues), n: ln.n, m: ln.m };
}

/** A plain object whose own keys are exactly `keys` (any order). */
function isExact(p: unknown, keys: readonly string[]): p is Record<string, unknown> {
  if (typeof p !== "object" || p === null || Array.isArray(p)) return false;
  const own = Object.keys(p);
  return own.length === keys.length && keys.every((k) => Object.prototype.hasOwnProperty.call(p, k));
}

function parseClue(p: unknown): WireClue | null {
  if (typeof p !== "object" || p === null || Array.isArray(p)) return null;
  const o = p as Record<string, unknown>;
  if (isExact(p, ["t"])) return typeof o["t"] === "string" ? { t: o["t"] } : null;
  if (isExact(p, ["t", "f"])) return typeof o["t"] === "string" && o["f"] === 1 ? { t: o["t"], f: 1 } : null;
  return null;
}

function parseClues(p: unknown): WireClue[] | null {
  if (!Array.isArray(p)) return null;
  const out: WireClue[] = [];
  for (const x of p) {
    const c = parseClue(x);
    if (c === null) return null;
    out.push(c);
  }
  return out;
}

/** A Letter_Number: whole numbers with 4 <= m <= 6 and 1 <= n <= m. */
function parseLetterNumber(n: unknown, m: unknown): LetterNumber | null {
  if (typeof n !== "number" || typeof m !== "number") return null;
  if (!Number.isInteger(n) || !Number.isInteger(m)) return null;
  return m >= 4 && m <= 6 && n >= 1 && n <= m ? { n, m } : null;
}

/** 1–4 distinct Roles, in ROLES order. */
function parseRoles(p: unknown): Role[] | null {
  if (!Array.isArray(p) || p.length < 1 || p.length > ROLES.length) return null;
  let last = -1;
  const out: Role[] = [];
  for (const x of p) {
    const i = ROLES.findIndex((r) => r === x);
    if (i <= last) return null; // unknown Role, repeat or wrong order
    last = i;
    out.push(ROLES[i] as Role);
  }
  return out;
}

export function parseHostMsg(p: unknown): HostMsg | null {
  try {
    if (typeof p !== "object" || p === null || Array.isArray(p)) return null;
    const o = p as Record<string, unknown>;
    switch (o["k"]) {
      case "roles": {
        const withClues = isExact(p, ["k", "r", "c", "n", "m"]);
        if (!withClues && !isExact(p, ["k", "r"])) return null;
        const r = parseRoles(o["r"]);
        if (r === null) return null;
        if (!withClues) return { k: "roles", r };
        if (!r.includes("seer")) return null; // only a Seer's message carries a Clue_Set
        const c = parseClues(o["c"]);
        const ln = parseLetterNumber(o["n"], o["m"]);
        return c === null || ln === null ? null : { k: "roles", r, c, n: ln.n, m: ln.m };
      }
      case "clues": {
        if (!isExact(p, ["k", "c", "n", "m"])) return null;
        const c = parseClues(o["c"]);
        const ln = parseLetterNumber(o["n"], o["m"]);
        return c === null || ln === null ? null : { k: "clues", c, n: ln.n, m: ln.m };
      }
      case "watch":
      case "beat":
      case "signal":
        return isExact(p, ["k"]) ? ({ k: o["k"] } as HostMsg) : null;
      case "phase": {
        if (o["ph"] === "lobby") return isExact(p, ["k", "ph"]) ? { k: "phase", ph: "lobby" } : null;
        if (o["ph"] === "won" || o["ph"] === "lost") {
          return isExact(p, ["k", "ph", "name"]) && typeof o["name"] === "string"
            ? { k: "phase", ph: o["ph"], name: o["name"] }
            : null;
        }
        return null;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export function isStateRequest(p: unknown): boolean {
  try {
    return isExact(p, ["k"]) && p["k"] === "sync";
  } catch {
    return false;
  }
}
