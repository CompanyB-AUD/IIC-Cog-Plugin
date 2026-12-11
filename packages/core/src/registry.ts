import {
  API_VERSION,
  type BusEvents,
  type IicModule,
  type LifecyclePhase,
  type ModuleContext,
  type ModuleSettings,
  type StyleToken,
} from './contract';
import { preservePlace } from './position';
import type { DescriptorMap, PrefsStore } from './prefs';
import type { StyleService } from './styles';

const MODULE_ID = /^(a|b|core|stub)\.[a-z0-9-]{1,48}$/;

export type ModuleStatus = 'registered' | 'active' | 'failed' | 'stopped';

export interface RegistryHooks {
  /** Shown in the toolbar; must not reveal stack traces to users. */
  notify(message: string, kind: 'info' | 'warning' | 'error'): void;
  announce(message: string, priority: 'polite' | 'assertive'): void;
}

type Listener = (payload: never) => void;

export const FAILURE_MESSAGE = "This feature couldn't run on this page.";

/**
 * Module registry with lifecycle and failure isolation (#22).
 * Every lifecycle call is wrapped: an error marks only that module as failed,
 * shows a notice and leaves the other modules running (AC-E3.2).
 */
export class ModuleRegistry {
  private modules = new Map<string, IicModule>();
  private status = new Map<string, ModuleStatus>();
  private tokensSet = new Map<string, Set<StyleToken>>();
  private busListeners = new Map<keyof BusEvents, Set<Listener>>();
  /** Set by `view:changed`. Null means the page's own main text. */
  private viewRoot: Element | null = null;
  /** One layout change scrolls at a time, so a second save cannot scroll again. */
  private placeQueue: Promise<void> = Promise.resolve();
  /** Greater than zero while a preserve is already running. A nested call must not wait on that same preserve. */
  private placeDepth = 0;

  constructor(
    private readonly prefs: PrefsStore,
    private readonly styles: StyleService,
    private readonly hooks: RegistryHooks,
    private readonly win: Window = window,
  ) {}

  /** Throws on a contract violation: these are developer errors, not page errors. */
  register(module: IicModule): void {
    if (!MODULE_ID.test(module.id)) throw new Error(`Invalid module id "${module.id}"`);
    if (module.apiVersion !== API_VERSION) throw new Error(`Module ${module.id} needs apiVersion ${API_VERSION}`);
    if (this.modules.has(module.id)) throw new Error(`Module ${module.id} is already registered`);
    const keys = new Set(module.settings.map((s) => s.key));
    for (const c of module.controls) {
      if ('setting' in c && !keys.has(c.setting)) throw new Error(`Control in ${module.id} refers to unknown setting ${c.setting}`);
    }
    this.modules.set(module.id, module);
    this.status.set(module.id, 'registered');
  }

  list(): IicModule[] {
    return [...this.modules.values()];
  }

  statusOf(id: string): ModuleStatus | undefined {
    return this.status.get(id);
  }

  descriptors(): DescriptorMap {
    const out: DescriptorMap = {};
    for (const m of this.modules.values()) out[m.id] = m.settings;
    return out;
  }

  async start(): Promise<void> {
    for (const m of this.modules.values()) {
      const ok = await this.run(m, 'init', () => m.init(this.contextFor(m)));
      if (ok) this.status.set(m.id, 'active');
    }
    this.emit('page:ready', { url: this.win.location.href });
    await this.applyAll();
  }

  async applyAll(): Promise<void> {
    for (const m of this.modules.values()) await this.applyOne(m.id);
  }

  async applyOne(id: string): Promise<void> {
    const m = this.modules.get(id);
    if (!m || this.status.get(id) !== 'active') return;
    const settings = this.prefs.getModule(id);
    await this.run(m, 'apply', () => this.keepPlace(() => m.apply(settings)));
    this.emit('prefs:changed', { moduleId: id, settings });
  }

  async runAction(id: string, actionId: string): Promise<void> {
    const m = this.modules.get(id);
    if (!m?.onAction || this.status.get(id) !== 'active') return;
    await this.run(m, 'action', () => m.onAction?.(actionId));
  }

  /** Calls every module's teardown, then removes anything the core added for them. */
  async stopAll(): Promise<void> {
    for (const m of [...this.modules.values()].reverse()) {
      if (this.status.get(m.id) === 'active' || this.status.get(m.id) === 'failed') {
        await this.run(m, 'teardown', () => m.teardown());
      }
      this.cleanupFor(m);
      this.status.set(m.id, 'stopped');
    }
    this.busListeners.clear();
    this.viewRoot = null;
  }

  private async run(m: IicModule, phase: LifecyclePhase, fn: () => unknown): Promise<boolean> {
    try {
      await fn();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn(`[iic] ${m.id} failed during ${phase}:`, message);
      if (phase !== 'teardown') {
        this.status.set(m.id, 'failed');
        this.cleanupFor(m);
      }
      this.emit('module:error', { moduleId: m.id, phase, message });
      this.hooks.notify(`${m.title}: ${FAILURE_MESSAGE}`, 'error');
      return false;
    }
  }

  private cleanupFor(m: IicModule): void {
    this.styles.removeAllFor(m.id);
    const tokens = this.tokensSet.get(m.id);
    if (tokens) this.styles.clearTokensOwnedBy(m.owner, tokens);
    this.tokensSet.delete(m.id);
  }

  on<E extends keyof BusEvents>(event: E, fn: (payload: BusEvents[E]) => void): () => void {
    const set = this.busListeners.get(event) ?? new Set<Listener>();
    set.add(fn as Listener);
    this.busListeners.set(event, set);
    return () => set.delete(fn as Listener);
  }

