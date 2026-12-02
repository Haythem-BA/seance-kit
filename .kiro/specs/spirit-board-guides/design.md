# Design Document: spirit-board-guides

## Overview

This design adds the Guides_Setting (One, Two or Three) to the Spirit Board Lobby. It changes four places: the Rules keep a list of Guide_Holders and their Joint_Tilt (Pointer moves only while every Guide tilts), the deal adds extra Guides, the Round_Host sends the Guide messages to every Guide, and the Lobby_Screen shows the Guides_Option_Row. The Phone code and the wire format do not change. With the default One, every path runs as before.

Main decisions (details in "Decisions"):

- **The Holders type keeps its shape.** A new `guides` list on the Round_State holds the Guide_Holders. `holders.guide` keeps the first Guide dealt.
- **Tilts are kept per Guide.** A `tilts` map holds each Guide's latest Tilt_Value. The existing `tilt` field holds the Joint_Tilt, so `step` and the Pointer motion do not change.
- **Extra Guides use no random draws.** They are taken from the deal order, so the draws at One match the draws before this spec.

## Decisions

1. **Holders shape.** Holders stays `Record<Role, PlayerId | null>`. Extra Guides go into `RoundState.guides`, which is the authority for who is a Guide. `holders.guide` points at the first remaining Guide. When the Player it points at is removed from the Player list, `holders.guide` moves to the first entry left in `guides`. Only when `guides` is empty does `holders.guide` become null, and then the unheld-Guide rule applies (Guide tilt `[0, 0]`). The Round goes on with the Joint_Tilt of the Guides left. No code gives the Guide Role to a Player who was not already in `guides`. Rejected: turning each Role into an array. That would change the Seer, Medium and Keeper code and their tests for no gain.
2. **Per-Guide tilts.** `tilts` maps each Guide's Player_Id to its latest Tilt_Value. `tilt` is recomputed from the Counted_Guides on each change (`jointTilt`).
9. **Joint_Tilt, not the plain average (changed 2026-12-02 after a real play test).** With the plain average, one Guide could move the Pointer alone at about 42% speed while the other phone lay on the table. `jointTilt` returns [0, 0] when any Counted_Guide is at or below `TILT_DEAD_ZONE`; else it keeps the direction of the Tilt_Average and sets the size to `min(|average|, min |tilt_i|)`. So the weakest hand sets the speed, and opposite tilts cancel (their average is small). With one Counted_Guide it returns that tilt unchanged, so the default of One and the golden values stay the same. `guideVelocity` and the constants do not change.
3. **Counted and unlinked Guides.** `unlinked` lists the Guides whose Player is listed but not connected. Counted_Guides are `guides` minus `unlinked`. A rejoin with the same Player_Id removes the Guide from `unlinked`, so it counts again (Requirement 4.3).
4. **Phones see Guide from `guides`.** `rolesOf` returns Guide for every Player in `guides`, so each extra Guide's phone receives the Guide Role in the existing `roles` message.
5. **Extra Guides come from the deal order.** After the four Roles are dealt, the Guide Role goes to the first Human_Players in the deal order that do not yet hold it, until the count is reached. No random value is drawn for this, so Guide_Count of One draws exactly as before (Requirement 2.6).
6. **Guide_Count is fixed at the Start press.** `start(mode, guides)` caps the count at the snapshot's Human_Player count. The count is kept in the waiting record, so Phantoms that join later do not change it.
7. **No new wire message.** The Intensity_Notice already exists in `wire.ts`. The Round_Host sends it to every Guide. The Phone dial shows the phone's own tilt, not the Joint_Tilt. The requirements do not say otherwise, and the Joint_Tilt is only shown on the Screen.
8. **The Guides_Option_Row has its own visibility flag.** It sits in the Reserved_Row, which already reserves the row's height, and uses a new `showGuidesChoice` flag (on with 2 or more Human_Players; the Seat_Mode flag is only on with 2 or 3, so it cannot be reused). The row is hidden with `visibility: hidden`, so the layout does not move.

