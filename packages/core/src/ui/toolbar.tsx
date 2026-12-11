/**
 * Shared IIC toolbar and keyboard launcher (#14).
 * Follows the #12 wireframes and keyboard flows:
 * - Non-modal right-docked panel in Shadow DOM that pushes page content aside (>= 640px).
 * - Renders controls purely from module ControlDescriptors grouped by purpose.
 * - Focus moves to Close on open, returns to prior focus (or launcher) on close.
 * - Escape closes only when focus is inside the panel (or backs out of reset confirmation).
 */
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type {
  ControlDescriptor,
  IicModule,
  ModuleGroup,
  ModuleSettings,
  ProgressSnapshot,
  SettingDescriptor,
  SettingValue,
} from '../contract';
import type { ToolbarDock } from '../prefs';
import { TOOLBAR_CSS } from './toolbar.css';

export interface ToolbarActions {
  setValue(moduleId: string, key: string, value: SettingValue): Promise<void>;
  resetModule(moduleId: string): Promise<void>;
  resetAll(): Promise<void>;
  runAction?(moduleId: string, actionId: string): Promise<void>;
  disableSite?(): Promise<void>;
  setDock?(dock: ToolbarDock): Promise<void>;
}

export interface Notice {
  id: number;
  message: string;
  kind: 'info' | 'warning' | 'error';
}

interface ViewState {
  open: boolean;
  dock: ToolbarDock;
  modules: IicModule[];
  settings: Record<string, ModuleSettings>;
  notices: Notice[];
  liveMessage: string;
  /** Null until the progress module publishes; the strip is hidden while null. */
  progress: ProgressSnapshot | null;
}

const GROUP_LABELS: Record<ModuleGroup, string> = {
  reading: 'Reading',
  focus: 'Focus',
  see: 'See',
  hear: 'Hear',
  tools: 'Tools',
};

const GROUP_ORDER: ModuleGroup[] = ['reading', 'focus', 'see', 'hear', 'tools'];

/**
 * High-value Must toggles surfaced in the first view (#12 section 3).
 * Modules not matching these sit inside "More settings" grouped by purpose.
 */
const QUICK_SWITCH_MODULES = new Set([
  'b.reading-mode',
  'b.stop-motion',
  'b.reading-ruler',
]);

/**
 * Sections own Previous/Next. The progress strip repeats those actions because
 * chunk navigation and progress are shown together (mockups.md, S5).
 */
const CHUNKING_MODULE_ID = 'b.chunking';

export const HOST_ID = 'iic-toolbar-host';
export const PANEL_WIDTH_PX = 360;
export const PUSH_BREAKPOINT_PX = 640;

/** Owns the Shadow DOM host, open/close state, push-aside reflow, and focus return. */
export class SharedToolbar {
  private host: HTMLElement;
  private shadow: ShadowRoot;
  private state: ViewState;
  private returnFocusTo: HTMLElement | null = null;
  private observer: MutationObserver;
  private noticeId = 0;
  private savedMarginRight: string | null = null;
  private savedMarginLeft: string | null = null;
  private shiftedFixedElements = new Map<HTMLElement, { left: string; right: string; transform: string }>();
  private resizeListener: (() => void) | null = null;

  constructor(
    private readonly doc: Document,
    private readonly actions: ToolbarActions,
    modules: IicModule[],
  ) {
    this.state = { open: false, dock: 'right', modules, settings: {}, notices: [], liveMessage: '', progress: null };
    this.host = doc.createElement('div');
    this.host.id = HOST_ID;
    this.shadow = this.host.attachShadow({ mode: 'open' });
    const style = doc.createElement('style');
    style.textContent = TOOLBAR_CSS;
    const mount = doc.createElement('div');
    this.shadow.append(style, mount);
    doc.body.append(this.host);
    // Some pages rebuild <body>; put the toolbar back if it is removed.
    this.observer = new MutationObserver(() => {
      if (!this.host.isConnected && doc.body) doc.body.append(this.host);
      if (this.state.open) this.shiftFixedElements();
    });
    this.observer.observe(doc.body, { childList: true, subtree: true });
    this.render();
  }

