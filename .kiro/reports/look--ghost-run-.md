# Look report: http://localhost:5173/ghost-run/

Checked at 320 px and 390 px wide. Page title: Ghost Run. This URL shows the screen lobby (title, join text, room code, QR code, seat outlines), not a phone view.

## Results

| # | Check | Result | Note |
|---|-------|--------|------|
| 1 | Layout | pass | At 320 px and 390 px the lobby block is centred, with no clipped or overlapping text. The footer line "1-4 players. Play solo to practise." is very small (about 8 px in the capture). |
| 2 | Theme colours | pass | Visual match only. Background is denim, title and text are linen, room code and the Start-style button are mustard, seat outlines are linen dashes. Pixel values were not measured. |
| 3 | Flash rule | pass | Static captures only. No flash was visible in either frame. The live Snag_Flash and its 3-per-1000 ms limit were not exercised. The rule is covered by `games/ghost-run/look/flash.test.ts` and `games/ghost-run/phone/flash-limiter.test.ts`. |
| 4 | Phone width | pass | Not applicable. The 390 px cap (`.ghost-run-view`, `PHONE_VIEWPORT`) applies to the phone view, which this URL does not render. |
| 5 | Console errors | fail | One error: `Failed to load resource: 404` for `http://localhost:5173/favicon.ico`. No other errors or warnings. |

## Details

- Viewport 320 x 664 and 390 x 664 were set with the browser tool.
- Snapshot at both widths: "GHOST RUN", "Little ghosts. One thread. Run.", "Room UFEW", three numbered steps, and a disabled button "Waiting for a phone...". The button is disabled, so no play state was reached.
- Console at load: 0 warnings, 1 error (the favicon 404 above).

## Fix suggested

- Add a favicon, or a `<link rel="icon">` with an inline data URI, to remove the 404.
