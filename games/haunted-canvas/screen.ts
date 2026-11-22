// The Screen part of Haunted Canvas. Stub: task 3.1 replaces it.

export type HauntedCanvasScreenParts = { doc: Document; win: Window };

export function mountHauntedCanvasScreen(parts: HauntedCanvasScreenParts): { dispose(): void } {
  void parts;
  return { dispose() {} };
}
