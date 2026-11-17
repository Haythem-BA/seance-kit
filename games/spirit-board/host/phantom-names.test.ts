import { describe, expect, it } from "vitest";
import { checkName } from "../../../kit/lobby/player-name.ts";
import { NAME_LIST } from "../rules/names.ts";
import { PHANTOM_NAME_LIST, phantomNamer } from "./phantom-names.ts";

describe("PHANTOM_NAME_LIST", () => {
  it("16.1: holds 16 names that checkName accepts unchanged", () => {
    expect(PHANTOM_NAME_LIST).toHaveLength(16);
    for (const name of PHANTOM_NAME_LIST) {
      expect(checkName(name)).toMatchObject({ ok: true, name });
    }
  });

  it("16.1: has no case-insensitive duplicates and no reserved names", () => {
    const keys = PHANTOM_NAME_LIST.map((n) => n.toLowerCase());
    expect(new Set(keys).size).toBe(keys.length);
    const reserved = new Set([...NAME_LIST.map((n) => n.toLowerCase()), "guide", "seer", "medium", "keeper", "phantom"]);
    for (const key of keys) {
      expect(reserved.has(key)).toBe(false);
      expect(/^phantom \d+$/.test(key)).toBe(false);
    }
  });
});

describe("phantomNamer", () => {
  it("16.2, 16.3: picks list names with the random values", () => {
    expect(phantomNamer([], 2, [0, 0])).toEqual(["Beatrice", "Cornelius"]);
    expect(phantomNamer([], 1, [0.999])).toEqual(["Winifred"]);
  });

  it("16.3: skips names a Player uses, in any letter case", () => {
    expect(phantomNamer([{ name: "beatrice" }], 1, [0])).toEqual(["Cornelius"]);
  });

  it("16.4: gives Phantom N names once the list runs out", () => {
    const players = PHANTOM_NAME_LIST.slice(0, 15).map((name) => ({ name }));
    expect(phantomNamer(players, 2, [0, 0])).toEqual(["Winifred", "Phantom 1"]);
  });

  it("16.4: treats 'phantom 1' in lower case as taken and skips taken numbers", () => {
    const players = [...PHANTOM_NAME_LIST, "phantom 1", "Phantom 3"].map((name) => ({ name }));
    expect(phantomNamer(players, 2, [0, 0])).toEqual(["Phantom 2", "Phantom 4"]);
  });

  it("returns nothing for a count of 0", () => {
    expect(phantomNamer([{ name: "Ada" }], 0, [])).toEqual([]);
  });
});
