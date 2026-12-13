import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { createServer, preview } from 'vite';

// Exercise Vite's development JSON transform as well as the compiled worker.
const fixture = {
  name: 'Timeline.json',
  mimeType: 'application/json',
  buffer: Buffer.from(
    JSON.stringify({
      semanticSegments: [
        {
          startTime: '2026-01-02T00:00:00Z',
          endTime: '2026-01-02T06:00:00Z',
          visit: { topCandidate: { placeLocation: { lat: 22.62, lng: 88.34 } } },
        },
      ],
    }),
  ),
};

const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  for (const dev of [true, false]) {
    const options = { host: '127.0.0.1', port: 0 };
    const server = dev ? await createServer({ server: options }) : await preview({ preview: options });
    try {
      if (dev) await server.listen();
      const page = await browser.newPage();
      await page.goto(server.resolvedUrls.local[0] + '#itinerary');
      await page.click('#import');
      await page.setInputFiles('#file', fixture);
      await page.fill('#import-year', '2026');
      await page.fill('#radius', '25');
      await page.click('#submit-import');
      await page.waitForFunction(
        () =>
          !document.querySelector('#dialog').open || document.querySelector('#form-error')?.textContent,
      );
      assert.equal(await page.locator('#form-error').textContent(), '');
      assert.equal(await page.locator('#stays .place-link b').innerText(), 'Howrah');
      console.log(dev ? 'Development upload passed' : 'Production upload passed');
      await page.close();
    } finally {
      await server.close();
    }
  }
} finally {
  await browser.close();
}
