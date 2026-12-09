# Stop motion (#26)

Module id `b.motion`, group `focus`, owner Company B. One toggle in the toolbar: `b.motion.stopMotion` (off by default).

Turning it on reduces motion on the content types below. Turning it off, Reset and teardown put every one of them back. Each type needs its own method, because CSS alone cannot stop everything (`dev.md`, "Motion").

## What it handles

| Content | What happens | Put back by |
|---|---|---|
| CSS animations and transitions | One core-managed rule sheet makes them finish at once (0.001 ms, one iteration) and turns smooth scrolling off. They finish, not freeze, so a fade-in is never stuck invisible and `animationend` still fires. | Removing the rule sheet |
| Animated GIFs (`.gif` URLs, `data:image/gif`) | The image is hidden and a canvas copy of its first frame is shown in its place. The alt text moves to the copy. | Removing the copy and the hidden marker |
| Autoplay videos, and silent looping videos without controls | Paused | Playing again, only for videos we paused and the reader has not played since |
| `<marquee>` | Stopped | Started again |

It also sets the `--iic-motion` token to `0` while on (PROPOSED meaning: "no motion"; other modules may use it). GIFs, videos and marquees added to the page later are handled too.

## What it does NOT handle

- Carousels and sliders driven by JavaScript (they keep moving, or move again after a pause).
- Canvas, WebGL and script-driven SVG animation.
- Animated WebP, APNG and AVIF images.
- Video inside an iframe, and embedded players (YouTube and similar).
- GIFs set as a CSS `background-image`.
- Anything a page starts again on its own after we stopped it.
- Audio. It has nothing to see, and the reader's sound controls stay theirs.

Because of this, the toggle's description says "where possible" and does not mention carousels.

## Safe by design

- Videos the reader started, videos with their own controls and audio are left alone.
- Text, links, form fields and quiz answers are never changed.
- The toolbar is in a Shadow DOM, so the page rules do not reach it.
- No network access, no new permissions.

## Files

| File | What it is |
|---|---|
| `motion.ts` | The module |
| `../../test/motion.test.ts` | Unit tests through the real registry, preferences and style service |
| `demo-site/motion.html` | One example of each supported type, plus a note on the unsupported ones |
| `demo-site/motion-demo.webm` | A 2 second sample clip for the video fixtures |

## Tested and not tested

Tested: unit tests (jsdom, with stand-ins for canvas, media and images) and a manual check in Chromium on `demo-site/motion.html` with the built extension.
Not tested: Firefox and Safari, real course pages, long-running pages, `prefers-reduced-motion` interaction, screen-reader and keyboard journeys.
