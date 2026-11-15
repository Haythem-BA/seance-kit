import { encode } from "uqr";

/** Where the page was loaded from. A subset of `window.location`. */
export type PageLocation = { protocol: string; hostname: string };

export type RoomViewState =
  | { kind: "none" }
  | {
      kind: "room";
      code: string;
      base?: string;
      origin: string;
      location: PageLocation;
      phonePath?: string;
    }
  | { kind: "server-full" };

export const LOCALHOST_WARNING =
  "Phones cannot reach this address. Open this page from your computer's network address or a public URL.";
export const HTTPS_WARNING =
  "Motion sensors on phones need HTTPS. Open this page over https.";
export const SERVER_FULL_TEXT =
  "The server has no free rooms right now. Please try again later.";

/** Target size of the QR canvas in CSS pixels. The real size is an integer multiple of the module count. */
const QR_TARGET_PX = 320;

/**
 * `<base><phonePath>?room=<CODE>`. `base` is the server-provided base if present, else the page origin.
 * `phonePath` defaults to the kit demo phone page.
 */
export function joinUrl(
  base: string | undefined | null,
  origin: string,
  code: string,
  phonePath = "/phone/",
): string {
  const root = (base ?? origin).replace(/\/+$/, "");
  return `${root}${phonePath}?room=${encodeURIComponent(code)}`;
}

/** Warning texts to show next to the code. `base` is the server-provided base, absent without PUBLIC_URL. */
export function warnings(base: string | undefined | null, location: PageLocation): string[] {
  const out: string[] = [];
  const host = location.hostname;
  if (base == null && (host === "localhost" || host === "127.0.0.1")) {
    out.push(LOCALHOST_WARNING);
  }
  if (location.protocol !== "https:") out.push(HTTPS_WARNING);
  return out;
}

/** Draw QR modules on a canvas at an integer scale (pixels per module). */
export function drawQr(canvas: HTMLCanvasElement, text: string): void {
  const modules = encode(text, { ecc: "M", border: 4 }).data;
  const n = modules.length;
  const scale = Math.max(1, Math.floor(QR_TARGET_PX / n));
  canvas.width = n * scale;
  canvas.height = n * scale;
  const ctx = canvas.getContext("2d");
  if (ctx === null) return;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (let y = 0; y < n; y++) {
    const row = modules[y]!;
    for (let x = 0; x < n; x++) {
      if (row[x]) ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
}

export type RoomView = { show(state: RoomViewState): void };

/** Renders into `container`. Uses textContent only. */
export function createRoomView(container: HTMLElement): RoomView {
  const doc = container.ownerDocument;
  return {
    show(state) {
      container.replaceChildren();
      if (state.kind === "none") return;
      if (state.kind === "server-full") {
        const p = doc.createElement("p");
        p.className = "server-full";
        p.textContent = SERVER_FULL_TEXT;
        container.append(p);
        return;
      }
      const url = joinUrl(state.base, state.origin, state.code, state.phonePath);
      const code = doc.createElement("div");
      code.className = "room-code";
      code.textContent = state.code;
      const canvas = doc.createElement("canvas");
      canvas.className = "room-qr";
      drawQr(canvas, url);
      const link = doc.createElement("p");
      link.className = "join-url";
      link.textContent = url;
      container.append(code, canvas, link);
      for (const w of warnings(state.base, state.location)) {
        const p = doc.createElement("p");
        p.className = "warning";
        p.textContent = w;
        container.append(p);
      }
    },
  };
}
