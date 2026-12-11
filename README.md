# IIC-Cog-Plugin

Company B's cognitive-first accessibility module and shared extension core for Ashesi University's **Intelligent and Inclusive Classroom (IIC)** Chromium browser plugin.

## Quick start (install and run)

Requires **Node.js 24** (`.nvmrc`) and **pnpm 10.28.0** (`packageManager` in `package.json`).

```sh
pnpm install --frozen-lockfile
pnpm build          # builds production Manifest V3 extension into dist/
pnpm demo           # serves the local demo LMS at http://localhost:4173/
```

Load the extension in Chrome (version 120+):
1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select this repository's `dist/` directory.
3. Open `http://localhost:4173/` (or click the extension icon / press `Alt+Shift+A` on any normal web page).

## Verification commands

| Command | Purpose |
|---|---|
| `pnpm typecheck` | Strict TypeScript check across `@iic/core`, `@iic/b-cognitive`, and `@iic/extension` |
| `pnpm test` | Vitest unit and component tests |
| `pnpm build` | Production MV3 extension build (`dist/`) |
| `pnpm test:e2e` | Builds `dist/` and runs Playwright installed-extension tests in Chromium |

## How the pieces fit together

- **`packages/core` (`@iic/core`)** — The shared foundation: versioned module contract (`apiVersion: 1`), `ModuleRegistry` (lifecycle + failure isolation), `PrefsStore` (`chrome.storage.local` under `iic.prefs`), `StyleService` (company token ownership + `@layer iic`), `preservePlace` (reading position preservation), and `SharedToolbar` (Shadow DOM UI).
- **`modules/b-cognitive` (`@iic/b-cognitive`)** — Ten independent cognitive and light-hearing feature modules registered through the contract:
  - Reading Mode (`b.reading-mode`) — Readability extraction on a clone + DOMPurify sanitization
  - Content Chunking / Sections (`b.chunking`)
  - Hide Distractions & Focus Spotlight (`b.focus-modes`)
  - Text Spacing, Line Width & Readable Font (`b.text-spacing`)
  - Stop Motion (`b.stop-motion`)
  - Visual Sound Alerts & Missing-Caption Badges (`b.alerts`)
  - Local Page Barrier Check for Lecturers (`b.page-check`)
  - Reading Progress & Adjustable Time Estimates (`b.progress`)
  - Instructions as Step Checklists (`b.steps`)
  - Keyboard-Operable Reading Ruler (`b.reading-ruler`)
- **`extension` (`@iic/extension`)** — MV3 manifest, background service worker (handles toolbar icon + `Alt+Shift+A` on-demand injection via `activeTab` + `scripting`), and content-script wiring (`extension/src/content.ts`, `extension/src/modules.ts`).
- **`demo-site` (`@iic/demo-site`)** — Synthetic LMS course fixtures served locally at `http://localhost:4173/`.

## Documentation

- [User & installation guide](docs/user-guide.md)
- [Release candidate & demo checklist](docs/release-candidate.md)
- [Demo run-sheet for the final presentation](docs/demo-run-sheet.md)
- [Developer guide](dev.md) and [Coding-agent instructions](AGENTS.md)
- [Module authoring guide](modules/README.md)
- [ADR 0001: Shared architecture baseline](docs/adr/0001-development-baseline.md)
- [Team ownership and task allocation](docs/team-ownership.md) and [Development plan](docs/development-plan.md)

**Submission package (brief §6)**

| Deliverable | Where |
|---|---|
| 1. Project proposal | [Sprint 1 overview](docs/sprint-1/README.md), [stakeholders and barriers](docs/sprint-1/01-stakeholders-and-barriers.md) |
| 2. Requirements specification | Functional and non-functional requirements are defined in the assignment brief (§4); [personas](docs/sprint-1/02-personas.md), [MVP scope, epics and acceptance criteria](docs/sprint-1/03-mvp-scope-and-epics.md), [requirements coverage](docs/testing/evaluation-report.md#7-requirements-coverage-brief-42) |
| 3. UX design package | [Mockups and interaction flows](docs/design/mockups.md), [toolbar wireframe](docs/design/toolbar-wireframe.html), [presets](docs/design/presets.md), [reading ruler](docs/design/reading-ruler.md) |
| 4. Architecture package | [Architecture and APIs](docs/sprint-1/04-architecture-and-apis.md), [ADR 0001](docs/adr/0001-development-baseline.md), [release diagram](docs/release-candidate.md), [intelligent computing rationale](docs/design/intelligent-computing.md) |
| 5. Working plugin | [Releases](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/releases); combined Company A + B build on Company A's [`integration/classroom-access`](https://github.com/Patience3/IIC-Visual-Plugin/tree/integration/classroom-access) branch |
| 6. Git repository | This repository: source, commit history, [issues](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/issues), [releases](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/releases) and the [project board](https://github.com/orgs/CompanyB-AUD/projects/1) |
| 7. Testing and evaluation | [Evaluation report](docs/testing/evaluation-report.md) and [testing/](docs/testing/) |
| 8. Scrum evidence | Sprint issues [#48](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/issues/48)–[#52](https://github.com/CompanyB-AUD/IIC-Cog-Plugin/issues/52), the [project board](https://github.com/orgs/CompanyB-AUD/projects/1) and the [evidence template](docs/templates/sprint-evidence.md) |
| 9. User and technical docs | [User guide](docs/user-guide.md), [developer guide](dev.md), [module authoring](modules/README.md) |
| 10. Final presentation | [Demo run-sheet](docs/demo-run-sheet.md) and [release & presentation guide](docs/release-candidate.md) |
| Ethics | [Ethical, legal and social responsibility](docs/ethics-and-legal.md) |

## Known limitations & current integration status

- **Company A integration (`#10`, `#24`):** Company A cloned this repository and integrated their visual module (`modules/a-visual`: text size, contrast, focus outline, image descriptions, text lens and read aloud) on the [`integration/classroom-access`](https://github.com/Patience3/IIC-Visual-Plugin/tree/integration/classroom-access) branch of [their repository](https://github.com/Patience3/IIC-Visual-Plugin) (commit [`546f7a5`](https://github.com/Patience3/IIC-Visual-Plugin/commit/546f7a5), 11 Dec 2026). It uses our shared toolbar, preference store and module contract, with the same permissions. Two limits: that combined build is based on our `main` of 10 Dec (`626b208`), so it does not include the rc3 fixes; and it has not been merged back here, so the releases in this repository contain Company B's modules only. ADR 0001 has no recorded joint sign-off, so it stays **Proposed**; Company A's integration note says the same.
- **Unimplemented / deferred scope:** Function presets (`#20`) have a design spec only, in both builds (`docs/design/presets.md`); styled captions/transcripts (`#35`/`#36`) and optional AI simplification (`#33`) are Should work not shipped; preference export/import (`#21`, Could) is dropped.
- **Browser & page limits:** Targets desktop Chromium (Chrome 120+). Does not run on `chrome://` pages, the Chrome Web Store, or Chrome's built-in PDF viewer (shows a clear unavailable message on the action icon). Cross-origin iframes (e.g. embedded YouTube players) are not accessible under least-privilege permissions.

## Team branches

| Team branch | Team README | Role and tasks |
|---|---|---|
| `team/core-and-integration` | [Core](teams/core-and-integration/README.md) | [core-and-integration.md](core-and-integration.md) |
| `team/ui-ux` | [UI/UX](teams/ui-ux/README.md) | [ui-ux.md](ui-ux.md) |
| `team/feature-implementation` | [Features](teams/feature-implementation/README.md) | [feature-implementation.md](feature-implementation.md) |
