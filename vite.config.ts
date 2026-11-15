import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const here = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: "clients",
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        screen: here("./clients/screen/index.html"),
        phone: here("./clients/phone/index.html"),
        spiritBoard: here("./clients/spirit-board/index.html"),
        spiritBoardPhone: here("./clients/spirit-board/phone/index.html"),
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
      name: "screen-at-root",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          const url = req.url;
          if (url === "/" || url?.startsWith("/?")) {
            req.url = "/screen/" + url.slice(1);
          }
          next();
        });
      },
    },
  ],
});
