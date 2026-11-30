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
  SettingDescriptor,
  SettingValue,
} from '../contract';
import { TOOLBAR_CSS } from './toolbar.css';

export interface ToolbarActions {
  setValue(moduleId: string, key: string, value: SettingValue): Promise<void>;
  resetModule(moduleId: string): Promise<void>;
  resetAll(): Promise<void>;
  runAction?(moduleId: string, actionId: string): Promise<void>;
}

export interface Notice {
  id: number;
  message: string;
  kind: 'info' | 'warning' | 'error';
}

interface ViewState {
  open: boolean;
  modules: IicModule[];
  settings: Record<string, ModuleSettings>;
  notices: Notice[];
  liveMessage: string;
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
  private resizeListener: (() => void) | null = null;

  constructor(
    private readonly doc: Document,
    private readonly actions: ToolbarActions,
    modules: IicModule[],
  ) {
    this.state = { open: false, modules, settings: {}, notices: [], liveMessage: '' };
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
    });
    this.observer.observe(doc.body, { childList: true });
    this.render();
  }

  get isOpen(): boolean {
    return this.state.open;
  }

  setSettings(settings: Record<string, ModuleSettings>): void {
    this.state = { ...this.state, settings };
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
      if (this.savedMarginRight === null) {
        this.savedMarginRight = this.doc.documentElement.style.marginRight;
      }
      this.doc.documentElement.style.marginRight = `${PANEL_WIDTH_PX}px`;
    } else {
      this.restorePushAside();
    }
  }

  private restorePushAside(): void {
    if (this.savedMarginRight !== null) {
      this.doc.documentElement.style.marginRight = this.savedMarginRight;
      this.savedMarginRight = null;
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
}

function ToolbarView({ state, actions, onToggle, onClose, onDismiss, announce }: ViewProps) {
  const quickSwitches = state.modules.filter((m) => QUICK_SWITCH_MODULES.has(m.id));
  const groups = groupModules(state.modules);
  // If no quick switches are registered yet, expand More settings so the panel isn't empty.
  const [moreOpen, setMoreOpen] = useState(quickSwitches.length === 0);

  return (
    <div class="iic-root">
      {state.open && (
        <section
          id="iic-panel"
          class="iic-panel"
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

          <div class="iic-body">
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

            {quickSwitches.length > 0 && (
              <div>
                <p class="iic-section-title">Quick switches</p>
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
                            {m.controls.map((c) => (
                              <Control
                                key={controlKey(c)}
                                module={m}
                                control={c}
                                settings={state.settings[m.id] ?? {}}
                                actions={actions}
                                announce={announce}
                              />
                            ))}
                            <button
                              type="button"
                              class="iic-secondary"
                              onClick={async () => {
                                await actions.resetModule(m.id);
                                announce(`${m.title} reset to default`);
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
            <ResetAll actions={actions} announce={announce} />
          </footer>
        </section>
      )}

      <button
        type="button"
        class="iic-launcher"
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
}) {
  const { module, control, settings, actions, announce } = props;

  if (control.kind === 'toggle') {
    const pressed = settings[control.setting] === true;
    const descId = control.description ? `${module.id}-${control.setting}-desc` : undefined;
    return (
      <div class="iic-control">
        <button
          type="button"
          class="iic-toggle"
          aria-pressed={pressed}
          aria-describedby={descId}
          onClick={async () => {
            await actions.setValue(module.id, control.setting, !pressed);
            announce(`${control.label} ${pressed ? 'off' : 'on'}`);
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
      />
    );
  }

  if (control.kind === 'action') {
    return (
      <div class="iic-control">
        <button
          type="button"
          class="iic-secondary"
          onClick={async () => {
            await actions.runAction?.(module.id, control.id);
          }}
        >
          {control.label}
        </button>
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
}) {
  const { module, control, descriptor, actions } = props;
  const saved = typeof props.value === 'number' ? props.value : descriptor.default;
  const [local, setLocal] = useState(saved);
  useEffect(() => setLocal(saved), [saved]);
  const id = `${module.id}-${control.setting}`;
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
          onInput={(e) => setLocal(Number((e.currentTarget as HTMLInputElement).value))}
          onChange={(e) =>
            void actions.setValue(
              module.id,
              control.setting,
              Number((e.currentTarget as HTMLInputElement).value),
            )
          }
        />
        <output for={id}>
          {local}
          {control.unit ?? ''}
        </output>
      </div>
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
}) {
  const { module, control, descriptor, actions, announce } = props;
  const current = typeof props.value === 'string' ? props.value : descriptor.default;
  const id = `${module.id}-${control.setting}`;
  return (
    <div class="iic-control">
      <label for={id}>{control.label}</label>
      <select
        id={id}
        class="iic-select"
        value={current}
        onChange={async (e) => {
          const next = (e.currentTarget as HTMLSelectElement).value;
          await actions.setValue(module.id, control.setting, next);
          const opt = descriptor.options.find((o) => o.value === next);
          announce(`${control.label}: ${opt?.label ?? next}`);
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

function ResetAll({ actions, announce }: { actions: ToolbarActions; announce(m: string): void }) {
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
            await actions.resetAll();
            announce('All settings reset to defaults');
            finish();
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

function groupModules(modules: IicModule[]): [ModuleGroup, IicModule[]][] {
  return GROUP_ORDER.map(
    (g) => [g, modules.filter((m) => m.group === g)] as [ModuleGroup, IicModule[]],
  ).filter(([, ms]) => ms.length > 0);
}

function controlKey(c: ControlDescriptor): string {
  return c.kind === 'action' ? `action:${c.id}` : `${c.kind}:${c.setting}`;
}