## Architecture

```mermaid
flowchart LR
  LV["lobby-view.ts<br/>Guides_Option_Row in Reserved_Row"] --> SC["screen.ts onStart<br/>host.start(mode, guides)"]
  SC --> RH["round-host.ts<br/>deal, waiting record, notices"]
  RH --> RU["rules.ts<br/>startRound, applyTilt, playersChanged, rolesOf"]
  RH -- "roles, intensity (unchanged types)" --> PH["Game_Phones"]
  PH -- "tilt (unchanged)" --> RH
```

## Components and Interfaces

### rules.ts

```ts
export type GuideCount = 1 | 2 | 3;

// New fields on RoundState
guides: readonly PlayerId[];                        // Guide_Holders in deal order
unlinked: readonly PlayerId[];                      // Guides listed but not connected
tilts: Readonly<Record<PlayerId, readonly [number, number]>>; // latest Tilt_Value per Guide
// tilt: readonly [number, number]                  // now the Tilt_Average of the Counted_Guides

export function dealRoles(humans, phantoms, mode, rng, guides: GuideCount):
  { holders: Holders; guides: PlayerId[]; rng: Rng } | null;

export function startRound(a: { ...; guides: GuideCount }): ...;
// count = Math.min(a.guides, a.humans.length)

export function averageTilt(counted: readonly [number, number][]): [number, number];
// componentwise mean; [0, 0] when empty

export function jointTilt(counted: readonly [number, number][]): [number, number];
// [] -> [0, 0]; one tilt -> that tilt; two or more: [0, 0] if any |t| <= TILT_DEAD_ZONE,
// else averageTilt scaled to length min(|average|, min |t|)

export function applyTilt(s, from, v): RoundState;
// from must be in s.guides; stores tilts[from] = v; tilt = jointTilt of Counted_Guides

export function playersChanged(s, list): RoundState;
// removes a missing Guide from guides, tilts and unlinked. If holders.guide was that Player, it moves to the first remaining entry of guides, or becomes null when guides is empty. Other Roles that the list no longer holds become null as today.
// adds a listed, not connected Guide to unlinked; removes a connected one from unlinked. guideAway is "no Counted_Guide" (guides minus unlinked), so an empty guides list counts as away too;
// recomputes tilt. Returns s when nothing changed.

export function linkDown(s): RoundState;             // tilts = {}, tilt = [0, 0]

export function rolesOf(s, id): Role[];              // Guide when id is in s.guides
```

`dealRoles` takes the count after the cap. Its extra Guides come from `order` for two or more humans and from `seated` for one human. Each `order` entry is a Human_Player, so a Phantom never receives the Guide Role (Requirement 2.4).

### host/round-host.ts

- `start(mode: SeatMode, guides: GuideCount)`. The `waiting` record and `deal` carry `guides` next to `mode` and `snapshot`.
- `deal`: the roles loop covers the union of `holders` and `s.guides`. The Intensity_Notice goes to every Guide. The initial `notice` value is unchanged.
- `tick`: the Intensity_Notice goes to each entry of `s.guides`. `noticeStep` is unchanged.
- `replyState`: a Guide in `s.guides` receives the Intensity_Notice in the reply.

### screen/lobby-view.ts and screen.ts

- `LobbyViewParts` gets `guideOptions: readonly { count: GuideCount; label: string }[]`. The option-row code that builds the Seat_Mode row becomes a small builder that both rows use. The Guides row is appended to the existing `reserved` element, above the Seat_Mode row. Its selection starts at One.
- `LobbyView` gets `guides(): GuideCount`. The selection is not sent to any Phone (Requirement 1.5).
- `update`: the Guides row uses a new `showGuidesChoice` flag from `screen-fx.ts` and `screen-frame.ts` (Requirement 1.6).
- Lobby labels (Requirements 1.7 to 1.9): each row is wrapped in a block with a small label above it (`Who moves the planchette?` / `Fewer than 4 players?`); the Guides block also has the hint `More hands: they must tilt together.` below the row. The block, not the row, gets `visibility: hidden`. The `reserved` element no longer has a fixed height; its content is always present, so the layout does not move. Label and hint use the `--f-body` font and Theme colours, no new colour or flash effect.
- `DomFrame.lobby` gets `humans: number`. `update` disables each Guides button whose count is higher than `humans`, and when the selected count is higher, it selects the highest enabled one. `guides()` returns the selection after that fall-back.
- `screen.ts`: exports `GUIDE_OPTIONS` ("1 player", "2 players", "3 players"). `onStart` calls `host.start(lobbyView.mode(), lobbyView.guides())`.

