import { chromium, expect, test, type BrowserContext } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Reading position across Reading Mode enter and leave (#19, AC-E2.3, AC-E4.5).
 */
const EXTENSION = resolve(import.meta.dirname, '../../dist');
const DEMO = 'http://localhost:4173/';

let profile: string;

test.beforeAll(() => {
  if (!existsSync(join(EXTENSION, 'manifest.json'))) {
    throw new Error('Run `pnpm build` first: dist/manifest.json is missing.');
  }
});

test.beforeEach(() => {
  profile = mkdtempSync(join(tmpdir(), 'iic-e2e-reading-pos-'));
});

test.afterEach(() => rmSync(profile, { recursive: true, force: true }));

async function launch(): Promise<BrowserContext> {
  return chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  });
}

test('keeps the current paragraph visible when entering and leaving Reading Mode (#19, AC-E2.3, AC-E4.5)', async () => {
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
  await launcher.click();
  const panel = page.getByRole('region', { name: 'Reading tools' });

  // Scroll paragraph 12 to the top of the viewport before entering Reading Mode.
  const originalP12 = page.locator('#p12');
  await originalP12.evaluate((el) => {
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 24);
  });
  const topBefore = await originalP12.evaluate((el) => el.getBoundingClientRect().top);
  expect(topBefore).toBeGreaterThanOrEqual(0);
  expect(topBefore).toBeLessThan(120);

  // Enter Reading Mode: the matching paragraph inside the reading view stays in the viewport.
  const readingToggle = panel.getByRole('button', { name: 'Reading mode' });
  await readingToggle.evaluate((el: HTMLButtonElement) => el.click());
  const view = page.locator('[data-iic-reading-view]');
  await expect(view).toHaveCount(1);

  const viewP12 = view.locator('p', { hasText: 'Paragraph twelve.' });
  await expect(viewP12).toBeVisible();
  const topInView = await viewP12.evaluate((el) => el.getBoundingClientRect().top);
  const viewportHeight = await page.evaluate(() => window.innerHeight);
  expect(topInView).toBeGreaterThanOrEqual(-40);
  expect(topInView).toBeLessThan(viewportHeight / 2);

  // Leave Reading Mode: the original paragraph 12 returns to the viewport.
  await readingToggle.evaluate((el: HTMLButtonElement) => el.click());
  await expect(view).toHaveCount(0);

  const topAfter = await originalP12.evaluate((el) => el.getBoundingClientRect().top);
  expect(topAfter).toBeGreaterThanOrEqual(-40);
  expect(topAfter).toBeLessThan(viewportHeight / 2);
  expect(errors).toEqual([]);

  await context.close();
});
