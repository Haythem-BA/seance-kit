import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { PICKER_DIR } from "./server/root-path.ts";

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: "clients",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        picker: here("./clients/picker/index.html"),
        screen: here("./clients/screen/index.html"),
        phone: here("./clients/phone/index.html"),
        spiritBoard: here("./clients/spirit-board/index.html"),
        spiritBoardPhone: here("./clients/spirit-board/phone/index.html"),
        ghostRun: here("./clients/ghost-run/index.html"),
        ghostRunPhone: here("./clients/ghost-run/phone/index.html"),
        hauntedCanvas: here("./clients/haunted-canvas/index.html"),
        hauntedCanvasPhone: here("./clients/haunted-canvas/phone/index.html"),
      },
    },
  },
  server: {
    host: true,
    allowedHosts: [".trycloudflare.com"],
    proxy: { "/ws": { target: "ws://localhost:3000", ws: true } },
  },
  plugins: [
    {
      name: "picker-at-root",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          const url = req.url;
          if (url === "/" || url?.startsWith("/?")) {
            req.url = PICKER_DIR + url.slice(1);
          }
          next();
        });
      },
    },
  ],
});
