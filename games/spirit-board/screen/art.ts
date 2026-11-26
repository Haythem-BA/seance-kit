// The Spirit Board art: six SVG pictures, loaded once by the Screen (Requirements 1.1 to 1.4). The
// loader uses the same `new ImageCtor()` and `decode()` way as `loadPicture` in `screen.ts`. When any
// picture fails to load or decode, the whole set is `null`, and the Screen keeps drawing its Fallback.
// The loader never throws.

/** The decoded pictures of the Art_Set. Each is drawn into the box its piece uses in the design. */
export type SpiritBoardArt = {
  board: CanvasImageSource;
  planchette: CanvasImageSource;
  heart: CanvasImageSource;
  candleBody: CanvasImageSource;
  candleFlame: CanvasImageSource;
  ghost: CanvasImageSource;
};

/** The URL of each picture. Vite serves `clients/public/` at the root. */
export const ART_FILES: Readonly<Record<keyof SpiritBoardArt, string>> = {
  board: "/art/spirit-board/board.svg",
  planchette: "/art/spirit-board/planchette.svg",
  heart: "/art/spirit-board/heart.svg",
  candleBody: "/art/spirit-board/candle-body.svg",
  candleFlame: "/art/spirit-board/candle-flame.svg",
  ghost: "/art/spirit-board/ghost.svg",
};

/**
 * Loads and decodes all six pictures. Resolves the Art_Set only when every picture has decoded, and
 * `null` when any one fails (including a throw from the constructor or `decode`).
 */
export function loadSpiritBoardArt(ImageCtor: new () => HTMLImageElement): Promise<SpiritBoardArt | null> {
  const keys = Object.keys(ART_FILES) as (keyof SpiritBoardArt)[];
  const loadOne = (path: string): Promise<HTMLImageElement> => {
    try {
      const img = new ImageCtor();
      img.src = path;
      return img.decode().then(() => img);
    } catch (err) {
      return Promise.reject(err);
    }
  };
  return Promise.all(keys.map((k) => loadOne(ART_FILES[k]))).then(
    (imgs) => {
      const art = {} as Record<keyof SpiritBoardArt, CanvasImageSource>;
      keys.forEach((k, i) => {
        art[k] = imgs[i];
      });
      return art;
    },
    () => null,
  );
}
