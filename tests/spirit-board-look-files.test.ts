// Colour, font and Theme checks for the Spirit Board look (spirit-board-look spec, task 24.2).
//
// Requirements: 1.2 (no colour literal or font family name in the Game_Folder outside the Theme
// and the tests), 1.3 and 7.1 (page backgrounds), 1.12 and 23.13 (the Theme is plain data with no
// run-time import), 7.5 (text over the Fog at its Frenzy opacity), 8.9 (Dark_Letter contrast),
// 14.3 (the Lost colours are darker), 14.4 (Lost letter contrast), 14.5 (Lost Ghost_Name contrast),
// 17.13 (phone text contrast) and 23.2 (the source-text test).
//
// These checks read files with node:fs, which the Game_Folder may not do, so they live here.
// Comments are removed with `withoutComments` from spirit-board-files.test.ts, which blanks them
// with `maskSource` from imports.test.ts. Colour maths comes from games/spirit-board/colour.ts.

import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { contrast, over, parseHex, relLum, type Rgba } from "../kit/look/colour.ts";
import { FOG_OPACITY_FRENZY } from "../games/spirit-board/look/motion.ts";
import { THEME } from "../games/spirit-board/theme.ts";
import { withoutComments } from "./spirit-board-files.test.ts";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const GAME_FOLDER = "games/spirit-board";
const THEME_FILE = `${GAME_FOLDER}/theme.ts`;
/** Helper files that only tests import (Requirement 1.2 names test-arbitraries.ts). */
const TEST_HELPER_FILES = [`${GAME_FOLDER}/test-arbitraries.ts`];

const read = (file: string): string => readFileSync(path.join(ROOT, file), "utf8");
const COLOURS = THEME.colours;
type ColourName = keyof typeof COLOURS;
const colour = (name: ColourName): Rgba => parseHex(COLOURS[name]);

const lineOf = (text: string, index: number): number => {
  let line = 1;
  for (let k = 0; k < index; k++) if (text[k] === "\n") line++;
  return line;
};

/** Every file under the Game_Folder except node_modules and dot files, as repo-relative paths. */
function gameFolderFiles(rel: string = GAME_FOLDER): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(path.join(ROOT, rel), { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const child = `${rel}/${entry.name}`;
    if (entry.isDirectory()) files.push(...gameFolderFiles(child));
    else if (entry.isFile()) files.push(child);
  }
  return files.sort();
}

/** The Game_Folder files that Requirement 1.2 checks: not the Theme, not a test, not a test helper. */
const checkedFiles = (): string[] =>
  gameFolderFiles().filter((f) => f !== THEME_FILE && !f.endsWith(".test.ts") && !TEST_HELPER_FILES.includes(f));

/** The CSS named colour keywords, without transparent, currentcolor and inherit. */
const CSS_NAMED_COLOURS = new Set(
  (
    "aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown " +
    "burlywood cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan " +
    "darkgoldenrod darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid " +
    "darkred darksalmon darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet " +
    "deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro " +
    "ghostwhite gold goldenrod gray grey green greenyellow honeydew hotpink indianred indigo ivory khaki " +
    "lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow " +
    "lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray " +
    "lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine " +
    "mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise " +
    "mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab " +
    "orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru " +
    "pink plum powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown " +
    "seagreen seashell sienna silver skyblue slateblue slategray slategrey snow springgreen steelblue tan " +
    "teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen"
  ).split(" "),
);

/**
 * Ghost names that are also CSS colour keywords. They are Name_List entries of the spirit-board
 * spec (its design, Name_List row), not colour values, so Requirement 1.2 does not count them.
 * Only these exact strings in these files are exempt.
 */
const NAME_LIST_EXEMPT: Record<string, readonly string[]> = {
  [`${GAME_FOLDER}/rules/names.ts`]: ["VIOLET"],
};

