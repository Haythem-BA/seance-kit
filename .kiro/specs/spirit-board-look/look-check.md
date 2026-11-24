# Look_Check checklist: Spirit Board

This checklist is for a person to run by looking at and listening to the running pages (Requirement 23.9 and 23.10). There are no screenshots and no pixel comparisons. For each line, mark one field with an x: Pass or Fail. A Fail names what was seen. Every Fail becomes a fix task agreed with the user.

## 1. Setup

### 1.1 Game_Screen (Requirement 23.10)

Run the Game_Screen at each size below, at 1280 × 720 CSS pixels and at 1920 × 1080 CSS pixels. Check each view at both sizes.

- Lobby Phase.
- Playing Phase with 0 letters spelled.
- Playing Phase with one letter left.
- Won Phase.
- Lost Phase: the jump scare first, then the Lost look.

### 1.2 Game_Phone on real phones (Requirement 23.10)

Use a real iPhone and a real Android phone. Hold each phone in portrait.

- Every view of Requirement 17.1: the "Touch to start" view; the join form, with each of its messages; the joining view; the reconnecting view; each ended view (removed, replaced, room closed) with its "Join again" button; the Waiting_View; the Watcher_View; every Role_View below; the End_View for "won"; the End_View for "lost"; the Away overlay; the Upright_Note.
- Every Role_View combination of Requirement 18.15. Each Role_View uses the longest Clues: a Clue_Set of 2 Clues, each 40 characters long, whenever the Seer Role is shown.
  - Guide alone: Tilt_Input on motion, then on the Drag_Pad.
  - Seer alone.
  - Medium alone: Shake_Input on motion, then on the Shake_Button.
  - Keeper alone.
  - Guide and Seer together: Tilt_Input on motion, then on the Drag_Pad.
  - Medium and Keeper together: Shake_Input on motion, then on the Shake_Button.

### 1.3 Game_Phone at 360 × 640 (Requirement 23.10, 17.8)

- Open the Game_Phone page at 360 × 640 CSS pixels in portrait.
- Check every view of 1.2 with the Theme_Fonts loaded.
- Check every view of 1.2 again with the Fallback_Fonts only. Block the two font files in the browser's developer tools so that they fail to load.
- Use the longest Player_Name the lobby accepts: 16 grapheme clusters.
- Check every join message the join form can show.

### 1.4 Frame rate check (Requirement 22.6)

- Window of 1920 × 1080 CSS pixels in the latest Chrome, on the user's own laptop, on a display that refreshes 60 times per second or more.
- Four Role_Holders are connected and sending.
- One human Guide holds the Pointer still with one letter left. The Phase stays Playing and the Drawn_Intensity stays at 1.
- Count the frames in each of the ten 1 s parts of a 10 s run. The median of those ten counts must be 55 or more.
- If the Round ends before the 10 s are done, run the check again.

### 1.5 Extra line from the user

The Android Scare_Buzz is checked on the Android phone with the Game_Screen in the Lost Phase, as the last line of the checklist (Requirement 21.7).

## 2. Checklist

Result (2026-11-17): the user played full Rounds on a real iPhone and a real Android phone over the cloudflared tunnel, with the Game_Screen on the laptop, Won and Lost included. All lines pass. Two fails were found and fixed in task 20.21 (join glow edge; the Flash hid the lit Spirit_Glass) and rechecked on both phones. The 22.6 frame rate and the 17.8 Fallback_Fonts setup were judged by eye during play, not measured.

