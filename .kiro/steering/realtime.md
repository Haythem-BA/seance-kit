---
inclusion: fileMatch
fileMatchPattern: ["server/**/*.ts", "kit/sync/**/*.ts"]
---

# Realtime rules

These rules keep the delay from phone to screen low. They apply to the server
and to the kit's sync code.

## Sending from phones

- Send only the latest input value, at a fixed 30 Hz (`setInterval`).
- Never send on every sensor event. Sensor events only update the latest
  value.
- If nothing new happened, it is fine to skip a send, but never send faster
  than 30 Hz.

## Messages

- Small JSON messages: short keys, numbers rather than strings, no nested
  objects unless needed.
- Every phone message has a sequence number (`seq`) and the phone's
  `performance.now()` at send time.
- The server sets the sender's id. Never trust an id a client puts in a
  message.

## Server

- Game state runs on the screen. The server only handles rooms and relays
  messages. It does not run game logic or touch timing data.
- Relay paths: phone → screen, screen → all phones, and screen → one phone
  (addressed by id, for secret roles and clues).
- A message addressed to one phone goes only to that phone. Never broadcast
  it.
- Never block the message handler: no synchronous file or network work, no
  `await` in the relay path, no heavy loops.
- Send each message once to each recipient. No queues that build up.

## Measuring delay

- Device clocks are not in sync, so never compare timestamps from two devices.
- Measure with round trip / 2:
  1. The phone sends a message with `seq` and records the send time.
  2. The receiving client (the screen, not the server) echoes `seq` back
     through the server.
  3. The phone computes (now − send time) / 2 and sends it with its next
     messages.
- The phone deletes a `seq` entry when its echo arrives, or after 5 s if no
  echo comes, so the map doesn't grow.
- Report median and p95 over the last 10 seconds, per phone.

## Targets

- With 4 phones: median one-way delay < 50 ms, p95 < 100 ms.
- Spike baseline with 2 phones: median about 18 ms, p95 about 60 ms.
- If a change makes delay worse, measure it before and after.

## Screen side

- The screen smooths movement: each animation frame, move the drawn position
  part of the way toward the latest received value. Never jump straight to it.
- Rendering runs on `requestAnimationFrame`, separate from message handling.
