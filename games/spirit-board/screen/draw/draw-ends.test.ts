import { describe, expect, it } from "vitest";
import { drawEnds, drawScare } from "./draw-ends.ts";
import type { ScareCtx } from "./draw-ends.ts";
import type { SpiritBoardArt } from "../art.ts";
import type { SceneFrame } from "../screen-frame.ts";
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

describe("drawEnds with the Art_Set: the Ghost_Figure (3.3, 3.4, 6.4)", () => {
  /** A fake context that records every call, and returns a gradient for each gradient call. */
  function ghostRecorder() {
    const ops: { op: string; args: unknown[] }[] = [];
    const props: Record<string, unknown> = {};
    const gradient = { addColorStop: () => {} };
    const ctx = new Proxy(props, {
      get: (target, name) => {
        if (typeof name !== "string") return undefined;
        if (name in target) return target[name];
        return (...args: unknown[]) => {
          ops.push({ op: name, args });
          return name.startsWith("create") ? gradient : undefined;
        };
      },
      set: (target, name, value) => {
        target[name as string] = value;
        return true;
      },
    });
    return { ctx: ctx as unknown as Parameters<typeof drawEnds>[0], ops };
  }

  const K = 0.5;
  const ghostScene = (): SceneFrame =>
    ({
      layout: { scale: K, win: { w: 800, h: 600 } },
      ghost: { box: { x: 100, y: 200, w: 150 * K, h: 340 * K }, offset: 0, opacity: 1, colour: THEME.colours.ghost, halo: 0 },
    }) as unknown as SceneFrame;

  it("draws the ghost picture at the Ghost_Figure box, centred in its height", () => {
    const art = { ghost: { name: "ghost" } } as unknown as SpiritBoardArt;
    const { ctx, ops } = ghostRecorder();
    drawEnds(ctx, ghostScene(), art);
    const image = ops.find((o) => o.op === "drawImage");
    expect(image).toBeDefined();
    const args = image?.args ?? [];
    expect(args[0]).toBe(art.ghost);
    expect(args[1]).toBeCloseTo(100, 2);
    expect(args[2]).toBeCloseTo(200 + 86.67 * K, 2);
    expect(args[3]).toBeCloseTo(150 * K, 2);
    expect(args[4]).toBeCloseTo(166.67 * K, 2);
  });

  it("does not draw the code sheet, eyes, smile or cheeks", () => {
    const { ctx, ops } = ghostRecorder();
    drawEnds(ctx, ghostScene(), { ghost: {} } as unknown as SpiritBoardArt);
    expect(ops.some((o) => o.op === "bezierCurveTo")).toBe(false);
    expect(ops.some((o) => o.op === "quadraticCurveTo")).toBe(false);
  });
});
