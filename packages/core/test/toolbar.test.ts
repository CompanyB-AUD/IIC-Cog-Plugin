import { afterEach, describe, expect, it, vi } from 'vitest';
import { API_VERSION, defineModule, type IicModule } from '../src/contract';
import { HOST_ID, SharedToolbar, type ToolbarActions } from '../src/ui/toolbar';

function makeActions(overrides: Partial<ToolbarActions> = {}): ToolbarActions {
  return {
    setValue: vi.fn(async () => {}),
    resetModule: vi.fn(async () => {}),
    resetAll: vi.fn(async () => {}),
    runAction: vi.fn(async () => {}),
    ...overrides,
  };
}

function makeTestModule(partial: Partial<IicModule> & Pick<IicModule, 'id' | 'title' | 'group'>): IicModule {
  return defineModule({
    owner: 'B',
    apiVersion: API_VERSION,
    settings: [],
    controls: [],
    init: () => {},
    apply: () => {},
    teardown: () => {},
    ...partial,
  });
}

const flush = () => new Promise<void>((r) => setTimeout(r, 30));

describe('SharedToolbar (#14)', () => {
  const cleanups: (() => void)[] = [];

  afterEach(() => {
    while (cleanups.length > 0) cleanups.pop()?.();
    document.body.innerHTML = '';
    document.documentElement.style.marginRight = '';
  });

  it('mounts in Shadow DOM, opens to Close button, and restores focus on close', () => {
    const pageButton = document.createElement('button');
    pageButton.textContent = 'Page action';
    document.body.append(pageButton);
    pageButton.focus();

    const toolbar = new SharedToolbar(document, makeActions(), []);
    cleanups.push(() => toolbar.destroy());

    const host = document.getElementById(HOST_ID);
    expect(host?.shadowRoot).toBeTruthy();

    toolbar.open();
    expect(toolbar.isOpen).toBe(true);
    const closeBtn = host?.shadowRoot?.querySelector<HTMLButtonElement>('button[aria-label="Close reading tools"]');
    expect(host?.shadowRoot?.activeElement).toBe(closeBtn);

    toolbar.close();
    expect(toolbar.isOpen).toBe(false);
    expect(document.activeElement).toBe(pageButton);
  });

  it('falls back focus to launcher if previous focused element is removed', () => {
    const temp = document.createElement('button');
    document.body.append(temp);
    temp.focus();

    const toolbar = new SharedToolbar(document, makeActions(), []);
    cleanups.push(() => toolbar.destroy());

    toolbar.open();
    temp.remove();
    toolbar.close();

    const launcher = document.getElementById(HOST_ID)?.shadowRoot?.querySelector('.iic-launcher');
    expect(document.getElementById(HOST_ID)?.shadowRoot?.activeElement).toBe(launcher);
  });

  it('applies and restores push-aside marginRight on open, close, and destroy', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    document.documentElement.style.marginRight = '12px';

    const toolbar = new SharedToolbar(document, makeActions(), []);
    cleanups.push(() => toolbar.destroy());

    toolbar.open();
    expect(document.documentElement.style.marginRight).toBe('360px');

    toolbar.close();
    expect(document.documentElement.style.marginRight).toBe('12px');

    toolbar.open();
    expect(document.documentElement.style.marginRight).toBe('360px');
    toolbar.destroy();
    expect(document.documentElement.style.marginRight).toBe('12px');
    expect(document.getElementById(HOST_ID)).toBeNull();
  });

  it('closes on Escape inside panel, but ignores Escape on the host page', () => {
    const toolbar = new SharedToolbar(document, makeActions(), []);
    cleanups.push(() => toolbar.destroy());

    toolbar.open();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(toolbar.isOpen).toBe(true);

    const panel = document.getElementById(HOST_ID)?.shadowRoot?.getElementById('iic-panel');
    panel?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(toolbar.isOpen).toBe(false);
  });

  it('focuses Cancel in reset confirmation and backs out on Escape without closing toolbar', async () => {
    const toolbar = new SharedToolbar(document, makeActions(), []);
    cleanups.push(() => toolbar.destroy());
    toolbar.open();

    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    const resetTrigger = [...shadow.querySelectorAll('button')].find((b) => b.textContent === 'Reset all settings')!;
    resetTrigger.click();
    await flush();

    const cancelBtn = [...shadow.querySelectorAll('button')].find((b) => b.textContent === 'Cancel')!;
    expect(shadow.activeElement).toBe(cancelBtn);

    cancelBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flush();
    expect(toolbar.isOpen).toBe(true);
    expect([...shadow.querySelectorAll('button')].some((b) => b.textContent === 'Reset all settings')).toBe(true);
  });

  it('renders toggle, slider, select, and action controls grouped in contract order', async () => {
    const actions = makeActions();
    const toolsMod = makeTestModule({
      id: 'b.tools',
      title: 'Page check',
      group: 'tools',
      controls: [{ kind: 'action', id: 'scan', label: 'Check this page' }],
    });
    const readingMod = makeTestModule({
      id: 'b.spacing',
      title: 'Spacing',
      group: 'reading',
      settings: [
        { key: 'enabled', type: 'boolean', default: false },
        { key: 'lineHeight', type: 'number', default: 1.5, min: 1, max: 2, step: 0.1 },
        {
          key: 'lineWidth',
          type: 'enum',
          default: 'medium',
          options: [
            { value: 'narrow', label: 'Narrow' },
            { value: 'medium', label: 'Medium' },
          ],
        },
      ],
      controls: [
        { kind: 'toggle', setting: 'enabled', label: 'Enable spacing' },
        { kind: 'slider', setting: 'lineHeight', label: 'Line spacing', unit: 'x' },
        { kind: 'select', setting: 'lineWidth', label: 'Line width' },
      ],
    });
    const quickMod = makeTestModule({
      id: 'b.reading-mode',
      title: 'Reading mode',
      group: 'focus',
      settings: [{ key: 'enabled', type: 'boolean', default: false }],
      controls: [{ kind: 'toggle', setting: 'enabled', label: 'Reading mode' }],
    });

    const toolbar = new SharedToolbar(document, actions, [toolsMod, readingMod, quickMod]);
    cleanups.push(() => toolbar.destroy());
    toolbar.open();

    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    // Quick switch appears in first view while More settings starts collapsed.
    expect(shadow.textContent).toContain('Quick switches');
    expect(shadow.textContent).toContain('Reading mode');
    const moreBtn = shadow.querySelector<HTMLButtonElement>('button.iic-disclosure-btn')!;
    expect(moreBtn.getAttribute('aria-expanded')).toBe('false');

    moreBtn.click();
    await flush();
    expect(moreBtn.getAttribute('aria-expanded')).toBe('true');

    // Groups appear in contract order (Reading, Focus, Tools) and empty groups (See, Hear) are hidden.
    const groupTitles = [...shadow.querySelectorAll('.iic-group-summary')].map((el) => el.textContent?.trim());
    expect(groupTitles).toEqual(['Reading', 'Focus', 'Tools']);

    // Select control updates value.
    const select = shadow.querySelector<HTMLSelectElement>('select')!;
    select.value = 'narrow';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(actions.setValue).toHaveBeenCalledWith('b.spacing', 'lineWidth', 'narrow');

    // Action control invokes runAction.
    const actionBtn = [...shadow.querySelectorAll('button')].find((b) => b.textContent === 'Check this page')!;
    actionBtn.click();
    expect(actions.runAction).toHaveBeenCalledWith('b.tools', 'scan');
  });
});

