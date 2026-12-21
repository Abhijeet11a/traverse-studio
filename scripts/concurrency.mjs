import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

// Run against the local production build only. Each page has an independent store.
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const base = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const errors = [];
async function session(colorScheme) {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    colorScheme,
    serviceWorkers: 'block',
    reducedMotion: 'reduce',
  });
  p.setDefaultTimeout(15000);
  p.on('pageerror', (error) => errors.push(error.message));
  return p;
}
async function sample(p, seconds) {
  await p.goto(base);
  await p.getByRole('button', { name: /Explore a sample trip/ }).click();
  await p.click('#settings:enabled');
  await p.click('[data-panel=timing]');
  await p.fill('#duration', String(seconds));
  await p.selectOption('#fps', '30');
  await p.fill('#outro', '0');
  await p.click('#film-editor [type=submit]');
  await p.waitForSelector('#dialog', { state: 'hidden' });
}
async function probe() {
  const durations = [];
  for (let i = 0; i < 24; i++) {
    const start = performance.now();
    const result = await fetch(base);
    assert.equal(result.status, 200);
    assert.match(await result.text(), /<title>Traverse/);
    durations.push(performance.now() - start);
    await delay(25);
  }
  return durations.sort((a, b) => a - b)[Math.ceil(0.95 * durations.length) - 1];
}
async function start(p) {
  await p.click('#export');
  await p.click('#start-export');
}
async function result(p, seconds) {
  await p.waitForSelector('#save-film', { timeout: 90000 });
  await p.waitForFunction(() => document.querySelector('.result-video')?.readyState >= 1);
  const [duration, width, height] = await p
    .locator('.result-video')
    .evaluate((v) => [v.duration, v.videoWidth, v.videoHeight]);
  assert.ok(Math.abs(duration - seconds) < 0.04);
  assert.deepEqual([width, height], [1080, 1920]);
  return p.getAttribute('#save-film', 'href');
}
try {
  await mkdir('exports', { recursive: true });
  const a = await session('light'),
    b = await session('dark');
  await sample(a, 2);
  const idle = await probe();
  const workers = [];
  a.on('worker', (w) => {
    if (w.url().includes('exportWorker')) workers.push(w);
  });
  await start(a);
  const busy = probe();
  await a.locator('#minimize-export').press('Enter');
  await a.click('#itinerary-nav');
  await a.waitForURL('**/#itinerary');
  await a.waitForSelector('#film-job');
  await a.screenshot({ path: 'exports/concurrent-itinerary.png' });
  // A & B: an independent user starts a trip and changes the editor during A's export.
  await sample(b, 1);
  assert.equal(await b.locator('#film-job').isVisible(), false);
  assert.equal(await b.locator('#save-film').count(), 0);
  const loaded = await busy;
  console.log({ requests: 48, idleP95ms: idle, exportP95ms: loaded });
  // F: a second submission in the same tab must bring back the existing job.
  await a.click('#export');
  assert.equal(await a.locator('#start-export').count(), 0);
  await a.waitForSelector('#cancel-export');
  // C: two independent users export at once with distinguishable runtimes.
  // Keep the share promise pending without opening an OS share sheet.
  await b.evaluate(() => {
    navigator.canShare = () => true;
    navigator.share = () => new Promise(resolve => { window.finishShare = resolve; });
  });
  await start(b);
  assert.ok(
    await a.locator('#cancel-export').isVisible(),
    'A must still be exporting when B starts',
  );
  const [first, second] = await Promise.all([result(a, 2), result(b, 1)]);
  assert.notEqual(first, second);
  assert.equal(workers.length, 1);
  assert.equal(
    await b.evaluate(
      async (url) =>
        fetch(url).then(
          () => true,
          () => false,
        ),
      first,
    ),
    false,
  );
  console.log('A/B/C/F navigation, isolation, capacity and two MP4s passed');
  await b.getByRole('button', {name: 'Share film'}).click();
  assert.ok(await b.isDisabled('#new-export'));
  await b.click('#close-dialog');
  await b.click('#film-job');
  assert.ok(await b.isDisabled('#new-export'));
  await b.evaluate(() => window.finishShare());
  await b.waitForSelector('#new-export:enabled');
  await b.click('#close-dialog');
  // D: temporarily remove native encoding and block the local software bundle.
  await a.click('#new-export');
  await a.evaluate(() => {
    window.VideoEncoder = undefined;
  });
  const encoder = '**/h264-mp4-encoder*.js';
  await a.route(encoder, (r) => r.abort());
  await Promise.all([a.click('#start-export'), b.click('#itinerary-nav')]);
  await b.waitForURL('**/#itinerary');
  await a.waitForSelector('#retry');
  assert.match(await a.innerText('#form-error'), /encoder could not load/);
  await a.screenshot({ path: 'exports/concurrent-error.png' });
  await a.unroute(encoder);
  await a.click('#retry');
  await a.click('#start-export');
  await result(a, 2);
  console.log('D software encoder failure and retry passed');
  // E: reloading ends a local worker. Edits persist and the next job can start.
  await b.click('#export');
  await b.click('#start-export');
  await b.waitForSelector('#cancel-export');
  b.once('dialog', (d) => d.accept());
  await b.reload();
  await b.waitForSelector('#export:enabled');
  assert.equal(await b.locator('#film-job').isVisible(), false);
  await b.click('#export');
  assert.match(await b.innerText('.summary-list'), /1 s · 30 frames/);
  await b.click('#start-export');
  await b.click('#cancel-export');
  await b.waitForSelector('#dialog', { state: 'hidden' });
  assert.equal(await b.locator('#film-job').isVisible(), false);
  await b.click('#export');
  await b.waitForSelector('#start-export');
  console.log('E refresh, retained edit, cancellation and restart passed');
  assert.deepEqual(errors, []);
  assert.ok(loaded < 100, 'Local HTTP p95 must stay below 100 ms');
} finally {
  await browser.close();
  await server.close();
}