### Requirement 5: Round_Screen layout

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 5.1 | The Lobby_Screen parts are all hidden on the Round_Screen. No scroll bar appears. | x | |
| 5.2 | Corner_Title (top left) and Corner_Room (top right) are on one line each, in gold small capitals. At 1280 × 720 the font is at least 22 CSS pixels. | x | |
| 5.3 | The whole Board, Heart, Candle (its flame at the Frenzy lean), Cost_Text, both corner texts, the Round_Status_Line and the "Play again" button fit in the window and none is cut off. This holds while the Board_Shake runs at the Frenzy value. | x | |
| 5.4 | The Board is 1000 : 600. The Heart is left of the Board, the Candle right of it, with the Candle base level with the Board bottom. The Cost_Text is left of the Candle and clear of the Board. The group is centred and the Board is as large as it can be. | x | |
| 5.5 | No two rectangles of the layout overlap, none leaves the window, and the Board with its Planchette reach stays inside the window at every size of 23.10. | x | |
| 5.6 | Resizing the window during a Round redraws the Scene with the new layout in the next frame. Nothing looks stretched or squashed. | x | |
| 5.7 | Each letter field, the YES field and the NO field sit where board.ts puts them, scaled with the Board. | x | |
| 5.8 | The Round_Status_Line sits in a bottom corner. Every warning and the status text show in full, wrapped or drawn smaller. Nothing is cut off or replaced by an ellipsis. | x | |
| 5.9 | The Board field positions equal those of board.ts (the values are also checked by the tests). The letters sit on the fields the file gives. | x | |
| 5.10 | When the Phase changes from Playing to Won or Lost, the Board, Heart and Candle do not move and do not resize. | x | |
| 5.11 | In a window narrower than 1280 or shorter than 720, the Round_Screen still shows and the Round still runs. Parts may overlap or be cut off. | x | |

### Requirement 6: Lobby_Screen

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 6.1 | The Lobby_Screen shows: the gold "Spirit Board" title with a soft glow; the task text in cream italics; the QR_Card; the join URL; the player list; the Reserved_Row; the Seat_Mode Option_Row; the Start button; the status line, warnings and messages; the Lobby_Art behind it (lobby-art spec; no Lobby_Candle). | x | |
| 6.2 | The QR_Card shows "Scan to join" above the QR code and "Room code" with the Room_Code in large dark serif capitals below it. The card is turned 1° to 3°. | x | |
| 6.3 | The QR code decodes to the join URL for the Room_Code, and turns only with the whole QR_Card. | x | |
| 6.4 | The whole join URL shows in muted text under the QR_Card, wrapped where needed, with no character hidden. | x | |
| 6.5 | The Seat_Rows are in Slot order with thin lines between them. Slots 1 to 4 always have a row, and each Player in Slots 5 to 8 has one. Each row shows its Seat_Candle, the gold Slot number, and either the cream Player_Name or grey italic "Empty seat". | x | |
| 6.6 | A dropped Player's row shows "reconnecting" next to a lit Seat_Candle that is dimmer than a connected Player's. | x | |
| 6.7 | Each Option_Row is bordered toggle buttons in gold small capitals. The selected button has a brighter border and a warmer fill than the others. | x | |
| 6.8 | The Seat_Mode row has two options, with exactly one selected, and "share roles" first selected. A mouse click, a touch tap, and the keyboard (Tab to reach, Enter or Space to select) each select an option. | x | |
| 6.9 | The enabled Start button has a dark fill, a gold border, a soft gold glow and letter-spaced small capitals. The disabled Start button is dimmer and has no glow. | x | |
| 6.10 | No control on the Lobby_Screen has the browser's default look. | x | |
| 6.11 | Setup: at 1280 × 720 and 1920 × 1080, with 8 Players whose Player_Names are each 16 grapheme clusters long, a Phantom_Mark in every Seat_Row, both warnings, a status line, the Phantom join failure message and the Reserved_Row. Every part fits in the window with no scroll bar, no part is cut off and no two parts overlap. | x | |
| 6.12 | The Reserved_Row is empty space, the height of one Option_Row, with no option, text or control in it. | x | |
| 6.13 | With no Room_Code, the QR_Card shows "Scan to join" and "Room code", with no QR code and no Room_Code. The other parts that apply still show. | x | |
| 6.14 | An unknown-status Player's row shows "away" next to a lit Seat_Candle that is dimmer than a connected Player's. | x | |
| 6.15 | Every Player_Name shows in full (up to 16 grapheme clusters), wrapped where needed. The Slot number, Seat_Candle, Phantom_Mark and "reconnecting" or "away" text never cover it. | x | |
| 6.16 | A Phantom's row shows the small muted "Phantom" mark next to its name, in the Theme_Fonts. No other row shows it. | x | |
| 6.17 | With the Seat_Mode row hidden, the space of that row and the Reserved_Row stays, and the Start button stays at the same place. | x | |
| 6.18 | The warnings, the "server full" message and the Phantom join failure message are small muted text. None is red. | x | |

