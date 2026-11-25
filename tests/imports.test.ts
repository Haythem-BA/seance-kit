// Import rules (lobby-sync design, "Dependency rules"; Requirements 6.1, 15.1).
//
// Reads every .ts file outside node_modules/, dist/, spike/ and dot folders,
// parses its import lines and fails on any break of the dependency table.
// It also checks that kit/lobby uses no side-effect API, that the pure kit/sync
// files use no DOM-only API, and that every relative import ends in ".ts".
//
// The scanner first masks comments (to spaces) and string contents (to "\0"),
// keeping every offset and newline, so text inside comments and strings (for
// example the fake imports further down in this very file) is never mistaken
// for code. Specifiers are read back from the original text.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// ---------------------------------------------------------------------------
// Masking and import parsing
// ---------------------------------------------------------------------------

const REGEX_PREFIX_WORD = /\b(?:return|typeof|case|in|of|delete|void|throw|new|else|do)\s*$/;
const REGEX_PREFIX_CHAR = "(,=:[!&|?{};+-*%<>~^";

/** Same length as `src`; comments become spaces, string/regex/template text becomes "\0". */
export function maskSource(src: string): string {
  const out = src.split("");
  const len = src.length;
  let i = 0;

  const blank = (from: number, to: number, ch: string): void => {
    for (let k = from; k < to; k++) if (src[k] !== "\n") out[k] = ch;
  };

  const template = (): void => {
    // `i` is just after the opening backtick.
    while (i < len) {
      const c = src[i];
      if (c === "\\") {
        blank(i, Math.min(i + 2, len), "\0");
        i += 2;
      } else if (c === "`") {
        i++;
        return;
      } else if (c === "$" && src[i + 1] === "{") {
        i += 2;
        code(true);
        i++; // the closing brace
      } else {
        if (c !== "\n") out[i] = "\0";
        i++;
      }
    }
  };

  const code = (untilBrace: boolean): void => {
    let depth = 0;
    let prev = "";
    while (i < len) {
      const c = src[i];
      const n = src[i + 1];
      if (c === "/" && n === "/") {
        const j = src.indexOf("\n", i);
        const end = j < 0 ? len : j;
        blank(i, end, " ");
        i = end;
        continue;
      }
      if (c === "/" && n === "*") {
        const j = src.indexOf("*/", i + 2);
        const end = j < 0 ? len : j + 2;
        blank(i, end, " ");
        i = end;
        continue;
      }
      if (c === '"' || c === "'") {
        const start = i + 1;
        let k = start;
        while (k < len && src[k] !== c && src[k] !== "\n") {
          if (src[k] === "\\") k++;
          k++;
        }
        blank(start, Math.min(k, len), "\0");
        i = k + 1;
        prev = c;
        continue;
      }
      if (c === "`") {
        i++;
        template();
        prev = "`";
        continue;
      }
      if (c === "/") {
        const before = src.slice(Math.max(0, i - 12), i);
        const regexAllowed = prev === "" || REGEX_PREFIX_CHAR.includes(prev) || REGEX_PREFIX_WORD.test(before);
        if (regexAllowed) {
          let k = i + 1;
          let inClass = false;
          while (k < len && src[k] !== "\n") {
            const ch = src[k];
            if (ch === "\\") k++;
            else if (ch === "[") inClass = true;
            else if (ch === "]") inClass = false;
            else if (ch === "/" && !inClass) break;
            k++;
          }
          blank(i + 1, Math.min(k, len), "\0");
          i = k + 1;
          prev = "x";
          continue;
        }
      }
      if (untilBrace) {
        if (c === "{") depth++;
        else if (c === "}") {
          if (depth === 0) return;
          depth--;
        }
      }
      if (!/\s/.test(c)) prev = c;
      i++;
    }
  };

  code(false);
  return out.join("");
}

export type ImportKind = "import" | "export" | "side-effect" | "dynamic";

export interface ImportRef {
  spec: string;
  /** True only for `import type ...` and `export type ... from`. */
  typeOnly: boolean;
  kind: ImportKind;
  line: number;
}

