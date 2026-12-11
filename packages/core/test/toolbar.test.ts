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

  it('shows notices outside the scrolling settings, so a result is always in view', () => {
    const toolbar = new SharedToolbar(document, makeActions(), []);
    cleanups.push(() => toolbar.destroy());
    toolbar.open();
    toolbar.notify('Page check found 2 things.', 'warning');
    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    const notices = shadow.querySelector('.iic-notices')!;
    expect(notices.textContent).toContain('Page check found 2 things.');
    expect(notices.closest('.iic-body')).toBeNull();
  });

  it('hides the launcher while the panel is open so it never covers the panel', () => {
    const toolbar = new SharedToolbar(document, makeActions(), []);
    cleanups.push(() => toolbar.destroy());
    const launcher = document.getElementById(HOST_ID)!.shadowRoot!.querySelector<HTMLButtonElement>('.iic-launcher')!;
    expect(launcher.hidden).toBe(false);
    toolbar.open();
    expect(launcher.hidden).toBe(true);
    toolbar.close();
    expect(launcher.hidden).toBe(false);
    expect(document.getElementById(HOST_ID)!.shadowRoot!.activeElement).toBe(launcher);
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

  it('moves overlapping fixed page elements and restores their inline styles', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    const fixedHeader = document.createElement('header');
    fixedHeader.style.position = 'fixed';
    fixedHeader.style.right = '0px';
    fixedHeader.style.transform = 'scale(1)';
    fixedHeader.getBoundingClientRect = () => ({
      left: 0,
      right: 1024,
      top: 0,
      bottom: 60,
      width: 1024,
      height: 60,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    document.body.append(fixedHeader);

    const toolbar = new SharedToolbar(document, makeActions(), []);
    cleanups.push(() => toolbar.destroy());
    toolbar.open();

    expect(fixedHeader.style.right).toContain('360px');
    expect(fixedHeader.style.transform).toBe('scale(1)');

    toolbar.close();
    expect(fixedHeader.style.right).toBe('0px');
    expect(fixedHeader.style.transform).toBe('scale(1)');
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

    // Spacing is switched on, so its slider and menu are shown.
    toolbar.setSettings({ 'b.spacing': { enabled: true, lineHeight: 1.5, lineWidth: 'medium' } });
    moreBtn.click();
    await flush();
    expect(moreBtn.getAttribute('aria-expanded')).toBe('true');

    // Groups appear in contract order and empty groups are hidden. Reading mode is a quick
    // switch, so it is not repeated under More settings and its Focus group is empty.
    const groupTitles = [...shadow.querySelectorAll('.iic-group-summary')].map((el) => el.textContent?.trim());
    expect(groupTitles).toEqual(['Reading', 'Tools']);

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

  it('shows each quick switch once, not again under More settings', async () => {
    const quick = makeTestModule({
      id: 'b.reading-mode',
      title: 'Reading mode',
      group: 'focus',
      settings: [{ key: 'enabled', type: 'boolean', default: false }],
      controls: [
        { kind: 'toggle', setting: 'enabled', label: 'Reading mode', description: 'Simplify the page.' },
      ],
    });
    const other = makeTestModule({
      id: 'b.other',
      title: 'Other feature',
      group: 'focus',
      settings: [{ key: 'enabled', type: 'boolean', default: false }],
      controls: [{ kind: 'toggle', setting: 'enabled', label: 'Other feature', description: 'Something else.' }],
    });
    const toolbar = new SharedToolbar(document, makeActions(), [quick, other]);
    cleanups.push(() => toolbar.destroy());
    toolbar.open();

    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    shadow.querySelector<HTMLButtonElement>('button.iic-disclosure-btn')!.click();
    await flush();

    const labels = [...shadow.querySelectorAll('button[aria-pressed]')].map(
      (el) => el.textContent ?? '',
    );
    expect(labels.filter((t) => t.includes('Reading mode'))).toHaveLength(1);
    expect(labels.filter((t) => t.includes('Other feature'))).toHaveLength(1);
    // Every description id is unique and every reference resolves.
    const ids = [...shadow.querySelectorAll<HTMLElement>('.iic-hint')].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const el of shadow.querySelectorAll<HTMLElement>('[aria-describedby]')) {
      expect(shadow.getElementById(el.getAttribute('aria-describedby')!)).not.toBeNull();
    }
  });

  it("hides a feature's options while its main switch is off", async () => {
    const spacing = makeTestModule({
      id: 'b.spacing',
      title: 'Spacing',
      group: 'reading',
      settings: [
        { key: 'enabled', type: 'boolean', default: false },
        { key: 'lineHeight', type: 'number', default: 1.5, min: 1, max: 2, step: 0.1 },
      ],
      controls: [
        { kind: 'toggle', setting: 'enabled', label: 'Enable spacing' },
        { kind: 'slider', setting: 'lineHeight', label: 'Line spacing', unit: 'x' },
      ],
    });
    const toolbar = new SharedToolbar(document, makeActions(), [spacing]);
    cleanups.push(() => toolbar.destroy());
    toolbar.setSettings({ 'b.spacing': { enabled: false, lineHeight: 1.5 } });
    toolbar.open();
    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    await flush();
    // With no quick switches registered, More settings starts open.
    expect(shadow.querySelector('button.iic-disclosure-btn')!.getAttribute('aria-expanded')).toBe('true');

    expect(shadow.querySelector('input[type="range"]')).toBeNull();
    expect(shadow.textContent).toContain('Enable spacing');

    toolbar.setSettings({ 'b.spacing': { enabled: true, lineHeight: 1.5 } });
    await flush();
    const slider = shadow.querySelector('input[type="range"]')!;
    expect(slider).not.toBeNull();
    // The slider speaks its own value; the visible copy must not be a second live region (#41).
    expect(slider.getAttribute('aria-valuetext')).toBe('1.5x');
    expect(shadow.querySelector('output')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows hints for action and slider controls and links them with aria-describedby (#44, T1)', async () => {
    const mod = makeTestModule({
      id: 'b.hints',
      title: 'Hints',
      group: 'tools',
      settings: [
        { key: 'enabled', type: 'boolean', default: true },
        { key: 'wpm', type: 'number', default: 200, min: 100, max: 400, step: 10 },
      ],
      controls: [
        { kind: 'toggle', setting: 'enabled', label: 'Show progress' },
        { kind: 'slider', setting: 'wpm', label: 'Reading speed', unit: ' wpm', description: 'Only used to estimate time left.' },
        { kind: 'action', id: 'check', label: 'Check this page', description: 'Looks for common barriers.' },
      ],
    });
    const toolbar = new SharedToolbar(document, makeActions(), [mod]);
    cleanups.push(() => toolbar.destroy());
    toolbar.setSettings({ 'b.hints': { enabled: true, wpm: 200 } });
    toolbar.open();
    await flush();
    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    const described = (el: Element) => shadow.getElementById(el.getAttribute('aria-describedby') ?? '')?.textContent;

    const slider = shadow.querySelector('input[type="range"]')!;
    expect(described(slider)).toBe('Only used to estimate time left.');
    const action = [...shadow.querySelectorAll('button')].find((b) => b.textContent === 'Check this page')!;
    expect(described(action)).toBe('Looks for common barriers.');
    expect(shadow.textContent).toContain('Looks for common barriers.');
  });

  it('shows an error notice and does not announce success when a setting save fails', async () => {
    const actions = makeActions({
      setValue: vi.fn(async () => Promise.reject(new Error('storage failed'))),
    });
    const module = makeTestModule({
      id: 'b.reading-mode',
      title: 'Reading mode',
      group: 'focus',
      settings: [{ key: 'enabled', type: 'boolean', default: false }],
      controls: [{ kind: 'toggle', setting: 'enabled', label: 'Reading mode' }],
    });
    const toolbar = new SharedToolbar(document, actions, [module]);
    cleanups.push(() => toolbar.destroy());
    toolbar.open();

    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    shadow.querySelector<HTMLButtonElement>('button.iic-toggle')!.click();
    await flush();

    expect(shadow.textContent).toContain('Could not save Reading mode. Try again.');
    expect(shadow.querySelector('[role="status"]')?.textContent).toBe('');
  });

  it('renders Turn off on this site and calls disableSite when provided (#15)', async () => {
    const disableSite = vi.fn(async () => {});
    const toolbar = new SharedToolbar(document, makeActions({ disableSite }), []);
    cleanups.push(() => toolbar.destroy());
    toolbar.open();

    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    const offBtn = [...shadow.querySelectorAll('button')].find((b) => b.textContent === 'Turn off on this site');
    expect(offBtn).toBeTruthy();
    offBtn!.click();
    await flush();
    expect(disableSite).toHaveBeenCalledTimes(1);
  });

  it('supports left/right docking, switches push-aside margins, and restores layout on close', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    document.documentElement.style.marginLeft = '4px';
    document.documentElement.style.marginRight = '8px';

    const actions = makeActions({ setDock: vi.fn(async () => {}) });
    const toolbar = new SharedToolbar(document, actions, []);
    cleanups.push(() => toolbar.destroy());

    toolbar.open();
    expect(document.documentElement.style.marginRight).toBe('360px');
    expect(document.documentElement.style.marginLeft).toBe('4px');

    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    const leftBtn = [...shadow.querySelectorAll('button')].find((b) => b.textContent === 'Left')!;
    const rightBtn = [...shadow.querySelectorAll('button')].find((b) => b.textContent === 'Right')!;
    expect(rightBtn.getAttribute('aria-pressed')).toBe('true');
    expect(leftBtn.getAttribute('aria-pressed')).toBe('false');

    leftBtn.click();
    await flush();
    expect(actions.setDock).toHaveBeenCalledWith('left');

    toolbar.setDock('left');
    await flush();
    expect(document.documentElement.style.marginRight).toBe('8px');
    expect(document.documentElement.style.marginLeft).toBe('360px');
    expect(shadow.getElementById('iic-panel')?.getAttribute('data-dock')).toBe('left');
    expect(shadow.querySelector('.iic-launcher')?.getAttribute('data-dock')).toBe('left');
    expect(leftBtn.getAttribute('aria-pressed')).toBe('true');

    // Narrow viewports (< 640px) remove push-aside margins and restore them when widened.
    Object.defineProperty(window, 'innerWidth', { value: 500, configurable: true });
    window.dispatchEvent(new Event('resize'));
    expect(document.documentElement.style.marginLeft).toBe('4px');

    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    window.dispatchEvent(new Event('resize'));
    expect(document.documentElement.style.marginLeft).toBe('360px');

    toolbar.close();
    expect(document.documentElement.style.marginLeft).toBe('4px');
    expect(document.documentElement.style.marginRight).toBe('8px');
  });

  it('shows reading progress, hides it when cleared, and drives section navigation', async () => {
    const actions = makeActions();
    const toolbar = new SharedToolbar(document, actions, []);
    cleanups.push(() => toolbar.destroy());
    toolbar.open();

    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    expect(shadow.querySelector('.iic-progress-strip')).toBeNull();

    toolbar.setProgress({
      percent: 42,
      wordsRemaining: 100,
      totalWords: 200,
      minutesLeft: 1,
      wpm: 200,
      timeText: 'about 1 min left',
      sectionText: 'Section 2 of 4: Methods',
      chunkActive: true,
      hasPrevious: true,
      hasNext: true,
    });

    const strip = shadow.querySelector('.iic-progress-strip')!;
    expect(strip).not.toBeNull();
    expect(strip.textContent).toContain('Section 2 of 4: Methods');
    expect(strip.textContent).toContain('about 1 min left');
    const bar = strip.querySelector<HTMLProgressElement>('progress')!;
    expect(bar.value).toBe(42);
    expect(bar.getAttribute('aria-valuetext')).toBe('Section 2 of 4: Methods, about 1 min left');

    const button = (label: string) =>
      [...strip.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === label)!;
    button('Next').click();
    await flush();
    expect(actions.runAction).toHaveBeenCalledWith('b.chunking', 'next');
    button('Previous').click();
    await flush();
    expect(actions.runAction).toHaveBeenCalledWith('b.chunking', 'previous');

    // At the first and last section the matching button is disabled.
    toolbar.setProgress({
      percent: 100,
      wordsRemaining: 0,
      totalWords: 200,
      minutesLeft: 0,
      wpm: 200,
      timeText: 'Done',
      sectionText: 'Section 4 of 4: Task',
      chunkActive: true,
      hasPrevious: true,
      hasNext: false,
    });
    expect(button('Next').disabled).toBe(true);
    expect(button('Previous').disabled).toBe(false);

    // Without active sections there is no section navigation.
    toolbar.setProgress({
      percent: 20,
      wordsRemaining: 160,
      totalWords: 200,
      minutesLeft: 1,
      wpm: 200,
      timeText: 'about 1 min left',
      sectionText: null,
      chunkActive: false,
      hasPrevious: false,
      hasNext: false,
    });
    expect(strip.textContent).toContain('20%');
    expect(strip.querySelectorAll('button')).toHaveLength(0);

    toolbar.setProgress(null);
    expect(shadow.querySelector('.iic-progress-strip')).toBeNull();
  });

  it('shows a bar across the top of the page while the toolbar is closed and progress is on', async () => {
    const toolbar = new SharedToolbar(document, makeActions(), []);
    cleanups.push(() => toolbar.destroy());
    const shadow = document.getElementById(HOST_ID)!.shadowRoot!;
    expect(shadow.querySelector('.iic-page-progress')).toBeNull();

    toolbar.setProgress({
      percent: 30,
      wordsRemaining: 140,
      totalWords: 200,
      minutesLeft: 1,
      wpm: 200,
      timeText: 'about 1 min left',
      sectionText: null,
      chunkActive: false,
      hasPrevious: false,
      hasNext: false,
    });
    await flush();
    const page = shadow.querySelector<HTMLElement>('.iic-page-progress')!;
    expect(page).not.toBeNull();
    expect(page.getAttribute('aria-hidden')).toBe('true');
    expect(page.textContent).toContain('30%');
    expect(page.querySelector<HTMLElement>('.iic-page-progress-fill')!.style.width).toBe('30%');

    // When the panel is open, its labelled strip takes over.
    toolbar.open();
    await flush();
    expect(shadow.querySelector('.iic-page-progress')).toBeNull();
  });
});

