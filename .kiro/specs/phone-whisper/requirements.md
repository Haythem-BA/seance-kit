# Requirements Document

## Introduction

The phone is part of the kit's output, like a game controller with a speaker. This spec adds Sound_Clips: short recorded ghost voices and wind that a Game_Phone plays from its own speaker at fun moments. The kit loads and plays them (`kit/outputs/clips.ts`); each game picks its moments. A Sound_Clip is sound only: no flash and no haptics.

The six clip files are already in `clients/public/sounds/` (mp3, mono, 64 kb/s, 112 KB in all). They were made with the macOS `say` voices and `ffmpeg`, so they are free to use.

Out of scope: new message types, new flashes, new haptics, changes to any `game.yaml`, Screen sounds.

## Glossary

- **Sound_Clip**: One short mp3 file from the Clip_Set, decoded into the page's AudioOut and played once.
- **Clip_Set**: The six Sound_Clips, by name and path:
  - `psst`: `/sounds/psst.mp3` ("psst… over here", whispered)
  - `behind-you`: `/sounds/behind-you.mp3` ("behind you", whispered)
  - `boo`: `/sounds/boo.mp3` ("boo", whispered)
  - `wooo`: `/sounds/wooo.mp3` (a ghost "wooo" that slides down)
  - `laugh`: `/sounds/laugh.mp3` (a silly old ghost "ha ha ha")
  - `wind`: `/sounds/wind.mp3` (a soft wind gust, 4 s)
- **Clips**: The kit object that loads the Clip_Set and plays one Sound_Clip by name.
- **Game_Phone, AudioOut, Audio_Unlock, Start_Tap, Mute, Mute_Toggle, Feedback**: As in the controller and phone-feedback specs.
- **Snag, Ghost_Index, Round**: As in the ghost-run specs.
- **Whisper, Scare_Buzz, Seer**: As in the spirit-board-look spec (the Whisper is the breathy noise of Requirement 20.3).
- **Vote, Paint view**: As in the haunted-canvas spec.

## Requirements

### Requirement 1: Clips in the kit

**User Story:** As a game author, I want to play a named voice clip on a phone with one call, so every game can use the phone's speaker the same way.

#### Acceptance Criteria

1. THE kit SHALL have `kit/outputs/clips.ts` with the type `ClipName` (exactly the six names of the Clip_Set), the constant `CLIP_PATHS` (name to path, as in the Glossary) and `createClips(opts)` returning a Clips object with `load(): Promise<void>` and `play(name: ClipName): boolean`.
2. WHEN `load()` runs, THE Clips SHALL fetch every path in `CLIP_PATHS` and decode each file through the AudioOut. A file that fails to fetch or decode SHALL be skipped without throwing; the other files still load. Calling `load()` again SHALL fetch nothing new.
3. WHEN `play(name)` is called, THE Clips SHALL start that Sound_Clip once and return true, unless one of these holds, in which case it SHALL start nothing and return false: the clip is not loaded; the AudioOut is not running; the page is Muted; the same clip started less than its own length ago on this page.
4. THE AudioOut SHALL gain `decode(bytes: ArrayBuffer): Promise<AudioBuffer>` and `playBuffer(buffer: AudioBuffer, level?: number): void`, using `decodeAudioData` and `createBufferSource` on the context. `AudioContextLike` SHALL gain `decodeAudioData`.
5. THE gated AudioOut from `createGatedAudio` SHALL start no buffer while Muted, the same as `play`.
6. THE Clips SHALL never vibrate and never show a flash.
7. THE kit SHALL import nothing from `games/` for this spec.

### Requirement 2: Clips in the phone shell

**User Story:** As a player, I want the clips ready right after my Start_Tap, so the first ghost voice is not late.

#### Acceptance Criteria

1. THE phone shell (`clients/phone/shell.ts`) SHALL create one Clips per page on the page's gated AudioOut and pass it to the game as `clips` in `PhoneShellParts`.
2. WHEN the Start_Tap's Audio_Unlock has run, THE shell SHALL call `clips.load()` once, without waiting for it and ignoring its errors.
3. THE static server (`server/static-files.ts`) SHALL serve `.mp3` files with the type `audio/mpeg`.

### Requirement 3: Ghost Run clips

#### Acceptance Criteria

1. WHEN the Game_Phone receives a Snag, THE Game_Phone SHALL play `behind-you`, in addition to the existing buzz, thud and flash.
2. WHEN the Game_Phone receives a Ghost_Index while it holds no Ghost_Index (the first one after the page joined or after the lobby phase), THE Game_Phone SHALL play `wind`. A Ghost_Index received while one is already held SHALL play no clip.

### Requirement 4: Spirit Board clips

#### Acceptance Criteria

1. WHEN the Game_Phone plays the Whisper for a new Fake_Clue (spirit-board-look Requirement 20.3), THE Game_Phone SHALL also play `psst`. The Whisper itself stays unchanged.
2. WHEN the Game_Phone runs the Scare_Buzz moment, THE Game_Phone SHALL play `wooo` at once and `laugh` 2000 ms later (the `JUMP_SCARE_MS` constant), through the page's `setTimer`.
3. WHEN the game is disposed before the 2000 ms have passed, THE Game_Phone SHALL not play `laugh`.

### Requirement 5: Haunted Canvas clips

#### Acceptance Criteria

1. WHEN the Game_Phone receives a `paint` message and the last vote step it applied was a `vote-close`, THE Game_Phone SHALL play `boo` once.
2. A `paint` message after a join with no `vote-close` since (for example the state sent to a reloaded page) SHALL play no clip.

### Requirement 6: Checks

#### Acceptance Criteria

1. `.kiro/hooks/check.sh`, `tsc --noEmit` and `vitest --run` SHALL all pass.
2. Tests SHALL use fakes for fetch and the audio context; no test SHALL load a real mp3.

## Decisions

- **Game payloads, not a message type.** No new type in `MESSAGES`. Each game plays its clips when an existing message arrives, like the phone-feedback sounds.
- **Sound only.** A Sound_Clip is ambience, not an alert: no flash, no haptics (steering `tech.md`).
- **The Mute_Toggle silences the clips** too, through the gated AudioOut.
- **Unused clips.** "I see you", "hee hee hee", a rising "ooo", a wobbly "wooo" and a whistling wind were made and left out. They can be added to the Clip_Set later.
- **Reloaded Ghost Run page.** A page reloaded in the middle of a Round holds no Ghost_Index, so it may play `wind` once on rejoin. That is fine.
- **iPhone silent switch.** The clips follow the same rules as the existing Web Audio sounds; checked by hand on a real phone.
