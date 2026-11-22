import { describe, expect, it } from "vitest";
import { GAMES } from "./games.ts";

describe("GAMES", () => {
  // **Validates: Requirements 2.4**
  it("lists Spirit Board first as a live game linking to /spirit-board/", () => {
    const first = GAMES[0];
    expect(first.name).toBe("Spirit Board");
    expect(first.line).toBe("Spell the word together");
    expect(first.status).toBe("live");
    expect(first.href).toBe("/spirit-board/");
  });

  // **Validates: Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7**
  it("follows with Ghost Run as a live game linking to /ghost-run/", () => {
    const second = GAMES[1];
    expect(second.id).toBe("ghost-run");
    expect(second.name).toBe("Ghost Run");
    expect(second.line).toBe("Jump together, escape the Shroud");
    expect(second.status).toBe("live");
    expect(second.href).toBe("/ghost-run/");
  });

  // **Validates: Requirements 1.2**
  it("has Haunted Canvas third, live, linking to /haunted-canvas/", () => {
    const third = GAMES[2];
    expect(third.id).toBe("haunted-canvas");
    expect(third.name).toBe("Haunted Canvas");
    expect(third.status).toBe("live");
    expect(third.href).toBe("/haunted-canvas/");
  });

  // **Validates: Requirements 5.3**
  it("gives every entry an inline SVG picture", () => {
    for (const game of GAMES) {
      expect(game.picture.startsWith("<svg")).toBe(true);
    }
  });
});
