#!/usr/bin/env node
/**
 * Reproducible performance measurement script (#43, AC-E8.5).
 *
 * Measures against the proposed architecture budgets (dev.md §11):
 *   1. Content-script bundle size (gzip): budget <= 150 KB
 *   2. Added page load time (median of 10 loads, extension ON vs OFF): budget <= 100 ms
 *   3. Toolbar open time (median of 5 opens): budget <= 100 ms
 *   4. Setting apply time on a 5,000+ word page (median of 5 toggles): budget <= 200 ms
 *
 * Usage: pnpm build && node scripts/measure-performance.mjs
 */
import { chromium } from '@playwright/test';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const ROOT = resolve(import.meta.dirname, '..');
const DIST = join(ROOT, 'dist');
const DEMO_DIR = join(ROOT, 'demo-site');
const PORT = 4173;
const BASE_URL = `http://localhost:${PORT}`;

if (!existsSync(join(DIST, 'manifest.json'))) {
  console.error('dist/manifest.json not found. Run `pnpm build` first.');
  process.exit(1);
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function generate5000WordHtml() {
  const sentence =
    'Structured academic reading supports comprehension when clear headings, readable spacing, and predictable focus indicators work together without distracting layout shifts. ';
  const para = sentence.repeat(4).trim();
  let sections = '';
  for (let i = 1; i <= 20; i++) {
    sections += `<section><h2>Section ${i}</h2>`;
    for (let p = 1; p <= 4; p++) {
      sections += `<p id="s${i}p${p}">${para}</p>`;
    }
    sections += '</section>';
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>5000-word benchmark</title><style>body{font:16px/1.35 Georgia,serif}main p{line-height:1.35}</style></head><body><main><h1>Benchmark Page</h1>${sections}</main></body></html>`;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
};

function startServer() {
  const fallback5000 = generate5000WordHtml();
  const server = createServer((req, res) => {
    const reqPath = (req.url || '/').split('?')[0];
    if (reqPath === '/__perf-5000.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(fallback5000);
      return;
    }
    const filePath = join(DEMO_DIR, reqPath === '/' ? 'index.html' : reqPath);
    if (!existsSync(filePath)) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(filePath)] || 'application/octet-stream' });
    res.end(readFileSync(filePath));
  });
  return new Promise((resolvePromise) => {
    server.listen(PORT, '127.0.0.1', () => resolvePromise(server));
  });
}

function measureBundle() {
  const assets = readdirSync(join(DIST, 'assets'));
  const contentFile = assets.find((f) => f.startsWith('src-content.ts-') && f.endsWith('.js'));
  if (!contentFile) throw new Error('Could not find built content script in dist/assets/');
  const raw = readFileSync(join(DIST, 'assets', contentFile));
  const gzipped = gzipSync(raw);
  const onDemandRaw = readFileSync(join(DIST, 'src', 'content-on-demand.js'));
  const onDemandGzip = gzipSync(onDemandRaw);
  return {
    contentFile,
    rawKB: +(raw.length / 1024).toFixed(2),
    gzipKB: +(gzipped.length / 1024).toFixed(2),
    onDemandRawKB: +(onDemandRaw.length / 1024).toFixed(2),
    onDemandGzipKB: +(onDemandGzip.length / 1024).toFixed(2),
  };
}

async function measureLoads(withExtension, url, runs = 10) {
  const profile = mkdtempSync(join(tmpdir(), 'iic-perf-'));
  const args = withExtension
    ? [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`]
    : ['--disable-extensions'];
  const context = await chromium.launchPersistentContext(profile, { channel: 'chromium', args });
  const browserVersion = context.browser()?.version() ?? 'unknown';
  const page = context.pages()[0] ?? (await context.newPage());
  const samples = [];
  // Warm up 1 load before timing.
  await page.goto(url, { waitUntil: 'load' });
  if (withExtension) {
    await page.getByRole('button', { name: 'Reading tools', exact: true }).waitFor({ state: 'visible' });
  }
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    await page.goto(url, { waitUntil: 'load' });
    if (withExtension) {
      await page.getByRole('button', { name: 'Reading tools', exact: true }).waitFor({ state: 'visible' });
    }
    samples.push(+(performance.now() - t0).toFixed(2));
  }
  await context.close();
  rmSync(profile, { recursive: true, force: true });
  return { samples, medianMs: +median(samples).toFixed(2), browserVersion };
}

