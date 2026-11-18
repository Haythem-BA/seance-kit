// Look checks for the game picker (game-picker spec, task 4.1).
//
// Requirements: 5.1 (the picker's colours are copies of the Theme and a test keeps them in step),
// 5.3 (the picker imports nothing from games/ and uses no image files).

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { THEME } from "../games/spirit-board/theme.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PICKER_DIR = "clients/picker";
const PICKER_CSS = `${PICKER_DIR}/picker.css`;

const read = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");

/** The CSS custom property names in picker.css that copy a THEME.colours key. */
const COPIED_KEYS = ["room", "cream", "gold", "brass"] as const;

/** Reads the value of `--name:` from picker.css. Fails if the property is missing or repeated. */
function copiedValue(css: string, key: string): string {
  const pattern = new RegExp(`--${key}\\s*:\\s*([^;]+);`, "g");
  const found = [...css.matchAll(pattern)].map((m) => m[1]!.trim());
  expect(found, `--${key} must be declared exactly once in ${PICKER_CSS}`).toHaveLength(1);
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

describe("picker.css colour copies (Requirement 5.1)", () => {
  const css = read(PICKER_CSS);

  it.each(COPIED_KEYS)("--%s equals THEME.colours.%s", (key) => {
    const copy = copiedValue(css, key);
    const theme = THEME.colours[key];
    expect(copy.toLowerCase()).toBe(theme.toLowerCase());
  });
});

describe("picker code and CSS stay free of games/ imports and images (Requirement 5.3)", () => {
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