// `import|export [type] <clause> from "spec"`
const FROM_RE = /\b(import|export)\s+(type\s+)?(?:\*(?:\s+as\s+[\w$]+)?|\{[^{}]*\}|[\w$]+(?:\s*,\s*(?:\*\s+as\s+[\w$]+|\{[^{}]*\}))?)\s*from\s*(["'])(\0*)\3/dg;
// `import "spec"`
const SIDE_EFFECT_RE = /\bimport\s*(["'])(\0*)\1/dg;
// `import("spec")`
const DYNAMIC_RE = /\bimport\s*\(\s*(["'])(\0*)\1/dg;

export function parseImports(source: string): ImportRef[] {
  const masked = maskSource(source);
  const refs: ImportRef[] = [];
  const lineAt = (index: number): number => {
    let line = 1;
    for (let k = 0; k < index; k++) if (source[k] === "\n") line++;
    return line;
  };
  const specAt = (m: RegExpMatchArray, group: number): string => {
    const range = m.indices?.[group];
    if (range === undefined) throw new Error("regex was built without the d flag or the group did not match");
    return source.slice(range[0], range[1]);
  };

  for (const m of masked.matchAll(FROM_RE)) {
    refs.push({
      spec: specAt(m, 4),
      typeOnly: m[2] !== undefined,
      kind: m[1] === "import" ? "import" : "export",
      line: lineAt(m.index),
    });
  }
  for (const m of masked.matchAll(SIDE_EFFECT_RE)) {
    refs.push({ spec: specAt(m, 2), typeOnly: false, kind: "side-effect", line: lineAt(m.index) });
  }
  for (const m of masked.matchAll(DYNAMIC_RE)) {
    refs.push({ spec: specAt(m, 2), typeOnly: false, kind: "dynamic", line: lineAt(m.index) });
  }
  return refs.sort((a, b) => a.line - b.line);
}

// ---------------------------------------------------------------------------
// Dependency table
// ---------------------------------------------------------------------------

/** "kit/sync", "kit/lobby", "server", "clients/screen", "games/spirit-board", "root", ... */
export function areaOf(repoPath: string): string {
  const segs = repoPath.split("/");
  if (segs.length === 1) return "root";
  const top = segs[0];
  if ((top === "kit" || top === "clients" || top === "games") && segs.length > 2) return `${top}/${segs[1]}`;
  return top;
}

const topOf = (area: string): string => area.split("/")[0];

export function isTestSupportFile(repoPath: string): boolean {
  const base = path.posix.basename(repoPath);
  return base.endsWith(".test.ts") || base === "test-arbitraries.ts";
}

/**
 * The pure files in kit/inputs/ (no DOM, network, timers or clock). Phantoms may import them
 * (controller spec, Requirements 13.1, 13.9).
 */
export const PURE_CONTROLLER_FILES = [
  "kit/inputs/input-mode.ts",
  "kit/inputs/tilt.ts",
  "kit/inputs/shake.ts",
  "kit/inputs/events.ts",
  "kit/inputs/commands.ts",
  "kit/inputs/open-vote.ts",
];

/** The only kit/ folders games/spirit-board may import (Requirement 14.1). */
const SPIRIT_BOARD_KIT_AREAS = ["kit/lobby", "kit/sync", "kit/inputs", "kit/outputs", "kit/phantoms", "kit/look"];

/** The kit/ folders games/ghost-run may import. kit/look joined on 2026-11-26 for the shared phone-kit.ts (ghost-run-kit-look spec; changes ghost-run-host Requirement 7.6). */
const GHOST_RUN_KIT_AREAS = ["kit/lobby", "kit/sync", "kit/inputs", "kit/outputs", "kit/phantoms", "kit/look"];

/** Reason when a relative import from `from` to `to` (both repo-relative) breaks a rule, else null. */
function checkRelative(from: string, to: string, typeOnly: boolean): string | null {
  const fromArea = areaOf(from);
  const toArea = areaOf(to);
  const fromTop = topOf(fromArea);
  const toTop = topOf(toArea);

  if (toTop === "spike") return "nothing imports spike/";

  switch (fromTop) {
    case "kit":
      if (toTop !== "kit") return `kit/ never imports ${toTop}/`;
      if (fromArea === "kit/sync" && toArea !== "kit/sync") return `kit/sync imports nothing outside kit/sync (got ${toArea})`;
      if (fromArea === "kit/look" && toArea !== "kit/look") return `kit/look imports nothing outside kit/look (got ${toArea})`;
      if (fromArea === "kit/phantoms") {
        if (toArea === "kit/sync" || toArea === "kit/phantoms" || PURE_CONTROLLER_FILES.includes(to)) return null;
        if (toArea === "kit/inputs" || toArea === "kit/outputs") {
          return `kit/phantoms imports only the Pure_Controller_Files from ${toArea} (got ${to})`;
        }
        return `kit/phantoms imports only kit/sync, the Pure_Controller_Files and itself (got ${toArea})`;
      }
      if (fromArea === "kit/lobby" && toArea !== "kit/lobby") {
        if (toArea !== "kit/sync") return `kit/lobby imports only kit/sync (got ${toArea})`;
        if (!typeOnly) return "kit/lobby may only `import type` from kit/sync";
      }
      return null;
    case "server":
      return toArea === "kit/lobby" || toArea === "kit/sync" || toTop === "server"
        ? null
        : `server/ imports only kit/lobby, kit/sync and itself (got ${toArea})`;
    case "clients":
      if (toArea === "kit/phantoms") return `clients/ never import kit/phantoms (got ${to})`;
      if (toTop === "kit" || toArea === fromArea) return null;
      // Only the two game start scripts load a game's screen.ts / phone.ts (steering: no game rules in clients/).
      if (to === "games/spirit-board/screen.ts" && from === "clients/screen/spirit-board.ts") return null;
      if (to === "games/spirit-board/phone.ts" && from === "clients/phone/spirit-board.ts") return null;
      if (to === "games/ghost-run/screen.ts" && from === "clients/screen/ghost-run.ts") return null;
      if (to === "games/ghost-run/phone.ts" && from === "clients/phone/ghost-run.ts") return null;
      if (to === "games/haunted-canvas/screen.ts" && from === "clients/screen/haunted-canvas.ts") return null;
      if (to === "games/haunted-canvas/phone.ts" && from === "clients/phone/haunted-canvas.ts") return null;
      return `clients/ imports only kit/ (not kit/phantoms), its own folder and, in the two start scripts, the game's screen.ts or phone.ts (got ${to})`;
    case "games":
      if (toArea === fromArea) return null;
      if (toTop === "games") return `games never import each other (${fromArea} -> ${toArea})`;
      if (fromArea === "games/ghost-run") {
        return GHOST_RUN_KIT_AREAS.includes(toArea)
          ? null
          : `games/ghost-run imports only kit/lobby, kit/sync, kit/inputs, kit/outputs, kit/phantoms, kit/look and its own folder (got ${toArea})`;
      }
      if (fromArea === "games/spirit-board") {
        return SPIRIT_BOARD_KIT_AREAS.includes(toArea)
          ? null
          : `games/spirit-board imports only kit/lobby, kit/sync, kit/inputs, kit/outputs, kit/phantoms, kit/look and its own folder (got ${toArea})`;
      }
      return toTop === "kit" ? null : `games/ imports only kit/ and their own folder (got ${toArea})`;
    default:
      // tests/ may import everything except spike/ (checked above); other files are unconstrained.
      return null;
  }
}

/** Reason when a bare or node: import breaks a rule, else null. */
function checkBare(from: string, spec: string): string | null {
  const fromArea = areaOf(from);
  const fromTop = topOf(fromArea);
  const isNode = spec.startsWith("node:");
  const pkg = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : spec.split("/")[0];

  if (isTestSupportFile(from) && (pkg === "vitest" || pkg === "fast-check") && fromTop !== "spike") {
    // Test files may use the test libraries, in every folder.
    return null;
  }
  switch (fromTop) {
    case "kit":
      return `kit/ imports no packages (got "${spec}")`;
    case "server":
      return isNode || pkg === "ws" ? null : `server/ imports only ws and node:* (got "${spec}")`;
    case "clients":
      return pkg === "uqr" ? null : `clients/ imports only uqr (got "${spec}")`;
    case "games":
      return `games/ import no packages (got "${spec}")`;
    default:
      return null;
  }
}

/**
 * Violations of the dependency table and of the ".ts" rule for one file.
 * `file` is repo-relative with "/" separators.
 */
export function checkImports(file: string, refs: ImportRef[]): string[] {
  const violations: string[] = [];
  for (const ref of refs) {
    const where = `${file}:${ref.line}`;
    if (ref.spec.startsWith(".")) {
      if (!ref.spec.endsWith(".ts")) violations.push(`${where}: relative import "${ref.spec}" must end in .ts`);
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(file), ref.spec));
      if (target.startsWith("..")) {
        violations.push(`${where}: "${ref.spec}" leaves the repository`);
        continue;
      }
      const reason = checkRelative(file, target, ref.typeOnly);
      if (reason !== null) violations.push(`${where}: ${reason} ("${ref.spec}")`);
    } else {
      const reason = checkBare(file, ref.spec);
      if (reason !== null) violations.push(`${where}: ${reason}`);
    }
  }
  return violations;
}

// ---------------------------------------------------------------------------
// Forbidden APIs
// ---------------------------------------------------------------------------

const LOBBY_FORBIDDEN: ReadonlyArray<readonly [string, RegExp]> = [
  ["Date.now", /\bDate\s*\.\s*now\b/g],
  ["performance.now", /\bperformance\s*\.\s*now\b/g],
  ["Math.random", /\bMath\s*\.\s*random\b/g],
  ["crypto", /\bcrypto\b/g],
  ["setTimeout", /\bsetTimeout\b/g],
  ["setInterval", /\bsetInterval\b/g],
  ["document", /\bdocument\b/g],
  ["window", /\bwindow\b/g],
];

const DOM_ONLY: ReadonlyArray<readonly [string, RegExp]> = [
  ["document", /\bdocument\b/g],
  ["window", /\bwindow\b/g],
  ["navigator", /\bnavigator\b/g],
  ["localStorage", /\blocalStorage\b/g],
  ["sessionStorage", /\bsessionStorage\b/g],
  ["requestAnimationFrame", /\brequestAnimationFrame\b/g],
  ["HTMLElement", /\bHTMLElement\b/g],
];

/** The kit/sync files that must stay free of DOM-only APIs. */
const PURE_SYNC_FILES = [
  "kit/sync/messages.ts",
  "kit/sync/check.ts",
  "kit/sync/send-loop.ts",
  "kit/sync/delay.ts",
  "kit/sync/delay-stats.ts",
];

/** APIs the Pure_Controller_Files must not use (controller spec, Requirement 13.1). */
const CONTROLLER_FORBIDDEN: ReadonlyArray<readonly [string, RegExp]> = [
  ["document", /\bdocument\b/g],
  ["window", /\bwindow\b/g],
  ["navigator", /\bnavigator\b/g],
  ["WebSocket", /\bWebSocket\b/g],
  ["fetch", /\bfetch\b/g],
  ["setTimeout", /\bsetTimeout\b/g],
  ["setInterval", /\bsetInterval\b/g],
  ["requestAnimationFrame", /\brequestAnimationFrame\b/g],
  ["Date.now", /\bDate\s*\.\s*now\b/g],
  ["performance.now", /\bperformance\s*\.\s*now\b/g],
];

function findApis(source: string, list: ReadonlyArray<readonly [string, RegExp]>): string[] {
  const masked = maskSource(source);
  const found: string[] = [];
  for (const [name, re] of list) {
    for (const m of masked.matchAll(re)) {
      let line = 1;
      for (let k = 0; k < m.index; k++) if (masked[k] === "\n") line++;
      found.push(`${name} (line ${line})`);
    }
  }
  return found;
}

export const findLobbyForbiddenApis = (source: string): string[] => findApis(source, LOBBY_FORBIDDEN);
export const findControllerForbiddenApis = (source: string): string[] => findApis(source, CONTROLLER_FORBIDDEN);
export const findDomApis = (source: string): string[] => findApis(source, DOM_ONLY);

// ---------------------------------------------------------------------------
// Repository scan
// ---------------------------------------------------------------------------

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SKIPPED_DIRS = new Set(["node_modules", "dist", "spike"]);

function listTsFiles(dir: string, rel = ""): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(path.join(dir, rel), { withFileTypes: true })) {
    const childRel = rel === "" ? entry.name : `${rel}/${entry.name}`;
    if (entry.isDirectory()) {
      if (SKIPPED_DIRS.has(entry.name) || entry.name.startsWith(".")) continue;
      files.push(...listTsFiles(dir, childRel));
    } else if (entry.isFile() && entry.name.endsWith(".ts")) {
      files.push(childRel);
    }
  }
  return files.sort();
}

const FILES = listTsFiles(ROOT);
const read = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

describe("import rules: the repository", () => {
  it("the Pure_Controller_Files exist and use no browser, network, timer or clock API", () => {
    expect(PURE_CONTROLLER_FILES).toHaveLength(6);
    for (const f of PURE_CONTROLLER_FILES) expect(existsSync(path.join(ROOT, f)), f).toBe(true);
    const found = PURE_CONTROLLER_FILES.flatMap((f) => findControllerForbiddenApis(read(f)).map((x) => `${f}: ${x}`));
    expect(found).toEqual([]);
  });

  it("the Phantom class lives in kit/phantoms/ and no top-level phantoms/ folder exists (Requirement 14.9)", () => {
    expect(existsSync(path.join(ROOT, "phantoms"))).toBe(false);
    expect(existsSync(path.join(ROOT, "kit/phantoms/phantom.ts"))).toBe(true);
    expect(FILES.some((f) => f.startsWith("phantoms/"))).toBe(false);
  });

  it("the test pad is gone and nothing imports it (controller spec, Requirement 10.6)", () => {
    expect(existsSync(path.join(ROOT, "clients/phone/test-pad.ts"))).toBe(false);
    const importers = FILES.flatMap((f) =>
      parseImports(read(f))
        .filter((r) => r.spec.endsWith("test-pad.ts"))
        .map((r) => `${f}:${r.line}: "${r.spec}"`),
    );
    expect(importers).toEqual([]);
  });

  it("finds a reasonable set of files and imports", () => {
    expect(FILES.length).toBeGreaterThan(50);
    for (const area of ["kit/lobby/", "kit/sync/", "server/", "clients/screen/", "clients/phone/", "kit/phantoms/", "tests/"]) {
      expect(FILES.some((f) => f.startsWith(area)), area).toBe(true);
    }
    expect(FILES.some((f) => f.startsWith("spike/") || f.includes("node_modules/") || f.startsWith("dist/"))).toBe(false);
    expect(FILES).toContain("kit/lobby/lobby.ts");
    expect(FILES).toContain("server/relay.ts");
    expect(FILES).toContain("tests/imports.test.ts");

    const all = FILES.flatMap((f) => parseImports(read(f)));
    expect(all.length).toBeGreaterThan(100);
    expect(all.some((r) => r.typeOnly)).toBe(true);
    expect(all.some((r) => r.spec === "ws")).toBe(true);
    expect(all.some((r) => r.spec === "uqr")).toBe(true);
    expect(all.some((r) => r.spec.startsWith("node:"))).toBe(true);
  });

  it("follows the dependency table and ends every relative import in .ts", () => {
    const violations = FILES.flatMap((f) => checkImports(f, parseImports(read(f))));
    expect(violations).toEqual([]);
  });

  it("only imports files that exist", () => {
    const missing: string[] = [];
    for (const file of FILES) {
      for (const ref of parseImports(read(file))) {
        if (!ref.spec.startsWith(".")) continue;
        const target = path.join(ROOT, path.posix.dirname(file), ref.spec);
        if (!existsSync(target)) missing.push(`${file}:${ref.line}: "${ref.spec}"`);
      }
    }
    expect(missing).toEqual([]);
  });

  // Scans every kit/lobby file, test files included: none of them needs these APIs
  // (time and random bytes are passed in as arguments, even in the tests).
  it("kit/lobby uses no timers, clock, random, crypto or DOM (Requirement 15.1)", () => {
    const lobbyFiles = FILES.filter((f) => f.startsWith("kit/lobby/"));
    expect(lobbyFiles.length).toBeGreaterThan(5);
    const found = lobbyFiles.flatMap((f) => findLobbyForbiddenApis(read(f)).map((x) => `${f}: ${x}`));
    expect(found).toEqual([]);
  });

  it("the pure kit/sync files use no DOM-only API", () => {
    for (const f of PURE_SYNC_FILES) expect(FILES, f).toContain(f);
    const found = PURE_SYNC_FILES.flatMap((f) => findDomApis(read(f)).map((x) => `${f}: ${x}`));
    expect(found).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Scanner and rule checks on fake input
// ---------------------------------------------------------------------------

const violationsOf = (file: string, lines: string[]): string[] => checkImports(file, parseImports(lines.join("\n")));

describe("import rules: parseImports", () => {
  it("reads every import form", () => {
    const refs = parseImports(
      [
        'import a from "./a.ts";',
        'import { b, type C } from "./b.ts";',
        'import type { D } from "./d.ts";',
        'import * as e from "./e.ts";',
        'import f, { g } from "./f.ts";',
        'export { h } from "./h.ts";',
        'export * from "./i.ts";',
        'export type { J } from "./j.ts";',
        'import "./side.ts";',
        'const k = await import("./k.ts");',
        "import {",
        "  l,",
        "  m,",
        '} from "./lm.ts";',
      ].join("\n"),
    );
    expect(refs.map((r) => r.spec)).toEqual([
      "./a.ts", "./b.ts", "./d.ts", "./e.ts", "./f.ts", "./h.ts", "./i.ts", "./j.ts", "./side.ts", "./k.ts", "./lm.ts",
    ]);
    const typeOnly = refs.filter((r) => r.typeOnly).map((r) => r.spec);
    expect(typeOnly).toEqual(["./d.ts", "./j.ts"]);
    expect(refs.find((r) => r.spec === "./lm.ts")?.line).toBe(11);
    expect(refs.find((r) => r.spec === "./side.ts")?.kind).toBe("side-effect");
    expect(refs.find((r) => r.spec === "./k.ts")?.kind).toBe("dynamic");
  });

  it("ignores imports inside comments, strings, templates and regexes", () => {
    const refs = parseImports(
      [
        '// import x from "../games/x.ts";',
        '/* import y from "../games/y.ts"; */',
        "const s = 'import z from \"../games/z.ts\"';",
        "const t = `import w from \"../games/w.ts\" ${1 + 1}`;",
        "const u = /import v from/.test(s);",
        'const url = "http://example.com"; // import q from "../games/q.ts";',
        'import real from "./real.ts";',
      ].join("\n"),
    );
    expect(refs.map((r) => r.spec)).toEqual(["./real.ts"]);
  });
});

describe("import rules: checkImports on fake imports", () => {
  it("accepts allowed imports", () => {
    expect(violationsOf("kit/sync/a.ts", ['import { x } from "./b.ts";'])).toEqual([]);
    expect(violationsOf("kit/lobby/a.ts", ['import type { X } from "../sync/messages.ts";', 'import { y } from "./b.ts";'])).toEqual([]);
    expect(violationsOf("server/a.ts", ['import { WebSocketServer } from "ws";', 'import { f } from "node:fs";', 'import { j } from "../kit/lobby/lobby.ts";', 'import { s } from "../kit/sync/check.ts";'])).toEqual([]);
    expect(violationsOf("clients/screen/a.ts", ['import { encode } from "uqr";', 'import { s } from "../../kit/sync/check.ts";', 'import { v } from "./view.ts";'])).toEqual([]);
    expect(violationsOf("kit/phantoms/a.ts", ['import { s } from "../sync/phone-link.ts";'])).toEqual([]);
    expect(violationsOf("tests/a.test.ts", ['import { it } from "vitest";', 'import { s } from "../server/start-server.ts";', 'import { P } from "../kit/phantoms/phantom.ts";'])).toEqual([]);
    expect(violationsOf("kit/lobby/a.test.ts", ['import fc from "fast-check";', 'import { it } from "vitest";'])).toEqual([]);
    expect(violationsOf("clients/phone/spirit-board.ts", ['import { p } from "../../games/spirit-board/phone.ts";', 'import { s } from "../../kit/sync/check.ts";'])).toEqual([]);
    expect(violationsOf("clients/screen/spirit-board.ts", ['import { s } from "../../games/spirit-board/screen.ts";'])).toEqual([]);
  });

  it("rejects kit/ importing games/ or any other outside folder", () => {
    expect(violationsOf("kit/sync/a.ts", ['import { r } from "../../games/spirit-board/rules.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/lobby/a.ts", ['import { r } from "../../games/spirit-board/rules.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/inputs/a.ts", ['import { r } from "../../server/relay.ts";'])).toHaveLength(1);
  });

  it("rejects any import of spike/ from any folder", () => {
    for (const file of ["kit/sync/a.ts", "server/a.ts", "clients/phone/a.ts", "kit/phantoms/a.ts", "tests/a.test.ts", "games/spirit-board/a.ts", "vite.config.ts"]) {
      const depth = file.split("/").length - 1;
      const up = depth === 0 ? "./" : "../".repeat(depth);
      expect(violationsOf(file, [`import { x } from "${up}spike/x.ts";`]), file).not.toEqual([]);
    }
  });

  it("limits kit/sync to kit/sync and kit/lobby to type imports from kit/sync", () => {
    expect(violationsOf("kit/sync/a.ts", ['import { j } from "../lobby/lobby.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/sync/a.ts", ['import { WebSocket } from "ws";'])).toHaveLength(1);
    expect(violationsOf("kit/lobby/a.ts", ['import { m } from "../sync/messages.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/lobby/a.ts", ['import { type M } from "../sync/messages.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/lobby/a.ts", ['import { n } from "node:crypto";'])).toHaveLength(1);
    expect(violationsOf("kit/lobby/a.ts", ['import fc from "fast-check";'])).toHaveLength(1);
  });

  it("limits server/ to kit/lobby, kit/sync, ws and node:*", () => {
    expect(violationsOf("server/a.ts", ['import { r } from "../games/spirit-board/rules/rules.ts";'])).toHaveLength(1);
    expect(violationsOf("server/a.ts", ['import { c } from "../clients/screen/main.ts";'])).toHaveLength(1);
    expect(violationsOf("server/a.ts", ['import { p } from "../kit/phantoms/phantom.ts";'])).toHaveLength(1);
    expect(violationsOf("server/a.ts", ['import { u } from "uqr";'])).toHaveLength(1);
  });

  it("limits clients/ to kit/ (not kit/phantoms), uqr and the two game start scripts", () => {
    expect(violationsOf("clients/phone/a.ts", ['import { s } from "../../server/relay.ts";'])).toHaveLength(1);
    expect(violationsOf("clients/phone/a.ts", ['import { p } from "../../kit/phantoms/phantom.ts";'])).toHaveLength(1);
    expect(violationsOf("clients/phone/a.ts", ['import { r } from "../../games/spirit-board/rules.ts";'])).toHaveLength(1);
    expect(violationsOf("clients/phone/a.ts", ['import { r } from "../screen/main.ts";'])).toHaveLength(1);
    expect(violationsOf("clients/phone/a.ts", ['import { w } from "ws";'])).toHaveLength(1);
    expect(violationsOf("clients/phone/a.ts", ['import { p } from "../../games/spirit-board/phone.ts";'])).toHaveLength(1);
    expect(violationsOf("clients/screen/spirit-board.ts", ['import { r } from "../../games/spirit-board/rules.ts";'])).toHaveLength(1);
    expect(violationsOf("clients/screen/spirit-board.ts", ['import { p } from "../../games/spirit-board/phone.ts";'])).toHaveLength(1);
    expect(violationsOf("clients/phone/spirit-board.ts", ['import { s } from "../../games/spirit-board/screen.ts";'])).toHaveLength(1);
    expect(violationsOf("clients/screen/spirit-board.ts", ['export { s } from "../../games/spirit-board/rules.ts";'])).toHaveLength(1);
    expect(violationsOf("clients/phone/spirit-board.ts", ['const m = await import("../../games/spirit-board/rules.ts");'])).toHaveLength(1);
  });

  it("limits kit/phantoms/ to kit/sync, the Pure_Controller_Files and itself", () => {
    expect(violationsOf("kit/phantoms/a.ts", ['import { e } from "../inputs/events.ts";', 'import { p } from "./phantom.ts";'])).toEqual([]);
    expect(violationsOf("kit/phantoms/a.ts", ['import { t } from "../inputs/tap-input.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/phantoms/a.ts", ['import { a } from "../outputs/audio.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/phantoms/a.ts", ['import { j } from "../lobby/lobby.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/phantoms/a.ts", ['import { s } from "../../server/relay.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/phantoms/a.ts", ['import { c } from "../../clients/phone/main.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/phantoms/a.ts", ['import { r } from "../../games/spirit-board/rules.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/phantoms/a.ts", ['import { w } from "ws";'])).toHaveLength(1);
    expect(violationsOf("kit/phantoms/a.test.ts", ['import { it } from "vitest";'])).toEqual([]);
  });

  it("keeps games/spirit-board to five kit/ folders and its own folder", () => {
    expect(violationsOf("games/spirit-board/screen.ts", ['import { r } from "./rules.ts";', 'import { s } from "../../kit/sync/messages.ts";'])).toEqual([]);
    for (const area of ["lobby", "sync", "inputs", "outputs", "phantoms"]) {
      expect(violationsOf("games/spirit-board/a.ts", [`import { x } from "../../kit/${area}/x.ts";`]), area).toEqual([]);
    }
    expect(violationsOf("games/spirit-board/a.ts", ['import { P } from "../../kit/phantoms/phantom.ts";'])).toEqual([]);
    expect(violationsOf("games/spirit-board/a.ts", ['import { x } from "../../kit/game-spec/x.ts";'])).toHaveLength(1);
    expect(violationsOf("games/spirit-board/a.ts", ['import { w } from "ws";'])).toHaveLength(1);
    expect(violationsOf("games/spirit-board/a.ts", ['import { f } from "node:fs";'])).toHaveLength(1);
    expect(violationsOf("games/spirit-board/a.ts", ['import { it } from "vitest";'])).toHaveLength(1);
    expect(violationsOf("games/spirit-board/a.ts", ['import { s } from "../../clients/screen/shell.ts";'])).toHaveLength(1);
    expect(violationsOf("games/spirit-board/a.ts", ['import { s } from "../../server/relay.ts";'])).toHaveLength(1);
    expect(violationsOf("games/spirit-board/a.ts", ['import { r } from "../the-possessed/rules.ts";'])).toHaveLength(1);
    expect(violationsOf("games/spirit-board/a.ts", ['const m = await import("../../clients/screen/shell.ts");'])).toHaveLength(1);
    expect(violationsOf("games/spirit-board/a.ts", ['export { x } from "ws";'])).toHaveLength(1);
  });

  it("lets games/spirit-board tests and test-arbitraries use vitest and fast-check only", () => {
    expect(violationsOf("games/spirit-board/a.test.ts", ['import fc from "fast-check";', 'import { it } from "vitest";'])).toEqual([]);
    expect(violationsOf("games/spirit-board/test-arbitraries.ts", ['import fc from "fast-check";'])).toEqual([]);
    expect(violationsOf("games/spirit-board/a.test.ts", ['import { f } from "node:fs";'])).toHaveLength(1);
    expect(violationsOf("games/spirit-board/a.test.ts", ['import { w } from "ws";'])).toHaveLength(1);
  });

  it("keeps other games to kit/ and their own folder", () => {
    expect(violationsOf("games/the-possessed/a.ts", ['import { x } from "../../kit/game-spec/x.ts";'])).toEqual([]);
    expect(violationsOf("games/the-possessed/a.ts", ['import { r } from "../spirit-board/rules.ts";'])).toHaveLength(1);
  });

  it("requires .ts on relative imports, in every import form", () => {
    expect(violationsOf("kit/sync/a.ts", ['import { x } from "./b";'])).toHaveLength(1);
    expect(violationsOf("kit/sync/a.ts", ['import { x } from "./b.js";'])).toHaveLength(1);
    expect(violationsOf("kit/sync/a.ts", ['export * from "./b";'])).toHaveLength(1);
    expect(violationsOf("kit/sync/a.ts", ['import "./b";'])).toHaveLength(1);
    expect(violationsOf("kit/sync/a.ts", ['const x = await import("./b");'])).toHaveLength(1);
  });

  it("catches violations in re-exports, side-effect imports and dynamic imports", () => {
    expect(violationsOf("kit/sync/a.ts", ['export { r } from "../../games/x/rules.ts";'])).toHaveLength(1);
    expect(violationsOf("kit/sync/a.ts", ['import "../../spike/x.ts";'])).not.toEqual([]);
    expect(violationsOf("kit/sync/a.ts", ['const m = await import("../../games/x/rules.ts");'])).toHaveLength(1);
  });

  it("reports the file and line", () => {
    const v = violationsOf("kit/sync/a.ts", ["", 'import { r } from "../../games/x/rules.ts";']);
    expect(v[0]).toMatch(/^kit\/sync\/a\.ts:2: /);
  });
});

describe("import rules: the Game_Screen Page_Entry (Requirements 1.8, 1.10)", () => {
  const ENTRY = "clients/screen/spirit-board.ts";

  it("exists and loads the game's screen.ts and the Screen_Shell", () => {
    expect(existsSync(path.join(ROOT, ENTRY))).toBe(true);
    const specs = parseImports(read(ENTRY)).map((r) => r.spec);
    expect(specs).toContain("../../games/spirit-board/screen.ts");
    expect(specs).toContain("./shell.ts");
  });

  it("imports no main.ts, debug-controls.ts or delay-panel.ts", () => {
    const banned = ["main.ts", "debug-controls.ts", "delay-panel.ts"];
    const bad = parseImports(read(ENTRY))
      .filter((r) => banned.includes(path.posix.basename(r.spec)))
      .map((r) => `${ENTRY}:${r.line}: "${r.spec}"`);
    expect(bad).toEqual([]);
  });

  it("is loaded by the game page with a root path", () => {
    const html = read("clients/spirit-board/index.html");
    expect(html).toContain('<script type="module" src="/screen/spirit-board.ts"></script>');
  });
});

describe("import rules: the Game_Phone Page_Entry (Requirement 1.8)", () => {
  const ENTRY = "clients/phone/spirit-board.ts";

  it("exists and loads the game's phone.ts and the Phone_Shell", () => {
    expect(existsSync(path.join(ROOT, ENTRY))).toBe(true);
    const specs = parseImports(read(ENTRY)).map((r) => r.spec);
    expect(specs).toContain("../../games/spirit-board/phone.ts");
    expect(specs).toContain("./shell.ts");
  });

  it("imports no main.ts and no demo-controller.ts", () => {
    const banned = ["main.ts", "demo-controller.ts"];
    const bad = parseImports(read(ENTRY))
      .filter((r) => banned.includes(path.posix.basename(r.spec)))
      .map((r) => `${ENTRY}:${r.line}: "${r.spec}"`);
    expect(bad).toEqual([]);
  });

  it("is loaded by the game page with a root path", () => {
    const html = read("clients/spirit-board/phone/index.html");
    expect(html).toContain('<script type="module" src="/phone/spirit-board.ts"></script>');
  });
});

describe("import rules: forbidden APIs", () => {
  it("finds each forbidden API used in kit/lobby code", () => {
    const code = [
      "const a = Date.now();",
      "const b = performance.now();",
      "const c = Math.random();",
      "const d = crypto.getRandomValues(new Uint8Array(1));",
      "setTimeout(() => {}, 1);",
      "setInterval(() => {}, 1);",
      "document.title = 'x';",
      "window.alert('x');",
    ].join("\n");
    const found = findLobbyForbiddenApis(code).map((x) => x.split(" ")[0]);
    expect(found.sort()).toEqual(
      ["Date.now", "Math.random", "crypto", "document", "performance.now", "setInterval", "setTimeout", "window"].sort(),
    );
  });

  it("ignores the names inside comments and strings", () => {
    const code = [
      "// Math.random and crypto are not used here",
      "/* Date.now() */",
      "const s = 'setTimeout window document';",
      "const t = `performance.now ${1}`;",
      "const ok = 1;",
    ].join("\n");
    expect(findLobbyForbiddenApis(code)).toEqual([]);
  });

  it("still sees code inside a template substitution", () => {
    expect(findLobbyForbiddenApis("const t = `x ${Date.now()}`;")).toHaveLength(1);
  });

  it("finds DOM-only APIs", () => {
    expect(findDomApis("const w = window.innerWidth; navigator.vibrate(1);")).toHaveLength(2);
    expect(findDomApis("// window\nconst ok = 1;")).toEqual([]);
  });
});
