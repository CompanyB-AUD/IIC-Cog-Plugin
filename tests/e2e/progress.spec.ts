import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

/**
 * Reading progress and adjustable time estimates (#31), in the built extension
 * on a 2,000+ word demo reading (AC-E5.3).
 */
const EXTENSION = resolve(import.meta.dirname, '../../dist');
const LONG_READING = 'http://localhost:4173/long-reading.html';

let profile: string;

test.beforeAll(() => {
  if (!existsSync(join(EXTENSION, 'manifest.json'))) throw new Error('Run `pnpm build` first: dist/manifest.json is missing.');
});
test.beforeEach(() => {
  profile = mkdtempSync(join(tmpdir(), 'iic-e2e-'));
});
test.afterEach(async () => {
  // Chromium keeps profile files open briefly on Windows; retry before giving up.
  try {
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // A leftover temp profile is harmless; do not fail a passing test over cleanup.
  }
});

async function launch(): Promise<BrowserContext> {
  return chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
  });
}

async function openLongReading(context: BrowserContext): Promise<{ page: Page; errors: string[] }> {
  const page = context.pages()[0] ?? (await context.newPage());
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(LONG_READING);
  return { page, errors };
}

test('moving through sections updates the progress bar and reading time', async () => {
  const context = await launch();
  const { page, errors } = await openLongReading(context);

  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  const panel = page.getByRole('region', { name: 'Reading tools' });
  await panel.getByRole('button', { name: 'More settings' }).click();

  const sections = panel.getByRole('button', { name: 'Split into sections' });
  await sections.click();
  await expect(sections).toHaveAttribute('aria-pressed', 'true');

  const showProgress = panel.getByRole('button', { name: 'Show progress' });
  await showProgress.click();
  await expect(showProgress).toHaveAttribute('aria-pressed', 'true');

  const strip = page.getByRole('region', { name: 'Reading progress' });
  await expect(strip).toBeVisible();
  await expect(strip).toContainText(/Section 1 of \d+/);
  await expect(strip).toContainText(/about \d+ min left/);
  const bar = strip.getByRole('progressbar');
  const firstPercent = await bar.evaluate((el: HTMLProgressElement) => el.value);
  expect(firstPercent).toBeLessThan(10);

  // AC-E5.3: Next moves the bar forward and names the section.
  await strip.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(strip).toContainText(/Section 2 of \d+: /);
  const secondPercent = await bar.evaluate((el: HTMLProgressElement) => el.value);
  expect(secondPercent).toBeGreaterThan(firstPercent);

  // Previous goes back to the same position.
  await strip.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(strip).toContainText(/Section 1 of \d+/);
  expect(await bar.evaluate((el: HTMLProgressElement) => el.value)).toBe(firstPercent);

  // The chosen reading speed changes the estimate (AC-E5.4 support).
  const minutesLeft = async () => {
    const text = (await strip.textContent()) ?? '';
    const match = /about (\d+) min left/.exec(text);
    return match ? Number(match[1]) : 0;
  };
  const slowEstimate = await minutesLeft();
  const slider = panel.getByRole('slider', { name: 'Reading speed' });
  await slider.focus();
  await page.keyboard.press('End'); // 400 words per minute
  await expect.poll(async () => slider.getAttribute('aria-valuetext')).toContain('400');
  await expect.poll(minutesLeft).toBeLessThan(slowEstimate);

  // Both settings and the chosen speed survive a reload through the shared preference store.
  await page.reload();
  await page.getByRole('button', { name: 'Reading tools', exact: true }).click();
  const panel2 = page.getByRole('region', { name: 'Reading tools' });
  await panel2.getByRole('button', { name: 'More settings' }).click();
  const showProgress2 = panel2.getByRole('button', { name: 'Show progress' });
  const sections2 = panel2.getByRole('button', { name: 'Split into sections' });
  await expect(showProgress2).toHaveAttribute('aria-pressed', 'true');
  await expect(sections2).toHaveAttribute('aria-pressed', 'true');
  await expect(panel2.getByRole('slider', { name: 'Reading speed' })).toHaveAttribute('aria-valuetext', '400 wpm');
  const strip2 = page.getByRole('region', { name: 'Reading progress' });
  await expect(strip2).toBeVisible();
  await expect(strip2).toContainText(/Section 1 of \d+/);

  // Progress can be turned off again without leaving the strip behind.
  await showProgress2.click();
  await expect(showProgress2).toHaveAttribute('aria-pressed', 'false');
  await expect(strip2).toBeHidden();

  // Sections off restores the page text.
  await sections2.click();
  await expect(sections2).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('heading', { name: 'Writing your summary' })).toBeVisible();

  expect(errors).toEqual([]);
  await context.close();
});
