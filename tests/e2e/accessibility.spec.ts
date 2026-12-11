import AxeBuilder from '@axe-core/playwright';
import { chromium, expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Accessibility checks for the toolbar (#41, AC-E8.3 and the zoom / reduced-motion criteria).
 * These supplement the manual keyboard and NVDA checks; passing them is not a conformance claim.
 */
const EXTENSION = resolve(import.meta.dirname, '../../dist');
const DEMO = 'http://localhost:4173/';
const HOST = '#iic-toolbar-host';
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

let profile: string;
let contexts: BrowserContext[] = [];

test.beforeAll(() => {
  if (!existsSync(join(EXTENSION, 'manifest.json'))) throw new Error('Run `pnpm build` first: dist/manifest.json is missing.');
});
test.beforeEach(() => {
  profile = mkdtempSync(join(tmpdir(), 'iic-a11y-'));
});
test.afterEach(async () => {
  // Close any browser a failed test left open, or Windows keeps the profile files locked.
  await Promise.all(contexts.map((c) => c.close().catch(() => {})));
  contexts = [];
  rmSync(profile, { recursive: true, force: true });
});

type LaunchOptions = Pick<
  Parameters<typeof chromium.launchPersistentContext>[1] & object,
  'viewport' | 'deviceScaleFactor' | 'reducedMotion'
>;

async function launch(options: LaunchOptions = {}): Promise<BrowserContext> {
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
    ...options,
  });
  contexts.push(context);
  return context;
}

async function openToolbar(context: BrowserContext): Promise<{ page: Page; panel: Locator }> {
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(DEMO);
  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await expect(panel).toBeVisible();
  const more = panel.getByRole('button', { name: 'More settings' });
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
  return { page, panel };
}

/** Runs axe on the toolbar only (the demo page is not ours to grade) and returns every violation. */
async function scanToolbar(page: Page, label: string) {
  const { violations, passes } = await new AxeBuilder({ page }).include(HOST).withTags(WCAG_TAGS).analyze();
  // Guard against a vacuous pass: axe must have actually checked rules inside the toolbar.
  expect(passes.length).toBeGreaterThan(5);
  console.log(`[axe:${label}] ${passes.length} rules passed, ${violations.length} violated`);
  for (const v of violations) {
    console.log(`[axe:${label}] ${v.impact} ${v.id}: ${v.help} (${v.nodes.length} node(s))`);
  }
  return violations;
}

test('axe finds no WCAG 2.2 A/AA violations in the toolbar, in each state (AC-E8.3)', async () => {
  const context = await launch();
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(DEMO);
  await expect(page.getByRole('button', { name: 'Reading tools', exact: true })).toBeVisible();

  // Closed: only the launcher.
  expect(await scanToolbar(page, 'closed')).toEqual([]);

  // Open, with a feature's options showing and a result message.
  const { panel } = await openToolbar(context);
  await panel.getByRole('button', { name: 'Reading mode' }).click();
  await panel.getByRole('button', { name: 'Text spacing' }).click();
  await expect(panel.getByRole('slider', { name: 'Line spacing' })).toBeVisible();
  await panel.getByRole('button', { name: 'Check this page' }).click();
  await expect(panel.getByText(/^Page check found/)).toBeVisible();
  expect(await scanToolbar(page, 'open')).toEqual([]);

  // The reset confirmation.
  await panel.getByRole('button', { name: 'Reset all settings' }).click();
  await expect(panel.getByRole('button', { name: 'Cancel' })).toBeFocused();
  expect(await scanToolbar(page, 'confirm')).toEqual([]);

  await context.close();
});

/**
 * Browser zoom shrinks the viewport in CSS pixels. A 1280 × 720 screen at 200% is 640 × 360 CSS px;
 * at 400% it is 320 × 180, and WCAG 1.4.10 (Reflow) uses 320 × 256. deviceScaleFactor 2 keeps
 * rendering as sharp as real zoom.
 */
const ZOOMS = [
  { name: '200% zoom (640 × 360 CSS px)', viewport: { width: 640, height: 360 } },
  { name: '400% zoom / WCAG reflow (320 × 256 CSS px)', viewport: { width: 320, height: 256 } },
];

for (const zoom of ZOOMS) {
  test(`toolbar reflows without loss at ${zoom.name}`, async () => {
    const context = await launch({ viewport: zoom.viewport, deviceScaleFactor: 2 });
    const { page, panel } = await openToolbar(context);
    await panel.getByRole('button', { name: 'Text spacing' }).click();
    await expect(panel.getByRole('slider', { name: 'Line spacing' })).toBeVisible();

    // Nothing in the panel sits off-screen sideways, needs sideways scrolling, or has its text cut off.
    const problems = await page.evaluate((host) => {
      const root = document.querySelector(host)!.shadowRoot!;
      const panelEl = root.querySelector<HTMLElement>('.iic-panel')!;
      const vw = window.innerWidth;
      const found: string[] = [];
      const describe = (el: Element) =>
        `${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ')[0] : ''} "${(el.textContent ?? '').trim().slice(0, 30)}"`;
      for (const el of panelEl.querySelectorAll<HTMLElement>('*')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.left < -1 || r.right > vw + 1) found.push(`off-screen: ${describe(el)} (${Math.round(r.left)}–${Math.round(r.right)} of ${vw})`);
        const cs = getComputedStyle(el);
        if (cs.overflowX !== 'visible' && el.scrollWidth > el.clientWidth + 1 && el.tagName !== 'INPUT')
          found.push(`clipped sideways: ${describe(el)}`);
      }
      return found;
    }, HOST);
    expect(problems).toEqual([]);

    // Every control can still be reached and used: the last one is scrolled to and works.
    const resetAll = panel.getByRole('button', { name: 'Reset all settings' });
    await resetAll.scrollIntoViewIfNeeded();
    await expect(resetAll).toBeInViewport();
    await resetAll.click();
    await expect(panel.getByRole('button', { name: 'Cancel' })).toBeInViewport();

    // Escape backs out of the question (focus returns to Reset all settings), then closes the panel.
    await page.keyboard.press('Escape');
    await expect(resetAll).toBeFocused();
    await page.keyboard.press('Escape');
    const launcher = page.getByRole('button', { name: 'Reading tools', exact: true });
    await expect(launcher).toBeInViewport();
    await context.close();
  });
}

test('toolbar honours prefers-reduced-motion: no transitions or animations', async () => {
  // Control: with no preference the toolbar's short colour transition is present.
  let context = await launch({ reducedMotion: 'no-preference' });
  let { panel } = await openToolbar(context);
  const duration = (l: Locator) => l.evaluate((el) => getComputedStyle(el).transitionDuration);
  expect(await duration(panel.getByRole('button', { name: 'Reading mode' }))).not.toBe('0s');
  await context.close();
  contexts = [];

  rmSync(profile, { recursive: true, force: true });
  profile = mkdtempSync(join(tmpdir(), 'iic-a11y-'));

  context = await launch({ reducedMotion: 'reduce' });
  let page: Page;
  ({ page, panel } = await openToolbar(context));
  const button = panel.getByRole('button', { name: 'Reading mode' });
  expect(await duration(button)).toBe('0s');
  await button.click();
  await panel.getByRole('button', { name: 'Check this page' }).click();
  const running = await page.evaluate((host) => document.querySelector(host)!.shadowRoot!.getAnimations().length, HOST);
  expect(running).toBe(0);
  await context.close();
});
