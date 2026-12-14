import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { preview } from 'vite';

await mkdir('exports', { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage({ reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(20000);
  const url = server.resolvedUrls.local[0];
  const $ = (selector) => page.locator(selector);
  await page.goto(url, { waitUntil: 'networkidle' });
  assert.equal(await $('#resume').isVisible(), false);
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    for (const [width, height] of [[320, 640], [390, 844], [800, 1024], [844, 390], [1366, 860]]) {
      await page.setViewportSize({ width, height });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
      assert.equal(await $('#studio-view').isVisible(), false);
      assert.equal(await $('[data-start]:visible').count(), 3);
      if (width === 390 || width === 1366)
        await page.screenshot({ path: 'exports/home-' + colorScheme + '-' + width + '.png', fullPage: true });
    }
  }
  await $('[data-start=file]').click();
  await $('details.timeline-help summary').click();
  assert.match(await $('details.timeline-help').innerText(), /location-history.json/);
  await $('#close-dialog').click();
  await $('[data-start=manual]').click();
  assert.equal(await $('#manual-pane').isVisible(), true);
  await $('#close-dialog').click();
  await $('[data-start=paste]').click();
  await $('#paste').fill('2026-04-10 to 2026-04-14: Paris\n2026-04-14 to 2026-04-22: Rome');
  await $('#import-year').fill('2026');
  await $('#start-format').selectOption('voyage');
  await $('#submit-import').click();
  await page.waitForURL('**/#studio');
  assert.equal(await $('#stat-stays').textContent(), '2');
  await $('#film-nav').click();
  await $('#settings:enabled').click();
  assert.equal(await $('#edit-format').inputValue(), 'voyage');
  await $('#edit-format').selectOption('print');
  assert.equal(await $('#duration').inputValue(), '45');
  assert.equal(await $('#camera').inputValue(), 'fixed');
  await $('#close-dialog').click();
  await $('#settings').click();
  assert.equal(await $('#duration').inputValue(), '30');
  await $('#edit-format').selectOption('atlas');
  await $('#film-editor [type=submit]').click();
  await $('.brand').click();
  await $('#resume').waitFor();
  await $('#explore').click();
  await page.waitForURL('**/#studio');
  assert.equal(await $('#stat-stays').textContent(), '4');
  await $('.brand').click();
  await $('#resume').click();
  await page.waitForURL('**/#studio');
  assert.equal(await $('#stat-stays').textContent(), '2');
  assert.equal(await $('#total-time').innerText(), '01:00');
  await page.goto(url);
  await $('#resume').waitFor();
  assert.deepEqual(errors, []);
  console.log('Start screen, format selection, cancellation, demo isolation and resume passed');
} finally {
  await browser.close();
  await server.close();
}