  private emit<E extends keyof BusEvents>(event: E, payload: BusEvents[E]): void {
    if (event === 'view:changed') this.viewRoot = (payload as BusEvents['view:changed']).root;
    for (const fn of this.busListeners.get(event) ?? []) {
      try {
        (fn as (p: BusEvents[E]) => void)(payload);
      } catch (err) {
        console.warn('[iic] bus listener failed', err);
      }
    }
  }

  private contextFor(m: IicModule): ModuleContext {
    const doc = this.win.document;
    return {
      prefs: {
        get: (): ModuleSettings => this.prefs.getModule(m.id),
        set: (key, value) => this.prefs.setValue(m.id, key, value),
      },
      bus: {
        on: (event, fn) => this.on(event, fn),
        emit: (event, payload) => this.emit(event, payload),
      },
      style: {
        setToken: (name, value) => {
          if (!this.styles.setToken(m.owner, name, value)) {
            console.warn(`[iic] ${m.id} may not set ${name}; it is owned by another module.`);
            return;
          }
          const set = this.tokensSet.get(m.id) ?? new Set<StyleToken>();
          if (value === null) set.delete(name);
          else set.add(name);
          this.tokensSet.set(m.id, set);
        },
        addRules: (id, css) => this.styles.addRules(m.id, id, css),
        removeRules: (id) => this.styles.removeRules(m.id, id),
      },
      position: { preserve: (change) => this.keepPlace(change) },
      announce: (message, priority = 'polite') => this.hooks.announce(message, priority),
      detect: {
        mainContent: () => this.pageMain(),
        contentRoot: () => this.currentContentRoot(),
        headings: () => [...doc.querySelectorAll<HTMLHeadingElement>('h1, h2, h3, h4, h5, h6')],
        media: () => [...doc.querySelectorAll<HTMLMediaElement>('video, audio')],
        images: () => [...doc.querySelectorAll<HTMLImageElement>('img')],
      },
      notify: (message, kind = 'info') => this.hooks.notify(message, kind),
      log: {
        debug: (...a: unknown[]) => console.debug(`[iic:${m.id}]`, ...a),
        warn: (...a: unknown[]) => console.warn(`[iic:${m.id}]`, ...a),
        error: (...a: unknown[]) => console.error(`[iic:${m.id}]`, ...a),
      },
    };
  }

  private keepPlace<T>(change: () => T | Promise<T>): Promise<T> {
    // apply() is already inside keepPlace. Reading mode calls preserve() from inside apply.
    // Waiting on the same queue there would never finish, and every later change would wait too.
    if (this.placeDepth > 0) return Promise.resolve().then(change);
    const run = this.placeQueue.then(async () => {
      this.placeDepth++;
      try {
        return await preservePlace(this.win, () => this.currentContentRoot(), change);
      } finally {
        this.placeDepth--;
      }
    });
    this.placeQueue = run.then(() => undefined, () => undefined);
    return run;
  }

  private pageMain(): Element | null {
    const doc = this.win.document;
    const isIgnored = (el: Element): boolean =>
      el.closest('#iic-toolbar-host, [data-iic-reading-view]') !== null;

    // `main` (then role=main) wins over `article`, whatever the document order. Many pages have
    // several articles (cards, teasers, one per section), and the first one is often only a small
    // part of the text: progress then reached 100% with half the page left (#44, finding T3).
    for (const selector of ['main', '[role="main"]']) {
      for (const el of doc.querySelectorAll(selector)) {
        if (!isIgnored(el)) return el;
      }
    }
    // No main landmark: of the articles, take the one with the most text.
    let bestArticle: Element | null = null;
    let bestArticleChars = -1;
    for (const el of doc.querySelectorAll('article')) {
      if (isIgnored(el)) continue;
      const chars = (el.textContent ?? '').trim().length;
      if (chars > bestArticleChars) {
        bestArticle = el;
        bestArticleChars = chars;
      }
    }
    if (bestArticle) return bestArticle;

    // Fallback for pages without semantic landmarks: pick the most specific
    // non-chrome container with readable paragraph text.
    const body = doc.body;
    if (!body) return null;
    const CHROME = 'nav, header, footer, aside, script, style, noscript, template, #iic-toolbar-host, [data-iic-reading-view]';
    const readableTextLength = (root: Element): { paragraphs: number; chars: number } => {
      let paragraphs = 0;
      let chars = 0;
      for (const p of root.querySelectorAll('p')) {
        if (p.closest(CHROME)) continue;
        const len = (p.textContent ?? '').trim().length;
        if (len > 0) {
          paragraphs++;
          chars += len;
        }
      }
      return { paragraphs, chars };
    };

    const bodyStats = readableTextLength(body);
    if (bodyStats.paragraphs < 2 && bodyStats.chars < 120) return null;

    let best: Element | null = null;
    let bestChars = 0;
    let bestDepth = -1;
    for (const candidate of body.querySelectorAll('section, div, [role="region"]')) {
      if (candidate.closest(CHROME)) continue;
      const stats = readableTextLength(candidate);
      if (stats.paragraphs < 2 && stats.chars < 120) continue;
      let depth = 0;
      for (let cur = candidate.parentElement; cur; cur = cur.parentElement) depth++;
      // Prefer highest paragraph text coverage; on ties (outer wrapper vs inner content div), prefer deeper.
      if (stats.chars > bestChars || (stats.chars === bestChars && depth > bestDepth)) {
        best = candidate;
        bestChars = stats.chars;
        bestDepth = depth;
      }
    }
    return best ?? body;
  }

  /** The reading view while it is on the page, otherwise the page's own main text. */
  private currentContentRoot(): Element | null {
    if (this.viewRoot?.isConnected) return this.viewRoot;
    this.viewRoot = null;
    return this.pageMain();
  }
}