  get isOpen(): boolean {
    return this.state.open;
  }

  setSettings(settings: Record<string, ModuleSettings>): void {
    this.state = { ...this.state, settings };
    this.render();
  }

  setDock(dock: ToolbarDock): void {
    if (this.state.dock === dock) return;
    if (this.state.open) this.restorePushAside();
    this.state = { ...this.state, dock };
    if (this.state.open) this.applyPushAside();
    this.render();
  }

  setProgress(progress: ProgressSnapshot | null): void {
    this.state = { ...this.state, progress };
    this.render();
  }

  toggle(): void {
    if (this.state.open) this.close();
    else this.open();
  }

  open(): void {
    if (this.state.open) return;
    const active = this.doc.activeElement;
    this.returnFocusTo =
      active instanceof HTMLElement && active !== this.doc.body && active !== this.host ? active : null;
    this.state = { ...this.state, open: true };
    this.applyPushAside();
    this.attachResizeListener();
    this.render();
    this.focusInShadow('[data-autofocus]');
  }

  close(): void {
    if (!this.state.open) return;
    this.state = { ...this.state, open: false };
    this.detachResizeListener();
    this.restorePushAside();
    this.render();
    const target = this.returnFocusTo;
    this.returnFocusTo = null;
    if (target?.isConnected && target !== this.host) target.focus();
    else this.focusInShadow('.iic-launcher');
  }

  notify(message: string, kind: Notice['kind']): void {
    const notice = { id: ++this.noticeId, message, kind };
    this.state = { ...this.state, notices: [...this.state.notices, notice].slice(-3) };
    this.render();
  }

  announce(message: string): void {
    // Clear first so repeating the same message is announced again.
    this.state = { ...this.state, liveMessage: '' };
    this.render();
    setTimeout(() => {
      this.state = { ...this.state, liveMessage: message };
      this.render();
    }, 50);
  }

  destroy(): void {
    this.observer.disconnect();
    this.detachResizeListener();
    this.restorePushAside();
    render(null, this.shadow.lastElementChild as Element);
    this.host.remove();
  }

  private applyPushAside(): void {
    const win = this.doc.defaultView;
    const width = win ? win.innerWidth : 1024;
    if (width >= PUSH_BREAKPOINT_PX) {
      if (this.state.dock === 'left') {
        if (this.savedMarginRight !== null) {
          this.doc.documentElement.style.marginRight = this.savedMarginRight;
          this.savedMarginRight = null;
        }
        if (this.savedMarginLeft === null) {
          this.savedMarginLeft = this.doc.documentElement.style.marginLeft;
        }
        this.doc.documentElement.style.marginLeft = `${PANEL_WIDTH_PX}px`;
      } else {
        if (this.savedMarginLeft !== null) {
          this.doc.documentElement.style.marginLeft = this.savedMarginLeft;
          this.savedMarginLeft = null;
        }
        if (this.savedMarginRight === null) {
          this.savedMarginRight = this.doc.documentElement.style.marginRight;
        }
        this.doc.documentElement.style.marginRight = `${PANEL_WIDTH_PX}px`;
      }
      this.shiftFixedElements();
    } else {
      this.restorePushAside();
    }
  }

  private restorePushAside(): void {
    if (this.savedMarginRight !== null) {
      this.doc.documentElement.style.marginRight = this.savedMarginRight;
      this.savedMarginRight = null;
    }
    if (this.savedMarginLeft !== null) {
      this.doc.documentElement.style.marginLeft = this.savedMarginLeft;
      this.savedMarginLeft = null;
    }
    for (const [element, saved] of this.shiftedFixedElements) {
      element.style.left = saved.left;
      element.style.right = saved.right;
      element.style.transform = saved.transform;
    }
    this.shiftedFixedElements.clear();
  }