## Requirement coverage

| Requirement | Where it is met |
|---|---|
| 1.1 to 1.9 | `lobby-view.ts` (row, default, selection, visibility, labels, disabled choices); `screen-frame.ts` (`humans`); `screen.ts` (`GUIDE_OPTIONS`, `onStart`) |
| 2.1 | `startRound` cap; `round-host.ts` snapshot and `waiting` record |
| 2.2, 2.3 | `dealRoles` extra Guides from the deal order |
| 2.4 | Extra Guides drawn from Human_Players only |
| 2.5 | Same `dealRoles` path for share and fill |
| 2.6 | No draw for extra Guides |
| 3.1, 3.2 | `jointTilt` over Counted_Guides into `tilt`; `step` unchanged |
| 3.6, 3.7, 3.8 | `jointTilt`: any Guide at rest gives [0, 0]; weakest hand sets the size; one Counted_Guide gives its own tilt |
| 3.3, 3.4 | `applyTilt` stores only for `s.guides` members |
| 3.5 | Count of One gives one Guide, so the Joint_Tilt is that Guide's tilt |
| 4.1 | `playersChanged` removes the Guide from `guides` and `tilts`. If it was `holders.guide`, that field moves to the first remaining Guide, or to null when none is left. No other Player gets the Guide Role. |
| 4.2 | `unlinked` excludes the Guide from Counted_Guides; the Role stays |
| 4.3 | Reconnect with the same id removes it from `unlinked` |
| 4.4 | `guideAway` is true when no Counted_Guide exists (`guides` minus `unlinked` is empty). Then `jointTilt([])` gives `[0, 0]`, and the Guide-away handling is unchanged. |
| 4.5 | Only `guides`, `tilts` and `unlinked` change for a Guide |
| 5.1 | The Guides_Setting of One is the existing path |
| 5.2 to 5.5 | Tests below |
| 5.6 | Flash tests not touched |
| 5.7 | No change to the server, the kit room life or `games/ghost-run/` |

## Files

Changed:

| File | Change |
|---|---|
| `games/spirit-board/rules/rules.ts` | `GuideCount`; `guides`, `unlinked`, `tilts` on RoundState; `dealRoles`, `startRound`, `averageTilt`, `jointTilt`, `applyTilt`, `playersChanged`, `linkDown`, `rolesOf` |
| `games/spirit-board/host/round-host.ts` | `start(mode, guides)`; `waiting` record; deal roles and Intensity_Notice to every Guide; tick and reply |
| `games/spirit-board/screen/lobby-view.ts` | Guides_Option_Row in the Reserved_Row; shared option-row builder; `guides()` |
| `games/spirit-board/screen.ts` | `GUIDE_OPTIONS`; `onStart` passes the Guides_Setting |

Not changed: `wire.ts`, the Phone code, `kit/`, the server, `games/ghost-run/`, and `rules/intensity.ts`.

Tests:

