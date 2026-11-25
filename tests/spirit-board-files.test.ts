// Text checks for the Spirit Board files (spirit-board spec, task 18.2).
//
// Requirements: 1.4 (page titles), 1.7 (page background and stylesheets), 13.2 (banned words in
// the pure files), 14.3 (no Role names in clients/ and server/), 14.4 and 14.8 (game.yaml as text
// lines, no YAML parser), 14.5 (no trademarked names), 14.9 (Phantom class location and imports).
//
// These checks read files with node:fs, which the Game_Folder may not do, so they live here.
// `maskSource` comes from imports.test.ts: it blanks comments to spaces and string and regex text
// to "\0", keeping every offset and newline.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { THEME } from "../games/spirit-board/theme.ts";
import { maskSource } from "./imports.test.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

const GAME_SCREEN_PAGE = "clients/spirit-board/index.html";
const GAME_PHONE_PAGE = "clients/spirit-board/phone/index.html";
const GAME_PAGES = [GAME_SCREEN_PAGE, GAME_PHONE_PAGE];
const DEMO_PAGES = ["clients/screen/index.html", "clients/phone/index.html"];
const GAME_FOLDER = "games/spirit-board";
const GAME_YAML = `${GAME_FOLDER}/game.yaml`;

/** Every file under `rel` (repo-relative, "/" separators), sorted. Skips node_modules, dist and dot folders. */
function listFiles(rel: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
    const child = `${rel}/${entry.name}`;
    if (entry.isDirectory()) {
      if (entry.name === "node_modules" || entry.name === "dist" || entry.name.startsWith(".")) continue;
      files.push(...listFiles(child));
    } else if (entry.isFile()) {
      files.push(child);
    }
  }
  return files.sort();
}

/** Every .ts file in the repository except spike/, node_modules/, dist/ and dot folders. */
function listRepoTsFiles(): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(ROOT, { withFileTypes: true })) {
    if (entry.name === "spike" || entry.name === "node_modules" || entry.name === "dist" || entry.name.startsWith(".")) continue;
    if (entry.isDirectory()) files.push(...listFiles(entry.name).filter((f) => f.endsWith(".ts")));
    else if (entry.isFile() && entry.name.endsWith(".ts")) files.push(entry.name);
  }
  return files.sort();
}

const lineOf = (text: string, index: number): number => {
  let line = 1;
  for (let k = 0; k < index; k++) if (text[k] === "\n") line++;
  return line;
};

// ---------------------------------------------------------------------------
// Requirement 1.4: page titles
// ---------------------------------------------------------------------------

export function pageTitle(html: string): string | null {
  const m = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m === null ? null : m[1].trim();
}

describe("page titles (Requirement 1.4)", () => {
  it("the Game_Screen and the Game_Phone titles contain \"Spirit Board\"", () => {
    for (const page of GAME_PAGES) {
      const title = pageTitle(read(page));
      expect(title, page).not.toBeNull();
      expect(title, page).toContain("Spirit Board");
    }
  });

  it("the kit demo Screen_Client and Phone_Client titles do not contain \"Spirit Board\"", () => {
    for (const page of DEMO_PAGES) {
      const title = pageTitle(read(page));
      expect(title, page).not.toBeNull();
      expect(title, page).not.toContain("Spirit Board");
    }
  });

  it("pageTitle reads the title element", () => {
    expect(pageTitle("<head><title> A b </title></head>")).toBe("A b");
    expect(pageTitle("<head></head>")).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Requirement 1.7: dark background, no stylesheet
// ---------------------------------------------------------------------------

/** Relative luminance (WCAG 2) of "#rgb", "#rrggbb" or "rgb(r, g, b)"; null when the text is none of them. */
export function relativeLuminance(color: string): number | null {
  const text = color.trim().toLowerCase();
  let channels: number[] | null = null;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(text);
  if (hex !== null) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join("") : hex[1];
    channels = [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16));
  } else {
    const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*[\d.]+\s*)?\)$/.exec(text);
    if (rgb !== null) channels = [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  }
  if (channels === null) return null;
  const [r, g, b] = channels.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The first colour in the `background` or `background-color` declaration of the <body style="..."> attribute. */
export function bodyBackground(html: string): string | null {
  const body = /<body\b[^>]*\bstyle\s*=\s*"([^"]*)"/i.exec(html);
  if (body === null) return null;
  const decl = /(?:^|;)\s*background(?:-color)?\s*:\s*([^;]*)/i.exec(body[1]);
  if (decl === null) return null;
  const color = /#[0-9a-f]{3,6}\b|rgba?\([^)]*\)/i.exec(decl[1]);
  return color === null ? null : color[0];
}

