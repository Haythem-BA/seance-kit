// Look checks for the Picker (front-page-look spec, task 3).
//
// Requirements: 1.1 (Kit_Colours written once each in picker.css), 1.2 (night
// gradient), 1.3 (Kit_Font from /fonts/Fredoka-Variable.ttf), 1.7 (no @media),
// 2.6 and 2.7 (Tile look and no image file in CSS), 3.1 and 3.3 (Tile_Images
// and Kit_Font licence on disk), 4.2 (Kit_Font used for all text), 6.2 (no
// external URL), 6.3 and 6.4 (checks run in the test suite), 6.5 (no games/
// import from clients/picker).

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MAX_PLAYERS } from "../kit/lobby/lobby.ts";
import { GAMES } from "../clients/picker/games.ts";
import { PLAYERS_TEXT } from "../clients/picker/picker.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PICKER_DIR = "clients/picker";
const PICKER_CSS = `${PICKER_DIR}/picker.css`;
const PICKER_HTML = `${PICKER_DIR}/index.html`;
const PICKER_TS = `${PICKER_DIR}/picker.ts`;
const TILE_MAX_BYTES = 200 * 1024;

const read = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

/** The Kit_Colours from the glossary in requirements.md, by CSS custom property name. */
const KIT_COLOURS: Readonly<Record<string, string>> = {
  night: "#1b1038",
  "night-high": "#2d1a5c",
  tile: "#2a1d4f",
  "tile-foot": "#221640",
  pumpkin: "#ff8a2a",
  "pumpkin-dark": "#d9621a",
  slime: "#8cf06a",
  ghost: "#f4f0ff",
  "ghost-dim": "#c9bfe8",
  moon: "#f3d98a",
};

/** Reads the value of `--name:` from picker.css. Fails if the property is missing or repeated. */
function declaredValue(css: string, name: string): string {
  const pattern = new RegExp(`--${name}\\s*:\\s*([^;]+);`, "g");
  const found = [...css.matchAll(pattern)].map((m) => m[1]!.trim());
  expect(found, `--${name} must be declared exactly once in ${PICKER_CSS}`).toHaveLength(1);
  return found[0]!;
}

/** Every `.ts` file under clients/picker, as repo-relative paths. */
function pickerTsFiles(): string[] {
  return readdirSync(path.join(ROOT, PICKER_DIR))
    .filter((name) => name.endsWith(".ts"))
    .map((name) => `${PICKER_DIR}/${name}`)
    .sort();
}

/** Every import or export specifier in a source file: `from "x"`, `import "x"`, `import("x")`. */
function specifiers(source: string): string[] {
  const pattern = /(?:\bfrom\s*|\bimport\s*\(?\s*|\bimport\s+)["']([^"']+)["']/g;
  return [...source.matchAll(pattern)].map((m) => m[1]!);
}

describe("Kit_Colours in picker.css (Requirements 1.1, 1.2)", () => {
  const css = read(PICKER_CSS);

  it.each(Object.keys(KIT_COLOURS))("--%s is declared once with the glossary value", (name) => {
    expect(declaredValue(css, name).toLowerCase()).toBe(KIT_COLOURS[name]);
  });
});

describe("Kit_Font in picker.css (Requirements 1.3, 4.2)", () => {
  const css = read(PICKER_CSS);
  const fontFaces = [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map((m) => m[1]!);

  it("has one @font-face for Fredoka from /fonts/Fredoka-Variable.ttf with font-display swap", () => {
    const fredoka = fontFaces.filter((block) => /font-family:\s*["']Fredoka["']/.test(block));
    expect(fredoka).toHaveLength(1);
    expect(fredoka[0]).toMatch(/url\(\s*["']\/fonts\/Fredoka-Variable\.ttf["']\s*\)/);
    expect(fredoka[0]).toMatch(/font-display:\s*swap/);
  });

  it("has no IM Fell @font-face rule left in picker.css", () => {
    expect(fontFaces.some((block) => /IM Fell/.test(block))).toBe(false);
    expect(css).not.toMatch(/IM Fell/);
  });

  it("the body uses the Kit_Font", () => {
    const body = css.match(/body\s*\{([^}]*)\}/);
    expect(body![1]).toMatch(/font-family:\s*var\(--font\)/);
    expect(declaredValue(css, "font")).toMatch(/^"Fredoka"/);
  });
});

describe("picker.css has no @media rule (Requirement 1.7)", () => {
  it("contains no @media", () => {
    expect(read(PICKER_CSS)).not.toMatch(/@media/);
  });
});

describe("no external URL in the Picker files (Requirement 6.2)", () => {
  it.each([PICKER_CSS, PICKER_TS, PICKER_HTML])("%s has no http: or https: URL", (file) => {
    expect(read(file)).not.toMatch(/https?:\/\//);
  });
});

describe("PLAYERS_TEXT matches MAX_PLAYERS (Requirements 2.6, 2.7)", () => {
  it("PLAYERS_TEXT is 'Up to <MAX_PLAYERS> players'", () => {
    expect(PLAYERS_TEXT).toBe(`Up to ${MAX_PLAYERS} players`);
  });
});

describe("Tile_Images and Kit_Font files (Requirements 3.1, 3.3)", () => {
  it.each(GAMES.map((game) => game.id))("clients/public/tiles/%s.jpg exists and is at most 200 KB", (id) => {
    const file = path.join(ROOT, "clients/public/tiles", `${id}.jpg`);
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThanOrEqual(TILE_MAX_BYTES);
  });

  it("the Kit_Font file exists", () => {
    expect(existsSync(path.join(ROOT, "clients/public/fonts/Fredoka-Variable.ttf"))).toBe(true);
  });

  it("the Kit_Font licence contains the SIL Open Font License text", () => {
    expect(read("clients/public/fonts/Fredoka-OFL.txt")).toContain("SIL Open Font License");
  });
});

describe("picker code and CSS stay free of games/ imports and images (Requirements 2.6, 6.5)", () => {
  it("no picker .ts file imports from games/", () => {
    const files = pickerTsFiles();
    expect(files.length).toBeGreaterThan(0);
    const offenders = files.filter((file) =>
      specifiers(read(file)).some((spec) => spec.includes("games/")),
    );
    expect(offenders).toEqual([]);
  });

  it("picker.css has no url() that points to an image file", () => {
    const css = read(PICKER_CSS);
    const urls = [...css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map((m) => m[1]!);
    const imageUrl = /\.(png|jpe?g|gif|webp|svg|avif|bmp|ico)(?:[?#].*)?$/i;
    expect(urls.filter((u) => imageUrl.test(u))).toEqual([]);
  });
});
