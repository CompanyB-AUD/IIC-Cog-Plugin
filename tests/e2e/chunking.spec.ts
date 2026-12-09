import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * "Split into sections" (#30) in the built extension, on the demo page.
 * Previous/Next are toolbar action buttons; the placeholder toolbar does not draw action
 * buttons yet (UI/UX's real toolbar, #14 / PR #66, does), so movement is covered by unit tests.
 */
const EXTENSION = resolve(import.meta.dirname, '../../dist');
const DEMO = 'http://localhost:4173/';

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

/** Section controls live in the Reading group under "More settings" (#14). */
async function openMoreSettings(page: Page) {
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await panel.getByRole('button', { name: 'More settings' }).click();
  return panel;
}

test('split into sections shows one section, then puts the page back', async () => {
  const context = await launch();
  const { page, errors } = await openDemo(context);
  const before = await page.locator('main').innerHTML();

  await page.getByRole('button', { name: 'Reading tools' }).click();
  const panel = await openMoreSettings(page);
  const toggle = panel.getByRole('button', { name: 'Split into sections' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');

  // Section 1 is the title and its introduction; the later sections are hidden.
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.locator('#p1')).toBeVisible();
  await expect(page.locator('#p3')).toBeHidden();
  await expect(page.locator('#p4')).toBeHidden();
  await expect(page.getByText('Three checks before you commit')).toBeHidden();

  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#p4')).toBeVisible();
  expect(await page.locator('main').innerHTML()).toBe(before);
  expect(errors).toEqual([]);
  await context.close();
});

test('opens on the section being read and keeps that paragraph on screen', async () => {
  const context = await launch();
  const { page, errors } = await openDemo(context);
  await page.getByRole('button', { name: 'Reading tools' }).click();
  const panel = await openMoreSettings(page);
  await page.locator('#p12').evaluate((el) => el.scrollIntoView({ block: 'start' }));

  await panel.getByRole('button', { name: 'Split into sections' }).click();

  await expect(page.locator('#p12')).toBeVisible();
  await expect(page.locator('#p12')).toBeInViewport();
  await expect(page.locator('#p1')).toBeHidden();
  expect(errors).toEqual([]);
  await context.close();
});
