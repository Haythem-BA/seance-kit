# Design Document: steering-pack

## Overview

This design follows `requirements.md` in this folder. It adds six Steering_Files to `.kiro/steering/`: `controller-protocol.md`, `look-and-motion.md`, `mcp-usage.md`, `lib-vite.md`, `lib-ws.md` and `lib-vitest.md`. It also adds a "Steering" section to `README.md`. No code changes.

The main design problem is accuracy. Each file must state only facts that the code shows. So the design fixes three things for each file: the front-matter, the section outline with a line budget, and the source files that each fact comes from. A fact-to-source table in this document lists the facts found while reading the code. The author re-reads each source before writing the line that uses it (Requirement 3.4).

Three places where the code differs from the requirement wording are recorded in Decisions. The most important one: Requirement 4.3 says a Phone sends a message to one Phone. The code has no such message. Only the Screen addresses one Phone (`private`). The design follows the code.

The steering files are docs. No Vitest test and no property-based test cover them (Requirement "No test" in requirements.md). Checks are described under Testing Strategy.

## Architecture

```mermaid
flowchart LR
  subgraph Sources
    MSG["kit/sync/messages.ts"]
    REL["server/relay.ts"]
    LOB["kit/lobby/lobby.ts"]
    PP["games/ghost-run/screen/phantoms-param.ts"]
    FG1["games/spirit-board/look/flash-guard.ts"]
    FG2["games/ghost-run/look/flash.ts, phone/flash-limiter.ts"]
    TH["games/*/theme.ts"]
    MO["games/*/look/motion.ts"]
    CSS["games/ghost-run/look/phone-style.ts, games/spirit-board/look/look.ts"]
    MCP["tools/mcp/server.ts, .kiro/settings/mcp.json"]
    PKG["package.json, vite.config.ts, vitest.config.ts, server/start-server.ts"]
  end
  subgraph Steering["Steering_Files (.kiro/steering/)"]
    CP["controller-protocol.md (fileMatch)"]
    LM["look-and-motion.md (fileMatch)"]
    MU["mcp-usage.md (always)"]
    LB["lib-vite.md, lib-ws.md, lib-vitest.md (fileMatch)"]
  end
  C7["Context7 (resolve-library-id, query-docs)"] --> LB
  MSG --> CP
  REL --> CP
  LOB --> CP
  PP --> CP
  FG1 --> LM
  FG2 --> LM
  TH --> LM
  MO --> LM
  CSS --> LM
  MCP --> MU
  PKG --> LB
  CP -.->|"timing rules: link only"| RT["realtime.md"]
```

## Files

| File | Kind | Change |
|---|---|---|
| `.kiro/steering/controller-protocol.md` | steering (new) | Message flow, Room life cycle, one-Phone addressing, `?phantoms=N`. At most 60 lines. |
| `.kiro/steering/look-and-motion.md` | steering (new) | Flash-limit rule, look sources, per-game look folders, phone layout. At most 60 lines. |
| `.kiro/steering/mcp-usage.md` | steering (new, `inclusion: always`) | Rules for the seance-kit and Context7 and Playwright MCP servers. At most 60 lines. |
| `.kiro/steering/lib-vite.md` | steering (new) | Vite 8.3.8 notes for the repo's own usage. At most 40 lines. |
| `.kiro/steering/lib-ws.md` | steering (new) | ws 8.23.0 notes for the repo's own usage. At most 40 lines. |
| `.kiro/steering/lib-vitest.md` | steering (new) | Vitest 5.1.0 notes for the repo's own usage. At most 40 lines. |
| `README.md` | docs | Adds a section titled "Steering" at the end, with one line per Steering_File. |

No file under `games/`, `kit/`, `server/`, `clients/` or `tools/` changes. `realtime.md` is linked, not edited.

Files that must not appear in the steering pack: `*.spec.ts` names, trademarked game names (see `.kiro/trademarks.txt`) and any "Ouija" or other product name.

## Components and Interfaces

