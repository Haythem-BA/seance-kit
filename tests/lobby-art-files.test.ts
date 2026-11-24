// Checks for the Lobby_Art picture files (lobby-art spec, task 1).
//
// Requirement 1: each game's lobby picture is a JPEG at most 250 KB, stored under clients/public/lobby/.

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const LOBBY_ART_FILES = [
  "clients/public/lobby/spirit-board.jpg",
  "clients/public/lobby/ghost-run.jpg",
  "clients/public/lobby/haunted-canvas.jpg",
];
const MAX_BYTES = 250 * 1024;
const JPEG_MAGIC = [0xff, 0xd8, 0xff];

describe("Lobby_Art picture files", () => {
  for (const rel of LOBBY_ART_FILES) {
    describe(rel, () => {
      const file = path.join(ROOT, rel);

      it("exists", () => {
        expect(existsSync(file)).toBe(true);
      });

      it("is at most 250 KB", () => {
        expect(statSync(file).size).toBeLessThanOrEqual(MAX_BYTES);
      });

      it("starts with the JPEG bytes FF D8 FF", () => {
        const head = [...readFileSync(file).subarray(0, 3)];
        expect(head).toEqual(JPEG_MAGIC);
      });
    });
  }
});