### Requirement 7: Room background

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 7.1 | The room background fills the whole window on the Lobby_Screen and the Round_Screen. The Fog and the Dust_Motes sit behind every other part. | x | |
| 7.2 | The Fog moves: two soft patches drift sideways in opposite directions over about 28 s at the calm values. Where they overlap, they are no brighter than the Fog opacity. | x | |
| 7.3 | About 5 Dust_Motes show at any time. Each rises about 90 units and fades over about 9 s. | x | |
| 7.4 | The room is never still. Some Fog or Dust_Mote movement is visible in every 500 ms. | x | |
| 7.5 | Texts on the room background (the Lobby_Screen texts, the corner texts, the Round_Status_Line, the Cost_Text and the "Play again" button) stay readable with the Fog at its Frenzy opacity. | x | |
| 7.6 | The Lobby_Candle has full wax at all times. Its flame has three layers on a blue base and sways. Its glow varies between 72 % and 100 % on an uneven loop. One Smoke_Wisp rises about every 5 s. | x | |
| 7.7 | The warm orange light round the Lobby_Candle is brightest at the flame and fades with distance. The right half of the window is lit more than the left half. | x | |
| 7.8 | Switching between the Lobby_Screen and the Round_Screen does not jump the Fog or the Dust_Motes. | x | |

### Requirement 8: Board look

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 8.1 | The Board is a dark brown wood panel with fine vertical grain, slightly rounded corners, a thin double brass border and a soft outer glow. The panel lies under every field and the blanks row. | x | |
| 8.2 | Each letter A to Z is a gold-cream capital with a soft glow. Its centre sits on its field's centre, and the whole letter lies inside the field. | x | |
| 8.3 | No frame, plate or outline is drawn round any letter field. | x | |
| 8.4 | "Yes" is centred in the YES field and "No" in the NO field, in gold small capitals. Each text lies inside its field. | x | |
| 8.5 | A crescent moon with two tiny stars and a thin line on each side sits between the YES and NO fields. It is shapes only, with no text, and touches no field, blank or Spelled_Letter. | x | |
| 8.6 | A thin brass divider with a small diamond at its middle is centred on the Board. It lies below the N–Z row and above the blanks row, and touches nothing. | x | |
| 8.7 | In Playing, there is one underline per letter of the Ghost_Name. A wrong Lock adds no letter above an underline. | x | |
| 8.8 | Each Spelled_Letter is a bright cream letter with a glow, centred above its own underline. | x | |
| 8.9 | From Lit_Until on, the unlit Dark_Letters are dull brown-grey with no glow. They are dimmer than the other letters but still readable. The first frame at Lit_Until already shows this. | x | |
| 8.10 | Before Lit_Until, Dark_Letters look the same as the other letters. | x | |
| 8.11 | The hold mark is orange ember light that rises from the bottom of the field with the hold time. It is empty at hold time 0 and empties again in the first frame after the hold resets. The letter is drawn in front of it. | x | |
| 8.12 | After a wrong Lock that keeps the Phase at Playing, the field fills with danger red for about 500 ms, with the letter in front. Then the field returns to its normal look. | x | |
| 8.13 | Red appears only in the wrong Lock flash, the Cost_Text, the Heart, the Red_Edge_Pulse and the Wick_Ember. A correct Lock, the hold mark, the letters, YES and NO, the moon, the divider, the blanks and the Spelled_Letters show no red. | x | |

