import { spawn } from 'node:child_process';
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
await mkdir('exports', { recursive: true });
// Optionally compare an untouched baseline build copied to exports/baseline-dist.
const baseline = process.argv[2] === 'baseline';
const server = await preview({
  build: { outDir: baseline ? '../exports/baseline-dist' : '../dist' },
  preview: { host: '127.0.0.1', port: 0 },
});
const browser = await chromium.launch({ channel: 'chrome' });
const url = server.resolvedUrls.local[0],
  label = baseline ? 'baseline' : 'after';
let monitor;
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  page.on('pageerror', console.error);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.screenshot({ path: 'exports/' + label + '-home.png' });
  await page.click('#explore');
  await page.waitForSelector('#settings:enabled');
  await page.waitForTimeout(450);
  await page.screenshot({ path: 'exports/' + label + '-studio.png' });
  await page.click('#settings');
  await page.click('[data-panel=timing]');
  await page.fill('#duration', '4');
  await page.selectOption('#fps', '30');
  await page.fill('#outro', '1');
  await page.click('#film-editor [type=submit]');
  await page.click('#export');
  console.log(await page.locator('.summary-list').innerText());
  async function probe(n) {
    const times = [];
    for (let i = 0; i < n; i++) {
      let t = performance.now();
      const r = await fetch(url);
      await r.text();
      if (!r.ok) throw Error(r.status);
      times.push(performance.now() - t);
      await new Promise((r) => setTimeout(r, 50));
    }
    return times.sort((a, b) => a - b)[Math.ceil(n * 0.95) - 1];
  }
  console.log('idle p95', await probe(20));
  await page.evaluate(() => {
    let last = performance.now();
    window.lag = 0;
    setInterval(() => {
      let t = performance.now();
      lag = Math.max(lag, t - last - 16);
      last = t;
    }, 16);
  });
  const cdp = await browser.newBrowserCDPSession();
  const cpu = async () => (await cdp.send('SystemInfo.getProcessInfo')).processInfo;
  const initial = await cpu();
  if (process.platform === 'win32')
    monitor = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        '1..180 | ForEach-Object { (Get-Process -Id ' +
          initial.map((p) => p.id).join(',') +
          ' -ErrorAction SilentlyContinue | Measure-Object WorkingSet64 -Sum).Sum; Start-Sleep -Milliseconds 250 }',
      ],
      { windowsHide: true },
    );
  let samples = '';
  monitor?.stdout.on('data', (d) => (samples += d));
  let start = performance.now();
  await page.click('#start-export');
  const load = probe(20);
  await page.waitForSelector('#save-film', { timeout: 120000 });
  console.log(
    'ms',
    performance.now() - start,
    'lag',
    await page.evaluate(() => lag),
    'load p95',
    await load,
  );

  const final = await cpu();
  console.log(
    'CPU seconds',
    final.reduce(
      (sum, p) => sum + p.cpuTime - (initial.find((i) => i.id === p.id)?.cpuTime || 0),
      0,
    ),
    'working set MiB',
    samples ? Math.max(...samples.trim().split(/\s+/).map(Number)) / 1048576 : 'unavailable',
  );
  const d = page.waitForEvent('download');
  await page.click('#save-film');
  await (await d).saveAs('exports/' + label + '.mp4');
} finally {
  monitor?.kill();
  await browser.close();
  await server.close();
}
