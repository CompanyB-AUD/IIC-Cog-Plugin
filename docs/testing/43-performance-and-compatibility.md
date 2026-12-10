# Performance and Browser Compatibility Report (#43, AC-E8.5)

- **Date measured:** 2026-12-10 (`2026-12-10T12:37:53Z`)
- **Commit base:** `main` (`2bf61e3`)
- **Environment:** Linux `x64`, Node `v24.15.0`, pnpm `10.28.0`, Playwright Chromium `153.0.8010.12` (isolated temporary profile)
- **Reproduce with:**
  ```sh
  pnpm build
  node scripts/measure-performance.mjs
  ```

## 1. Budget Summary

| Metric | Budget (`dev.md` §11 / AC-E8.5) | Measured Result | Status |
|---|---|---|---|
| Initial content-script bundle (gzip) | ≤ 150 KB | **48.79 KiB** (50.32 kB decimal; 139.01 KiB raw) | **Pass** |
| On-demand content script (gzip) | ≤ 150 KB | **48.88 KiB** (139.36 KiB raw) | **Pass** |
| Added page load time (median of 10 loads, `http://localhost:4173/`) | ≤ 100 ms | **+52.96 ms** (110.10 ms ON vs 57.14 ms OFF) | **Pass** |
| Toolbar open latency (median of 5 opens, 6,342-word page) | ≤ 100 ms | **50.43 ms** *(cold first open: 207.53 ms)* | **Pass** *(median)* |
| Setting apply latency on ≥ 5,000 words (median of 5 toggles) | ≤ 200 ms | **64.15 ms** (measured on 6,342 words) | **Pass** |
| Mutation processing rate | ≤ 1 per 250 ms | Not directly benchmarked in script; toolbar `MutationObserver` only re-attaches host / re-shifts fixed elements when open | **Not measured** |

## 2. Raw Samples

- **Page load without extension (10 loads, ms):** `71.33, 66.10, 62.10, 59.26, 52.94, 49.81, 54.03, 55.03, 48.51, 67.86` → median **57.14 ms**
- **Page load with extension + visible launcher (10 loads, ms):** `120.36, 101.82, 108.84, 99.06, 130.74, 125.73, 97.59, 97.84, 111.36, 120.74` → median **110.10 ms**
- **Toolbar open latency (5 runs, ms):** `207.53, 49.32, 49.93, 50.43, 55.51` → median **50.43 ms**
  - *Observation:* The first open on a 6,342-word page takes ~208 ms because `SharedToolbar.open()` scans the page for `position: fixed` elements to push aside (`shiftFixedElements`) while triggering initial Shadow DOM layout. Warm opens stay around 49–56 ms.
- **Text spacing toggle on 6,342 words (5 toggles, ms):** `60.55, 64.15, 68.14, 87.28, 58.46` → median **64.15 ms**

## 3. Browser Compatibility Matrix

| Browser / Runtime | Tested? | Outcome | Notes |
|---|---|---|---|
| Playwright bundled Chromium `153.0.8010.12` (Linux x64) | Yes (automated E2E + benchmark) | Pass | All E2E journeys and performance checks verified in isolated temporary profiles |
| Chrome Stable desktop (`>= 120`, `minimum_chrome_version: "120"`) | Manual check required on demo laptop | Pending manual smoke test | Load unpacked from `dist/` and verify `Alt+Shift+A` shortcut manually (Playwright cannot trigger browser-level `chrome.commands`) |
| Microsoft Edge desktop (Chromium) | Best-effort, not tested | Not tested | Same MV3 APIs expected to work; no claim made without test evidence |
| Mobile browsers / Firefox / Safari | Out of scope | Unsupported | Brief specifies one Chromium desktop browser |
| Chrome built-in PDF viewer & `chrome://` pages | Verified via unit test (`extension/test/toggle.test.ts`) | Unsupported with clear message | Service worker marks action badge `–` and title `"Reading tools can't run on this page"` |