### 1. Front-matter

Each file starts with a block between two `---` lines. The `fileMatchPattern` value is a YAML list, so each glob is one item.

```yaml
# controller-protocol.md
---
inclusion: fileMatch
fileMatchPattern:
  - "kit/**/*.ts"
  - "server/**/*.ts"
  - "games/*/phone/**/*.ts"
  - "games/*/host/**/*.ts"
---
```

```yaml
# look-and-motion.md
---
inclusion: fileMatch
fileMatchPattern:
  - "games/*/look/**/*.ts"
  - "games/*/screen/**/*.ts"
  - "games/*/theme.ts"
---
```

```yaml
# mcp-usage.md
---
inclusion: always
---
```

```yaml
# lib-vite.md
---
inclusion: fileMatch
fileMatchPattern:
  - "vite.config.*"
  - "clients/**/*.ts"
---
```

```yaml
# lib-ws.md
---
inclusion: fileMatch
fileMatchPattern:
  - "server/**/*.ts"
  - "kit/sync/**/*.ts"
---
```

```yaml
# lib-vitest.md
---
inclusion: fileMatch
fileMatchPattern:
  - "**/*.test.ts"
---
```

The `games/*/theme.ts` glob matches `games/ghost-run/theme.ts` and `games/spirit-board/theme.ts`, both of which exist.

### 2. `controller-protocol.md` (at most 60 lines)

Outline and budget:

| Section | Lines | Content |
|---|---|---|
| Front-matter and title | 6 | Front-matter, H1, one-sentence purpose |
| Message types | 14 | Four bullets, one per `by` value, each listing its `type` names |
| Message flow | 10 | Phone to Screen, Screen to all Phones, Screen to one Phone, server replies |
| Room life cycle | 10 | Create, lock, unlock, reuse on reload, each with its file |
| Phantoms | 4 | `?phantoms=N` reader and its range |
| Timing | 2 | Link to `realtime.md` only |

Content rules:

- The message-type bullets list the 21 `type` values of the `MESSAGES` table, grouped by the `by` field: phone (5), screen (9), client (1), server (6). Each name is written exactly as in `kit/sync/messages.ts`.
- Reject reasons and notice values are named from the type unions in the same file. They are listed by name, with no prose.
- Sender ids come from the server, never from the client. The doc states this with the `inputRoute` source.
- Addressing: the Screen sends `private` with a `to` id. `targetRoute` checks the Screen and the Player. Its failures are `no-such-player`, `player-away` and `not-linked`. Phones never address another Phone.
- Phantoms: only the integers 1 to 3 count. Any other value, including 0, 4, text and an empty value, is treated as absent.
- Timing: one line, "Timing and send rates: see `realtime.md`." No timing number appears in this file.

### 3. `look-and-motion.md` (at most 60 lines)

Outline and budget:

| Section | Lines | Content |
|---|---|---|
| Front-matter and title | 6 | Front-matter, H1 |
| Flash-limit rule | 14 | Spirit Board guard, Ghost Run snag flash, Ghost Run phone limiter |
| Test files | 4 | The test file next to each guard |
| Look sources | 10 | Theme_File and Motion_File per game, rule that every colour and motion value comes from them |
| Look folders | 6 | Each game's look folder, one line per game |
| Phone layout | 8 | Only the confirmed width, with source |
| Decisions | 6 | Pointer to the spec for the browser check result |

Facts to state, in this order:

