import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { preview } from 'vite';
const live = process.argv.includes('--live');
const server = live ? null : await preview({ preview: { host: '127.0.0.1', port: 0 } });
const b = await chromium.launch({ channel: 'chrome' });
try {
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  p.setDefaultTimeout(18000);
  const requests = [];
  p.on('request', (r) => {
    if (r.url().startsWith('https://geocoding-api.open-meteo.com/')) requests.push(r.url());
  });
  await p.goto(live ? 'https://traverse-studio.web.app/' : server.resolvedUrls.local[0]);
  await p.click('[data-start=manual]');
  const row = p.locator('.destination').first();
  const field = row.locator('.field input');
  const search = () => row.locator('.city-search').click();
  await field.fill('McLeod Ganj');
  await search();
  await row.locator('.city-choices p').filter({ hasNotText: 'Searching' }).waitFor();
  console.log(await row.locator('.city-choices').innerText());
  const pick = row.getByRole('button', { name: /McLeod Ganj.*Himachal Pradesh/ });
  await pick.waitFor();
  await p.screenshot({ path: 'exports/search-' + (live ? 'live' : 'local') + '.jpg' });
  await search();
  await pick.click();
  assert.equal(requests.length, 1);
  assert.equal(new URL(requests[0]).searchParams.get('name'), 'McLeod Ganj');
  await p.getByText('+ Add stay', { exact: true }).click();
  const next = p.locator('.destination').nth(1);
  await next.locator('.field input').fill('Test @ 12, 45');
  await next.locator('.city-search').click();
  await next.getByText(/without coordinates/).waitFor();
  assert.equal(requests.length, 1);
  await next.locator('.field input').fill('Ahemdabad');
  await p.click('#submit-import');
  await p.waitForSelector('#dialog', { state: 'hidden' });
  await p.click('#itinerary-nav');
  await p.reload();
  await p.locator('#stays').getByText('McLeod Ganj', { exact: true }).first().waitFor();
  assert.equal(requests.length, 1);
  console.log('Online lookup, cache, coordinate guard, save and reload passed');
} finally {
  await b.close();
  await server?.close();
}