const HEX_COLOUR = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})(?![0-9a-z_])/gi;
const COLOUR_FUNCTION = /\b(?:rgba?|hsla?)\(/gi;
const FONT_NAME = /\b(?:IM Fell English SC|IM Fell English|Palatino|Georgia|sans-serif|serif|monospace|cursive|fantasy|system-ui)\b/gi;
const STRING_LITERAL = /"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`/g;

/** Colour and font findings in one file, comments excluded. Each names the file, the line and the text. */
function literalFindings(file: string, source: string): string[] {
  const noLineComments = file.endsWith(".ts") ? withoutComments(source) : source.replace(/(^|\s)#.*$/gm, "$1");
  // CSS comments inside template strings are comments too. Blank them and keep every newline.
  const code = noLineComments.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  const found: string[] = [];
  for (const re of [HEX_COLOUR, COLOUR_FUNCTION, FONT_NAME]) {
    for (const m of code.matchAll(re)) found.push(`${file}:${lineOf(code, m.index)} "${m[0]}"`);
  }
  // A named colour counts as a whole string value, or as a word in text that reads like CSS (it has a colon).
  for (const m of code.matchAll(STRING_LITERAL)) {
    const text = m[0].slice(1, -1);
    const where = `${file}:${lineOf(code, m.index)}`;
    if (CSS_NAMED_COLOURS.has(text.trim().toLowerCase())) {
      if (!NAME_LIST_EXEMPT[file]?.includes(text)) found.push(`${where} "${text}" (named colour)`);
    } else if (text.includes(":")) {
      for (const w of text.toLowerCase().matchAll(/(?<![\w-])[a-z]+(?![\w-])/g)) {
        if (CSS_NAMED_COLOURS.has(w[0])) found.push(`${where} "${w[0]}" in "${text}" (named colour)`);
      }
    }
  }
  return found;
}

/** Fails with the Theme entry, its value and the measured ratio when a contrast is below `min`. */
function expectContrastAtLeast(fg: ColourName, bgName: string, bg: Rgba, min: number): void {
  const ratio = contrast(colour(fg), bg);
  expect(ratio, `Theme entry ${fg} ${COLOURS[fg]} on ${bgName}: contrast ${ratio.toFixed(2)}:1, needs at least ${min}:1`).toBeGreaterThanOrEqual(min);
}

describe("Theme and Game_Folder text checks (Requirement 23.2)", () => {
  it("no Game_Folder file other than theme.ts and the tests holds a colour literal or a font family name outside comments (1.2)", () => {
    const files = checkedFiles();
    expect(files).toContain(`${GAME_FOLDER}/look/flash-guard.ts`);
    expect(files).toContain(`${GAME_FOLDER}/game.yaml`);
    const found = files.flatMap((f) => literalFindings(f, read(f)));
    expect(found).toEqual([]);
  });

  it("each page background is opaque and has relative luminance at most 0.05 (1.3, 7.1)", () => {
    for (const name of ["room", "roomLost", "phoneBg"] as const) {
      const c = colour(name);
      expect(c.a, `Theme entry ${name} ${COLOURS[name]}: alpha`).toBe(1);
      expect(relLum(c), `Theme entry ${name} ${COLOURS[name]}: relative luminance`).toBeLessThanOrEqual(0.05);
    }
  });

  it("darkLetter has a contrast ratio of at least 3:1 on wood (8.9)", () => {
    expectContrastAtLeast("darkLetter", `wood ${COLOURS.wood}`, colour("wood"), 3);
  });

  it("lostLetter is above 1:1 and at most 1.5:1 on woodLost, and on woodLost under lostShade (14.4)", () => {
    const woodLost = colour("woodLost");
    const shaded = over(colour("lostShade"), 1, woodLost);
    const cases: Array<[string, Rgba]> = [
      [`woodLost ${COLOURS.woodLost}`, woodLost],
      [`woodLost ${COLOURS.woodLost} under lostShade ${COLOURS.lostShade}`, shaded],
    ];
    for (const [bgName, bg] of cases) {
      const ratio = contrast(colour("lostLetter"), bg);
      const label = `Theme entry lostLetter ${COLOURS.lostLetter} on ${bgName}: contrast ${ratio.toFixed(2)}:1`;
      expect(ratio, `${label}, needs above 1:1`).toBeGreaterThan(1);
      expect(ratio, `${label}, needs at most 1.5:1`).toBeLessThanOrEqual(1.5);
    }
  });

  it("lostName has a contrast ratio of at least 3:1 on woodLost (14.5)", () => {
    expectContrastAtLeast("lostName", `woodLost ${COLOURS.woodLost}`, colour("woodLost"), 3);
  });

  it("roomLost is darker than room and woodLost is darker than wood (14.3)", () => {
    const pairs: Array<[ColourName, ColourName]> = [
      ["roomLost", "room"],
      ["woodLost", "wood"],
    ];
    for (const [dark, light] of pairs) {
      const d = relLum(colour(dark));
      const l = relLum(colour(light));
      expect(d, `Theme entry ${dark} ${COLOURS[dark]} (relative luminance ${d.toFixed(5)}) must be darker than ${light} ${COLOURS[light]} (${l.toFixed(5)})`).toBeLessThan(l);
    }
  });

  it("cream has a contrast ratio of at least 4.5:1 on phoneBg (17.13)", () => {
    expectContrastAtLeast("cream", `phoneBg ${COLOURS.phoneBg}`, colour("phoneBg"), 4.5);
  });

  it("text drawn over the Fog at its Frenzy opacity keeps its contrast (7.5)", () => {
    const room = colour("room");
    const fogAtFrenzy = over(colour("fog"), FOG_OPACITY_FRENZY, room);
    const bgName = `the Fog ${COLOURS.fog} at Frenzy opacity ${FOG_OPACITY_FRENZY} over room ${COLOURS.room}`;
    // Normal text needs 4.5:1. The Cost_Text (danger) is large text, so it needs 3:1.
    const texts: Array<[ColourName, number]> = [
      ["gold", 4.5],
      ["cream", 4.5],
      ["muted", 4.5],
      ["ghostWhite", 4.5],
      ["ghostDim", 4.5],
      ["moon", 4.5],
      ["danger", 3],
    ];
    for (const [name, min] of texts) expectContrastAtLeast(name, bgName, fogAtFrenzy, min);
  });

  it("theme.ts has no run-time import and no type-only import from outside kit/ (1.12, 23.13)", () => {
    const code = withoutComments(read(THEME_FILE));
    // Matches `import ... from "x"`, `import "x"`, `export ... from "x"` and `import("x")`.
    const statement = /\b(import|export)\s+(type\s+)?(?:[^;'"]*?\s+from\s+)?["']([^"']+)["']|\bimport\s*\(/g;
    const violations: string[] = [];
    for (const m of code.matchAll(statement)) {
      const where = `${THEME_FILE}:${lineOf(code, m.index)} ${m[0]}`;
      const isTypeOnly = m[2] !== undefined;
      const spec = m[3] ?? "";
      if (!isTypeOnly) violations.push(`${where} (run-time import)`);
      else if (!/^(\.\.\/)*kit\//.test(spec)) violations.push(`${where} (type-only import from outside kit/)`);
    }
    expect(violations).toEqual([]);
  });

  it("theme.ts holds only strings, numbers, arrays and plain objects, and no function (1.12, 23.13)", () => {
    const bad: string[] = [];
    const walk = (value: unknown, at: string): void => {
      if (typeof value === "string" || typeof value === "number") return;
      if (Array.isArray(value)) value.forEach((v, i) => walk(v, `${at}[${i}]`));
      else if (typeof value === "object" && value !== null) {
        for (const [k, v] of Object.entries(value)) walk(v, `${at}.${k}`);
      } else bad.push(`${THEME_FILE} ${at} has a ${typeof value} value`);
    };
    walk(THEME, "THEME");
    const code = withoutComments(read(THEME_FILE));
    for (const m of code.matchAll(/\bfunction\b|=>/g)) bad.push(`${THEME_FILE}:${lineOf(code, m.index)} "${m[0]}"`);
    expect(bad).toEqual([]);
  });
});