- Spirit Board flash rule: a span of `FLASH_SPAN_MS` (1000 ms) holds at most `FLASH_MAX_CYCLES` (3) Flash_Cycles and Red_Flash_Cycles. A change counts when Relative_Luminance changes by `FLASH_MIN_CHANGE` (0.1) or more. The guard is `games/spirit-board/look/flash-guard.ts`, and the numbers come from `games/spirit-board/constants.ts`.
- Ghost Run snag flash: a flash start rises over `FLASH_RISE_MS` (80), falls over `FLASH_FALL_MS` (420), and a new start waits `FLASH_COOLDOWN_MS` (500). The guard is `games/ghost-run/look/flash.ts`, and the numbers come from `games/ghost-run/look/motion.ts`.
- Ghost Run phone limit: at most `FLASH_LIMIT` (3) flashes in any `FLASH_WINDOW_MS` (1000) window. The guard is `games/ghost-run/phone/flash-limiter.ts`, and the numbers come from `games/ghost-run/phone/constants.ts`.
- Test files: `games/spirit-board/look/flash-guard.test.ts`, `games/ghost-run/look/flash.test.ts`, `games/ghost-run/phone/flash-limiter.test.ts`.
- Look folders: `games/spirit-board/look/` and `games/ghost-run/look/`. Each game has its own look (Requirement 5.3).
- Colour source: `games/spirit-board/theme.ts` (`THEME.colours`) and `games/ghost-run/theme.ts` (`PALETTE`, `SEAT_COLOURS`, `SHROUD`). The doc names both and states no colour value.
- Motion source: `games/spirit-board/look/motion.ts` and `games/ghost-run/look/motion.ts`. The doc states no motion value.
- Phone layout: `games/ghost-run/look/phone-style.ts` sets `.ghost-run-view` to `max-width: 390px`, and `games/ghost-run/phone/constants.ts` sets `PHONE_VIEWPORT` to 390 by 664. The doc states the 390 px maximum only. See Decisions for the 320 px lower bound.
- Spirit Board phone CSS: `games/spirit-board/look/look.ts` (`PHONE_CSS`). It has no width breakpoint, so the doc says the page uses a fluid width with 16 px page padding (the `#app` rule).

### 4. `mcp-usage.md` (at most 60 lines, `inclusion: always`)

Outline and budget:

| Section | Lines | Content |
|---|---|---|
| Front-matter and title | 4 | |
| Servers | 8 | The three servers in `.kiro/settings/mcp.json`, with the pinned versions |
| seance-kit Tools | 14 | The four Tools, their purpose, the balance rule |
| Settings rules | 6 | In-memory only, reset on restart, no file writes |
| Context7 rule | 5 | Call `query-docs` before an API that Kiro is not sure of |
| Playwright rule | 5 | Screenshots and console on `localhost:5173` |
| Start-up | 4 | Node version and where the server is started |

Facts to state:

- Servers in `.kiro/settings/mcp.json`: `context7` (`@upstash/context7-mcp@4.5.1`), `seance-kit` (`node tools/mcp/server.ts`), `playwright` (`@playwright/mcp@0.0.86`). The `seance-kit` entry has no `cwd` key. The doc states the file as it is.
- Tools: `ghost_run_simulate`, `ghost_run_balance_report`, `get_game_settings`, `set_game_setting`. These four names are the `registerTool` names in `tools/mcp/server.ts`.
- Balance rule: `ghost_run_simulate` and `ghost_run_balance_report` run the balance checks. Kiro calls one of them before it states any balance number.
- Settings rule: `get_game_settings` and `set_game_setting` read and change values in memory. A change resets when the server restarts. No tool writes a file (README "Kiro MCP tools" section confirms this).
- Context7: call `tool::context7::resolve-library-id`, then `tool::context7::query-docs`, before using a library API Kiro is unsure of.
- Playwright: use `tool::playwright::browser_take_screenshot` and `tool::playwright::browser_console_messages` on pages at `localhost:5173`. The tool IDs match the list in the resource catalogue.
- Node: the server needs Node 25 (README "Kiro MCP tools" section).

### 5. Library docs (at most 40 lines each)

All three follow one outline:

| Section | Lines | Content |
|---|---|---|
| Front-matter and title | 5 | |
| Version | 2 | Exact version from the root `package.json` |
| Repo usage | 14 | Each API the repo uses, with its file path |
| Repo rules | 8 | Short rules that follow from the usage |
| Context7 check | 3 | Library ID and query topics used for this doc |

