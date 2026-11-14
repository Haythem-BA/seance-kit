export const UPRIGHT_TEXT = "Turn your phone upright";

export type UprightNote = {
  readonly element: HTMLElement;
  dispose(): void;
};

/** Landscape means the viewport is wider than it is tall. Square counts as portrait. */
export function isLandscape(width: number, height: number): boolean {
  return width > height;
}

/**
 * In-flow line shown while the page is in Landscape (Requirements 10.7, 10.8, 10.9).
 * It is not an overlay, so it never covers a Controller_Button or the Drag_Pad.
 * It talks to no input. Visibility is set through `style.display` only.
 */
export function createUprightNote(doc: Document, win: Window): UprightNote {
  const note = doc.createElement("p");
  note.className = "upright-note";
  note.textContent = UPRIGHT_TEXT;
  let disposed = false;

  function update(): void {
    if (disposed) return;
    note.style.display = isLandscape(win.innerWidth, win.innerHeight) ? "block" : "none";
  }

  update();
  win.addEventListener("resize", update);
  win.addEventListener("orientationchange", update);
  return {
    element: note,
    dispose() {
      if (disposed) return;
      disposed = true;
      win.removeEventListener("resize", update);
      win.removeEventListener("orientationchange", update);
    },
  };
}