async function measureInteractions(perfUrl) {
  const profile = mkdtempSync(join(tmpdir(), 'iic-perf-ui-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
  });
  const page = context.pages()[0] ?? (await context.newPage());
  await page.goto(perfUrl, { waitUntil: 'load' });

  const wordCount = await page.evaluate(() => (document.querySelector('main')?.textContent ?? '').trim().split(/\s+/).length);

  const launcher = page.getByRole('button', { name: 'Reading tools', exact: true });
  await launcher.waitFor({ state: 'visible' });

  // Measure toolbar open latency (5 runs)
  const openSamples = [];
  const panel = page.getByRole('region', { name: 'Reading tools' });
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    await launcher.click();
    await panel.waitFor({ state: 'visible' });
    openSamples.push(+(performance.now() - t0).toFixed(2));
    await panel.getByRole('button', { name: 'Close reading tools' }).click();
    await panel.waitFor({ state: 'hidden' });
  }

  // Open once and measure Text Spacing apply latency on 5,000+ words (5 toggles)
  await launcher.click();
  await panel.waitFor({ state: 'visible' });
  const more = panel.getByRole('button', { name: 'More settings' });
  if ((await more.getAttribute('aria-expanded')) !== 'true') await more.click();
  const spacingToggle = panel.getByRole('button', { name: 'Text spacing' });
  const firstP = page.locator('main p').first();

  const applySamples = [];
  for (let i = 0; i < 5; i++) {
    const before = await firstP.evaluate((el) => getComputedStyle(el).lineHeight);
    const t0 = performance.now();
    await spacingToggle.click();
    await page.waitForFunction(
      ([prev]) => getComputedStyle(document.querySelector('main p')).lineHeight !== prev,
      [before],
    );
    applySamples.push(+(performance.now() - t0).toFixed(2));
  }

  await context.close();
  rmSync(profile, { recursive: true, force: true });
  return {
    wordCount,
    openSamples,
    openMedianMs: +median(openSamples).toFixed(2),
    applySamples,
    applyMedianMs: +median(applySamples).toFixed(2),
  };
}

const server = await startServer();
try {
  const bundle = measureBundle();
  const off = await measureLoads(false, `${BASE_URL}/`, 10);
  const on = await measureLoads(true, `${BASE_URL}/`, 10);
  const perfPath = existsSync(join(DEMO_DIR, 'performance.html')) ? '/performance.html' : '/__perf-5000.html';
  const interactions = await measureInteractions(`${BASE_URL}${perfPath}`);
  const loadDeltaMs = +(on.medianMs - off.medianMs).toFixed(2);

  const report = {
    measuredAt: new Date().toISOString(),
    nodeVersion: process.version,
    platform: `${process.platform} ${process.arch}`,
    chromiumVersion: on.browserVersion,
    bundle,
    pageLoad: {
      url: `${BASE_URL}/`,
      runs: 10,
      offMedianMs: off.medianMs,
      onMedianMs: on.medianMs,
      addedMedianMs: loadDeltaMs,
      budgetMs: 100,
      pass: loadDeltaMs <= 100,
      offSamples: off.samples,
      onSamples: on.samples,
    },
    toolbarOpen: {
      runs: 5,
      medianMs: interactions.openMedianMs,
      budgetMs: 100,
      pass: interactions.openMedianMs <= 100,
      samples: interactions.openSamples,
    },
    applyOn5000Words: {
      wordCount: interactions.wordCount,
      runs: 5,
      medianMs: interactions.applyMedianMs,
      budgetMs: 200,
      pass: interactions.applyMedianMs <= 200,
      samples: interactions.applySamples,
    },
  };
  console.log(JSON.stringify(report, null, 2));
} finally {
  server.close();
}
