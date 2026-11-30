# Implementation Plan: phone-whisper

## Overview

Six recorded clips (already in `clients/public/sounds/`) play from the phone's speaker at fun moments. Task 1 adds Clips to the kit, task 2 wires it into the phone shell and the server, tasks 3 to 5 add the moments in each game, task 6 is the checkpoint.

## Tasks

- [x] 1. Clips in the kit
  - In `kit/outputs/audio.ts`: add `decodeAudioData` to `AudioContextLike`, and `decode(bytes)` and `playBuffer(buffer, level?)` to `AudioOut`, as in the design. Update existing test fakes so they compile.
  - In `kit/outputs/mute.ts`: `createGatedAudio` starts no buffer while Muted; `decode` passes through.
  - New `kit/outputs/clips.ts`: `ClipName`, `CLIP_PATHS`, `createClips` with `load()` and `play(name)`, as in the design.
  - Tests in `kit/outputs/clips.test.ts`, `audio.test.ts`, `mute.test.ts` with fakes: load skips a failed file; a second `load()` fetches nothing; `play` returns false when not loaded, not running, Muted, or the same clip is still playing; `play` returns true and starts one buffer otherwise; no sound while Muted.
  - Run `npx vitest --run kit/outputs` and `npx tsc --noEmit`
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 6.2_

- [ ] 2. Clips in the phone shell and the server
  - In `clients/phone/shell.ts`: add `clips: Clips` to `PhoneShellParts`; create one Clips on the page's gated AudioOut with a `fetch`-based `fetchBytes`; call `clips.load()` once after the Start_Tap's `audio.unlock()` settles, ignoring errors.
  - In `server/static-files.ts`: add `".mp3": "audio/mpeg"` to `MIME`, with a test.
  - Run `npx vitest --run clients server` and `npx tsc --noEmit`
  - _Requirements: 2.1, 2.2, 2.3_

- [ ] 3. Ghost Run clips
  - In `games/ghost-run/phone.ts`: add `clips: Pick<Clips, "play">` to `GhostRunPhoneParts` (and where the parts are built); `snag` plays `behind-you`; the first `ghost-index` while none is held plays `wind`.
  - Tests in `games/ghost-run/phone.test.ts` with a fake `clips`.
  - Run `npx vitest --run games/ghost-run` and `npx tsc --noEmit`
  - _Requirements: 3.1, 3.2_

- [ ] 4. Spirit Board clips
  - In `games/spirit-board/phone.ts`: add `clips` to the parts; play `psst` with the Whisper; on the Scare_Buzz moment play `wooo` now and `laugh` after `JUMP_SCARE_MS` through `setTimer`; cancel the timer in `dispose()`.
  - Tests with a fake `clips` and a fake timer.
  - Run `npx vitest --run games/spirit-board tests` and `npx tsc --noEmit`
  - _Requirements: 4.1, 4.2, 4.3_

- [ ] 5. Haunted Canvas clips
  - In `games/haunted-canvas/phone.ts`: add `clips` to the parts; play `boo` on a `paint` that comes after a `vote-close`; no clip on a `paint` after a join with no `vote-close` since.
  - Tests in `games/haunted-canvas/phone.test.ts` with a fake `clips`.
  - Run `npx vitest --run games/haunted-canvas` and `npx tsc --noEmit`
  - _Requirements: 5.1, 5.2_

- [ ] 6. Checkpoint - phone-whisper complete
  - Run `bash .kiro/hooks/check.sh`, `npx tsc --noEmit` and `npx vitest --run`; all pass
  - _Requirements: 6.1_

## Notes

- Sub-agents do not edit tasks.md. The main agent ticks each task with `task_update` using the full task id (number plus title).
- No optional property tests: Properties 1 and 2 are covered by the unit tests in task 1.
- Do not change any `game.yaml`, `kit/sync/messages.ts` or the mp3 files.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2"] },
    { "id": 2, "tasks": ["3"] },
    { "id": 3, "tasks": ["4"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6"] }
  ]
}
```
