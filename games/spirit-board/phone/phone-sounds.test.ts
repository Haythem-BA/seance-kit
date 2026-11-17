import { describe, expect, it } from "vitest";
import type { Wave } from "../../../kit/outputs/sounds.ts";
import { CHIME, RUMBLE, STING, THUMP, WHISPER } from "./phone-sounds.ts";

const KNOWN_WAVES: readonly Wave[] = ["sine", "triangle", "sawtooth", "square", "noise"];

describe("phone sounds", () => {
  const specs = [THUMP, CHIME, WHISPER, STING];

  it("give every spec a known wave, a peak in (0, 1] and positive times", () => {
    for (const s of specs) {
      expect(KNOWN_WAVES).toContain(s.wave);
      expect(s.peak).toBeGreaterThan(0);
      expect(s.peak).toBeLessThanOrEqual(1);
      expect(s.attackMs).toBeGreaterThan(0);
      expect(s.releaseMs).toBeGreaterThan(0);
    }
  });

  it("make the Whisper from noise", () => {
    expect(WHISPER.wave).toBe("noise");
  });

  it("keep the Rumble low", () => {
    for (const layer of RUMBLE.layers) {
      expect(KNOWN_WAVES).toContain(layer.wave);
      expect(layer.gain).toBeGreaterThan(0);
      expect(layer.gain).toBeLessThanOrEqual(1);
      if (layer.wave === "noise") {
        expect(layer.filterHz).toBeLessThanOrEqual(200);
      } else {
        expect(layer.hz).toBeLessThanOrEqual(100);
      }
    }
  });
});
