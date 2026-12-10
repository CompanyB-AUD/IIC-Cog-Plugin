# Performance and Browser Compatibility Report (#43, AC-E8.5)

- **Date measured:** 2026-12-10 (`2026-12-10T13:33:05Z`, full 10-feature release candidate on `team/core-and-integration` at `0eb8d47`)
- **Environment:** Linux `x64`, Node `v24.15.0`, pnpm `10.28.0`, Playwright Chromium `153.0.8010.12` (isolated temporary profile)
- **Reproduce with:**
  ```sh
  pnpm build
  node scripts/measure-performance.mjs
  ```

## 1. Budget Summary (10-Feature RC Build)

| Metric | Budget (`dev.md` §11 / AC-E8.5) | Measured Result (10 features) | Earlier 7-Feature Baseline (`2bf61e3`) | Status |
|---|---|---|---|---|
| Initial content-script bundle (gzip) | ≤ 150 KB | **55.31 KiB** (57.09 kB decimal; 161.40 KiB raw) | 48.79 KiB | **Pass** |
| On-demand content script (gzip) | ≤ 150 KB | **55.39 KiB** (161.75 KiB raw) | 48.88 KiB | **Pass** |
| Added page load time (median of 10 loads, `http://localhost:4173/`) | ≤ 100 ms | **+110.09 ms** (172.69 ms ON vs 62.60 ms OFF) | +52.96 ms (Pass) | **Borderline miss (+10 ms)** |
| Toolbar open latency (median of 5 opens, `performance.html`, 6,086 words) | ≤ 100 ms | **56.36 ms** *(cold first open: 290.59 ms)* | 50.43 ms | **Pass** *(median)* |
| Setting apply latency on ≥ 5,000 words (median of 5 toggles) | ≤ 200 ms | **95.58 ms** (measured on 6,086 words) | 64.15 ms | **Pass** |
| Mutation processing rate | ≤ 1 per 250 ms | Not directly benchmarked in script; toolbar `MutationObserver` only re-attaches host / re-shifts fixed elements when open | — | **Not measured** |

### Note on the +110.09 ms page-load measurement
With all 10 feature modules registered (`readingMode`, `chunking`, `focusModes`, `textSpacing`, `motion`, `alerts`, `pageCheck`, `progress`, `steps`, `readingRuler`), the measured end-to-end wait from navigation start until the launcher button is visible grew from **+52.96 ms** (7 modules) to **+110.09 ms** (10 modules), 10.09 ms above the proposed 100 ms target. The extra ~57 ms comes from sequentially running `init()` and `apply()` (each wrapped in `preservePlace`) across all 10 modules at `document_idle` even when modules are toggled off by default. Skipping `preservePlace` on initial no-op boot applies (or deferring inactive modules until enabled) is a straightforward post-MVP optimization.

## 2. Raw Samples (10-Feature RC, `0eb8d47`)

- **Page load without extension (10 loads, ms):** `91.05, 67.62, 62.69, 62.51, 54.07, 69.39, 60.89, 55.97, 68.58, 54.91` → median **62.60 ms**
- **Page load with extension + visible launcher (10 loads, ms):** `217.11, 151.05, 163.78, 169.83, 172.24, 175.26, 173.13, 198.49, 154.15, 174.80` → median **172.69 ms**
- **Toolbar open latency (5 runs, ms):** `290.59, 56.36, 58.16, 56.02, 53.52` → median **56.36 ms**
  - *Observation:* The first cold open on a 6,086-word page takes ~291 ms because `SharedToolbar.open()` scans the page for `position: fixed` elements to push aside while triggering initial Shadow DOM layout. Warm opens stay around 53–58 ms.
- **Text spacing toggle on 6,086 words (`demo-site/performance.html`, 5 toggles, ms):** `64.65, 101.64, 96.49, 95.58, 73.34` → median **95.58 ms**

## 3. Browser Compatibility Matrix

| Browser / Runtime | Tested? | Outcome | Notes |
|---|---|---|---|
| Playwright bundled Chromium `153.0.8010.12` (Linux x64) | Yes (automated E2E + CI + benchmark) | Pass | All E2E journeys verified in isolated temporary profiles and GitHub Actions CI |
| Chrome Stable desktop (`>= 120`, `minimum_chrome_version: "120"`) | Manual check required on demo laptop | Pending manual smoke test | Load unpacked from `dist/` and verify `Alt+Shift+A` shortcut manually (Playwright cannot trigger browser-level `chrome.commands`) |
| Microsoft Edge desktop (Chromium) | Best-effort, not tested | Not tested | Same MV3 APIs expected to work; no claim made without test evidence |
| Mobile browsers / Firefox / Safari | Out of scope | Unsupported | Brief specifies one Chromium desktop browser |
| Chrome built-in PDF viewer & `chrome://` pages | Verified via unit test (`extension/test/toggle.test.ts`) | Unsupported with clear message | Service worker marks action badge `–` and title `"Reading tools can't run on this page"` |