### Requirement 9: Planchette

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 9.1 | The Planchette replaces the old ring and halo. It scales with the Board. | x | |
| 9.2 | The centre of the Glass_Window sits on the drawn Pointer. The Planchette stands upright with its point toward the bottom of the Board. Only the Board_Shake and the Pointer_Tremble move it. | x | |
| 9.3 | Setup: Drawn_Intensity 0 (start of a Round with a full candle), the Pointer at the centre of the letter field for A, then M, N, W and Z in turn. For each letter, the whole glyph lies inside the inner edge of the brass ring. The ring, the wood and the engraved arrow cover no part of the glyph. Neighbouring letters may show through the window. | x | |
| 9.4 | The drop shadow shows on the wood outside the Planchette's outline. It draws above the Board parts and below the Ghost_Figure, the Red_Edge_Pulse and the Blackout. | x | |
| 9.5 | The Planchette moves toward the Pointer with the usual smoothing. At the start of a Round it appears at the Pointer start position with no slide from the last Round. | x | |
| 9.6 | In Playing and Won with the Drawn_Intensity above 0, the Planchette trembles a little (up to 3 units). | x | |
| 9.7 | With a Guide playing, the Board_Shake and the Pointer_Tremble do not change which letter a Lock or a hold hits. | x | |
| 9.8 | The Planchette shows in Playing. It does not show in Won or Lost from the first frame of that Phase, and it does not show in the Lobby. | x | |
| 9.9 | With the Pointer near a Board edge, the whole Planchette may hang over the edge into the room. | x | |
| 9.10 | The Planchette never goes past the Pointer_Range into the empty edge beyond the Board. | x | |

### Requirement 10: Candle

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 10.1 | The Candle sits right of the Board. It is cream wax with drips on a brass dish holder, in Theme colours, with no number shown on it. | x | |
| 10.2 | The wax height falls in step with the Candle_Time. In Won, the wax stays at the height of the last Playing step. | x | |
| 10.3 | With Candle_Time above 0, the flame has three layers on a blue base. The layers stretch and squash on their own loops. The flame sways, its outer edge is soft, and it grows and leans more as Intensity rises. | x | |
| 10.4 | The Glow and Board_Light vary between 72 % and 100 % on an uneven loop at calm, and between 30 % and 100 % on a smooth loop at the Frenzy values. | x | |
| 10.5 | A Smoke_Wisp starts at the flame tip about every 5 s, rises about 80 units and fades out before the top of its rise. | x | |
| 10.6 | At the start of each Candle_Flicker, the flame dims to 30 % brightness or less at least once within about 300 ms, then returns to normal. The wax and the flame's loops do not change. | x | |
| 10.7 | When Candle_Time reaches 0 or less, the flame, Glow and Board_Light stop at once. The flame does not fade out over later frames. | x | |
| 10.8 | With Candle_Time at 0 or less, the Stub shows on the holder. The Wick_Ember pulses about every 1.8 s. A blurred smoke wisp rises from the wick about every 3 s, curling sideways, with up to two showing at once. | x | |
| 10.9 | The Cost_Text is danger red in a Theme font, about 60 Board units, with a steady soft red glow. It is left of the Candle and clear of the Candle and the Board. It moves with the Candle when the window size changes. | x | |

### Requirement 11: Heart

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 11.1 | In Playing, the Heart is heart red with a soft red glow, at scale 1. When no pulse runs, its glow stays at one steady brightness at every Intensity. | x | |
| 11.2 | Each Beat (every 1000 ms) starts one Heart_Pulse, in the same frame as the heartbeat sound. No pulse starts at any other time. | x | |
| 11.3 | Each pulse grows the Heart's scale and glow to their peaks and back within the first 30 % of the beat. The peaks are larger at higher Intensity. | x | |
| 11.4 | The Heart keeps pulsing on the Screen clock when the Keeper taps or does not tap, when a Beat_Cue does not arrive, and while the Screen_Link is disconnected. | x | |
| 11.5 | In Won, the Heart is heart red at scale 1 with its resting glow and no pulse, from the first frame of Won. | x | |
| 11.6 | In Lost, the Heart is dull heart red at scale 1, with no glow and no pulse. | x | |

