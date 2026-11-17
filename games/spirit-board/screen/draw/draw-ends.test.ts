import { describe, expect, it } from "vitest";
import { drawScare } from "./draw-ends.ts";
import type { ScareCtx } from "./draw-ends.ts";
import { SCARE_SCALE_START } from "../../look/motion.ts";
import { THEME } from "../../theme.ts";

type Op = { op: string; fill: unknown; args: unknown[] };

/** A fake context that records every call with the fill style at that moment. */
function fakeCtx() {
  const ops: Op[] = [];
  const props: Record<string, unknown> = {};
  const ctx = new Proxy(
    {},
    {
      get(_t, key: string) {
        if (key in props) return props[key];
        if (key === "createRadialGradient") {
          return () => ({ addColorStop: () => {} });
        }
        return (...args: unknown[]) => {
          ops.push({ op: key, fill: props.fillStyle, args });
        };
      },
      set(_t, key: string, value) {
        props[key] = value;
        return true;
      },
    },
  ) as ScareCtx;
  return { ctx, ops };
}

describe("drawScare (14.1)", () => {
  it("draws the fallback face with no image, and a contain-fit centred image when one is loaded", () => {
    const none = fakeCtx();
    drawScare(none.ctx, 800, 500, 1, 0, null);
    expect(none.ops.some((o) => o.op === "fill" && o.fill === THEME.colours.scareFace)).toBe(true);
    expect(none.ops.some((o) => o.op === "drawImage")).toBe(false);

    const img = { naturalWidth: 1376, naturalHeight: 768 } as HTMLImageElement;
    const withImage = fakeCtx();
    drawScare(withImage.ctx, 800, 500, 1, 0, img);
    const call = withImage.ops.find((o) => o.op === "drawImage");
    const w = 800 * SCARE_SCALE_START; // 800 / 1376 is the limit (16:9 in an 8:5 window)
    const h = (w * 768) / 1376;
    expect(call?.args[0]).toBe(img);
    const [, x, y, bw, bh] = call?.args as number[];
    expect(bw).toBeCloseTo(w, 6);
    expect(bh).toBeCloseTo(h, 6);
    expect(x).toBeCloseTo(400 - w / 2, 6);
    expect(y).toBeCloseTo(250 - h / 2, 6);
    expect(withImage.ops.some((o) => o.op === "fill" && o.fill === THEME.colours.scareFace)).toBe(false);
  });
});
