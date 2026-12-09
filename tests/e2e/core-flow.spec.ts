import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Walking-skeleton journey: install → open toolbar → change a setting → save →
 * reload and restart → reset. Uses the production build in dist/ and an isolated,
 * temporary browser profile (never a personal one).
 */
const EXTENSION = resolve(import.meta.dirname, '../../dist');
const DEMO = 'http://localhost:4173/';
const BASE_LINE_HEIGHT = '20.8px'; // the demo page's own 16px × 1.3

let profile: string;

test.beforeAll(() => {
  if (!existsSync(join(EXTENSION, 'manifest.json'))) throw new Error('Run `pnpm build` first: dist/manifest.json is missing.');
});

test.beforeEach(() => {
  profile = mkdtempSync(join(tmpdir(), 'iic-e2e-'));
});

test.afterEach(() => rmSync(profile, { recursive: true, force: true }));

async function launch(): Promise<BrowserContext> {
  return chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  });
}

async function openDemo(context: BrowserContext): Promise<{ page: Page; errors: string[] }> {
  const page = context.pages()[0] ?? (await context.newPage());
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(DEMO);
  return { page, errors };
}

const lineHeight = (page: Page) => page.locator('#p1').evaluate((el) => getComputedStyle(el).lineHeight);

async function storedPrefs(context: BrowserContext): Promise<unknown> {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  return worker.evaluate(async () => (await chrome.storage.local.get('iic.prefs'))['iic.prefs']);
}

test('install → open toolbar → change setting → save → restart → reset', async () => {
  // 1. Installed extension shows its launcher on the demo page (AC-E1.1).
  let context = await launch();
  let { page, errors } = await openDemo(context);
  const launcher = page.getByRole('button', { name: 'Reading tools', exact: true });
  await expect(launcher).toBeVisible({ timeout: 1_000 });
  expect(await lineHeight(page)).toBe(BASE_LINE_HEIGHT);

  // 2. Open the toolbar; focus moves into it and page is pushed aside.
  await launcher.click();
  await expect(launcher).toHaveAttribute('aria-expanded', 'true');
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Close reading tools' })).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.marginRight)).toBe('360px');

  // 3. Change settings with mouse and keyboard; the page updates.
  await panel.getByRole('button', { name: 'More settings' }).click();
  const toggle = panel.getByRole('button', { name: 'Wider line spacing' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => lineHeight(page)).toBe('28.8px'); // 16px × 1.8
  const slider = panel.getByRole('slider', { name: 'Line spacing' });
  await slider.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(() => lineHeight(page)).toBe('35.2px'); // 16px × 2.2

  // 4. Escape closes the toolbar, restores page margin, and returns focus to the launcher (AC-E1.2).
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(launcher).toBeFocused();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.marginRight)).toBe('');

  // 5. Saved: survives a reload…
  await page.reload();
  await expect.poll(() => lineHeight(page)).toBe('35.2px');
  expect(await storedPrefs(context)).toMatchObject({
    schemaVersion: 1,
    modules: { 'stub.line-spacing': { enabled: true, lineHeight: 2.2 } },
  });
  expect(errors).toEqual([]);

  // …and a full browser restart with the same profile (AC-E2.1).
  await context.close();
  context = await launch();
  ({ page, errors } = await openDemo(context));
  await expect.poll(() => lineHeight(page)).toBe('35.2px');

  // 6. Reset all, confirmed inside the toolbar rather than with confirm() (AC-E2.2).
  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  const panel2 = page.getByRole('region', { name: 'Reading tools' });
  await panel2.getByRole('button', { name: 'More settings' }).click();
  await panel2.getByRole('button', { name: 'Reset all settings' }).click();
  const cancel = panel2.getByRole('button', { name: 'Cancel' });
  await expect(cancel).toBeFocused();
  const confirm = panel2.getByRole('button', { name: 'Reset', exact: true });
  await confirm.click();
  await expect(panel2.getByRole('button', { name: 'Reset all settings' })).toBeFocused();

  // The page looks as it did without the plugin: no injected styles or tokens left.
  await expect.poll(() => lineHeight(page)).toBe(BASE_LINE_HEIGHT);
  await expect(page.locator('style[data-iic-style]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.getAttribute('style') ?? '')).not.toContain('--iic-');
  await expect(panel2.getByRole('button', { name: 'Wider line spacing' })).toHaveAttribute('aria-pressed', 'false');
  expect(await storedPrefs(context)).toMatchObject({ modules: { 'stub.line-spacing': { enabled: false, lineHeight: 1.8 } } });
  expect(errors).toEqual([]);

  await context.close();
});

test('keeps the current paragraph when spacing changes and when it is reset', async () => {
  const context = await launch();
  const { page } = await openDemo(context);
  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await panel.getByRole('button', { name: 'More settings' }).click();
  const paragraph = page.locator('#p12');
  await paragraph.evaluate((el) => {
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY);
  });
  const top = () => paragraph.evaluate((el) => el.getBoundingClientRect().top);
  const before = await top();
  const press = (name: string) => panel.getByRole('button', { name, exact: true }).evaluate((el: HTMLButtonElement) => el.click());

  await press('Wider line spacing');
  await expect.poll(() => lineHeight(page)).toBe('28.8px');
  expect(Math.abs((await top()) - before)).toBeLessThan(3);

  await press('Reset all settings');
  await press('Reset');
  await expect.poll(() => lineHeight(page)).toBe(BASE_LINE_HEIGHT);
  expect(Math.abs((await top()) - before)).toBeLessThan(3);
  await context.close();
});

