# Sound alerts (`b.alerts`) — issue #37

Visual alerts when supported HTML media starts playing, and a badge on videos that have no captions track.

Built on the PROPOSED module contract (ADR 0001). Company A has not agreed it yet (#10).

## What it handles

| Content | What happens | Put back by |
|---|---|---|
| HTML `<audio>` / `<video>` that fires a `play` event | A non-blocking toast appears within a short time, stays until Dismiss or ~6 s (≥ 5 s, AC-E6.5). Default is non-flashing (AC-E6.6). | Removing the toast and the listener |
| `<video>` with no captions/subtitles track | A “No captions available” badge is placed after the video, explaining that the course team needs to add captions (AC-E6.7). | Removing the badge |

It uses a content-script capture-phase `play` listener (ADR D14). No main-world probe.

## What it does NOT handle

- System sounds, notification chimes, or any audio that is not an `HTMLMediaElement` in the page.
- Audio created with `new Audio()` and never inserted into the document.
- Media inside cross-origin iframes (YouTube embeds and similar).
- Claiming that every sound on the computer is detected.

Because of this, the control description says “when the page plays a sound” and does not promise complete coverage.

## Safe by design

- Non-flashing by default. No flash option in this version, so AC-E6.6 is met by design.
- Alert is a fixed toast with a Dismiss button; it does not cover the focused element or use `window.alert()`.
- Text, links, form fields and quiz answers are never changed.
- No network access, no new permissions, no microphone or tab-audio capture.

## Files

| File | What it is |
|---|---|
| `alerts.ts` | The module |
| `../../test/alerts.test.ts` | Unit tests through the real registry, preferences and style service |
| `demo-site/alerts.html` | Audio, captioned video and uncaptioned video fixtures |

## Tested and not tested

Tested: unit tests (jsdom) and a manual check in Chromium on `demo-site/alerts.html` with the built extension (when run by the developer).

Not tested: Firefox and Safari, real course pages, screen-reader and keyboard journeys beyond the dismiss button, long-running pages, interaction with reading mode or Company A modules.