### Requirement 12: Intensity effects

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 12.1 | In Playing and Won, the shake, jitter, tremble, flame, glow, Cracks, Wood_Face, pulses, Blackout and Fog grow with Intensity. In Won they fade out over about 600 ms. | x | |
| 12.2 | At Drawn_Intensity 0, the Board, letters and Planchette do not shake, jitter or tremble. No Crack, Wood_Face, Red_Edge_Pulse or Blackout shows. | x | |
| 12.3 | The same 17 jittering letters and the same 3 Crack paths stay for the whole Round, at every Intensity. | x | |
| 12.4 | The Board_Shake moves the Board together with its letters, YES and NO, moon, divider, blanks, Spelled_Letters, hold mark, wrong Lock flash, Cracks, Wood_Face and Planchette. It does not move the room, Fog, Dust_Motes, Heart, Candle, texts, buttons or Red_Edge_Pulse. | x | |
| 12.5 | Three Cracks run from the Board's edges into the wood. Each is a thin amber line with a soft wide glow, which brightens with each heartbeat and also pulses slowly. The glow is amber, not red. | x | |
| 12.6 | The Wood_Face is faint and sits behind the letters. Every letter keeps at least its contrast against the wood at the Wood_Face's opacity of 0, and at least 3:1. | x | |
| 12.7 | In Playing with Intensity above 0, a Blackout dips the whole Scene toward black about every 4.3 s (±0.5 s). A dip lasts 80 to 100 ms and reaches a depth between 55 % and 78 % black at full Intensity. The first one comes no sooner than one interval after the Round starts. | x | |
| 12.8 | The Ambience and the heartbeat sound get louder as Intensity rises. | x | |
| 12.9 | The Board_Shake, the jitter and the tremble never change which letter a Lock hits or whether a hold counts. (Checked with a Guide playing.) | x | |
| 12.10 | No Blackout runs in Lobby, Won or Lost. A Blackout running when the Phase leaves Playing ends at the end of its dip. | x | |
| 12.11 | The Board_Shake, the jitter and the tremble stay within their set amounts. No letter flies out of its field. | x | |
| 12.12 | Only the letters A to Z in their fields jitter. The Spelled_Letters, YES, NO, hold mark and wrong Lock flash do not jitter. The hold mark and wrong Lock flash stay on their field and move only with the Board_Shake. | x | |

### Requirement 13: Won look

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 13.1 | At the start of Won, the Ghost_Figure is invisible over the letter rows. Over 2.4 s it rises 60 units out of the Board and fades in to its full opacity of 60 %. | x | |
| 13.2 | The Ghost_Figure is centred across the Board, tall (at least twice as high as wide), with a soft edge, dark eyes and a dark mouth, a soft cold glow, a large halo that pulses about every 4 s, and a torn lower edge. It draws in front of the letters, YES, NO and the Planchette. Its opacity stays below 100 %, so the letters behind it stay readable. | x | |
| 13.3 | In Won, the letters A to Z, YES and NO are dimmed. Each Ghost_Name letter sits bright cream with a glow in its blank. The text "You found the spirit: NAME" is in pale white-violet italics below the name row. | x | |
| 13.4 | During the rise and the float, the Ghost_Figure, its halo and its lower edge cover none of the Ghost_Name row, the Won text or the "Play again" button. It stays inside the window. | x | |
| 13.5 | In Won with Candle_Time above 0, the flame, Glow, Board_Light and Smoke_Wisps ease to their calm values within about 600 ms. The wax height does not change. With Candle_Time at 0 or less, the Candle follows 10.7 and 10.8. | x | |
| 13.6 | The "Play again" button is below the Board inside the window. It has a dark fill, a thin gold border and gold letter-spaced small capitals. It is at least 220 × 52 CSS pixels with text at least 18 CSS pixels, and it works with mouse, touch and keyboard. | x | |
| 13.7 | After 2.4 s of rising, the Ghost_Figure floats up and down 7 units each way on a 5 s loop, with no jump, until the Phase leaves Won. | x | |
| 13.8 | The rise is smooth. The Ghost_Figure never drops back while it rises. | x | |
| 13.9 | If the window size changes in Won, the Ghost_Figure scales with the Board, stays at the same place on the Board, and its rise does not restart. | x | |

