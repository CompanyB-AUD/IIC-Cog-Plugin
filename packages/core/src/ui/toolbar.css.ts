/**
 * Styles for the shared IIC toolbar (#14), scoped to its Shadow DOM root.
 * Uses CSS custom properties for theming and respects prefers-reduced-motion.
 */
export const TOOLBAR_CSS = `
:host {
  all: initial;
}

.iic-root {
  --iic-ui-fg: #1b1c1b;
  --iic-ui-muted: #4a4d4a;
  --iic-ui-bg: #ffffff;
  --iic-ui-surface: #f4f5f4;
  --iic-ui-line: #8a8d8a;
  --iic-ui-border-subtle: #d3d6d3;
  --iic-ui-accent: #0b5d3b;
  --iic-ui-accent-fg: #ffffff;
  --iic-ui-danger: #a4161a;
  --iic-ui-warning: #b45309;
  --iic-ui-focus: #1a56db;
  font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  color: var(--iic-ui-fg);
}

.iic-root *,
.iic-root *::before,
.iic-root *::after {
  box-sizing: border-box;
}

.iic-launcher {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 2147483647;
  width: 48px;
  height: 48px;
  min-width: 48px;
  min-height: 48px;
  padding: 0;
  border-radius: 50%;
  border: 2px solid var(--iic-ui-accent);
  background: var(--iic-ui-accent);
  color: var(--iic-ui-accent-fg);
  font: 700 16px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.22);
  cursor: pointer;
}

.iic-launcher[hidden] {
  display: none;
}

/* A ring that shows on any page colour: white gap, then a thick focus-blue outline. */
.iic-root .iic-launcher:focus-visible {
  outline: 4px solid var(--iic-ui-focus);
  outline-offset: 3px;
  box-shadow: 0 0 0 3px #ffffff, 0 4px 14px rgba(0, 0, 0, 0.22);
}

.iic-launcher[data-dock="left"] {
  left: 16px;
  right: auto;
}

.iic-panel {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  z-index: 2147483647;
  width: 360px;
  max-width: 100vw;
  background: var(--iic-ui-bg);
  color: var(--iic-ui-fg);
  border-left: 1px solid var(--iic-ui-line);
  box-shadow: -4px 0 24px rgba(0, 0, 0, 0.14);
  display: flex;
  flex-direction: column;
}

.iic-panel[data-dock="left"] {
  left: 0;
  right: auto;
  border-left: 0;
  border-right: 1px solid var(--iic-ui-line);
  box-shadow: 4px 0 24px rgba(0, 0, 0, 0.14);
}

@media (max-width: 639px) {
  .iic-panel,
  .iic-panel[data-dock="left"] {
    width: 100vw;
    border-left: 0;
    border-right: 0;
  }
}

.iic-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--iic-ui-border-subtle);
  flex-shrink: 0;
}

.iic-header h2 {
  font-size: 20px;
  line-height: 1.25;
  margin: 0;
}

.iic-quick-section {
  padding: 10px 12px;
  margin-bottom: 12px;
  border: 2px solid var(--iic-ui-accent);
  border-radius: 8px;
}

.iic-section-hint {
  margin: 2px 0 8px;
  font-size: 13px;
  color: var(--iic-ui-muted);
}

.iic-progress-strip {
  padding: 12px 16px;
  border-bottom: 2px solid var(--iic-ui-accent);
  background: #e7f3ec;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.iic-progress-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 16px;
  font-weight: 700;
  color: var(--iic-ui-accent);
}

/* A thick, high-contrast bar: the track is outlined so the empty part is visible too. */
.iic-progress-bar {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  height: 14px;
  border: 1px solid var(--iic-ui-accent);
  border-radius: 7px;
  background: #ffffff;
  overflow: hidden;
}
.iic-progress-bar::-webkit-progress-bar {
  background: #ffffff;
  border-radius: 7px;
}
.iic-progress-bar::-webkit-progress-value {
  background: var(--iic-ui-accent);
  border-radius: 7px;
}
.iic-progress-bar::-moz-progress-bar {
  background: var(--iic-ui-accent);
}

/* While the toolbar is closed: a bar across the top of the page, with the time left. */
.iic-page-progress {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 6px;
  background: rgba(11, 93, 59, 0.15);
  z-index: 2147483646;
  pointer-events: none;
}
.iic-page-progress-fill {
  height: 100%;
  background: var(--iic-ui-accent);
}
.iic-page-progress-label {
  position: absolute;
  top: 8px;
  right: 12px;
  padding: 2px 10px;
  border-radius: 999px;
  background: var(--iic-ui-accent);
  color: var(--iic-ui-accent-fg);
  font-size: 13px;
  font-weight: 700;
  white-space: nowrap;
}
.iic-page-progress[data-dock="left"] .iic-page-progress-label {
  right: auto;
  left: 12px;
}

.iic-progress-nav {
  display: flex;
  gap: 8px;
}

.iic-progress-nav button {
  flex: 1;
}

.iic-body {
  flex: 1;
  overflow-y: auto;
  padding: 12px 16px 16px;
}

.iic-section-title {
  font-size: 13px;
  font-weight: 700;
  margin: 14px 0 8px;
  color: var(--iic-ui-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.iic-section-title:first-child {
  margin-top: 0;
}

.iic-notices {
  list-style: none;
  margin: 0;
  padding: 10px 16px;
  max-height: 40vh;
  overflow-y: auto;
  border-bottom: 1px solid var(--iic-ui-border-subtle);
  flex-shrink: 0;
}

.iic-notice {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  border-left: 4px solid var(--iic-ui-line);
  background: var(--iic-ui-surface);
  padding: 8px 10px;
  margin-bottom: 8px;
  border-radius: 4px;
  font-size: 14px;
}

.iic-error {
  border-left-color: var(--iic-ui-danger);
}

.iic-warning {
  border-left-color: var(--iic-ui-warning);
}

.iic-root button,
.iic-root select {
  min-height: 44px;
  min-width: 44px;
  padding: 6px 14px;
  border-radius: 8px;
  font: 600 15px/1.25 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  border: 2px solid var(--iic-ui-line);
  background: var(--iic-ui-bg);
  color: var(--iic-ui-fg);
  cursor: pointer;
}

.iic-close {
  padding: 6px 12px;
  font-size: 18px;
  line-height: 1;
}

.iic-disclosure-btn {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  text-align: left;
  margin-top: 12px;
  background: var(--iic-ui-surface);
}

.iic-group-details {
  margin-top: 10px;
  border: 1px solid var(--iic-ui-border-subtle);
  border-radius: 8px;
  padding: 0 10px;
}

.iic-group-summary {
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 700;
  font-size: 15px;
  cursor: pointer;
  list-style: none;
}

.iic-group-summary::-webkit-details-marker {
  display: none;
}

.iic-group-details[open] .iic-group-summary {
  border-bottom: 1px solid var(--iic-ui-border-subtle);
  margin-bottom: 8px;
}

.iic-module {
  border: 1px solid var(--iic-ui-border-subtle);
  border-radius: 8px;
  margin: 0 0 10px;
  padding: 8px 12px 12px;
}

.iic-module legend {
  font-weight: 600;
  padding: 0 4px;
}

.iic-control {
  margin: 10px 0;
}

.iic-control label {
  display: block;
  font-weight: 600;
  margin-bottom: 4px;
}

.iic-hint {
  margin: 4px 0 0;
  font-size: 14px;
  color: var(--iic-ui-muted);
}

.iic-toggle {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  text-align: left;
}

.iic-toggle[aria-pressed="true"] {
  background: var(--iic-ui-accent);
  border-color: var(--iic-ui-accent);
  color: var(--iic-ui-accent-fg);
}

.iic-state {
  font-weight: 400;
  flex-shrink: 0;
}

.iic-slider {
  display: flex;
  align-items: center;
  gap: 12px;
}

.iic-slider input[type="range"] {
  flex: 1;
  min-height: 44px;
  accent-color: var(--iic-ui-accent);
}

.iic-slider output {
  min-width: 3.5em;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.iic-select {
  width: 100%;
}

.iic-secondary {
  margin-top: 4px;
}

.iic-danger {
  background: var(--iic-ui-danger);
  border-color: var(--iic-ui-danger);
  color: #ffffff;
}

.iic-footer {
  flex-shrink: 0;
  border-top: 1px solid var(--iic-ui-border-subtle);
  padding: 12px 16px;
  background: var(--iic-ui-bg);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.iic-dock-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.iic-dock-label {
  font-size: 14px;
  font-weight: 600;
}

.iic-dock-group {
  display: flex;
  gap: 6px;
}

.iic-dock-btn[aria-pressed="true"] {
  background: var(--iic-ui-accent);
  border-color: var(--iic-ui-accent);
  color: var(--iic-ui-accent-fg);
}

.iic-footer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.iic-reset-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 8px;
}

.iic-footer p {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
}

.iic-root :focus-visible {
  outline: 3px solid var(--iic-ui-focus);
  outline-offset: 2px;
}

.iic-sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

@media (prefers-reduced-motion: no-preference) {
  .iic-root button {
    transition: background-color 0.12s, border-color 0.12s;
  }
}
`;