Context7 sequence (Requirement 6.5). The author does these steps before writing any line of the doc:

1. Call `tool::context7::resolve-library-id` with the library name. Record the returned library ID.
2. Call `tool::context7::query-docs` with that ID and the topic list below. Read the answer.
3. Write the doc in the author's own words. Quote at most 30 consecutive words from any source (Requirement 6.8).
4. Add a line that says the content was checked with Context7, with the library ID.

Topic lists:

- **vite (8.3.8).** `defineConfig`, `root`, `build.outDir`, `build.emptyOutDir`, `build.rolldownOptions.input` (the repo uses this key, not `rollupOptions`), `server.host`, `server.allowedHosts`, `server.proxy` with `ws: true`, and plugin `configureServer`. Repo usage: `vite.config.ts`, which imports `defineConfig` from `vite`, and `clients/` as the Vite root.
- **ws (8.23.0).** `WebSocketServer`, `WebSocket` on the client side, `on("message")`, `on("error")`, `on("close")`, `once("close")`, `ping(data, mask, cb)`, `terminate()`, and the `RawData` type. Repo usage: `server/start-server.ts` (server), `tests/helpers/fake-screen.ts` and `tests/join.test.ts` (client). The repo handles `RawData` as an array or a buffer (`Array.isArray(data)` in `tests/helpers/fake-screen.ts`).
- **vitest (5.1.0).** `describe`, `it`, `expect`, `vi`, `afterEach`, `beforeEach` from `vitest`, and `defineConfig` from `vitest/config` with `test.environment`, `test.passWithNoTests` and `test.exclude` (`vitest.config.ts`). The `// @vitest-environment happy-dom` file comment (for example `clients/picker/picker.test.ts`). Commands: `vitest --run` (no watch mode in automation).

Repo rules per doc:

- `lib-vite.md`: the root dev server is `npm run dev` (`package.json`), which the user runs. The doc says that Kiro does not start it.
- `lib-ws.md`: `ws` is server-only. `kit/` and `games/` never import it (`tests/imports.test.ts` checks this). The doc states the rule and the test name.
- `lib-vitest.md`: `tests/` tests import `fast-check` and `vitest` as in `kit/lobby/*.test.ts`. The doc states only the `vitest` rules.

Versions: `vite` 8.3.8, `ws` 8.23.0, `vitest` 5.1.0 (root `package.json`, exact, no range).

### 6. README "Steering" section

One H2 at the end of `README.md`, titled "Steering", with six lines. Each line names the file in backticks and states its topic in one sentence. Example line: "- `controller-protocol.md`: how the Screen, the server and the Phones exchange messages, and how a Room lives."

## Fact-to-Source Table

The author re-reads each source before writing the fact (Requirement 3.4). Line numbers come from the reads made for this design. The author confirms them again before writing.

