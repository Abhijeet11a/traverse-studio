import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

await mkdir('exports', { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const channel = process.env.BROWSER_CHANNEL || 'chrome';
const browser = await chromium.launch({ channel });
const errors = [];
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 930 },
    colorScheme: 'light',
    reducedMotion: 'reduce',
  });
  const $ = (s) => page.locator(s);
  const click = (s) => $(s).click();
  page.setDefaultTimeout(10000);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (req) => {
    if (/^https?:/.test(req.url()) && !req.url().startsWith(server.resolvedUrls.local[0]))
      errors.push('Nonlocal resource ' + req.url());
  });
  await page.goto(server.resolvedUrls.local[0] + '#studio', { waitUntil: 'networkidle' });
  await $('#settings:enabled').waitFor({ state: 'attached' });
  const settle = () =>
    page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    });
  async function snap(id) {
    await settle();
    if (channel === 'chrome') await page.screenshot({ path: 'exports/' + id + '.png' });
  }
  async function check(label) {
    await settle();
    const problem = await page.evaluate(() => {
      const dlg = document.querySelector('dialog[open]');
      if (document.documentElement.scrollWidth > innerWidth + 1) return 'page too wide';
      if (dlg && dlg.scrollWidth > dlg.clientWidth + 1) return 'dialog too wide';
      const controls = Array.from(
        document.querySelectorAll(
          dlg
            ? 'dialog button,dialog input,dialog select'
            : 'nav a,.appbar button,.map-key,#settings,.place-link',
        ),
      );
      return controls
        .filter((c) => c.getClientRects().length)
        .filter((c) => {
          let r = c.getBoundingClientRect();
          return r.left < -1 || r.right > innerWidth + 1;
        })
        .map((c) => c.id || c.textContent)
        .join(',');
    });
    if (problem) errors.push(label + ': ' + problem);
  }
  const mode = async (m) => {
    await click('#theme');
    await click('[data-scheme=' + m + ']');
    await settle();
  };
  const frame = () => page.evaluate(() => document.querySelector('#film').toDataURL());
  const first = await frame();
  await page.emulateMedia({ colorScheme: 'dark' });
  await settle();
  assert.equal(await $('html').getAttribute('data-theme'), 'dark');
  await mode('light');
  assert.equal(await $('html').getAttribute('data-theme'), 'light');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await $('html').getAttribute('data-mode'), 'light');
  await $('#settings:enabled').waitFor({ state: 'attached' });
  assert.equal(await $('#stat-places').textContent(), '3');
  assert.equal(await $('#stat-stays').textContent(), '4');
  await snap('web-light');
  await mode('dark');
  await snap('web-dark');
  const current = await frame();
  await mode('light');
  assert.equal(await frame(), current);
  assert.ok(first.length > 5000);
  await click('#map-expand');
  await page.keyboard.press('Escape');
  await click('#preview-expand');
  await page.keyboard.press('Escape');
  await click('#zoom-in');
  await click('#map-reset');
  await click('#itinerary-nav');
  await click('[data-edit="1"]');
  await page.fill('#place', 'Paris centre');
  await click('#save-stay');
  assert.match(await $('#stays').innerText(), /Paris centre/);
  await click('#add-stay');
  await $('#stay-form').waitFor();
  await click('#close-dialog');
  await click('#studio-nav');
  await click('#import');
  await click('#load-sample');
  await $('#toast').waitFor({ state: 'hidden' });
  await click('#film-nav');
  await click('#scene-list [data-stop="1"]');
  await snap('film-studio');
  await click('#settings');
  await snap('film-editor');
  await click('#close-dialog');
  await click('#studio-nav');
  for (const modeName of ['light', 'dark']) {
    await mode(modeName);
    for (const [width, height] of [
      [1440, 960],
      [1280, 800],
      [1120, 740],
      [1024, 768],
      [1000, 800],
      [844, 390],
      [840, 900],
      [839, 900],
      [768, 1024],
      [650, 820],
      [430, 932],
      [390, 844],
      [375, 812],
      [360, 780],
      [320, 640],
    ]) {
      await page.setViewportSize({ width, height });
      const key = modeName + '-' + width;
      for (const route of ['studio', 'itinerary', 'film']) {
        await click('#' + route + '-nav');
        await page.waitForFunction((r) => document.body.dataset.view === r, route);
        await check(key + route);
        if (width === 390 || width === 768 || width === 320) await snap(route + '-' + key);
      }
      if (width === 320 || width === 390 || width === 768 || width === 1024) {
        await click('#settings');
        await check(key + ' editor');
        await snap('editor-' + key);
        for (const t of ['text', 'timing', 'audio']) {
          await click('[data-panel=' + t + ']');
          await check(key + t);
        }
        await click('#close-dialog');
        await click('#studio-nav');
        await click('#nearby');
        await check(key + ' visits');
        if (width === 390) await snap('visits-' + key);
        await click('#close-dialog');
        if (width < 840) {
          assert.equal(await $('#export').isVisible(), true);
          await click('#more');
          await click('#menu-import');
        } else await click('#import');
        await $('#import-form').waitFor();
        await check(key + ' import');
        await click('#close-dialog');
        await click('#itinerary-nav');
        await click('[data-outings="2"]');
        await check(key + ' local stops');
        if (width === 390) await snap('outings-' + key);
        await click('#close-dialog');
      }
      await click('#studio-nav');
    }
    console.log(channel, modeName, '15 sizes checked');
  }
  await page.setViewportSize({ width: 1366, height: 930 });
  await mode('system');
  await click('#nearby');
  await snap('places-studio');
  await click('#close-dialog');
  await click('#import');
  await click('#paste-tab');
  const csv = Array.from(
    { length: 18 },
    (_, i) => '2026-01-' + String(i + 1).padStart(2, '0') + ',,' + (i % 2 ? 'Berlin' : 'Lisbon'),
  ).join('\n');
  await page.fill('#paste', csv);
  await click('#submit-import');
  await $('#dialog').waitFor({ state: 'hidden' });
  const storage = () => page.evaluate(() => localStorage.getItem('traverse.studio.project.v1'));
  const saved = await storage();
  assert.equal(JSON.parse(saved).stays.length, 18);
  await click('#itinerary-nav');
  await $('#page-jump').selectOption('2');
  assert.equal(await $('#stays li').count(), 2);
  await click('#import');
  await click('#load-sample');
  assert.equal(await storage(), saved);
  await click('#more');
  await click('#return-trip');
  assert.equal(await $('#stat-stays').textContent(), '18');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await storage(), saved);
  assert.deepEqual(errors, []);
  console.log('Layout, themes, scene selection, demo isolation and local asset checks passed');
} finally {
  await browser.close();
  await server.close();
}
