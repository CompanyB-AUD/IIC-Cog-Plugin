import { chromium, expect, test, type BrowserContext } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** "Check this page" (#38) on the week 5 demo page, which has the planted barriers (AC-E7.1). */
const EXTENSION = resolve(import.meta.dirname, '../../dist');
const PAGE = 'http://localhost:4173/week-5.html';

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

test('Check this page names the planted barriers and changes nothing', async () => {
  const context = await launch();
  const page = context.pages()[0] ?? (await context.newPage());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(PAGE);
  const before = await page.locator('main').innerHTML();

  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await panel.getByRole('button', { name: 'More settings' }).click();
  const check = panel.getByRole('button', { name: 'Check this page' });
  await check.focus();
  await page.keyboard.press('Enter'); // keyboard, not only mouse

  const summary =
    'Page check found 5 things only the page author can fix: sound starts playing by itself; a video has no captions; ' +
    'this page seems to have a time limit; instructions are written as one long paragraph; ' +
    '3 lines look like headings but are not marked as headings.';
  await expect(panel.getByText(summary)).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: summary })).toHaveCount(1);

  // Only reads the page.
  expect(await page.locator('main').innerHTML()).toBe(before);
  await expect(page.locator('style[data-iic-style]')).toHaveCount(0);
  expect(errors).toEqual([]);
  await context.close();
});