  private shiftFixedElements(): void {
    const win = this.doc.defaultView;
    if (!win || win.innerWidth < PUSH_BREAKPOINT_PX) return;

    const isLeft = this.state.dock === 'left';
    const panelEdge = isLeft ? PANEL_WIDTH_PX : win.innerWidth - PANEL_WIDTH_PX;
    for (const element of this.doc.body.querySelectorAll<HTMLElement>('*')) {
      if (
        element === this.host ||
        this.host.contains(element) ||
        this.shiftedFixedElements.has(element)
      ) {
        continue;
      }
      const style = win.getComputedStyle(element);
      if (style.position !== 'fixed') continue;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0) continue;
      const overlaps = isLeft
        ? rect.left < panelEdge && rect.right > 0
        : rect.right > panelEdge && rect.left < win.innerWidth;
      if (!overlaps) continue;

      this.shiftedFixedElements.set(element, {
        left: element.style.left,
        right: element.style.right,
        transform: element.style.transform,
      });
      if (isLeft) {
        if (style.left !== 'auto') {
          element.style.left = `calc(${style.left} + ${PANEL_WIDTH_PX}px)`;
        } else {
          const transform = style.transform === 'none' ? '' : `${style.transform} `;
          element.style.transform = `${transform}translateX(${PANEL_WIDTH_PX}px)`;
        }
      } else if (style.right !== 'auto') {
        element.style.right = `calc(${style.right} + ${PANEL_WIDTH_PX}px)`;
      } else {
        const transform = style.transform === 'none' ? '' : `${style.transform} `;
        element.style.transform = `${transform}translateX(-${PANEL_WIDTH_PX}px)`;
      }
    }
  }

  private attachResizeListener(): void {
    const win = this.doc.defaultView;
    if (!win || this.resizeListener) return;
    this.resizeListener = () => {
      if (this.state.open) this.applyPushAside();
    };
    win.addEventListener('resize', this.resizeListener);
  }

  private detachResizeListener(): void {
    const win = this.doc.defaultView;
    if (win && this.resizeListener) {
      win.removeEventListener('resize', this.resizeListener);
    }
    this.resizeListener = null;
  }

  private focusInShadow(selector: string): void {
    const el = this.shadow.querySelector<HTMLElement>(selector);
    el?.focus();
  }

  private render(): void {
    render(
      <ToolbarView
        state={this.state}
        actions={this.actions}
        onToggle={() => this.toggle()}
        onClose={() => this.close()}
        onDismiss={(id) => {
          this.state = { ...this.state, notices: this.state.notices.filter((n) => n.id !== id) };
          this.render();
        }}
        announce={(m) => this.announce(m)}
        notify={(m, kind) => this.notify(m, kind)}
      />,
      this.shadow.lastElementChild as Element,
    );
  }
}

interface ViewProps {
  state: ViewState;
  actions: ToolbarActions;
  onToggle(): void;
  onClose(): void;
  onDismiss(id: number): void;
  announce(message: string): void;
  notify(message: string, kind: Notice['kind']): void;
}

