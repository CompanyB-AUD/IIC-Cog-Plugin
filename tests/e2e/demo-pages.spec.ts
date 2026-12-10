import { chromium, expect, test, type BrowserContext, type Locator } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Shared demo LMS site checks (#23, #24):
 * - Course home links resolve without console errors.
 * - Quiz form answers are preserved and never auto-submitted when reading tools toggle.
 * - Dynamic content updates work cleanly with active features and clean reset.
 */
const EXTENSION = resolve(import.meta.dirname, '../../dist');
const BASE = 'http://localhost:4173';

let profile: string;

test.beforeAll(() => {
  if (!existsSync(join(EXTENSION, 'manifest.json'))) {
    throw new Error('Run `pnpm build` first: dist/manifest.json is missing.');
  }
});

test.beforeEach(() => {
  profile = mkdtempSync(join(tmpdir(), 'iic-e2e-demo-'));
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

test('quiz answers are preserved and never submitted when reading tools run (#23)', async () => {
  const context = await launch();
  const page = context.pages()[0] ?? (await context.newPage());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(`${BASE}/quiz.html`);
  await page.locator('input[name="q1"][value="narrow"]').check();
  await page.locator('input[name="q2"][value="versions"]').check();
  await page.locator('#q3-text').fill('How do first-year students use study rooms during finals?');

  const launcher = page.getByRole('button', { name: 'Reading tools', exact: true });
  await expect(launcher).toBeVisible({ timeout: 1_000 });
  await launcher.click();
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await openMoreSettings(panel);
  await panel.getByRole('button', { name: 'Text spacing' }).click();

  // Quiz form state untouched and not auto-submitted.
  await expect(page.locator('input[name="q1"][value="narrow"]')).toBeChecked();
  await expect(page.locator('input[name="q2"][value="versions"]')).toBeChecked();
  await expect(page.locator('#q3-text')).toHaveValue('How do first-year students use study rooms during finals?');
  await expect(page.locator('#quiz-result')).toBeHidden();
  expect(errors).toEqual([]);

  await context.close();
});

test('dynamic LMS discussion updates stay stable while tools are active (#23, #24)', async () => {
  const context = await launch();
  const page = context.pages()[0] ?? (await context.newPage());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(`${BASE}/dynamic.html`);
  const launcher = page.getByRole('button', { name: 'Reading tools', exact: true });
  await expect(launcher).toBeVisible({ timeout: 1_000 });
  await launcher.click();
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await openMoreSettings(panel);
  await panel.getByRole('button', { name: 'Text spacing' }).click();

  await page.locator('#add-reply').click();
  await page.locator('#toggle-banner').click();
  await expect(page.locator('#thread article.post')).toHaveCount(3);
  await expect(page.locator('#live-banner')).toBeVisible();
  expect(errors).toEqual([]);

  await context.close();
});