| Fact | Source | Target file |
|---|---|---|
| 21 message `type` values, grouped by `by` (phone 5, screen 9, client 1, server 6) | `kit/sync/messages.ts`, `MESSAGES` table | controller-protocol.md |
| Reject reasons, notice values | `kit/sync/messages.ts`, `JoinReason`, `RejoinReason`, `ScreenReason`, `PhoneNotice`, `ScreenNotice` types | controller-protocol.md |
| Relay is synchronous and holds no timers or file work | `server/relay.ts`, header comment | controller-protocol.md (link to realtime.md for rules) |
| `room` messages carry `base` from the server | `server/relay.ts`, `applyEffects` | controller-protocol.md |
| Server sets sender id | `kit/lobby/lobby.ts`, `inputRoute` (returns `from: PlayerId`, line 779 onward) | controller-protocol.md |
| Screen addresses one Player; failures named | `kit/lobby/lobby.ts`, `targetRoute` (line 797) | controller-protocol.md |
| Room created with state `open` | `kit/lobby/lobby.ts`, `createRoom` (line 140), state `"open"` (line 171) | controller-protocol.md |
| Join refused when Room is locked or full | `kit/lobby/lobby.ts`, `join` (line 217), reasons at lines 253 and 254 | controller-protocol.md |
| Lock and unlock are Screen requests | `kit/lobby/lobby.ts`, `lock` (line 353), `unlock` (line 358), `setRoomState` (line 340) | controller-protocol.md |
| Rejoin and screen rejoin exist | `server/relay.ts` imports `rejoin`, `screenRejoin` from `kit/lobby/lobby.ts` (line 6) | controller-protocol.md |
| Phone token kept in localStorage under `seance-tok-<ROOM>` | `clients/phone/shell.ts`, `createTokenStore` (line 56) | controller-protocol.md |
| Screen token kept in sessionStorage | `clients/screen/shell.ts`, `createStore` (line 19) | controller-protocol.md |
| `?phantoms=N` valid only as 1 to 3 | `games/ghost-run/screen/phantoms-param.ts` (lines 6 to 9) | controller-protocol.md |
| `phantomsOption` is passed to the host | `games/ghost-run/screen.ts` (line 61) | controller-protocol.md |
| Phantoms are made by `new Phantom({ url })` | `games/ghost-run/screen.ts` (line 60); host option and `newPhantom` in `games/ghost-run/host/round-host.ts` (lines 56 to 58) | controller-protocol.md |
| Spirit Board flash numbers | `games/spirit-board/constants.ts` (lines 46 to 49) | look-and-motion.md |
| Spirit Board guard | `games/spirit-board/look/flash-guard.ts` (header and `screenFlashFrame`) | look-and-motion.md |
| Ghost Run snag flash numbers | `games/ghost-run/look/motion.ts` (lines 10 to 15) | look-and-motion.md |
| Ghost Run snag guard | `games/ghost-run/look/flash.ts` (header, `startLevel`, `snagStartsFlash`) | look-and-motion.md |
| Ghost Run phone limit numbers | `games/ghost-run/phone/constants.ts` (lines 9 to 13) | look-and-motion.md |
| Ghost Run phone guard | `games/ghost-run/phone/flash-limiter.ts` | look-and-motion.md |
| Spirit Board theme colours | `games/spirit-board/theme.ts`, `THEME.colours` | look-and-motion.md |
| Ghost Run theme colours | `games/ghost-run/theme.ts`, `PALETTE`, `SEAT_COLOURS`, `SHROUD` | look-and-motion.md |
| Spirit Board motion values | `games/spirit-board/look/motion.ts` | look-and-motion.md |
| Ghost Run motion values | `games/ghost-run/look/motion.ts` | look-and-motion.md |
| Phone width max 390 px (Ghost Run) | `games/ghost-run/look/phone-style.ts` (line 27), `games/ghost-run/phone/constants.ts` (line 7) | look-and-motion.md |
| Spirit Board phone CSS has no width breakpoint | `games/spirit-board/look/look.ts` (`PHONE_CSS`, `#app` padding), search of `clients/`, `games/` and `kit/` for `@media` returns none | look-and-motion.md |
| Four seance-kit Tools | `tools/mcp/server.ts`, four `registerTool` calls (lines 36, 57, 70, 80) | mcp-usage.md |
| Three MCP servers and pinned versions | `.kiro/settings/mcp.json` | mcp-usage.md |
| No tool writes a file; in-memory settings | `README.md`, "Kiro MCP tools" section | mcp-usage.md |
| Node 25 needed for the server | `README.md`, "Kiro MCP tools" section | mcp-usage.md |
| `vite` 8.3.8 | `package.json`, `devDependencies` | lib-vite.md |
| `ws` 8.23.0 | `package.json`, `dependencies` | lib-ws.md |
| `vitest` 5.1.0 | `package.json`, `devDependencies` | lib-vitest.md |
| Vite config API use | `vite.config.ts` | lib-vite.md |
| ws API use | `server/start-server.ts`, `tests/helpers/fake-screen.ts`, `tests/join.test.ts` | lib-ws.md |
| Vitest API use | `vitest.config.ts`, `clients/picker/picker.test.ts`, `server/start-server.test.ts` | lib-vitest.md |

