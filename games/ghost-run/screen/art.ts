// The Art_Set of the Ghost Run Screen (ghost-run-art spec, Requirements 1.1 to 1.5): eight SVG
// pictures under /art/ghost-run/, loaded once. The four ghosts are tinted per seat. The loader
// never throws: any failure gives null, and the Screen keeps drawing its code art.
import { ART_GHOST_SOURCE_FILL, SEAT_COLOURS } from "../theme.ts";

export interface GhostRunArt {
  /** One tinted ghost per seat. Index = seat, same order as SEAT_COLOURS. */
  ghosts: readonly CanvasImageSource[];
  moon: CanvasImageSource;
  tombstone: CanvasImageSource;
  gate: CanvasImageSource;
  gateIcon: CanvasImageSource;
  shroudBody: CanvasImageSource;
  shroudArmUpper: CanvasImageSource;
  shroudArmLower: CanvasImageSource;
}

export interface ArtDeps {
  ImageCtor: new () => HTMLImageElement;
  fetchText: (url: string) => Promise<string>;
}

const ART_DIR = "/art/ghost-run/";

/** The file names under ART_DIR. The ghost file is fetched as text, then tinted per seat. */
const ART_FILES = {
  ghost: "ghost.svg",
  moon: "moon.svg",
  tombstone: "tombstone.svg",
  gate: "gate.svg",
  gateIcon: "gate-icon.svg",
  shroudBody: "shroud-body.svg",
  shroudArmUpper: "shroud-arm-upper.svg",
  shroudArmLower: "shroud-arm-lower.svg",
} as const;

/**
 * Replaces the ghost body and arm fill with a seat colour. Only the `fill="..."` attributes that
 * hold the source fill change; every other part of the text stays as it is.
 */
export function tintGhostSvg(text: string, colour: string): string {
  return text.split(`fill="${ART_GHOST_SOURCE_FILL}"`).join(`fill="${colour}"`);
}

/** Decodes one picture from a URL. Resolves to the image, or rejects if it does not decode. */
async function decodePicture(
  ImageCtor: new () => HTMLImageElement,
  src: string,
): Promise<HTMLImageElement> {
  const img = new ImageCtor();
  img.src = src;
  await img.decode();
  return img;
}

/**
 * Loads the Art_Set: the ghost file (tinted once per seat) and the seven other pictures. Each
 * picture is requested once. Resolves to the full set only when every picture decodes, and to
 * null on any failure, so the Screen keeps drawing its code art.
 */
export async function loadGhostRunArt(deps: ArtDeps): Promise<GhostRunArt | null> {
  try {
    const ghostText = await deps.fetchText(ART_DIR + ART_FILES.ghost);
    const ghostUrls = SEAT_COLOURS.map(
      (colour) =>
        `data:image/svg+xml;charset=utf-8,${encodeURIComponent(tintGhostSvg(ghostText, colour))}`,
    );
    const others = [
      ART_FILES.moon,
      ART_FILES.tombstone,
      ART_FILES.gate,
      ART_FILES.gateIcon,
      ART_FILES.shroudBody,
      ART_FILES.shroudArmUpper,
      ART_FILES.shroudArmLower,
    ].map((name) => ART_DIR + name);

    const [ghosts, pictures] = await Promise.all([
      Promise.all(ghostUrls.map((url) => decodePicture(deps.ImageCtor, url))),
      Promise.all(others.map((url) => decodePicture(deps.ImageCtor, url))),
    ]);
    const [moon, tombstone, gate, gateIcon, shroudBody, shroudArmUpper, shroudArmLower] = pictures;
    return {
      ghosts,
      moon,
      tombstone,
      gate,
      gateIcon,
      shroudBody,
      shroudArmUpper,
      shroudArmLower,
    };
  } catch {
    return null;
  }
}
