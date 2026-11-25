// The Kit_Ghost_Face in the 60 x 72 body path space: one set of numbers for the canvas ghosts
// (screen/draw-ghosts.ts) and the SVG ghosts (lobby, end, phone badge). It imports only from
// ../theme.ts.
import { GHOST_BODY_PATH, PALETTE } from "../theme.ts";

export const GHOST_FACE = {
  eyeX: [21, 39],
  eyeY: 29,
  eyeRx: 4.4,
  eyeRy: 5.6,
  dotDx: 1.4,
  dotDy: -2,
  dotR: 1.4,
  smile: { fromX: 24.5, fromY: 39, cx: 30, cy: 44.5, toX: 35.5, toY: 39, width: 2.4 },
  cheeks: [
    [12.5, 37.5],
    [47.5, 37.5],
  ],
  cheekR: 3.6,
  cheekAlpha: 0.7,
  highlight: { cx: 30, cy: 30, r: 21, from: 2.96, to: 4.44, width: 4, alpha: 0.45 },
} as const;

/** Body outline widths: run and end art 2.6, lobby seats 2.8, phone badge 3. */
export const GHOST_OUTLINE = { run: 2.6, seat: 2.8, end: 2.6, badge: 3 } as const;

const SVG_NS = "http://www.w3.org/2000/svg";

function svgEl(doc: Document, tag: string, attrs: Record<string, string>): SVGElement {
  const el = doc.createElementNS(SVG_NS, tag) as SVGElement;
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
  return el;
}

/**
 * The SVG children of one ghost, in this order (60 x 72 units): the body with its ink outline, the
 * highlight arc, the two eyes (each an ink ellipse and a linen dot), the smile and the two cheeks.
 * `fill` is the body colour and `outline` the body outline width.
 */
export function ghostFaceSvg(doc: Document, fill: string, outline: number): SVGElement[] {
  const f = GHOST_FACE;
  const out: SVGElement[] = [
    svgEl(doc, "path", {
      d: GHOST_BODY_PATH,
      fill,
      stroke: PALETTE.ink,
      "stroke-width": String(outline),
      "stroke-linejoin": "round",
    }),
    svgEl(doc, "path", {
      d: "M9 34 A21 21 0 0 1 24 10",
      fill: "none",
      stroke: PALETTE.white,
      "stroke-opacity": "0.45",
      "stroke-width": "4",
      "stroke-linecap": "round",
    }),
  ];
  for (const x of f.eyeX) {
    out.push(
      svgEl(doc, "ellipse", {
        cx: String(x),
        cy: String(f.eyeY),
        rx: String(f.eyeRx),
        ry: String(f.eyeRy),
        fill: PALETTE.ink,
      }),
    );
    out.push(
      svgEl(doc, "circle", {
        cx: String(x + f.dotDx),
        cy: String(f.eyeY + f.dotDy),
        r: String(f.dotR),
        fill: PALETTE.linen,
      }),
    );
  }
  out.push(
    svgEl(doc, "path", {
      d: `M${f.smile.fromX} ${f.smile.fromY} Q${f.smile.cx} ${f.smile.cy} ${f.smile.toX} ${f.smile.toY}`,
      fill: "none",
      stroke: PALETTE.ink,
      "stroke-width": String(f.smile.width),
      "stroke-linecap": "round",
    }),
  );
  for (const [cx, cy] of f.cheeks) {
    out.push(
      svgEl(doc, "circle", {
        cx: String(cx),
        cy: String(cy),
        r: String(f.cheekR),
        fill: PALETTE.blush,
        opacity: String(f.cheekAlpha),
      }),
    );
  }
  return out;
}
