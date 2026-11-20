---
inclusion: fileMatch
fileMatchPattern:
  - "**/*.test.ts"
---

# Vitest notes

Version: `vitest` 5.1.0, pinned in the root `package.json` (`devDependencies`).

## How this repo uses Vitest

Config: `vitest.config.ts`, which imports `defineConfig` from `vitest/config`.

- `test.environment: "node"`: tests run in Node by default.
- `test.passWithNoTests: true`: a run with no test files does not fail.
- `test.exclude`: skips `spike/**`, `node_modules/**` and `dist/**`.

Test files import these APIs from `vitest`:

- `describe`, `it`, `expect`: `clients/picker/picker.test.ts` and `server/start-server.test.ts`.
- `afterEach`: `server/start-server.test.ts`, which closes the server and its sockets after each test.

Browser-like DOM tests: the first line of `clients/picker/picker.test.ts` is `// @vitest-environment happy-dom`. That comment runs this one file in happy-dom, not the Node default. `happy-dom` is a root devDependency.

## Rules

- Run tests with `vitest --run`. `npm test` runs the same command.
- Automation never uses watch mode. Do not run plain `vitest` in a script or a hook.
- Name test files `*.test.ts`, next to the code they test. Do not use `*.spec.ts`.
- Import test helpers and code with the `.ts` extension, as the test files do.

Context7 check: library ID `/vitest-dev/vitest`. Checked with Context7 for `defineConfig`, `test.environment`, `test.exclude`, the `vitest` imports and the hook pattern. The returned docs did not cover `test.passWithNoTests`.