## Data Models

The steering pack has no runtime data. The shapes that matter are these:

- Front-matter: `inclusion` (`always` or `fileMatch`) and, for `fileMatch`, `fileMatchPattern` as a YAML list of globs.
- Fact record (author's working list, not stored): fact text, source path, source line range, target file. The fact-to-source table above is the record for this spec.
- Context7 record (author's working list, not stored): library name, library ID, topic list, date. Written into each library doc as the "Context7 check" line.

## Correctness Properties

### Property 1: Every steering file has the right front-matter

**Validates: Requirements 1.2, 1.3, 1.4, 1.5**

Each new Steering_File starts with a Front_Matter block. The MCP_Usage_Doc has `inclusion` set to `always`. The other docs use `fileMatch` with the patterns of their spec.
### Property 2: Files stay short

**Validates: Requirements 2.1, 2.2**

The three main docs have at most 60 lines each, and the three Library_Docs have at most 40 lines each, with Front_Matter counted.
### Property 3: Every message type is listed

**Validates: Requirements 3.1**

The Controller_Protocol_Doc lists every Message_Type defined in `kit/sync/messages.ts` and no other.
### Property 4: Colours and motion values come from the code

**Validates: Requirements 3.2, 3.3**

The Look_Doc states only colours that are in its Theme_File and only motion values that are in its Motion_File. It names those files.
### Property 5: Each fact names a real source

**Validates: Requirements 2.4, 3.5**

Each fact about the code names a file path that exists in the workspace. A fact that is not found in the code is left out.
### Property 6: Realtime rules are linked, not copied

**Validates: Requirements 2.5, 4.5**

No Steering_File repeats a rule from the Realtime_Doc. Files that touch timing or the send rate link to `realtime.md`.
### Property 7: Library docs name the real version

**Validates: Requirements 6.6, 6.7**

Each Library_Doc states the exact version from the root `package.json`, lists only the APIs that the repo uses, and says it was checked with Context7.
### Property 8: Plain words and short quotes

**Validates: Requirements 2.3, 6.8**

The Steering_Files avoid "robust", "seamless" and "leverage". A Library_Doc never quotes more than 30 consecutive words from a source.

## Error Handling

- **A source file is missing or moved.** The author stops the doc, reports the path that failed, and does not state the fact. Requirement 3.5 applies.
- **A fact is not in the code.** The author omits it (Requirement 3.5). The fact does not go in as a guess.
- **Context7 returns no ID for a library.** The author does not write that library doc. The author reports the failed call to the parent agent. The doc is not marked as checked.
- **Context7 returns text that conflicts with the code.** The code wins for repo usage. The doc states the code, and the Context7 answer only confirms the API name or signature.
- **Playwright cannot reach `localhost:5173`.** The Look_Doc check cannot run. The author records "not run: dev server not reachable" in the Decisions list, and reports this. The dev server is started by the user with `npm run dev`. Kiro does not start it.
- **A Steering_File is over its line budget.** The author cuts the lowest-value sentence first. Facts with a source take priority over examples.
- **Banned words or trademarked names appear.** The author removes them and checks again (see Testing Strategy).

## Testing Strategy

PBT does not apply. The steering files are Markdown docs. No input varies in a way that a generator could test, and the requirements set no test (see requirements.md, Decisions, "No test"). The checks are reads and shell checks, done once after writing:

1. **Front-matter.** Each file starts with `---`, has the `inclusion` value from Requirement 1, and has the globs from Requirement 1. Check with a read of each file's first 12 lines.
2. **Line budget.** `wc -l` on each file: the three main docs at most 60 lines, the three library docs at most 40 lines (Requirement 2.1, 2.2).
3. **Banned words.** `grep -n -i -E "robust|seamless|leverage" .kiro/steering/*.md` returns no match (Requirement 2.3).
4. **Trademarks.** Check the words in `.kiro/trademarks.txt` against the new files. No match.
5. **Paths exist.** Every path written in a steering file exists in the workspace (Requirement 2.4). Check with `test -e` for each path.
6. **Message count.** The controller doc lists 21 names, the same set as the `MESSAGES` keys in `kit/sync/messages.ts` (Requirement 3.1).
7. **No timing rule repeated.** The controller doc contains no "30 Hz", "ms", or send-rate number, and links `realtime.md` (Requirement 2.5, 4.5).
8. **Colour and motion values.** Each value in look-and-motion.md appears in the named Theme_File or Motion_File (Requirement 3.2, 3.3). Check by grep on the value.
9. **Library versions.** Each library doc's version line equals the root `package.json` value.
10. **Context7 record.** Each library doc has a "Context7 check" line with a library ID, written only after the two Context7 calls (Requirement 6.5, 6.7).
11. **Phone layout check.** The author opens `localhost:5173/ghost-run/phone/` with Playwright at 320 px and 390 px widths, takes a screenshot and reads console output. The result goes in the Decisions list of the spec's `requirements.md`, under the "Chrome check" bullet (Requirement 5.6). The 320 px run is recorded as a result. It does not change the doc's stated range (see Decisions).
12. **Read-back.** Each file is read once more in full, and each fact is compared with its source row in the table above.

## Decisions

- **Front-matter list form.** `fileMatchPattern` is a YAML list, one glob per item. A single string with commas is avoided because the list form keeps each glob separate. Each file's front-matter uses this form.
- **Requirement 4.3 wording follows the code.** The requirement says a Phone sends a message addressed to one Phone. The code has no Phone-to-Phone message. `kit/sync/messages.ts` gives phone messages no `to` field. `targetRoute` in `kit/lobby/lobby.ts` takes the Screen's connection. So the controller doc says: the Screen sends `private` to one Phone, and the server delivers it only to that Phone. This sentence is the requirement's intent, stated from the code.
- **320 px lower bound not stated.** Requirement 5.5 allows a range only when the code confirms it. The code confirms a 390 px maximum (`games/ghost-run/look/phone-style.ts`, `PHONE_VIEWPORT`). It does not confirm 320 px. So the doc states "maximum 390 px" and leaves out the 320 px bound. The Playwright run at 320 px records what the browser shows, but it does not add a stated range.
- **Two guards for Ghost Run.** Requirement 5.1 names one Flash_Guard per game. Ghost Run has two Counted-effect limits: the snag flash (`look/flash.ts`) and the phone flash limit (`phone/flash-limiter.ts`). The doc names both, with its own numbers.
- **Chrome check result location.** Requirement 5.6 asks for the result in the Decisions section. The steering file has no Decisions section. The result goes in the Decisions list of the spec's `requirements.md`, under the existing "Chrome check" bullet.
- **`mcp.json` stated as it is.** The `seance-kit` entry has no `cwd` key. The doc states the entry as the file has it, and does not add a `cwd`. Changing the file is out of scope for this spec.
- **Context7 server name.** The server entry in `.kiro/settings/mcp.json` is named `context7`. The tool IDs in Requirement 6.3 and 6.5 are used exactly as written.
- **`mcp-usage.md` is always on.** Requirement 1.5 sets `inclusion: always`. It is short (at most 60 lines) so the always-on cost stays low.
- **Realtime rules are linked, not copied.** `realtime.md` stays the one source for timing and send rules (Requirement 2.5, 4.5).
- **Look_Doc check at 320 px and 390 px.** The check runs in Chrome through Playwright, against the dev server the user starts with `npm run dev`. Kiro does not start that server.
- **No PBT, no unit test.** The steering files are docs. The checks in Testing Strategy are reads and shell checks, run once.
- **Library docs state repo usage only.** Each library doc lists the APIs the repo uses, with file paths. It does not describe the whole library, so Requirement 6.7 holds.