### Requirement 14: Lost look

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 14.1 | Setup: Lost Phase at 1280 × 720 and at 1920 × 1080. The jump scare shows the Scare_Image (not the fallback face) at both sizes. No frame edge of the image is visible. The image is not brighter on screen than it looks in the file clients/public/scare/scare-face.jpg. | x | |
| 14.2 | With no Web Audio or a failed audio unlock, the jump scare face still shows for Jump_Scare_Length with no sound. Then the Lost look shows as if the sound had played. | x | |
| 14.3 | After the jump scare, the room and the Board wood are darker than in Playing. The Board is at Intensity 0 with no shake, jitter, tremble, Crack, Wood_Face, Red_Edge_Pulse or Blackout. A dark cold shade covers the wood, with no Board_Light. The Fog and Dust_Motes keep moving. | x | |
| 14.4 | After the jump scare, the letters A to Z, YES, NO, the moon and the divider are faded so that they stay visible (contrast about 1.2:1, at most 1.5:1). | x | |
| 14.5 | After the jump scare, every Ghost_Name letter shows in its blank in muted grey-cream, including letters the player never spelled, with contrast of at least 3:1 against the wood. | x | |
| 14.6 | After the jump scare, "The candle died" shows in large cream small capitals on one line, at least as tall as the letters. It has a dark shadow, is centred across the Board over the letter rows, lies wholly inside the Board, and covers no part of the Ghost_Name row. It does not show during the jump scare. | x | |
| 14.7 | After the jump scare, the Candle is drawn as in 10.8, the Heart as in 11.6, and no Planchette shows. No heartbeat sound plays and no Heart_Pulse shows. | x | |
| 14.8 | When the jump scare ends, the enabled "Play again" button appears in the same frame as the first Lost look, styled as in 13.6. | x | |

### Requirement 17: Phone look for every view

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 17.1 | Every view of 1.2 is in the Theme's look: background, text styles, controls, and Theme colours and fonts. | x | |
| 17.2 | The "Touch to start" view and its button are in the Theme's look from the first painted frame. No frame shows the browser's default look. | x | |
| 17.3 | The page background is near-black to dark brown with a faint warm glow. Headings are gold small capitals and body text is cream. | x | |
| 17.4 | The join form shows, top to bottom: a small lit candle with its flame and glow; the gold "Spirit Board" title with a soft glow; the "Room code" label; the code input with the code large and centred; the "Your name" label and input; a wide gold-bordered "Join" button with a glow; the join messages, which wrap. Error messages are in the error red and remain readable. | x | |
| 17.5 | After the Start_Tap, the Grant_Dots show in the order Tilt, Shake, Wake lock, Sound, at the bottom of every later view. Only "denied" and "not supported" dots show. With all four granted, no Grant_Dot row shows. | x | |
| 17.6 | The three Grant_Dot looks ("granted", "denied", "not supported") differ in shape or fill. They can be told apart in a greyscale view of the page. | x | |
| 17.7 | When a Grant changes, that dot updates on the next frame. It hides when the Grant is "granted" and shows otherwise. The other three dots do not change. | x | |
| 17.8 | Setup: Game_Phone at 360 × 640 in portrait, every view of 1.2, with both the Theme_Fonts and the Fallback_Fonts, the longest 16-grapheme name, and every join message. No horizontal scroll bar. Every text is readable: none is cut off, runs past the edge, covers a part or is covered. | x | |
| 17.9 | The kit demo Phone_Client keeps its views, texts, grant text lines and look, and shows no Grant_Dot. | x | |
| 17.10 | Before the Start_Tap finishes, no Grant_Dot and no grant text line shows. | x | |
| 17.11 | Each Grant_Dot's label is visible as text next to its dot. | x | |
| 17.12 | Every button and text input has a dark fill and a thin gold border, in every state (normal, focused, pressed, disabled). A focused control shows a focus mark. A disabled control is dimmer and has no glow. No control has the browser's default look. | x | |
| 17.13 | Body text is at least 16 CSS pixels, and every text is readable against its background (contrast at least 4.5:1). | x | |
| 17.14 | The Away overlay covers the whole page, including the Grant_Dots. | x | |
| 17.15 | The Upright_Note is one line in the page flow. It covers no part of the view, and the Grant_Dots stay visible. | x | |
| 17.16 | On the Waiting_View and End_Views, the candle, the player's name and Slot (when known), the muted italic "Look at the screen" hint and the message are centred. The "lost" candle has no flame and a thin faint smoke wisp. The "won" candle burns with a soft steady cold glow. No brightness change repeats faster than once a second. | x | |
| 17.17 | On "Touch to start", a tap anywhere on the view does the same as the button. | x | |
| 17.18 | Every view stays clear of the status bar, the notch and the home bar. | x | |

