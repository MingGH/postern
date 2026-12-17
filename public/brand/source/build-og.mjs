#!/usr/bin/env node
/**
 * Rebuilds public/og-image.png, public/og-image-zh.png and
 * public/brand/brand-sheet.png from the checked-in HTML design sources.
 * Requires the project's dev dependencies (@playwright/test) and Google
 * Chrome installed at the path below.
 *
 *   node public/brand/source/build-og.mjs
 *
 * All URLs, copy and layout constants live in the two HTML files. The system
 * fonts Songti SC (900) and PingFang SC (600) are used only for the Chinese
 * card; they are baked into the PNG pixels, not redistributed.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

if (!existsSync(CHROME)) {
  console.error(`Chrome not found at ${CHROME}. Set CHROME_BIN and update this script if needed.`);
  process.exit(1);
}

const targets = [
  ['og-image.html', '../../og-image.png', 1200, 630],
  ['og-image-zh.html', '../../og-image-zh.png', 1200, 630],
  ['brand-sheet.html', '../brand-sheet.png', 1600, 1200],
];

const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || CHROME, headless: true });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });

for (const [src, out, width, height] of targets) {
  await page.setViewportSize({ width, height });
  await page.goto(pathToFileURL(path.join(here, src)).href, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const dest = path.resolve(here, out);
  await page.screenshot({ path: dest, fullPage: false });
  console.log(`wrote ${path.relative(root, dest)} (${width}x${height})`);
}

await browser.close();
