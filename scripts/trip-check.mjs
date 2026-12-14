import { chromium } from 'playwright-core';
import { preview } from 'vite';
import { execFileSync } from 'node:child_process';
import ff from '@ffmpeg-installer/ffmpeg';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
await mkdir('exports', { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 930 },
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const $ = (s) => page.locator(s);
  const click = (s) => $(s).click();
  const snap = async (id) => {
    await page.waitForTimeout(350);
    await page.screenshot({ path: 'exports/' + id + '.png' });
  };
  await page.goto(server.resolvedUrls.local[0] + '#studio', { waitUntil: 'networkidle' });
  await $('#settings:enabled').waitFor({ state: 'attached' });
  await click('#import');
  await click('#paste-tab');
  await page.fill(
    '#paste',
    [
      'start,place,lat,lng',
      '2026-01-01,London,51.5,-0.13',
      '2026-03-05,Paris,48.85,2.35',
      '2026-03-08,Lyon,45.76,4.83',
      '2026-03-12,Nice,43.71,7.26',
      '2026-03-16,London,51.5,-0.13',
      '2026-08-11,Oslo,59.91,10.75',
      '2026-08-16,London,51.5,-0.13',
      '2026-12-28,Lisbon,38.72,-9.13',
    ].join('\n'),
  );
  await click('#submit-import');
  await $('#dialog').waitFor({ state: 'hidden' });
  await click('#itinerary-nav');
  await click('#trips-toggle');
  const pane = '#trip-panel ',
    draft = '#film-editor ';
  assert.equal(await $(pane + '[data-trip]').count(), 2);
  assert.match(await $('#trip-panel').innerText(), /11 days/);
  await click(pane + '[data-trip="0"]');
  assert.equal(await $('#scene-list button').count(), 8);
  assert.equal(await $(pane + '[data-pace="0"]').inputValue(), '2');
  assert.equal(await $('#total-time').textContent(), '00:30');
  await $('#toast').waitFor({ state: 'hidden' });
  await page.mouse.move(0, 0);
  await page.locator('#trip-panel [data-pace]').first().blur();
  await snap('v16-trips');
  await click(pane + '[data-only-trips]');
  await click(pane + '[data-trip="0"]');
  assert.equal(await $('#stat-stays').innerText(), '3');
  await click(pane + '[data-trip="1"]');
  assert.equal(await $('#scene-list button').count(), 4);
  await click('#all-stays');
  assert.equal(await $('#stays li').count(), 8);
  assert.equal(await $('#stat-stays').innerText(), '8');
  await click('#trips-toggle');
  await click(pane + '[data-all-trips]');
  assert.equal(await $('#scene-list button').count(), 8);
  assert.equal(await $('#total-time').textContent(), '00:30');
  await click(pane + '.manual-trip summary');
  await $(pane + '[data-first]').selectOption('7');
  await $(pane + '[data-add-trip]').click();
  assert.equal(await $('#scene-list button').count(), 8);
  assert.equal(await $('#total-time').textContent(), '00:32');
  await click(pane + '[data-remove-trip]');
  await click(pane + '[data-only-trips]');
  await click(pane + '[data-trip="1"]');
  assert.equal(await $('#scene-list button').count(), 3);
  await page.reload({ waitUntil: 'networkidle' });
  await $('#settings:enabled').waitFor({ state: 'attached' });
  await click('#trips-toggle');
  assert.ok(await $(pane + '[data-trip="0"]').isChecked());
  await click('#theme');
  await click('[data-scheme=dark]');
  await page.setViewportSize({ width: 390, height: 844 });
  await snap('v16-mobile');
  await click('.trip-preview');
  await click('#settings');
  await click('[data-panel=trips]');
  await click(draft + '[data-all-trips]');
  assert.equal(await $('#scene option').count(), 8);
  await snap('v16-editor');
  await click('#close-dialog');
  assert.equal(await $('#scene-list button').count(), 3);
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height });
    await click('#film-scope');
    await $(draft + '[data-trip]')
      .first()
      .waitFor();
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector('dialog').scrollWidth <=
            document.querySelector('dialog').clientWidth + 1,
      ),
    );
    await click('#close-dialog');
  }
  await click('#settings');
  await click('[data-panel=timing]');
  await page.fill('#duration', '3');
  await $('#fps').selectOption('30');
  await click('[data-panel=trips]');
  await $(draft + '[data-pace="0"]').selectOption('0');
  await click('[data-panel=text]');
  assert.equal(await $('#scene option').count(), 3);
  await $('#scene').selectOption('1');
  await $('#caption').fill('Riverside');
  await click('#film-editor [type=submit]');
  assert.equal(await $('#total-time').innerText(), '00:03');
  assert.doesNotMatch(await $('#scene-list').innerText(), /London|Lisbon|Oslo/);
  await snap('v16-preview');
  async function checkVideo(name, seconds, frames) {
    const refs = [];
    for (const frame of frames) {
      refs.push(
        await page.evaluate((n) => {
          const range = document.getElementById('scrub');
          range.value = n;
          range.dispatchEvent(new Event('input'));
          const c = document.createElement('canvas');
          c.width = 90;
          c.height = 160;
          const ctx = c.getContext('2d');
          ctx.drawImage(document.querySelector('#film'), 0, 0, 90, 160);
          return Array.from(ctx.getImageData(0, 0, 90, 160).data.filter((_, i) => i % 4 !== 3));
        }, frame),
      );
    }
    await click('#export');
    await click('#start-export');
    await $('#save-film').waitFor({ timeout: 240000 });
    const file = 'exports/' + name + '.mp4';
    const pending = page.waitForEvent('download');
    await click('#save-film');
    await (await pending).saveAs(file);
    await click('#close-dialog');
    const pixels = execFileSync(
      ff.path,
      ['-v', 'error', '-i', file, '-vf', 'scale=90:160', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'],
      { maxBuffer: 16000000 },
    );
    const size = 90 * 160 * 3;
    assert.equal(pixels.length, size * 30 * seconds);
    const diffs = frames.map(
      (n, i) => refs[i].reduce((sum, v, k) => sum + Math.abs(v - pixels[n * size + k]), 0) / size,
    );
    console.log(name, seconds + ' s', frames, 'mean pixel differences', diffs);
    assert.ok(diffs.every((d) => d < 13));
  }
  if (!process.env.SKIP_TRIP_VIDEO) await checkVideo('v16-trip', 3, [12, 45, 75]);
  await click('#settings');
  await click('[data-panel=trips]');
  await click(draft + '[data-all-trips]');
  await click(draft + '[data-trip="0"]');
  assert.equal(await $('#scene option').count(), 8);
  await $(draft + '[data-pace="0"]').selectOption('1');
  await click('#film-editor [type=submit]');
  assert.equal(await $('#scene-list button').count(), 8);
  assert.equal(await $('#total-time').innerText(), '00:06');
  if (!process.env.SKIP_TRIP_VIDEO) await checkVideo('v16-year', 6, [7, 30, 60, 90, 150]);
  await page.reload({ waitUntil: 'networkidle' });
  await $('#settings:enabled').waitFor({ state: 'attached' });
  assert.equal(await $('#scene-list button').count(), 8);
  assert.equal(await $('#total-time').innerText(), '00:06');
  await click('#film-scope');
  await click(draft + '[data-trip="0"]');
  assert.equal(await $('#scene option').count(), 8);
  assert.equal(await $('#edit-scrub').getAttribute('max'), '89');
  await click('#close-dialog');
  assert.deepEqual(errors, []);
  console.log('Trip selection, pace, custom ranges, cancellation and reload passed');
} finally {
  await browser.close();
  await server.close();
}
