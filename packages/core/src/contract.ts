/**
 * IIC shared module contract, apiVersion 1.
 *
 * STATUS: PROPOSED. Follows the Sprint 1 architecture proposal (section 4) and
 * docs/adr/0001-development-baseline.md. Company A has not agreed it yet (#10).
 * Differences from the proposal are marked "PROPOSED CHANGE" and must be agreed
 * before the contract is frozen.
 */

export const API_VERSION = 1 as const;

export type SettingValue = boolean | number | string;
export type ModuleSettings = Record<string, SettingValue>;

export type ModuleOwner = 'A' | 'B' | 'core';
export type ModuleGroup = 'reading' | 'focus' | 'see' | 'hear' | 'tools';

export type SettingDescriptor =
  | { key: string; type: 'boolean'; default: boolean }
  | { key: string; type: 'number'; default: number; min: number; max: number; step?: number }
  | { key: string; type: 'enum'; default: string; options: { value: string; label: string }[] }
  | { key: string; type: 'string'; default: string; maxLength?: number };

/**
 * Controls are plain data so the toolbar, popup and options page can all render them.
 * PROPOSED CHANGE (ADR 0001, D4): actions carry no function; the core calls
 * `module.onAction(id)` instead. `panel` controls are left out until agreed.
 */
export type ControlDescriptor =
  | { kind: 'toggle'; setting: string; label: string; description?: string }
  // `description` is a short visible hint, also exposed with aria-describedby. Added to
  // slider and action in #44 (optional, so existing modules are unaffected).
  | { kind: 'slider'; setting: string; label: string; unit?: string; description?: string }
  | { kind: 'select'; setting: string; label: string }
  | { kind: 'action'; id: string; label: string; description?: string };

export type StyleToken =
  | '--iic-font-scale'
  | '--iic-font-family'
  | '--iic-line-height'
  | '--iic-letter-spacing'
  | '--iic-word-spacing'
  | '--iic-paragraph-spacing'
  | '--iic-max-line-length'
  | '--iic-fg'
  | '--iic-bg'
  | '--iic-link'
  | '--iic-contrast-mode'
  | '--iic-focus-ring'
  | '--iic-motion';

/**
 * PROPOSED CHANGE (#30/#31): chunk and progress payloads for the shared toolbar.
 * `ChunkProgress` has the same shape as #30's `ChunkPosition`; these payloads stay
 * inside the content script and are never forwarded to the service worker.
 */
export interface ChunkProgress {
  index: number;
  total: number;
  label: string;
  hasPrevious: boolean;
  hasNext: boolean;
  wordsBefore: number;
  wordsThrough: number;
  totalWords: number;
}

export interface ProgressSnapshot {
  percent: number;
  wordsRemaining: number;
  totalWords: number;
  minutesLeft: number;
  wpm: number;
  timeText: string;
  sectionText: string | null;
  chunkActive: boolean;
  hasPrevious: boolean;
  hasNext: boolean;
}

export interface BusEvents {
  'prefs:changed': { moduleId: string; settings: ModuleSettings };
  'page:ready': { url: string };
  'module:error': { moduleId: string; phase: LifecyclePhase; message: string };
  /**
   * A module replaced the readable text, or put the original page back.
   * `root` is the new text element, already on the page. `null` means use the page's own text.
   */
  'view:changed': { root: Element | null };
  'chunk:changed': ChunkProgress | null;
  'progress:changed': ProgressSnapshot | null;
}

export type LifecyclePhase = 'init' | 'apply' | 'teardown' | 'action';

export interface ModuleContext {
  prefs: {
    get(): ModuleSettings;
    /** Writes one of this module's own keys. Rejects unknown keys and invalid values. */
    set(key: string, value: SettingValue): Promise<void>;
  };
  bus: {
    on<E extends keyof BusEvents>(event: E, fn: (payload: BusEvents[E]) => void): () => void;
    emit<E extends keyof BusEvents>(event: E, payload: BusEvents[E]): void;
  };
  /** Page styling goes through the core; modules never inject <style> directly. */
  style: {
    /** Only the token's owner may set it (ADR 0001, D6). `null` removes it. */
    setToken(name: StyleToken, value: string | null): void;
    /** Rules are wrapped in `@layer iic` and removed automatically on teardown. */
    addRules(id: string, css: string): void;
    /** PROPOSED CHANGE: lets a module switch a rule set off without a full teardown. */
    removeRules(id: string): void;
  };
  /**
   * Keeps the reader's place across layout changes (FR12, #19).
   * Number paragraphs with `blocksIn` from `@iic/core`, called on the original reading
   * (`mainContent()`), not on the whole document. A course menu outside that reading is not counted.
   * Stamp `data-iic-anchor` with that number on a reading copy only. Never stamp the live page.
   */
  position: { preserve<T>(change: () => T | Promise<T>): Promise<T> };
  announce(message: string, priority?: 'polite' | 'assertive'): void;
  detect: {
    /** The page's own main text, ignoring a reading view a module may have opened. */
    mainContent(): Element | null;
    /** The text features should change. A reading view replaces this until it closes. */
    contentRoot(): Element | null;
    headings(): HTMLHeadingElement[];
    media(): HTMLMediaElement[];
    images(): HTMLImageElement[];
  };
  notify(message: string, kind?: 'info' | 'warning' | 'error'): void;
  log: Pick<Console, 'debug' | 'warn' | 'error'>;
}

export interface IicModule {
  /** Stable namespaced id such as "a.tts" or "b.reading-mode". */
  id: string;
  owner: ModuleOwner;
  apiVersion: typeof API_VERSION;
  /** Says what the feature does, never who it is for. */
  title: string;
  group: ModuleGroup;
  settings: SettingDescriptor[];
  controls: ControlDescriptor[];
  init(ctx: ModuleContext): void | Promise<void>;
  /** Must be idempotent: the same settings applied twice leave the page unchanged. */
  apply(settings: ModuleSettings): void | Promise<void>;
  /** Undo every change this module made to the page. */
  teardown(): void | Promise<void>;
  onAction?(id: string): void | Promise<void>;
}

export function defineModule<M extends IicModule>(module: M): M {
  return module;
}
