// The Screen part of Haunted Canvas. Stub: task 3.1 replaces it.

// The fields match the page entry (clients/screen/haunted-canvas.ts), like GhostRunScreenParts.
// link and shell stay loose until task 3.1 types them.
export type HauntedCanvasScreenParts = {
  doc: Document;
  win: Window;
  app: HTMLElement;
  link: unknown;
  wsUrl: string;
  shell: unknown;
};

export function mountHauntedCanvasScreen(parts: HauntedCanvasScreenParts): { dispose(): void } {
  void parts;
  return { dispose() {} };
}
