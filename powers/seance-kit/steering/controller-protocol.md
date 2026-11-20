---
inclusion: fileMatch
fileMatchPattern:
  - "kit/**/*.ts"
  - "server/**/*.ts"
  - "games/*/phone/**/*.ts"
  - "games/*/host/**/*.ts"
---

# Controller protocol

How the Screen, the server and the Phones exchange messages, and how a Room lives.

## Message types

Defined in `kit/sync/messages.ts` (`MESSAGES`). There are 21 types, grouped by sender:

- phone (5): `join`, `rejoin`, `leave`, `input`, `event`
- screen (9): `screen-create`, `screen-rejoin`, `close-room`, `lock`, `unlock`, `kick`, `private`, `broadcast`, `echo`
- client (1): `ping`
- server (6): `pong`, `room`, `players`, `joined`, `reject`, `notice`

Reject reasons (`reject`, field `r`): `too-many-tries`, `no-such-room`, `room-locked`, `room-full`, `bad-name`, `name-taken`, `bad-token`, `server-full`.

Notice values (`notice`, field `n`). Phones get `kicked`, `replaced`, `room-closed`, `screen-away`, `screen-back`. The Screen gets `replaced`, `room-closed`, `no-such-player`, `player-away`.

## Message flow

Source: `server/relay.ts` (`message`, `dispatch`, `roleAllows`) and `kit/lobby/lobby.ts`.

- `message()` is synchronous. It checks the message, checks the sender's role, then dispatches it.
- The server sets the sender id. `inputRoute` (`kit/lobby/lobby.ts`) returns the Player id as `from`, and the relay replaces any `from` the client sent.
- Phone to Screen: `input` and `event` go to the Room's connected Screen through `inputRoute`.
- Screen to all Phones: `broadcast` goes to each connected Player through `broadcastRoute`, in Slot order.
- Screen to one Phone: the Screen sends `private` with a `to` Player id. The server delivers it only to that Player's connection, through `targetRoute` (`kit/lobby/lobby.ts`). The code has no Phone-to-Phone message, and phone message types carry no `to` field, so a Phone never addresses another Phone.
- `private` failures: `not-linked` (the sender is not the connected Screen, no notice), `no-such-player` and `player-away` (the Screen gets `notice` with `id`). `echo` uses the same route and drops silently on failure.
- Server replies: `room`, `players`, `joined`, `reject`, `notice`, `pong`.

## Room life cycle

Source: `kit/lobby/lobby.ts`, called from `server/relay.ts`.

- Create: the Screen sends `screen-create`. `createRoom` makes a Room in state `open` and replies `room` with the code and Screen_Token.
- Lock and unlock: the Screen sends `lock` or `unlock`. A locked Room refuses `join` with `room-locked`. `rejoin` still works while the Room is locked.
- Join: a Phone sends `join`. `join` checks in this order: `too-many-tries`, `no-such-room`, `room-locked`, `room-full`, `bad-name`, `name-taken`. On success the Phone gets `joined` with its Rejoin_Token.
- Reuse on reload: a Phone sends `rejoin` with the room and token, and `rejoin` links the same Player again. The Screen sends `screen-rejoin` with its Screen_Token, and `screenRejoin` links it again. If the Screen stayed away past the grace period, the Room is deleted and a new one is created.
- Drop: a closed socket marks the Player or Screen dropped. Slot and name stay until the grace period ends, and `tick` then removes the Player.
- Close and kick: `close-room` deletes the Room and its tokens, then `closeRoom` makes a new Room for the same Screen connection. `kick` removes a Player, which gets `kicked` and is closed.

## Phantoms

`games/ghost-run/screen/phantoms-param.ts` (`phantomsOption`) reads `?phantoms=N` from the Screen URL. `games/ghost-run/screen.ts` passes it to the host, which makes N Phantoms (`new Phantom({ url })`) that join the Room like Phones. Only the integers 1, 2 and 3 count. Any other value, including 0, 4, text and an empty value, is treated as absent.

## Timing

Timing and send rates: see `realtime.md`.
