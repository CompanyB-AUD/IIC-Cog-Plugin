import { chromium, expect, test, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Per-site off switch and complete teardown (#15, AC-E1.4):
 * Turning the plugin off on a site calls registry.stopAll(), removes every injected
 * style/token/DOM node including the toolbar host, matches a pre-plugin DOM snapshot,
 * and stays off across reloads.
 */
const EXTENSION = resolve(import.meta.dirname, '../../dist');
const DEMO = 'http://localhost:4173/';
const BASE_LINE_HEIGHT = '20.8px';

let profile: string;

test.beforeAll(() => {
  if (!existsSync(join(EXTENSION, 'manifest.json'))) {
    throw new Error('Run `pnpm build` first: dist/manifest.json is missing.');
  }
});

test.beforeEach(() => {
  profile = mkdtempSync(join(tmpdir(), 'iic-e2e-teardown-'));
});

test.afterEach(() => rmSync(profile, { recursive: true, force: true }));

async function launch(): Promise<BrowserContext> {
  return chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  });
}

async function openMoreSettings(panel: Locator): Promise<void> {
  const more = panel.getByRole('button', { name: 'More settings' });
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
}

async function pageSnapshot(page: Page) {
  return page.evaluate(() => {
    const main = document.querySelector('main');
    return {
      mainHtml: main?.innerHTML ?? '',
      iicStyles: document.querySelectorAll('style[data-iic-style]').length,
      iicNodes: document.querySelectorAll('#iic-toolbar-host, [data-iic-reading-view], [data-iic-anchor]').length,
      htmlStyle: document.documentElement.getAttribute('style') ?? '',
      bodyChildCount: [...document.body.children].filter((el) => el.id !== 'iic-toolbar-host').length,
      p1LineHeight: getComputedStyle(document.querySelector('#p1')!).lineHeight,
    };
  });
}

test('Turn off on this site restores the DOM snapshot and stays off after reload (#15, AC-E1.4)', async () => {
  const context = await launch();
  const page = context.pages()[0] ?? (await context.newPage());
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(DEMO);
  const launcher = page.getByRole('button', { name: 'Reading tools', exact: true });
  await expect(launcher).toBeVisible({ timeout: 1_000 });

  // Capture baseline before enabling any feature.
  const before = await pageSnapshot(page);
  expect(before.p1LineHeight).toBe(BASE_LINE_HEIGHT);

  // Open toolbar and activate multiple DOM/style-modifying features.
  await launcher.click();
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await expect(panel).toBeVisible();

  await panel.getByRole('button', { name: 'Reading mode' }).click();
  await expect(page.locator('[data-iic-reading-view]')).toHaveCount(1);

  await openMoreSettings(panel);
  await panel.getByRole('button', { name: 'Text spacing' }).click();
  await expect(page.locator('style[data-iic-style]').first()).toBeAttached();

  // Turn off on this site: everything must tear down cleanly.
  await panel.getByRole('button', { name: 'Turn off on this site' }).click();
  await expect(page.locator('#iic-toolbar-host')).toHaveCount(0);

  const after = await pageSnapshot(page);
  expect(after.iicStyles).toBe(0);
  expect(after.iicNodes).toBe(0);
  expect(after.htmlStyle).not.toContain('--iic-');
  expect(after.htmlStyle).not.toContain('margin-right');
  expect(after.p1LineHeight).toBe(BASE_LINE_HEIGHT);
  expect(after.bodyChildCount).toBe(before.bodyChildCount);
  expect(after.mainHtml).toBe(before.mainHtml);

  // Storage records only the hostname in disabledSites.
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const stored = await worker.evaluate(async () => (await chrome.storage.local.get('iic.prefs'))['iic.prefs']);
  expect(stored).toMatchObject({ disabledSites: ['localhost'] });

  // Stays off on reload.
  await page.reload();
  await page.waitForTimeout(500);
  await expect(page.locator('#iic-toolbar-host')).toHaveCount(0);
  expect(await page.locator('#p1').evaluate((el) => getComputedStyle(el).lineHeight)).toBe(BASE_LINE_HEIGHT);
  expect(errors).toEqual([]);

  await context.close();
});
