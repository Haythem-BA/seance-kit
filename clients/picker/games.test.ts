import { describe, expect, it } from "vitest";
import { GAMES } from "./games.ts";

describe("GAMES", () => {
  // **Validates: Requirements 2.3, 3.2**
  it("lists Spirit Board first as a live game linking to /spirit-board/", () => {
    const first = GAMES[0];
    expect(first.id).toBe("spirit-board");
    expect(first.name).toBe("Spirit Board");
    expect(first.line).toBe("Spell the word together");
    expect(first.status).toBe("live");
    expect(first.href).toBe("/spirit-board/");
  });

  // **Validates: Requirements 2.3, 3.2**
  it("follows with Ghost Run as a live game linking to /ghost-run/", () => {
    const second = GAMES[1];
    expect(second.id).toBe("ghost-run");
    expect(second.name).toBe("Ghost Run");
    expect(second.line).toBe("Jump together, escape the Shroud");
    expect(second.status).toBe("live");
    expect(second.href).toBe("/ghost-run/");
  });

  // **Validates: Requirements 2.3, 3.2**
  it("has Haunted Canvas third, live, linking to /haunted-canvas/", () => {
    const third = GAMES[2];
    expect(third.id).toBe("haunted-canvas");
    expect(third.name).toBe("Haunted Canvas");
    expect(third.line).toBe("Paint one picture together");
    expect(third.status).toBe("live");
    expect(third.href).toBe("/haunted-canvas/");
  });

  // **Validates: Requirements 3.2**
  it("gives every entry an image path /tiles/<id>.jpg", () => {
    expect(GAMES.map((game) => game.image)).toEqual([
      "/tiles/spirit-board.jpg",
      "/tiles/ghost-run.jpg",
      "/tiles/haunted-canvas.jpg",
    ]);
    for (const game of GAMES) {
      expect(game.image).toBe(`/tiles/${game.id}.jpg`);
    }
  });
});