function ToolbarView({ state, actions, onToggle, onClose, onDismiss, announce, notify }: ViewProps) {
  const quickSwitches = state.modules.filter((m) => QUICK_SWITCH_MODULES.has(m.id));
  // A quick switch is shown once, in the first view, not again under More settings.
  const groups = groupModules(state.modules.filter((m) => !QUICK_SWITCH_MODULES.has(m.id)));
  // If no quick switches are registered yet, expand More settings so the panel isn't empty.
  const [moreOpen, setMoreOpen] = useState(quickSwitches.length === 0);

  return (
    <div class="iic-root">
      {state.open && (
        <section
          id="iic-panel"
          class="iic-panel"
          data-dock={state.dock}
          aria-labelledby="iic-title"
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onClose();
            }
          }}
        >
          <header class="iic-header">
            <h2 id="iic-title">Reading tools</h2>
            <button
              type="button"
              class="iic-close"
              aria-label="Close reading tools"
              data-autofocus
              onClick={onClose}
            >
              <span aria-hidden="true">✕</span>
            </button>
          </header>

          {state.progress && (
            <div class="iic-progress-strip" role="region" aria-label="Reading progress">
              <div class="iic-progress-meta">
                <span>
                  {state.progress.sectionText
                    ? `${state.progress.sectionText} · ${state.progress.timeText}`
                    : `${state.progress.percent}% · ${state.progress.timeText}`}
                </span>
              </div>
              <progress
                class="iic-progress-bar"
                max={100}
                value={state.progress.percent}
                aria-label="Progress"
                aria-valuetext={
                  state.progress.sectionText
                    ? `${state.progress.sectionText}, ${state.progress.timeText}`
                    : `${state.progress.percent}% through the reading, ${state.progress.timeText}`
                }
              />
              {state.progress.chunkActive && (
                <div class="iic-progress-nav">
                  <button
                    type="button"
                    class="iic-secondary"
                    disabled={!state.progress.hasPrevious}
                    onClick={() => {
                      void runToolbarAction(
                        () => actions.runAction?.(CHUNKING_MODULE_ID, 'previous') ?? Promise.resolve(),
                        undefined,
                        notify,
                        'Could not move to the previous section.',
                      );
                    }}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    class="iic-secondary"
                    disabled={!state.progress.hasNext}
                    onClick={() => {
                      void runToolbarAction(
                        () => actions.runAction?.(CHUNKING_MODULE_ID, 'next') ?? Promise.resolve(),
                        undefined,
                        notify,
                        'Could not move to the next section.',
                      );
                    }}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Outside the scrolling body, so a result (e.g. Check this page, at the bottom of the
              list) is in view wherever the person has scrolled to. */}
          {state.notices.length > 0 && (
              <ul class="iic-notices">
                {state.notices.map((n) => (
                  <li key={n.id} class={`iic-notice iic-${n.kind}`}>
                    <span>{n.message}</span>
                    <button
                      type="button"
                      onClick={() => onDismiss(n.id)}
                      aria-label={`Dismiss: ${n.message}`}
                    >
                      Dismiss
                    </button>
                  </li>
                ))}
              </ul>
            )}

          <div class="iic-body">
            {quickSwitches.length > 0 && (
              <div class="iic-quick-section">
                <p class="iic-section-title">Quick switches</p>
                <p class="iic-section-hint">One tap to turn these on or off.</p>
                {quickSwitches.map((m) => {
                  const toggleControl = m.controls.find((c) => c.kind === 'toggle');
                  if (!toggleControl) return null;
                  return (
                    <Control
                      key={`quick-${m.id}`}
                      module={m}
                      control={toggleControl}
                      settings={state.settings[m.id] ?? {}}
                      actions={actions}
                      announce={announce}
                      notify={notify}
                      idPrefix={`quick-${m.id}`}
                    />
                  );
                })}
              </div>
            )}

            {groups.length > 0 && (
              <div>
                <button
                  type="button"
                  class="iic-disclosure-btn"
                  aria-expanded={moreOpen}
                  aria-controls="iic-more-settings"
                  onClick={() => setMoreOpen((v) => !v)}
                >
                  <span>More settings</span>
                  <span aria-hidden="true">{moreOpen ? '▾' : '▸'}</span>
                </button>
                <p class="iic-section-hint">Other features, and the options for each one.</p>

                {moreOpen && (
                  <div id="iic-more-settings">
                    {groups.map(([group, modules]) => (
                      <details key={group} class="iic-group-details" open>
                        <summary class="iic-group-summary">
                          <span>{GROUP_LABELS[group]}</span>
                        </summary>
                        {modules.map((m) => (
                          <fieldset key={m.id} class="iic-module">
                            <legend>{m.title}</legend>
                            {visibleControls(m, state.settings[m.id] ?? {}).map((c) => (
                              <Control
                                key={controlKey(c)}
                                module={m}
                                control={c}
                                settings={state.settings[m.id] ?? {}}
                                actions={actions}
                                announce={announce}
                                notify={notify}
                                idPrefix={`detail-${m.id}`}
                              />
                            ))}
                            <button
                              type="button"
                              class="iic-secondary"
                              onClick={async () => {
                                await runToolbarAction(
                                  () => actions.resetModule(m.id),
                                  () => announce(`${m.title} reset to default`),
                                  notify,
                                  `Could not reset ${m.title}. Try again.`,
                                );
                              }}
                            >
                              Reset this feature
                            </button>
                          </fieldset>
                        ))}
                      </details>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <footer class="iic-footer">
            {actions.setDock && (
              <div class="iic-dock-row">
                <span class="iic-dock-label" id="iic-dock-label">
                  Dock toolbar
                </span>
                <div class="iic-dock-group" role="group" aria-labelledby="iic-dock-label">
                  {(['left', 'right'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      class="iic-dock-btn"
                      aria-pressed={state.dock === side}
                      onClick={async () => {
                        if (state.dock === side) return;
                        await runToolbarAction(
                          () => actions.setDock!(side),
                          () => announce(`Toolbar docked ${side}`),
                          notify,
                          'Could not save toolbar position. Try again.',
                        );
                      }}
                    >
                      {side === 'left' ? 'Left' : 'Right'}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div class="iic-footer-actions">
              <ResetAll actions={actions} announce={announce} notify={notify} />
              {actions.disableSite && (
                <button
                  type="button"
                  class="iic-secondary"
                  onClick={async () => {
                    await runToolbarAction(
                      () => actions.disableSite!(),
                      undefined,
                      notify,
                      'Could not turn off reading tools on this site. Try again.',
                    );
                  }}
                >
                  Turn off on this site
                </button>
              )}
            </div>
          </footer>
        </section>
      )}

      {state.progress && !state.open && (
        // Visual only: the same information is in the panel's labelled progress strip.
        <div class="iic-page-progress" aria-hidden="true" data-dock={state.dock}>
          <div class="iic-page-progress-fill" style={{ width: `${Math.max(0, Math.min(100, state.progress.percent))}%` }} />
          <span class="iic-page-progress-label">
            {state.progress.sectionText ? `${state.progress.sectionText} · ` : `${state.progress.percent}% · `}
            {state.progress.timeText}
          </span>
        </div>
      )}

      <button
        type="button"
        class="iic-launcher"
        data-dock={state.dock}
        // Hidden while the panel is open so it never covers the panel's controls; the panel has
        // its own Close button and Escape, and focus comes back here when it closes.
        hidden={state.open}
        title="Reading tools (Alt+Shift+A)"
        aria-label="Reading tools"
        aria-expanded={state.open}
        aria-controls="iic-panel"
        onClick={onToggle}
      >
        <span aria-hidden="true">Aa</span>
      </button>

      <div class="iic-sr-only" role="status" aria-live="polite">
        {state.liveMessage}
      </div>
    </div>
  );
}

function Control(props: {
  module: IicModule;
  control: ControlDescriptor;
  settings: ModuleSettings;
  actions: ToolbarActions;
  announce(message: string): void;
  notify(message: string, kind: Notice['kind']): void;
  idPrefix: string;
}) {
  const { module, control, settings, actions, announce, notify, idPrefix } = props;

  if (control.kind === 'toggle') {
    const pressed = settings[control.setting] === true;
    const descId = control.description ? `${idPrefix}-${control.setting}-desc` : undefined;
    return (
      <div class="iic-control">
        <button
          type="button"
          class="iic-toggle"
          aria-pressed={pressed}
          aria-describedby={descId}
          onClick={async () => {
            await runToolbarAction(
              () => actions.setValue(module.id, control.setting, !pressed),
              () => announce(`${control.label} ${pressed ? 'off' : 'on'}`),
              notify,
              `Could not save ${control.label}. Try again.`,
            );
          }}
        >
          <span>{control.label}</span>
          <span aria-hidden="true" class="iic-state">
            {pressed ? 'On' : 'Off'}
          </span>
        </button>
        {control.description && (
          <p id={descId} class="iic-hint">
            {control.description}
          </p>
        )}
      </div>
    );
  }

  if (control.kind === 'slider') {
    const d = module.settings.find((s) => s.key === control.setting);
    if (!d || d.type !== 'number') return null;
    return (
      <Slider
        module={module}
        control={control}
        descriptor={d}
        value={settings[control.setting]}
        actions={actions}
        announce={announce}
        notify={notify}
        idPrefix={idPrefix}
      />
    );
  }

  if (control.kind === 'select') {
    const d = module.settings.find((s) => s.key === control.setting);
    if (!d || d.type !== 'enum') return null;
    return (
      <SelectControl
        module={module}
        control={control}
        descriptor={d}
        value={settings[control.setting]}
        actions={actions}
        announce={announce}
        notify={notify}
        idPrefix={idPrefix}
      />
    );
  }

  if (control.kind === 'action') {
    const descId = control.description ? `${idPrefix}-action-${control.id}-desc` : undefined;
    return (
      <div class="iic-control">
        <button
          type="button"
          class="iic-secondary"
          aria-describedby={descId}
          onClick={async () => {
            await runToolbarAction(
              () => actions.runAction?.(module.id, control.id) ?? Promise.resolve(),
              undefined,
              notify,
              `Could not run ${control.label}. Try again.`,
            );
          }}
        >
          {control.label}
        </button>
        {control.description && (
          <p id={descId} class="iic-hint">
            {control.description}
          </p>
        )}
      </div>
    );
  }

  return null;
}

function Slider(props: {
  module: IicModule;
  control: Extract<ControlDescriptor, { kind: 'slider' }>;
  descriptor: Extract<SettingDescriptor, { type: 'number' }>;
  value: SettingValue | undefined;
  actions: ToolbarActions;
  announce(message: string): void;
  notify(message: string, kind: Notice['kind']): void;
  idPrefix: string;
}) {
  const { module, control, descriptor, actions, notify, idPrefix } = props;
  const saved = typeof props.value === 'number' ? props.value : descriptor.default;
  const [local, setLocal] = useState(saved);
  const pendingRef = useRef<number | null>(null);
  useEffect(() => {
    if (pendingRef.current !== null) {
      if (saved === pendingRef.current) pendingRef.current = null;
      return;
    }
    setLocal(saved);
  }, [saved]);
  const id = `${idPrefix}-${control.setting}`;
  const descId = control.description ? `${id}-desc` : undefined;
  return (
    <div class="iic-control">
      <label for={id}>{control.label}</label>
      <div class="iic-slider">
        <input
          id={id}
          type="range"
          min={descriptor.min}
          max={descriptor.max}
          step={descriptor.step ?? 1}
          value={local}
          aria-valuetext={`${local}${control.unit ?? ''}`}
          aria-describedby={descId}
          onInput={(e) => {
            const value = Number((e.currentTarget as HTMLInputElement).value);
            pendingRef.current = value;
            setLocal(value);
          }}
          onChange={(e) => {
            const value = Number((e.currentTarget as HTMLInputElement).value);
            pendingRef.current = value;
            void runToolbarAction(
              () => actions.setValue(module.id, control.setting, value),
              undefined,
              notify,
              `Could not save ${control.label}. Try again.`,
            ).finally(() => {
              if (pendingRef.current === value) pendingRef.current = null;
            });
          }}
        />
        {/* <output> is a live region by default. The slider's aria-valuetext already speaks the
            value, so hide this visual copy or screen readers say each value twice (#41). */}
        <output for={id} aria-hidden="true">
          {local}
          {control.unit ?? ''}
        </output>
      </div>
      {control.description && (
        <p id={descId} class="iic-hint">
          {control.description}
        </p>
      )}
    </div>
  );
}

function SelectControl(props: {
  module: IicModule;
  control: Extract<ControlDescriptor, { kind: 'select' }>;
  descriptor: Extract<SettingDescriptor, { type: 'enum' }>;
  value: SettingValue | undefined;
  actions: ToolbarActions;
  announce(message: string): void;
  notify(message: string, kind: Notice['kind']): void;
  idPrefix: string;
}) {
  const { module, control, descriptor, actions, announce, notify, idPrefix } = props;
  const current = typeof props.value === 'string' ? props.value : descriptor.default;
  const id = `${idPrefix}-${control.setting}`;
  return (
    <div class="iic-control">
      <label for={id}>{control.label}</label>
      <select
        id={id}
        class="iic-select"
        value={current}
        onChange={async (e) => {
          const next = (e.currentTarget as HTMLSelectElement).value;
          const opt = descriptor.options.find((o) => o.value === next);
          await runToolbarAction(
            () => actions.setValue(module.id, control.setting, next),
            () => announce(`${control.label}: ${opt?.label ?? next}`),
            notify,
            `Could not save ${control.label}. Try again.`,
          );
        }}
      >
        {descriptor.options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function ResetAll({
  actions,
  announce,
  notify,
}: {
  actions: ToolbarActions;
  announce(m: string): void;
  notify(message: string, kind: Notice['kind']): void;
}) {
  const [confirming, setConfirming] = useState(false);
  const resetRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (confirming) cancelRef.current?.focus();
  }, [confirming]);

  if (!confirming) {
    return (
      <button
        type="button"
        ref={resetRef}
        class="iic-secondary"
        onClick={() => setConfirming(true)}
      >
        Reset all settings
      </button>
    );
  }

  const finish = () => {
    setConfirming(false);
    setTimeout(() => resetRef.current?.focus(), 0);
  };

  return (
    <div
      role="group"
      aria-labelledby="iic-reset-q"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          finish();
        }
      }}
    >
      <p id="iic-reset-q">Reset all settings? This turns off every feature and restores the page.</p>
      <div class="iic-reset-actions">
        <button
          type="button"
          class="iic-danger"
          onClick={async () => {
            await runToolbarAction(
              () => actions.resetAll(),
              () => {
                announce('All settings reset to defaults');
                finish();
              },
              notify,
              'Could not reset all settings. Try again.',
            );
          }}
        >
          Reset
        </button>
        <button type="button" ref={cancelRef} class="iic-secondary" onClick={finish}>
          Cancel
        </button>
      </div>
    </div>
  );
}

async function runToolbarAction(
  action: () => Promise<void>,
  onSuccess: (() => void) | undefined,
  notify: (message: string, kind: Notice['kind']) => void,
  failureMessage: string,
): Promise<void> {
  try {
    await action();
    onSuccess?.();
  } catch {
    notify(failureMessage, 'error');
  }
}

function groupModules(modules: IicModule[]): [ModuleGroup, IicModule[]][] {
  return GROUP_ORDER.map(
    (g) => [g, modules.filter((m) => m.group === g)] as [ModuleGroup, IicModule[]],
  ).filter(([, ms]) => ms.length > 0);
}

/**
 * A feature's sliders, menus and buttons only matter while it is on, so they are shown only
 * then (team feedback, 2026-12-10). The feature's first toggle is its main switch; its other
 * toggles (Focus aids has two) are always shown. Features with no toggle show everything.
 */
export function visibleControls(m: IicModule, settings: ModuleSettings): ControlDescriptor[] {
  const main = m.controls.find((c) => c.kind === 'toggle');
  if (!main || main.kind !== 'toggle' || settings[main.setting] === true) return m.controls;
  return m.controls.filter((c) => c.kind === 'toggle');
}

function controlKey(c: ControlDescriptor): string {
  return c.kind === 'action' ? `action:${c.id}` : `${c.kind}:${c.setting}`;
}

