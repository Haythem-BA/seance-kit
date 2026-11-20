---
inclusion: fileMatch
fileMatchPattern:
  - "vite.config.*"
  - "clients/**/*.ts"
---

# Vite notes

Version: `vite` 8.3.8, pinned in the root `package.json` (`devDependencies`).

## How this repo uses Vite

Config: `vite.config.ts`, which imports `defineConfig` from `vite`.

- `root: "clients"`: Vite's root is `clients/`. Every page entry sits under it.
- `build.outDir: "../dist"`: relative to the root, so the build writes to the repo's `dist/`.
- `build.emptyOutDir: true`: set in the config, so a build empties `dist/` first.
- `build.rolldownOptions.input`: seven HTML entries, one per page (picker, screen, phone, the two Spirit Board pages and the two Ghost Run pages).
- `server.host: true`: the dev server listens on all network addresses.
- `server.allowedHosts: [".trycloudflare.com"]`: lets the cloudflared tunnel reach the dev server. Localhost is allowed by default.
- `server.proxy` for `/ws` with `ws: true`: WebSocket upgrades go to the game server at `ws://localhost:3000`.
- `plugins` with `configureServer(server)`: the `picker-at-root` plugin adds a middleware through `server.middlewares.use`. It sends `/` to the picker page.

## Rules

- The dev server runs with `npm run dev` (which runs `vite`). The user starts it. Kiro does not start it.
- A new WebSocket path goes in `server.proxy` with `ws: true`.
- Use the `rolldownOptions` key for build inputs. This repo does not use `rollupOptions`.

Context7 check: library ID `/vitejs/vite` (Vite docs). Checked for the APIs above.
