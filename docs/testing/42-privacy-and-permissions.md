# Privacy, Permissions and Security Review (#42, AC-E8.4)

- **Date reviewed:** 2026-12-10
- **Scope:** `extension/manifest.config.ts`, built `dist/manifest.json`, `extension/src/`, `packages/core/src/`, `modules/b-cognitive/src/`

## 1. Permissions Audit (AC-E8.4)

Declared in `extension/manifest.config.ts`:

| Permission / Entry | Justification | Risk Assessment |
|---|---|---|
| `storage` | Stores one versioned `iic.prefs` document locally in `chrome.storage.local` | Low — strictly local, no sync/cloud account |
| `activeTab` | Grants temporary access to the active tab only when the user clicks the toolbar icon or presses `Alt+Shift+A` (#15) | Least-privilege alternative to `<all_urls>` |
| `scripting` | Allows the service worker to inject `content-on-demand.js` into the user-activated tab | Scoped to `activeTab` gesture only |
| `content_scripts` matches | Restricted to `http://localhost:4173/*` and `http://127.0.0.1:4173/*` (demo site only) | No broad host permissions |
| `<all_urls>`, `tabs`, `tabCapture`, microphone | **Not requested** | Meets least-privilege requirement |

### Finding: CRXJS `web_accessible_resources` on `http://*/*` and `https://*/*`

Inspecting the built `dist/manifest.json` reveals a build-tool-generated entry:

```json
{
  "matches": ["http://*/*", "https://*/*"],
  "resources": ["src/content-on-demand.js"],
  "use_dynamic_url": false
}
```

- **Cause:** `@crxjs/vite-plugin` emits this entry automatically when a script is imported via `?script&iife` in `extension/src/background.ts`.
- **Impact:** Although `content-on-demand.js` is injected via `chrome.scripting.executeScript` and does not need to be fetched by web pages, exposing it with `use_dynamic_url: false` lets any `http`/`https` site probe `chrome-extension://<id>/src/content-on-demand.js` to detect whether the extension is installed (extension fingerprinting). It does **not** grant the extension extra access to sites or expose user preferences.
- **Mitigation / Follow-up:** Either strip that `web_accessible_resources` entry in a post-build Vite hook (since `chrome.scripting.executeScript` does not require `web_accessible_resources`) or set `use_dynamic_url: true` once verified against Chrome MV3. Tracked openly as a known privacy polish item before Chrome Web Store publication.

## 2. Data Storage & Minimization Audit (AC-E2.5)

- **Storage area:** `chrome.storage.local` only, single key `iic.prefs`.
- **Stored keys:** `schemaVersion`, `revision`, `writer` (random per-tab UUID, not a user identifier), `enabledGlobally`, `disabledSites`, `activePreset`, and `modules`.
- **No personal data collected:** No name, email, diagnosis, disability label, browsing history, page titles, URLs, or telemetry/analytics.
- **Explicit hostname disclosure:** When a user turns the extension off on a site (`disabledSites`), only the normalized hostname (e.g. `localhost`, validated against `/^[a-z0-9.-]{1,253}$/`) is stored locally so the extension stays off on reload. No full URLs or paths are stored, and `Reset all settings` clears `disabledSites`.

## 3. Code Execution, Messaging & Content Integrity

- **Zero external network calls / AI off:** All Must features run 100% locally and offline. No API keys exist in source or `VITE_*` variables. No remote scripts or `eval()` are used.
- **Message validation:** `extension/src/content.ts` checks `sender.id === chrome.runtime.id` and validates message shape via `isExtensionMessage()` before toggling the toolbar.
- **HTML sanitization:** Reading mode extracts from a cloned document (`@mozilla/readability`) and sanitizes extracted HTML with `DOMPurify` (explicit allowlist in `modules/b-cognitive/src/reading-mode/sanitize.ts`) before rendering.
- **Style isolation:** All CSS rules pass through `StyleService` (`@layer iic`, validated rule IDs) and toolbar UI renders inside a Shadow DOM host (`#iic-toolbar-host`).

## 4. Service & Restricted-Page Failure Handling

- **Module failure isolation (AC-E3.2):** `ModuleRegistry` wraps `init`, `apply`, `onAction`, and `teardown` in `try/catch`. A failing module is marked `failed`, its styles/tokens are cleaned up, a plain-language notice (`"This feature couldn't run on this page."`) is shown with no stack trace, and all other modules keep running.
- **Restricted pages (`chrome://`, Chrome Web Store, PDF viewer):** `toggleInTab` catches injection failure, sets badge `–`, and updates action tooltip to `"Reading tools can't run on this page"`.
- **Service worker suspension:** `extension/src/background.ts` holds no durable global state; all preferences live in `chrome.storage.local`.
