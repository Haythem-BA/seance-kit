# Design Document: phone-whisper

## Overview

A small kit output, Clips, plays recorded mp3 clips through the page's existing Web Audio context. The shell makes one Clips per page and loads the files after the Start_Tap. Three games call `clips.play(name)` at moments they already handle. No protocol change.

## What the code does today

- `kit/outputs/audio.ts`: `createAudioOut` plays only synthesized `SoundSpec` sounds (oscillator or noise) and loops. No decode, no buffers from files.
- `kit/outputs/mute.ts`: `createGatedAudio(audio, mute)` skips `play` and ramps loops to 0 while Muted.
- `clients/phone/shell.ts`: one AudioOut per page, gated; `audio.unlock()` runs on the Start_Tap (`clients/phone/start-tap.ts`). `PhoneShellParts` hands `moments`, `audio`, `mute`, `setTimer` and more to the game.
- `server/static-files.ts`: the `MIME` table has no `.mp3`; unknown types fall back to `application/octet-stream` with `nosniff`.
- Ghost Run phone (`games/ghost-run/phone.ts` `onMessage`): `snag` → buzz, thud, flash; `ghost-index` → sets `ghostIndex`; `phase` lobby → `ghostIndex = null`.
- Spirit Board phone (`games/spirit-board/phone.ts`): after a step, `if (step.whisper) playSound(WHISPER)` and `if (step.scareBuzz) runScareBuzz()`.
- Haunted Canvas phone (`games/haunted-canvas/phone.ts` `onPayload`): `paint` → `showPaint(pic)`; `vote-close` and `joined` go through `applyStep`.

## Kit: `kit/outputs/clips.ts`

```ts
export type ClipName = "psst" | "behind-you" | "boo" | "wooo" | "laugh" | "wind";
export const CLIP_PATHS: Readonly<Record<ClipName, string>> = {
  psst: "/sounds/psst.mp3",
  "behind-you": "/sounds/behind-you.mp3",
  boo: "/sounds/boo.mp3",
  wooo: "/sounds/wooo.mp3",
  laugh: "/sounds/laugh.mp3",
  wind: "/sounds/wind.mp3",
};
export type Clips = { load(): Promise<void>; play(name: ClipName): boolean };
export function createClips(opts: {
  audio: Pick<AudioOut, "isRunning" | "decode" | "playBuffer">;
  fetchBytes: (path: string) => Promise<ArrayBuffer>;
  mute: Pick<Mute, "isMuted">;
  now: () => number;            // ms, for the "already playing" check
}): Clips;
```

- `load()`: one shared promise (a second call returns the same promise). For each name: `fetchBytes(path)` then `audio.decode(bytes)`; store the `AudioBuffer` in a map; catch and skip each failure.
- `play(name)`: return false if not loaded, `!audio.isRunning()`, Muted, or `now() - lastStart[name] < buffer.duration * 1000`. Otherwise `audio.playBuffer(buffer)`, set `lastStart[name] = now()`, return true. Wrap `playBuffer` in try/catch and return false on a throw.

## Kit: AudioOut additions (`kit/outputs/audio.ts`)

- `AudioContextLike` gains `decodeAudioData(bytes: ArrayBuffer): Promise<AudioBuffer>`.
- `AudioOut.decode(bytes)`: rejects when there is no context; else `ctx.decodeAudioData(bytes)`.
- `AudioOut.playBuffer(buffer, level = 1)`: throws when there is no context; else a buffer source → gain (clamped `level`) → destination, `start()` now. Disconnect on `ended`.
- `createGatedAudio`: `playBuffer` does nothing while Muted; `decode` passes through.
- Update any existing fake `AudioContextLike` in tests so they still compile.

## Shell (`clients/phone/shell.ts`)

- `PhoneShellParts` gains `clips: Clips`.
- `const clips = createClips({ audio, fetchBytes: (p) => fetch(p).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(p)))), mute, now })`, using the page's gated `audio`.
- After the Start_Tap's `audio.unlock()` settles: `void clips.load().catch(() => {})`.

## Server (`server/static-files.ts`)

- Add `".mp3": "audio/mpeg"` to `MIME`.

## Games

Each game's own parts type gains `clips: Pick<Clips, "play">`.

- **Ghost Run** (`games/ghost-run/phone.ts`): in `case "snag"`, add `clips.play("behind-you")`. In `case "ghost-index"`, read `const first = ghostIndex === null` before setting it; after a valid index, `if (first) clips.play("wind")`.
- **Spirit Board** (`games/spirit-board/phone.ts`): after `if (step.whisper) playSound(WHISPER)` add `clips.play("psst")` in the same `if`. In `runScareBuzz()` (or next to its call): `clips.play("wooo")`, then `setTimer(JUMP_SCARE_MS, () => clips.play("laugh"))`; keep the cancel and call it in `dispose()`.
- **Haunted Canvas** (`games/haunted-canvas/phone.ts`): a flag `closedSinceJoin`, set true when `vote-close` is applied, false on `joined` and after a `paint` is handled. On `paint`: `if (closedSinceJoin) clips.play("boo")`, then `showPaint`.

## Files

- New: `kit/outputs/clips.ts`, `kit/outputs/clips.test.ts`.
- Changed: `kit/outputs/audio.ts` (+ test), `kit/outputs/mute.ts` (+ test), `clients/phone/shell.ts`, `server/static-files.ts` (+ test), `games/ghost-run/phone.ts` (+ test), `games/spirit-board/phone.ts` (+ test), `games/haunted-canvas/phone.ts` (+ test), and the place in each game that builds its parts from `PhoneShellParts`, if any.
- Already there: `clients/public/sounds/*.mp3` (six files).

## Testing

Unit tests next to the code with fakes: a fake `fetchBytes`, a fake `AudioContextLike` that records `decodeAudioData` and buffer sources, a fake Mute, a fake clock. Game tests pass a fake `clips` that records names. No real mp3 is loaded in tests.

## Correctness Properties

### Property 1: No sound while Muted
For any sequence of `play` calls, a Muted page starts no buffer source. (Requirement 1.3, 1.5)

### Property 2: No overlap of the same clip
A clip started at time t does not start again before t + its length. (Requirement 1.3)

## Requirement coverage

| Requirement | Task |
|---|---|
| 1.1–1.7 | 1 |
| 2.1–2.3 | 2 |
| 3.1–3.2 | 3 |
| 4.1–4.3 | 4 |
| 5.1–5.2 | 5 |
| 6.1–6.2 | 6 |