| File | Tests added |
|---|---|
| `games/spirit-board/rules/rules.test.ts` | Average over three Counted_Guides (5.2). A Guide who leaves, one who is not connected, and one who rejoins with the same Player_Id (5.3). The Guide that holders.guide points at leaves while others remain: holders.guide moves to the first remaining Guide and the average covers the rest. The last Guide leaves: holders.guide becomes null and the tilt is [0, 0]. The cap at the Human_Player count and no Phantom Guide, over a range of human counts, both modes and several seeds (5.4). Count of One gives the same Roles and random draws as before, checked against values recorded on the commit before this spec (5.5). A non-Guide tilt is ignored (3.4). |
| `games/spirit-board/host/round-host.test.ts` | Start with two Guides sends the Guide Role to two Players and the Intensity_Notice to both. Two tilts from two Guides move the Pointer by their Joint_Tilt; one Guide at rest stops the Pointer. |
| `games/spirit-board/rules/rules.test.ts` (Joint_Tilt) | `jointTilt`: all Guides tilting (weakest hand sets the size), one Guide at rest gives [0, 0], opposite tilts give no motion, one Counted_Guide left gives its own tilt (5.2, 3.6 to 3.8). |

No new test for the Lobby row is required by the requirements. Check it by hand in Chrome at `localhost:5173`.

## Testing Strategy

- All new tests are in the Vitest suite, run with `vitest --run`.
- The Rules tests use only pure functions with a fixed seed. No timers or sockets.
- The Round_Host test uses the existing test clock and fake link in `round-host.test.ts`.
- The existing flash tests must pass without change (Requirement 5.6).

## Data Models

Fields added to `RoundState`. All other fields keep their meaning.

| Field | Type | Meaning |
|---|---|---|
| `guides` | `readonly PlayerId[]` | Guide_Holders in deal order. Length equals the Guide_Count at the start, and shrinks when a Guide is removed from the Player list. |
| `unlinked` | `readonly PlayerId[]` | Guides that are listed but not connected. Subset of `guides`. |
| `tilts` | `Readonly<Record<PlayerId, readonly [number, number]>>` | Latest Tilt_Value of each Guide. Keys are a subset of `guides`. Reset to `{}` when the link goes down. |
| `tilt` | `readonly [number, number]` | Joint_Tilt of the Counted_Guides, or `[0, 0]`. Read by `step`. Meaning changed, type unchanged. |

`PlayerId` is a number (`kit/sync/messages.ts`), so the record keys are numeric Player_Ids.

## Correctness Properties

### Property 1: Joint_Tilt

**Validates: Requirements 3.1, 3.6, 3.7, 3.8, 4.2**

The Joint_Tilt is [0, 0] when any of two or more Counted_Guides is at or below the dead zone, and otherwise points along the Tilt_Average with a size no larger than the smallest Counted_Guide tilt. Guides who are unlinked or removed add nothing (Requirements 3.1, 3.6, 3.7, 3.8, 4.2).
### Property 2: Guide_Holders are Human_Players

**Validates: Requirements 2.1, 2.4**

Every entry of `guides` is a Human_Player in the snapshot. A Phantom never appears in `guides` (Requirements 2.1, 2.4).
### Property 3: Guide_Count cap

**Validates: Requirements 2.1, 5.4**

The number of entries in `guides` at the deal is `min(GuideCount, humans)`.
### Property 4: No Role is handed over

**Validates: Requirements 4.1, 4.5**

A `playersChanged` call never gives a Role to a Player who did not hold it before the call. The one exception is `holders.guide`, which may move to a remaining Guide. That Player already holds the Guide Role through `guides` (Requirements 4.1, 4.5).
### Property 5: Default unchanged

**Validates: Requirements 2.6, 3.5, 5.5**

With a count of One, the deal and the Pointer motion match the values from before this spec (Requirements 2.6, 3.5, 5.5).

Properties 1 to 4 are checked by the unit tests named in "Files". Property 5 is a golden-value test.

## Error Handling

- `startRound` returns `ok: false` as today when there are no humans or the Phantom count is wrong. The count cap never makes the deal fail, because the cap is at least one when there is a human.
- `applyTilt` ignores a tilt from a Player who is not in `guides`, and ignores a malformed Tilt_Value, as today.
- `playersChanged` ignores Players who are not Guides, so a Guide who leaves does not stop the Round.
- A Round with no Counted_Guide keeps running. The Pointer stops moving and the Candle keeps burning (Requirement 4.4).
