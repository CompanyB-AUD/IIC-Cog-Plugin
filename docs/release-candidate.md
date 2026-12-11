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
zip -r iic-reading-tools-<version>.zip dist/
```

Attach the zip to a GitHub pre-release tagged `v<version>` and keep a copy on each demo laptop as an offline fallback. Unzipping gives a `dist/` folder: choose that folder in **Load unpacked**.

## 3. Live demo

The timed, persona-led script, pre-flight checklist and fallbacks are in [demo-run-sheet.md](demo-run-sheet.md). Keep one demo flow there, not two.

## 4. Honest Delivery Status (for slides & Q&A)

| Status | Items |
|---|---|
| **Implemented & verified** | MV3 shell (`#13`), shared toolbar (`#14`), on-demand activation + per-site teardown (`#15`), left/right docking (`#16`), versioned prefs (`#17`), reset (`#18`), reading position (`#19`), registry & failure isolation (`#22`), complete demo site (`#23`), CI (`#40`), privacy audit (`#42`), performance benchmarks (`#43`), docs (`#45`), and **10 features**: Reading mode (`#25`), Stop motion (`#26`), Focus/Spotlight (`#27`), Text spacing (`#28`), Reading ruler (`#29`), Chunking (`#30`), Reading progress (`#31`), Instructions as steps (`#32`), Visual alerts (`#37`), Page barrier check (`#38`). |
| **Integrated in Company A's copy** | `#24`: Company A's six visual modules run in one toolbar with ours on their [`integration/classroom-access`](https://github.com/Patience3/IIC-Visual-Plugin/tree/integration/classroom-access) branch ([`546f7a5`](https://github.com/Patience3/IIC-Visual-Plugin/commit/546f7a5)), based on our 10 Dec `main`. Not merged into this repository or its releases. `#10`: ADR 0001 implemented by both companies but still Proposed (no recorded sign-off). |
| **Not implemented / out of scope** | `#20` Function presets (design spec only), `#35`/`#36` Captions/transcripts & `#33` Opt-in AI (Should scope not shipped), `#21` Export/import (Could — dropped). |