### Requirement 18: Phone Role_Views

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 18.1 | Each shown Role has one Role_Header ("Your role", the Role name, the instruction), then its part. The Roles run in the order Guide, Seer, Medium, Keeper. | x | |
| 18.2 | The Guide_Dial's small Planchette moves to the place given by the latest Tilt_Value, by the next frame. At zero tilt it sits at the centre. At the dead zone it sits on the inner circle. At full speed it sits on the rim. Its direction matches the tilt. | x | |
| 18.3 | The Planchette stays inside the dial, rim included. It moves smoothly outward as the tilt grows, never back in. | x | |
| 18.4 | With the Drag_Pad, the Drag_Pad shows in the Theme's look with the Guide_Dial, and the Planchette follows the Drag_Pad. | x | |
| 18.5 | The Guide_Dial does not change the tilt that is sent to the Screen. | x | |
| 18.6 | The Seer's Letter_Line is a small-capital heading above the Clue_Cards. Each Clue_Card of the latest Clue_Set shows, in order, turned 1° to 2°, alternating direction card by card. Each full Clue text shows (up to 40 characters), wrapped where needed. | x | |
| 18.7 | A Fake_Clue card flicks to violet twice every 2.6 s, each flick 120 ms long. The Clue text keeps its colour, size and place during a flick, and stays at least 3:1 against the violet card. | x | |
| 18.8 | A Real_Clue card never shows violet, including during a Clue_Blink. | x | |
| 18.9 | A Clue_Blink changes the brightness of every Clue_Card alike, not the Letter_Line, with no violet. It looks different from the Fake_Tell. | x | |
| 18.10 | In the Medium's Role_View with no Flash running, the Spirit_Glass is unlit and dark grey-blue. | x | |
| 18.11 | On a Medium_Signal, the Spirit_Glass lights pale white-blue with the Flash, and goes dark when the Flash ends. It does not light at any other time, including when a Shake_Window closes with no counted shake. | x | |
| 18.12 | With the Shake_Button, the button shows in the Theme's look next to the Spirit_Glass. | x | |
| 18.13 | The Keeper's Tap_Input shows as the Heart_Button: a glossy red heart with a highlight and a red glow. | x | |
| 18.14 | On each Beat_Cue, the Heart_Button pulses at calm values (scale up to 1.2, glow up to 50 % above resting, and back within the first 30 % of the beat). It ends within 1000 ms. No sound, buzz, haptic or Flash comes with it. | x | |
| 18.15 | Setup: every Role_View combination of 1.2, with the longest Clues. The Role_View has no vertical scroll bar, and every Role_Header, Role part and shown Grant_Dot is fully inside the window. This holds with the Tilt_Input on motion and on the Drag_Pad, and with the Shake_Input on motion and on the Shake_Button. | x | |
| 18.16 | Shaking the phone or pressing the Shake_Button does not change the Spirit_Glass. Only a Medium_Signal lights it. | x | |

