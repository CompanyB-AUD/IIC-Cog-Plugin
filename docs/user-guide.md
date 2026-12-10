# User & Installation Guide (#45)

## 1. Installing the extension (Chrome desktop 120+)

1. Obtain the built `dist/` folder (either by unzipping the release archive or running `pnpm install --frozen-lockfile && pnpm build` with Node 24 and pnpm 10.28.0).
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** (top-right switch).
4. Click **Load unpacked** and choose the `dist/` folder containing `manifest.json`.

## 2. Opening and using the Reading Tools

- **On the demo site (`http://localhost:4173/`):** A **Reading tools** (`Aa`) launcher button appears automatically in the corner of the page.
- **On any other website:** Click the extension icon in Chrome's toolbar or press **`Alt+Shift+A`** (rebindable at `chrome://extensions/shortcuts`). Because the extension uses `activeTab`, it runs only on pages you explicitly activate.
- **Keyboard operation & docking:**
  - Opening the panel moves focus to the **Close reading tools** button.
  - Use **Dock toolbar** (**Left** / **Right**) in the footer to dock the panel on either side of the screen (pushing page content aside on viewports ≥ 640 px).
  - Press `Tab` / `Shift+Tab` to move through controls; use `Enter`/`Space` for buttons and `ArrowLeft`/`ArrowRight` for sliders.
  - Press `Escape` while focus is inside the panel to close it and return focus to where you were on the page. Typing inside page inputs or text areas is never intercepted.

## 3. Available features

| Feature | What it does |
|---|---|
| **Reading mode** | Extracts the main article on a sanitized clone into a single-column reading view while preserving headings, lists, tables, links and alt text. Keeps your reading place when entering and leaving. |
| **Stop motion** | Pauses CSS animations/transitions, animated images where supported, and autoplaying video/carousels without freezing page controls. |
| **Split into sections (Chunking)** | Breaks long readings into one section at a time with Previous/Next navigation and keyboard shortcuts. |
| **Hide distractions & Focus spotlight** | Dims sidebars/banners on the original page or highlights one block at a time while dimming the rest. |
| **Text spacing & readable typography** | Adjusts line height, paragraph/letter/word spacing (meeting WCAG 1.4.12), line width, and readable font choices. |
| **Visual sound alerts & caption badges** | Displays visible, non-blocking alerts when HTML5 media starts playing with sound and flags uncaptioned videos honestly ("No captions available"). |
| **Check this page (Lecturer barrier check)** | Reports up to 5 top cognitive/hearing barriers the plugin *cannot* fix (uncaptioned video, autoplay audio, missing headings, wall-of-text instructions, timed quizzes) with WCAG references and plain-language fixes. |
| **Reading progress & time estimates** | Shows scroll/section progress bar and estimated minutes remaining at a user-adjustable reading speed (clearly labeled as estimates). |
| **Instructions as steps** | Deterministically detects explicit numbered lists, inline numbered steps, or first/then/finally sequences and presents them as an interactive checklist without inventing steps. |
| **Reading ruler** | Displays a line-highlight band that follows the pointer or keyboard arrow keys without trapping focus or intercepting typing. |

## 4. Resetting or turning off

- **Reset this feature:** Restores a single feature to its default values.
- **Reset all settings:** Asks for confirmation inside the toolbar, then resets every feature and restores the page.
- **Turn off on this site:** Saves the current hostname in local `disabledSites`, tears down all injected styles, listeners and toolbar UI, and keeps the extension off across reloads until you click the extension icon again.

## 5. Privacy and offline use

- All features run **100% locally and offline** — no account, no cloud sync, no analytics, and no external AI service.
- Preferences are stored locally in `chrome.storage.local` under a single key (`iic.prefs`). No diagnosis, identity, or browsing history is stored.

## 6. Known limitations

- Chrome does not allow extensions on `chrome://` pages, the Chrome Web Store, or the built-in PDF viewer; clicking the icon on those pages displays `"Reading tools can't run on this page"`.
- Cross-origin embedded players (such as YouTube iframes) cannot be inspected without broad host permissions, which this extension intentionally avoids.
- Animated GIFs cannot be reliably paused by CSS alone on every page; Stop Motion uses best-effort canvas freezing on same-origin images and documents cross-origin limits.
- Uncaptioned media is flagged rather than auto-captioned (speech-to-text is out of scope for the MVP).
