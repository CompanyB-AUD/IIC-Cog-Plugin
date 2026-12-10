# Release Candidate & Final Presentation Guide (#46)

## 1. Architecture at a glance (Core Lead brief)

The extension follows a strict four-layer separation so Company A and Company B features can evolve independently inside one browser plugin:

```text
Chrome Icon / Alt+Shift+A
        │
        ▼
extension/src/background.ts (MV3 Service Worker)
  └─ activeTab + scripting: toggles or injects content-on-demand.js
        │
        ▼
extension/src/content.ts (Content-Script Wiring)
  ├─ PrefsStore (packages/core/src/prefs.ts) ──► chrome.storage.local ("iic.prefs")
  ├─ StyleService (packages/core/src/styles.ts) ──► @layer iic + Company A/B token ownership
  ├─ ModuleRegistry (packages/core/src/registry.ts)
  │    ├─ Lifecycle: init(ctx) → apply(settings) → teardown()
  │    ├─ Failure isolation: one throwing module shows a notice; others keep running
  │    ├─ Position preservation: preservePlace() keeps the current paragraph in view
  │    └─ Typed Event Bus: prefs:changed, page:ready, view:changed, module:error
  └─ SharedToolbar (packages/core/src/ui/toolbar.tsx)
       └─ Shadow DOM (#iic-toolbar-host), renders controls purely from module descriptors
        │
        ▼
modules/b-cognitive/ (10 independent feature modules, registered in extension/src/modules.ts)
```

## 2. Packaging the Release Candidate

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
pnpm test:e2e
zip -r iic-reading-tools-rc.zip dist/
```

Keep `iic-reading-tools-rc.zip` on the demo laptop as an offline fallback.

## 3. Rehearsed 6-minute live demo flow

Start `pnpm demo` (`http://localhost:4173/`) and load `dist/` unpacked in Chrome:

1. **Course Home (`/course.html`) & Week 3 Reading (`/`):** Show the launcher appearing on load, open the toolbar with `Alt+Shift+A`, dock it **Left/Right**, and show push-aside layout + keyboard navigation.
2. **Typography, Reading Ruler & Position Preservation (`/`):** Scroll to Paragraph 12, enable **Text spacing** (adjust with arrow keys) and **Reading ruler** (move with arrow keys) — show Paragraph 12 staying put. Reload to prove persistence (`chrome.storage.local`).
3. **Reading Mode, Sections & Progress (`/` or `/long-reading.html`):** Toggle **Reading mode** (clean sanitized single-column view keeping position), **Split into sections**, and **Reading progress** (progress bar + adjustable time estimate).
4. **Instructions as Steps (`/instructions.html`) & Stop Motion (`/motion.html`):** Turn on **Instructions as steps** across all 3 instruction samples, then switch to `/motion.html` and toggle **Stop motion**.
5. **Visual Sound Alerts (`/alerts.html`) & Lecturer Barrier Check (`/week-5.html`):** Trigger an audio alert and run **Check this page** to show the 5 planted barriers reported honestly with WCAG guidance.
6. **Quiz Integrity (`/quiz.html`) & Clean Teardown (`/`):** Show quiz inputs stay untouched, then click **Reset all settings** (in-toolbar confirmation) and **Turn off on this site** to prove zero leftover styles or DOM nodes.
7. **On-Demand Activation:** Open any normal web page and click the Chrome extension icon to show `activeTab` injection without `<all_urls>`.

## 4. Honest Delivery Status (for slides & Q&A)

| Status | Items |
|---|---|
| **Implemented & verified** | MV3 shell (`#13`), shared toolbar (`#14`), on-demand activation + per-site teardown (`#15`), left/right docking (`#16`), versioned prefs (`#17`), reset (`#18`), reading position (`#19`), registry & failure isolation (`#22`), complete demo site (`#23`), CI (`#40`), privacy audit (`#42`), performance benchmarks (`#43`), docs (`#45`), and **10 features**: Reading mode (`#25`), Stop motion (`#26`), Focus/Spotlight (`#27`), Text spacing (`#28`), Reading ruler (`#29`), Chunking (`#30`), Reading progress (`#31`), Instructions as steps (`#32`), Visual alerts (`#37`), Page barrier check (`#38`). |
| **Blocked / deferred on Company A** | `#10` (ADR 0001 still Proposed — no joint sign-off meeting recorded), `#24` (no Company A visual module delivered; contract & token ownership verified with stubs). |
| **Not implemented / out of scope** | `#20` Function presets (design spec only), `#35`/`#36` Captions/transcripts & `#33` Opt-in AI (Should scope not shipped), `#21` Export/import (Could — dropped). |