### Requirement 19: Screen sound

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 19.1 | A Start press with a successful audio unlock starts the Ambience in the same press. | x | |
| 19.2 | One Ambience loop plays in every Phase. A later Start press or "Play again" press starts no second one. | x | |
| 19.3 | The Ambience gets louder or quieter with Intensity, through a gradual ramp of about 300 ms. There is no click when Intensity or the Phase changes. | x | |
| 19.4 | The heartbeat sound plays at the loudness that its frame's Intensity gives. | x | |
| 19.5 | The heartbeat, "wrong" and jump scare sounds play at their set moments. The Ambience adds no sound at those moments. | x | |
| 19.6 | With no Web Audio or a failed unlock, no Ambience plays and no Screen sound plays, and the Start press still works. | x | |
| 19.7 | If the unlock succeeds but the Ambience fails to start, the Start press still works, and the heartbeat, "wrong" and jump scare sounds still play. | x | |
| 19.8 | Every Screen sound is heard. None is silent or broken. | x | |
| 19.9 | At the jump scare, the Ambience fades to silence over about 300 ms, stays silent while the scare shows, and fades back in over about 300 ms once the scare ends. | x | |

### Requirement 20: Phone sounds

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 20.1 | Each tap on the Heart_Button plays one Thump, on the beat or off it. | x | |
| 20.2 | On the Medium's phone, a Medium_Signal plays one Chime together with the Flash. | x | |
| 20.3 | The Seer's phone plays one Whisper when a new Fake_Clue appears. It plays no Whisper for a Clue_Set whose Fake_Clues are already shown, including a repeat sent after a State_Request. | x | |
| 20.4 | On the Guide's phone, the Rumble plays as a continuous loop. Its loudness follows the Intensity from the latest Intensity_Notice or State_Request reply, through a ramp of about 300 ms. | x | |
| 20.5 | Each wrong Lock that does not end the Round plays one Sting on the Role_View and Watcher_View phones. A wrong Lock that ends the Round plays none. | x | |
| 20.6 | The Sting plays once for each Wrong_Notice on a phone showing a Role_View or the Watcher_View. The Rumble keeps playing during it. | x | |
| 20.7 | The Guide's Rumble follows each change of the rounded Intensity that the Intensity_Notices carry. No two Intensity_Notices come less than 500 ms apart. | x | |
| 20.8 | No Role name, Player name, letter or Clue is shown or spoken in a Wrong_Notice or an Intensity_Notice. | x | |
| 20.9 | While the Sound_Status is not "granted" or the audio context is not running, a phone plays none of these sounds, and it does not play them later. Every view and input still works. | x | |
| 20.10 | Every phone sound of this Requirement is heard as described above, and none is silent or broken. | x | |
| 20.11 | An unreadable Wrong_Notice or Intensity_Notice, a Wrong_Notice on the Waiting_View or End_View, or a readable Intensity_Notice on a view that is not the Guide's Role_View leaves the view unchanged and plays no sound. | x | |
| 20.12 | With Phantoms in the room, the Wrong_Notice and Intensity_Notice cause no visible or audible change on them. | x | |
| 20.13 | When the Guide's Role_View is replaced by another view, the Rumble stops at once. It does not play again until a Guide's Role_View shows. | x | |
| 20.14 | After a State_Request reply during Playing, the Rumble's loudness matches the Intensity in the reply. | x | |
| 20.15 | In Lobby, Won and Lost, no Intensity_Notice or Wrong_Notice changes the Rumble or plays a Sting. | x | |

### Requirement 22: Speed

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 22.6 | Setup: 1920 × 1080 CSS pixels, latest Chrome, on a display of 60 Hz or more; 4 Role_Holders connected and sending; one human Guide holds the Pointer still with one letter left; Phase Playing and Drawn_Intensity 1 for 10 s (see 1.4). The median of the ten 1 s frame counts is 55 frames per second or more. | x | |

### Extra line from the user (Requirement 21.7)

| No. | Criterion | Pass | Fail |
|---|---|---|---|
| 21.7 | Android Scare_Buzz: on the Android phone, the buzz runs once when the Lost Phase reaches it while it shows a Role_View or the Watcher_View, at the same time as the screen's jump scare. The iPhone does not buzz. No buzz comes for Won, or when the Lost Phase reaches a Waiting_View or End_View. | x | |
