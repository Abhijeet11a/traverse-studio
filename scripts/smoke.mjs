import { execFileSync } from 'node:child_process';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 930 },
  });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  page.setDefaultTimeout(15000);
  const url = server.resolvedUrls.local[0] + '#studio';
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.locator('#settings:enabled').waitFor();
  await mkdir('exports', { recursive: true });
  await page.screenshot({ path: 'exports/studio.png' });
  await page.click('#import');
  await page.click('#paste-tab');
  await page.fill(
    '#paste',
    'start,end,place\n2026-01-01,,Tokyo\n2026-03-01,,Auckland\n2026-05-01,,Honolulu\n2026-07-01,,Lima\n2026-08-01,,Nairobi\n2026-10-01,,Reykjavik',
  );
  await page.click('#submit-import');
  await page.locator('#dialog').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#stat-stays').textContent(), '6');
  await page.click('#nearby');
  await page.click('#poi-done');
  await page.click('#import');
  const visit = (lat, lng, startTime, endTime) => ({
    startTime,
    endTime,
    visit: { topCandidate: { placeLocation: { lat, lng } } },
  });
  const journey = [
    visit(48.8566, 2.3522, '2026-01-01', '2026-01-05'),
    {
      startTime: '2026-01-05',
      endTime: '2026-01-06',
      activity: { topCandidate: { type: 'IN_TRAIN' }, end: { lat: 52.52, lng: 13.405 } },
    },
    visit(48.8049, 2.1204, '2026-01-06T08:00Z', '2026-01-06T10:00Z'),
    visit(48.8566, 2.3522, '2026-01-07', '2026-01-09'),
  ];
  await page.setInputFiles('#file', {
    name: 'synthetic.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(journey)),
  });
  await page.click('#submit-import');
  await page.locator('#dialog').waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#stat-stays').textContent(), '1');
  await page.click('#itinerary-nav');
  await page.click('[data-outings="0"]');
  assert.equal(await page.locator('#outing-apply').isDisabled(), true);
  await page.check('#outing-list input[type=checkbox]');
  await page.fill('.outing-name', 'Garden walk');
  await page.click('#outing-apply');
  await page.reload({ waitUntil: 'networkidle' });
  assert.equal(await page.getAttribute('[data-outings="0"]', 'data-on'), 'true');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('[data-outings="0"]');
  assert.equal(await page.inputValue('.outing-name'), 'Garden walk');
  assert.equal(await page.isChecked('#outing-list input[type=checkbox]'), true);
  assert.ok(
    await page.evaluate(
      () =>
        document.querySelector('#dialog').scrollWidth <= document.querySelector('#dialog').clientWidth,
    ),
  );
  await page.screenshot({ path: 'exports/city-zoom-mobile.png' });
  await page.click('#outing-skip');
  assert.equal(await page.getAttribute('[data-outings="0"]', 'data-on'), 'false');
  await page.setViewportSize({ width: 1366, height: 930 });
  await page.click('#import');
  await page.click('#load-visits');
  await page.locator('#dialog').waitFor({ state: 'hidden' });
  await page.click('#nearby');
  assert.equal(await page.locator('#poi-list .poi-row').count(), 2);
  assert.equal(await page.locator('#poi-list input:checked').count(), 0);
  await page.selectOption('#poi-mode', 'country');
  await page.selectOption('#poi-area', { label: 'Japan' });
  assert.ok((await page.locator('#poi-list').innerText()).includes('Tokyo'));
  await page.selectOption('#poi-mode', 'city');
  await page.check('[data-place="0"]');
  assert.equal(await page.locator('#poi-list input:checked').count(), 1);
  assert.match(await page.locator('#poi-list').innerText(), /La Tour Eiffel/);
  assert.match(await page.locator('#poi-list').innerText(), /45 min/);
  await page.screenshot({ path: 'exports/nearby-ui.png' });
  await page.click('#poi-apply');
  assert.equal(await page.getAttribute('#nearby', 'data-enabled'), 'true');
  await page.click('#settings');
  await page.click('[data-style=pulse]');
  await page.click('[data-panel=text]');
  await page.fill('#headline', 'Four cities');
  await page.selectOption('#scene', '2');
  await page.fill('#caption', 'Island time');
  await page.click('[data-panel=timing]');
  await page.fill('#duration', '2');
  await page.selectOption('#fps', '30');
  await page.fill('#outro', '1');
  await page.click('[data-panel=text]');
  await page.selectOption('#scene', '2');
  await page.screenshot({ path: 'exports/editor.png' });
  const music = await page.evaluate(() => !!window.AudioEncoder);
  if (music) {
    const wav = Buffer.alloc(44 + 48000 * 2);
    wav.write('RIFF');
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(48000, 24);
    wav.writeUInt32LE(96000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(wav.length - 44, 40);
    for (let i = 0; i < 48000; i++)
      wav.writeInt16LE(Math.round(1000 * Math.sin((i * 2 * Math.PI * 440) / 48000)), 44 + 2 * i);
    await page.click('[data-panel=audio]');
    await page.setInputFiles('#track', {
      name: 'tone.wav',
      mimeType: 'audio/wav',
      buffer: wav,
    });
    await page.waitForFunction(() => !document.querySelector('#film-editor [type=submit]').disabled);
    console.log(
      'Audio:',
      await page.locator('#track-name').textContent(),
      await page.locator('#form-error').textContent(),
    );
  }
  await page.click('#film-editor [type=submit]');
  await page.click('#export');
  await page.click('#start-export');
  await page.waitForFunction(
    () => document.querySelector('#save-film') || document.querySelector('#form-error')?.textContent,
    null,
    { timeout: 90000 },
  );
  assert.equal(await page.locator('#form-error').textContent(), '');
  const download = page.waitForEvent('download');
  await page.click('#save-film');
  await (await download).saveAs('exports/world-smoke.mp4');
  const pixels = execFileSync(ffmpeg.path, [
    '-v',
    'error',
    '-i',
    'exports/world-smoke.mp4',
    '-vf',
    'fps=3,scale=72:128',
    '-pix_fmt',
    'gray',
    '-f',
    'rawvideo',
    '-',
  ]);
  const size = 72 * 128;
  assert.equal(pixels.length, 9 * size);
  for (let offset = 0; offset < pixels.length; offset += size) {
    const sample = pixels.subarray(offset, offset + size);
    assert.ok(Math.max(...sample) - Math.min(...sample) > 35, 'Blank frame in browser MP4');
  }
  await page.click('#close-dialog');
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.context().setOffline(true);
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('#settings:enabled').waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForFunction(() => document.querySelector('#atlas').clientWidth < 390);
  await page.screenshot({ path: 'exports/phone.png', fullPage: true });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.click('#dock-edit');
  assert.equal(await page.inputValue('#headline'), 'Four cities');
  await page.click('#close-dialog');
  await page.click('#nearby');
  await page.locator('#poi-list .poi-row').first().waitFor();
  assert.equal(await page.isChecked('#poi-enable'), true);
  assert.equal(await page.locator('#poi-list input:checked').count(), 1);
  assert.equal(
    await page.evaluate(
      () =>
        document.querySelector('#dialog').scrollWidth <= document.querySelector('#dialog').clientWidth,
    ),
    true,
  );
  await page.screenshot({ path: 'exports/nearby-mobile.png' });
  await page.click('#close-dialog');
  await page.click('#more');
  await page.click('#releases-nav');
  await page.locator('.release-card').first().waitFor();
  assert.deepEqual(errors, []);
  console.log('Production browser smoke passed');
} finally {
  await browser.close();
  await server.close();
}
