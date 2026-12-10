import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/** Reading ruler (#29) in the built extension on the demo page, with real browser layout. */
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

const band = (page: Page) => page.locator('#iic-ruler-band');
const bandBox = (page: Page) => band(page).evaluate((el) => el.getBoundingClientRect().toJSON() as DOMRect);
/** The real line boxes of #p1's text, as the browser lays them out. */
const linesOf = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    const tops = [...range.getClientRects()].filter((r) => r.height > 0).map((r) => Math.round(r.top));
    return [...new Set(tops)].sort((a, b) => a - b);
  });

test('the reading ruler follows lines with the arrow keys and leaves the page usable', async () => {
  const context = await launch();
  const page = context.pages()[0] ?? (await context.newPage());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(DEMO);
  const before = await page.locator('main').innerHTML();

  // Quick switch in the first view of the toolbar, as in the #12 wireframe.
  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Reading tools' });
  const toggle = panel.getByRole('button', { name: 'Reading ruler' }).first();
  await toggle.click();
  await expect(band(page)).toBeVisible();
  await expect(band(page)).toHaveAttribute('aria-hidden', 'true');
  await page.keyboard.press('Escape'); // close the toolbar; focus goes back to the page

  // Put the band on #p1's first line with the mouse, then walk down its lines with the keyboard.
  const lines = await linesOf(page, '#p1');
  expect(lines.length).toBeGreaterThan(1);
  const p1 = await page.locator('#p1').boundingBox();
  // Click into the text first: while focus is on the toolbar (its launcher after Escape), the
  // arrow keys stay with the toolbar by design (spec 4.3).
  await page.mouse.click(p1!.x + 20, lines[0]! + 5);
  await expect.poll(async () => Math.round((await bandBox(page)).top + 2)).toBe(lines[0]);
  await page.keyboard.press('ArrowDown');
  await expect.poll(async () => Math.round((await bandBox(page)).top + 2)).toBe(lines[1]);
  await page.keyboard.press('ArrowUp');
  await expect.poll(async () => Math.round((await bandBox(page)).top + 2)).toBe(lines[0]);

  // Clicks go through the band, and typing in a page field is not taken over.
  await page.locator('#notes').click();
  await page.keyboard.type('typed with the ruler on');
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#notes')).toHaveValue('typed with the ruler on');

  // Turning it off leaves the page exactly as it was.
  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  await panel.getByRole('button', { name: 'Reading ruler' }).first().click();
  await expect(band(page)).toHaveCount(0);
  await expect(page.locator('style[data-iic-style*="b.reading-ruler"]')).toHaveCount(0);
  expect(await page.locator('main').innerHTML()).toBe(before);
  expect(errors).toEqual([]);
  await context.close();
});