test('reset this feature turns spacing off and leaves a visible note', async () => {
  const context = await launch();
  const { page, errors } = await openDemo(context);
  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await panel.getByRole('button', { name: 'More settings' }).click();
  await expect(panel.getByRole('button', { name: 'Plain font' })).toHaveCount(0);
  const toggle = panel.getByRole('button', { name: 'Wider line spacing' });
  await toggle.click();
  await expect.poll(() => lineHeight(page)).toBe('28.8px');
  // Every feature has its own reset button; use the one in the line spacing group.
  await panel
    .getByRole('group', { name: 'Line spacing (demo stub)' })
    .getByRole('button', { name: 'Reset this feature' })
    .click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => lineHeight(page)).toBe(BASE_LINE_HEIGHT);
  await expect(page.getByText('Line spacing (demo stub) reset to default')).toBeAttached();
  expect(await storedPrefs(context)).toMatchObject({ modules: { 'stub.line-spacing': { enabled: false, lineHeight: 1.8 } } });
  expect(errors).toEqual([]);
  await context.close();
});

test('typing in a page field is never intercepted by the toolbar', async () => {
  const context = await launch();
  const { page } = await openDemo(context);
  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  await page.locator('#notes').click();
  await page.keyboard.type('Escape key test');
  await page.keyboard.press('Escape');
  await expect(page.locator('#notes')).toHaveValue('Escape key test');
  // Escape in the page field does not close the toolbar: only Escape inside it does.
  await expect(page.getByRole('region', { name: 'Reading tools' })).toBeVisible();
  await context.close();
});

test('switches toolbar docking between right and left, persists across reload, and restores layout', async () => {
  const context = await launch();
  const { page, errors } = await openDemo(context);

  const launcher = page.getByRole('button', { name: 'Reading tools', exact: true });
  await launcher.click();
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await expect(panel).toHaveAttribute('data-dock', 'right');
  await expect.poll(() => page.evaluate(() => document.documentElement.style.marginRight)).toBe('360px');

  await panel.getByRole('button', { name: 'Left', exact: true }).click();
  await expect(panel).toHaveAttribute('data-dock', 'left');
  await expect.poll(() => page.evaluate(() => document.documentElement.style.marginLeft)).toBe('360px');
  await expect.poll(() => page.evaluate(() => document.documentElement.style.marginRight)).toBe('');

  await page.reload();
  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  const reloadedPanel = page.getByRole('region', { name: 'Reading tools' });
  await expect(reloadedPanel).toHaveAttribute('data-dock', 'left');
  await expect.poll(() => page.evaluate(() => document.documentElement.style.marginLeft)).toBe('360px');

  await reloadedPanel.getByRole('button', { name: 'Close reading tools' }).click();
  await expect.poll(() => page.evaluate(() => document.documentElement.style.marginLeft)).toBe('');
  expect(errors).toEqual([]);

  await context.close();
});