const STYLESHEET_LINK = /<link\b[^>]*\brel\s*=\s*["']?\s*stylesheet\b/i;

describe("page background and stylesheets (Requirement 1.7)", () => {
  it("each game page sets a body background with relative luminance of at most 0.05", () => {
    for (const page of GAME_PAGES) {
      const color = bodyBackground(read(page));
      expect(color, `${page}: body background`).not.toBeNull();
      const lum = relativeLuminance(color ?? "");
      expect(lum, `${page}: ${color}`).not.toBeNull();
      expect(lum ?? 1, `${page}: ${color}`).toBeLessThanOrEqual(0.05);
    }
  });

  it("the screen page's body background equals room and the phone page's equals phoneBg (1.13, 23.15; spirit-board-kit-look 1.3, 1.4; phone-look 1.4)", () => {
    expect(bodyBackground(read(GAME_SCREEN_PAGE)), GAME_SCREEN_PAGE).toBe(THEME.colours.room);
    expect(bodyBackground(read(GAME_PHONE_PAGE)), GAME_PHONE_PAGE).toBe(THEME.colours.phoneBg);
  });

  it("no game page has a <link rel=\"stylesheet\">", () => {
    for (const page of GAME_PAGES) expect(STYLESHEET_LINK.test(read(page)), page).toBe(false);
  });

  it("the helpers compute luminance and spot stylesheet links", () => {
    expect(relativeLuminance("#000")).toBe(0);
    expect(relativeLuminance("#ffffff")).toBeCloseTo(1, 10);
    expect(relativeLuminance("rgb(255, 255, 255)")).toBeCloseTo(1, 10);
    expect(relativeLuminance("#808080") ?? 0).toBeGreaterThan(0.05);
    expect(relativeLuminance("red")).toBeNull();
    expect(bodyBackground('<body style="margin:0; background-color: #101010">')).toBe("#101010");
    expect(bodyBackground("<body>")).toBeNull();
    expect(STYLESHEET_LINK.test('<link href="a.css" rel="stylesheet">')).toBe(true);
    expect(STYLESHEET_LINK.test('<link rel="icon" href="a.png">')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Requirement 13.2: banned words in the pure files
// ---------------------------------------------------------------------------

/** The pure files of the design's file layout, marked "(pure)". colour.ts moved to kit/look/. */
const PURE_FILES = [
  "constants.ts",
  "rules/random.ts",
  "rules/board.ts",
  "rules/names.ts",
  "rules/clues.ts",
  "rules/rules.ts",
  "rules/wire.ts",
  "host/phantom-names.ts",
  "host/round-host.ts",
  "host/phantom-bot.ts",
  "screen/screen-fx.ts",
  "phone/phone-view.ts",
  "look/motion.ts",
  "look/blend.ts",
  "rules/intensity.ts",
  "screen/scene-layout.ts",
  "look/flash-guard.ts",
  "look/motion-paths.ts",
  "host/seat-rows.ts",
  "screen/screen-frame.ts",
  "phone/guide-dial.ts",
  "phone/phone-fx.ts",
].map((f) => `${GAME_FOLDER}/${f}`).concat(["kit/look/colour.ts"]);

const BANNED_WORDS: ReadonlyArray<readonly [string, RegExp]> = [
  ["document", /\bdocument\b/g],
  ["window", /\bwindow\b/g],
  ["navigator", /\bnavigator\b/g],
  ["WebSocket", /\bWebSocket\b/g],
  ["fetch", /\bfetch\b/g],
  ["setTimeout", /\bsetTimeout\b/g],
  ["setInterval", /\bsetInterval\b/g],
  ["requestAnimationFrame", /\brequestAnimationFrame\b/g],
  ["Date.now", /\bDate\s*\.\s*now\b/g],
  ["new Date", /\bnew\s+Date\b/g],
  ["performance.now", /\bperformance\s*\.\s*now\b/g],
  ["Math.random", /\bMath\s*\.\s*random\b/g],
  ["crypto", /\bcrypto\b/g],
];

/**
 * `source` with comments (and only comments) turned into spaces. maskSource blanks comments to
 * " " and string, template and regex text to "\0", so a character is comment text when the mask
 * has a space where the original does not.
 */
export function withoutComments(source: string): string {
  const masked = maskSource(source);
  let out = "";
  for (let i = 0; i < source.length; i++) out += masked[i] === " " && source[i] !== " " && source[i] !== "\t" ? " " : source[i];
  return out;
}

export function findBannedWords(source: string): string[] {
  const code = withoutComments(source);
  const found: string[] = [];
  for (const [name, re] of BANNED_WORDS) {
    for (const m of code.matchAll(re)) found.push(`${name} (line ${lineOf(code, m.index)})`);
  }
  return found;
}

describe("banned words in the pure files (Requirement 13.2)", () => {
  it("lists only files that exist", () => {
    for (const f of PURE_FILES) expect(existsSync(path.join(ROOT, f)), f).toBe(true);
    expect(PURE_FILES).toContain(`${GAME_FOLDER}/rules/rules.ts`);
    expect(PURE_FILES).toContain(`${GAME_FOLDER}/host/round-host.ts`);
    expect(PURE_FILES).toContain(`${GAME_FOLDER}/host/phantom-bot.ts`);
  });

  it("no pure file uses a banned word outside comments", () => {
    const found = PURE_FILES.flatMap((f) => findBannedWords(read(f)).map((x) => `${f}: ${x}`));
    expect(found).toEqual([]);
  });

  it("findBannedWords finds code, skips comments and matches whole words", () => {
    const src = [
      "// document window fetch Math.random",
      "/* crypto",
      "   setTimeout */",
      "const a = Date . now();",
      "const b = new   Date(0);",
      "const c = shake.window;",
      "const d = windowed + fetcher + documents;",
      'const e = "navigator";',
    ].join("\n");
    expect(findBannedWords(src)).toEqual(["window (line 6)", "navigator (line 8)", "Date.now (line 4)", "new Date (line 5)"]);
  });
});

// ---------------------------------------------------------------------------
// Requirement 14.3: no Role names in clients/ and server/
// ---------------------------------------------------------------------------

const ROLE_NAME = /\b(?:Guide|Seer|Medium|Keeper)\b/g;
const TEXT_EXTENSIONS = new Set([".ts", ".html", ".css", ".json"]);

describe("no Role names in clients/ and server/ (Requirement 14.3)", () => {
  it("no file there contains Guide, Seer, Medium or Keeper as a whole word, case-sensitive", () => {
    const files = [...listFiles("clients"), ...listFiles("server")].filter((f) => TEXT_EXTENSIONS.has(path.extname(f)));
    expect(files.length).toBeGreaterThan(20);
    expect(files).toContain(GAME_SCREEN_PAGE);
    expect(files).toContain("clients/phone/spirit-board.ts");
    const found = files.flatMap((f) => {
      const text = read(f);
      return [...text.matchAll(ROLE_NAME)].map((m) => `${f}:${lineOf(text, m.index)}: ${m[0]}`);
    });
    expect(found).toEqual([]);
  });

  it("the pattern is case-sensitive and whole-word", () => {
    expect("Guide".match(ROLE_NAME)).toEqual(["Guide"]);
    expect("guide guidebook Mediumship keeper".match(ROLE_NAME)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Requirements 14.4 and 14.8: game.yaml as text lines
// ---------------------------------------------------------------------------

const TOP_KEYS = ["id", "title", "players", "roles", "inputs", "outputs", "screens", "win", "lose"];
const TOP_KEY_LINE = /^([A-Za-z_][\w-]*):(.*)$/;

/** Top-level keys of a YAML text, with the 1-based line and everything that belongs to each key (comments and blank lines dropped). */
export function topLevelSections(yaml: string): Array<{ key: string; line: number; body: string[] }> {
  const sections: Array<{ key: string; line: number; body: string[] }> = [];
  let current: { key: string; line: number; body: string[] } | null = null;
  yaml.split("\n").forEach((raw, i) => {
    const line = raw.replace(/\r$/, "");
    const m = TOP_KEY_LINE.exec(line);
    if (m !== null) {
      current = { key: m[1], line: i + 1, body: m[2].trim() === "" ? [] : [m[2].trim()] };
      sections.push(current);
    } else if (current !== null && line.trim() !== "" && !line.trimStart().startsWith("#")) {
      current.body.push(line);
    }
  });
  return sections;
}

/** The `name: value` lines of a section body, in order. */
const pairsOf = (body: string[]): Array<[string, string]> =>
  body.map((l): [string, string] | null => {
    const m = /^\s+([\w-]+):\s*(.*?)\s*$/.exec(l);
    return m === null ? null : [m[1], m[2]];
  }).filter((p): p is [string, string] => p !== null);

/** The `- item` lines of a section body, in order. */
const itemsOf = (body: string[]): string[] =>
  body.map((l) => /^\s+-\s+(.*?)\s*$/.exec(l)?.[1]).filter((x): x is string => x !== undefined);

describe("game.yaml (Requirements 14.4 and 14.8)", () => {
  const yaml = read(GAME_YAML);
  const sections = topLevelSections(yaml);
  const section = (key: string): string[] => {
    const found = sections.filter((s) => s.key === key);
    expect(found, `section ${key}`).toHaveLength(1);
    return found[0].body;
  };

  it("has the nine top-level keys at column 1, each exactly once, and no other", () => {
    expect(sections.map((s) => s.key).sort()).toEqual([...TOP_KEYS].sort());
    for (const key of TOP_KEYS) expect(sections.filter((s) => s.key === key), key).toHaveLength(1);
  });

  it("has `id` set to spirit-board and `title` set to Spirit Board", () => {
    expect(section("id")).toEqual(["spirit-board"]);
    expect(section("title")).toEqual(["Spirit Board"]);
  });

  it("players: 1 to 8 players and 4 roles", () => {
    expect(pairsOf(section("players"))).toEqual([["min", "1"], ["max", "8"], ["roles", "4"]]);
  });

  it("roles: exactly guide, seer, medium and keeper", () => {
    const roles = pairsOf(section("roles"));
    expect(roles.map(([k]) => k).sort()).toEqual(["guide", "keeper", "medium", "seer"]);
    for (const [k, v] of roles) expect(v.length, k).toBeGreaterThan(0);
  });

  it("inputs: tilt for the guide, shake for the medium and tap for the keeper", () => {
    expect(pairsOf(section("inputs"))).toEqual([["guide", "tilt"], ["medium", "shake"], ["keeper", "tap"]]);
  });

  it("14.8 outputs: signal and chime for the medium, heart pulse and thump for the keeper, clue text and whisper for the seer, rumble for the guide, wrong notice and sting for everyone, and ambience for the game screen", () => {
    expect(pairsOf(section("outputs"))).toEqual([
      ["medium", "signal, chime"],
      ["keeper", "heart pulse, thump"],
      ["seer", "clue text, whisper"],
      ["guide", "rumble"],
      ["everyone", "wrong notice, sting"],
      ["game-screen", "ambience"],
    ]);
  });

  it("screens: the game screen, waiting, role, watcher and end views", () => {
    expect(itemsOf(section("screens"))).toEqual(["game-screen", "waiting", "role", "watcher", "end"]);
  });

  it("win: the spelled letters equal the whole ghost name", () => {
    const win = section("win").join(" ").toLowerCase();
    expect(win).toContain("spelled letters");
    expect(win).toContain("whole ghost name");
  });

  it("lose: the candle time reaches 0 or less", () => {
    const lose = section("lose").join(" ").toLowerCase();
    expect(lose).toContain("candle time");
    expect(lose).toMatch(/\b0 or less\b/);
  });

  it("topLevelSections ignores indented keys, comments and blank lines", () => {
    const parsed = topLevelSections("# c\nid: a\n\nroles:\n  guide: x\n# c2\n  seer: y\n key: z\n");
    expect(parsed.map((s) => [s.key, s.line])).toEqual([["id", 2], ["roles", 4]]);
    expect(pairsOf(parsed[1].body)).toEqual([["guide", "x"], ["seer", "y"], ["key", "z"]]);
  });
});

// ---------------------------------------------------------------------------
// Requirement 14.5: no trademarked names
// ---------------------------------------------------------------------------

describe("no trademarked names (Requirement 14.5)", () => {
  const names = read(".kiro/trademarks.txt")
    .split("\n")
    .map((l) => l.trim().toLowerCase())
    .filter((l) => l !== "" && !l.startsWith("#"));

  it("reads a non-empty list", () => {
    expect(names.length).toBeGreaterThan(0);
  });

  it("no name from .kiro/trademarks.txt appears, in any letter case, in the Game_Folder, game.yaml or the two game pages", () => {
    const files = [...new Set([...listFiles(GAME_FOLDER), GAME_YAML, ...GAME_PAGES])];
    expect(files).toContain(`${GAME_FOLDER}/rules/rules.ts`);
    const found = files.flatMap((f) => {
      const text = read(f);
      const lower = text.toLowerCase();
      return names.flatMap((name) => {
        const hits: string[] = [];
        for (let at = lower.indexOf(name); at >= 0; at = lower.indexOf(name, at + name.length)) {
          hits.push(`${f}:${lineOf(text, at)}: ${name}`);
        }
        return hits;
      });
    });
    expect(found).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// Requirement 14.9: the Phantom class lives in kit/phantoms/
// ---------------------------------------------------------------------------

const PHANTOM_FILE = "kit/phantoms/phantom.ts";
const NAMED_IMPORT = /\bimport\s+(?:type\s+)?\{([^{}]*)\}\s*from\s*(["'])(\0*)\2/dg;
const PHANTOM_CLASS = /\bclass\s+Phantom\b/;

/** Imports that bring in the name `Phantom`: the specifier and line of each, read from masked text. */
export function phantomImports(source: string): Array<{ spec: string; line: number }> {
  const masked = maskSource(source);
  const out: Array<{ spec: string; line: number }> = [];
  for (const m of masked.matchAll(NAMED_IMPORT)) {
    const names = m[1].split(",").map((n) => n.trim().replace(/^type\s+/, "").split(/\s+as\s+/)[0]);
    if (!names.includes("Phantom")) continue;
    const range = m.indices?.[3];
    if (range === undefined) continue;
    out.push({ spec: source.slice(range[0], range[1]), line: lineOf(source, m.index) });
  }
  return out;
}

describe("the Phantom class location (Requirement 14.9)", () => {
  const files = listRepoTsFiles();

  it("kit/phantoms/phantom.ts and its test exist, and the repository has no top-level phantoms/ folder", () => {
    expect(existsSync(path.join(ROOT, PHANTOM_FILE))).toBe(true);
    expect(existsSync(path.join(ROOT, "kit/phantoms/phantom.test.ts"))).toBe(true);
    expect(existsSync(path.join(ROOT, "phantoms"))).toBe(false);
  });

  it("only kit/phantoms/phantom.ts defines the class Phantom", () => {
    const definers = files.filter((f) => PHANTOM_CLASS.test(maskSource(read(f))));
    expect(definers).toEqual([PHANTOM_FILE]);
  });

  it("every file that imports Phantom imports it from kit/phantoms/phantom.ts", () => {
    const wrong: string[] = [];
    let importers = 0;
    for (const f of files) {
      for (const ref of phantomImports(read(f))) {
        importers++;
        const target = ref.spec.startsWith(".") ? path.posix.normalize(path.posix.join(path.posix.dirname(f), ref.spec)) : ref.spec;
        if (target !== PHANTOM_FILE) wrong.push(`${f}:${ref.line}: "${ref.spec}"`);
      }
    }
    expect(importers).toBeGreaterThan(5);
    expect(wrong).toEqual([]);
  });

  it("no relative import in the repository points at a phantoms/ path other than kit/phantoms/", () => {
    const wrong: string[] = [];
    for (const f of files) {
      const source = read(f);
      const masked = maskSource(source);
      for (const m of masked.matchAll(/\bfrom\s*(["'])(\0*)\1/dg)) {
        const range = m.indices?.[2];
        if (range === undefined) continue;
        const spec = source.slice(range[0], range[1]);
        if (!spec.startsWith(".") || !/(^|\/)phantoms\//.test(spec)) continue;
        const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), spec));
        if (!target.startsWith("kit/phantoms/")) wrong.push(`${f}:${lineOf(source, m.index)}: "${spec}"`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("phantomImports reads named, type and aliased imports and ignores comments", () => {
    const src = [
      'import { Phantom } from "../kit/phantoms/phantom.ts";',
      'import type { Phantom as P, X } from "./a.ts";',
      'import { type Phantom } from "./b.ts";',
      'import { PhantomBot } from "./c.ts";',
      '// import { Phantom } from "./d.ts";',
    ].join("\n");
    expect(phantomImports(src)).toEqual([
      { spec: "../kit/phantoms/phantom.ts", line: 1 },
      { spec: "./a.ts", line: 2 },
      { spec: "./b.ts", line: 3 },
    ]);
  });
});
