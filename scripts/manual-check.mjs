import { preview } from 'vite';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
await mkdir('exports', { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const b = await chromium.launch({ channel: 'chrome' });
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  p.setDefaultTimeout(8000);
  p.on('pageerror', console.error);
  const shot = async (name) =>
    p.screenshot({ path: 'exports/route-' + name + '.jpg', fullPage: true });
  await p.goto(server.resolvedUrls.local[0]);
  await p.click('[data-start=manual]');
  assert.equal(await p.locator('#import-year').isVisible(), false);
  for (const [i, city] of ['Mumbai', 'Varanasi', 'Jaipur', 'Delhi, IN', 'Agra, IN', 'Paris, FR'].entries()) {
    if (i) await p.getByText('+ Add stay', { exact: true }).click();
    const card = p.locator('.destination').nth(i);
    await card.locator('input:not([type=file])').fill(city);
    if (i)
      await card
        .getByRole('button', {
          name: ['', 'Flight', 'Car', 'Train', 'Walk', 'Ferry'][i],
          exact: true,
        })
        .click();
    if (i === 1) {
      await card.locator('input[type=file]').setInputFiles('web/public/icon-192.png');
      await card.locator('img').waitFor();
      await shot('phone');
    }
  }
  await p.click('[aria-label="Move up 6"]');
  await p.click('[aria-label="Remove destination 5"]');
  await p.click('#submit-import');
  await p.waitForSelector('#dialog', { state: 'hidden', timeout: 25000 }).catch(async (e) => {
    console.log(await p.innerText('#form-error'));
    throw e;
  });
  await p.click('#itinerary-nav');
  await p.reload();
  await p.waitForSelector('.visit-photo');
  assert.equal(await p.locator('#stays li').count(), 5);
  await shot('itinerary');
  await p.click('[data-edit="1"]');
  await p.waitForSelector('.destination img');
  await p.click('#close-dialog');
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.click('#film-nav');
  await p.click('#settings');
  await p.click('[data-panel=timing]');
  await p.fill('#duration', '6');
  await p.selectOption('#fps', '30');
  await p.fill('#outro', '1');
  await p.click('#film-editor [type=submit]');
  await p.click('#export');
  await p.click('#start-export');
  await p.waitForSelector('#save-film', { timeout: 120000 });
  const d = p.waitForEvent('download');
  await p.click('#save-film');
  await (await d).saveAs('exports/manual.mp4');
  console.log('Manual route passed');
} finally {
  await b.close();
  await server.close();
}
