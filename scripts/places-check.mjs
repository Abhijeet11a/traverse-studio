import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

await mkdir('exports', { recursive: true });
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [390, 1366]) {
    const p = await browser.newPage({
      viewport: { width, height: 844 },
      serviceWorkers: 'block',
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(server.resolvedUrls.local[0]);
    await p.click('[data-start=manual]');
    const cards = p.locator('.destination');
    const input = (i) => cards.nth(i).locator('.field input');
    const save = () => p.click('#submit-import');
    const names = [
      'Ahemdabad',
      'New York',
      'New York City',
      'Mumbai',
      'Jaipur',
      'Varanasi',
      'Mumbai',
      'Howrah',
    ];
    for (const [i, name] of names.entries()) {
      if (i) await p.getByText('+ Add stay', { exact: true }).click();
      await input(i).fill(name);
      if (i === 1) {
        await cards.nth(i).locator('input[type=file]').setInputFiles('web/public/icon-192.png');
        await cards.nth(i).locator('img').waitFor();
      }
    }
    await cards.nth(7).getByRole('button', { name: 'Train', exact: true }).click();
    await save();
    const invalid = p.locator('.destination input[aria-invalid=true]:focus');
    await invalid.waitFor();
    assert.equal(await invalid.inputValue(), 'Howrah');
    assert.match(await p.innerText('#form-error'), /Destination 8.*Howrah/);
    assert.ok(await p.locator('#dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
    await p.screenshot({ path: 'exports/howrah-' + width + '.jpg' });
    await cards
      .nth(7)
      .getByRole('button', { name: /West Bengal/ })
      .click();
    await input(3).fill('Unknown XYZZZ');
    await save();
    await invalid.waitFor();
    assert.equal(await invalid.inputValue(), 'Unknown XYZZZ');
    assert.match(await p.innerText('#form-error'), /Destination 4.*Unknown XYZZZ/);
    await input(3).fill('Mumbaj');
    await cards
      .nth(3)
      .getByRole('button', { name: /Mumbai.*India/ })
      .click();
    assert.equal(await cards.count(), 8);
    assert.equal(await cards.nth(1).locator('img').count(), 1);
    assert.equal(await cards.nth(7).locator('[aria-pressed=true]').innerText(), 'Train');
    await save();
    await p.waitForSelector('#dialog', { state: 'hidden' });
    await p.click('#itinerary-nav');
    await p.reload();
    await p.waitForSelector('.visit-photo');
    await p.click('[data-edit="1"]');
    await cards.nth(7).waitFor();
    assert.deepEqual(
      await p.locator('.destination .field input').evaluateAll((els) => els.map((e) => e.value)),
      ['Ahmedabad', 'New York City', 'New York City', ...names.slice(3)],
    );
    assert.equal(await cards.nth(1).locator('[aria-pressed=true]').innerText(), 'Flight');
    assert.equal(await cards.nth(7).locator('[aria-pressed=true]').innerText(), 'Train');
    await save();
    await p.waitForSelector('#dialog', { state: 'hidden' });
    assert.deepEqual(errors, []);
    console.log(width, 'eight stays, validation, photo, modes, save and reopen passed');
    await p.close();
  }
} finally {
  await browser.close();
  await server.close();
}
