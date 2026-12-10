# Feature modules: working against the shared Core

Company A has not yet formally accepted ADR 0001 (#10), so the contract remains marked **Proposed**. The shared Core services and UI/UX's real `SharedToolbar` (`packages/core/src/ui/toolbar.tsx`) are implemented and wired into `extension/src/content.ts`.

Ten Company B modules are currently registered in `extension/src/modules.ts`:
`readingMode`, `chunking`, `focusModes`, `textSpacing`, `motion`, `alerts`, `pageCheck`, `progress`, `steps`, and `readingRuler`.

## What modules use from `@iic/core`

Each feature exports one `IicModule` object (`apiVersion: 1`) with `init(ctx)`, `apply(settings)`, `teardown()`, and optional `onAction(id)`. The shared toolbar renders all controls from declared `settings` and `controls` descriptors — feature modules never build a second toolbar or write directly to `chrome.storage`.

- **Content targeting:** Use `ctx.detect.contentRoot()` for the text to adapt (switches automatically to the reading view when Reading Mode is open). Use `ctx.detect.mainContent()` for the original page's main text.
- **Reading view events:** Emit `ctx.bus.emit('view:changed', { root: view })` after inserting a reading view, and `ctx.bus.emit('view:changed', { root: null })` when removing it.
- **Reading position:** `ModuleRegistry.applyOne()` wraps `apply()` in `preservePlace`. Use `blocksIn(mainContent)` from `@iic/core` and stamp `data-iic-anchor` on a reading copy only (never on the live page).
- **Scoped styling:** Change page styles only through `ctx.style.setToken()`, `ctx.style.addRules()`, and `ctx.style.removeRules()`. Rules are wrapped in `@layer iic` and removed automatically on teardown or module failure.

Company B owned tokens:
```txt
--iic-font-family
--iic-line-height
--iic-letter-spacing
--iic-word-spacing
--iic-paragraph-spacing
--iic-max-line-length
--iic-motion
```

Company A owned tokens (readable, not writable by owner `'B'`):
```txt
--iic-font-scale
--iic-fg
--iic-bg
--iic-link
--iic-contrast-mode
```

## Connecting a new module

1. Export the module from `modules/b-cognitive/src/index.ts` (or a new workspace package depending on `@iic/core: "workspace:*"`).
2. Import and add it to `MODULES` in `extension/src/modules.ts`.
3. Add unit tests (including `teardown()` and idempotent `apply()` checks) under `modules/b-cognitive/test/`.
4. Run `pnpm typecheck`, `pnpm test`, `pnpm build`, and `pnpm test:e2e`.

## Known core limits

- `preservePlace` scrolls the window (`window.scrollBy`). Content inside an inner scrollable container is not anchored yet.
- Modules must not import from another feature module's private files; share state only through `ctx.bus` and `packages/core/src/contract.ts`.
