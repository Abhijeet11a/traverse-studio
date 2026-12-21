import { createServer } from 'vite';
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
const server = await createServer({
  server: { hmr: false, watch: null, host: '127.0.0.1', port: 0 },
});
await server.listen();
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  page.on('console', (m) => {
    if (m.type() === 'log' || m.type() === 'error') console.log(m.text());
  });
  page.on('pageerror', console.error);
  const workers = [];
  page.on('worker', (w) => workers.push(w));
  await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' });
  const result = await page.evaluate(async () => {
    const { exportVideo } = await import('/src/render/videoExporter.js');
    const { readProject } = await import('/src/ui/project.js');
    const { loadMapAssets } = await import('/src/render/mapRenderer.js');
    const { stays, settings } = readProject();
    const assets = await loadMapAssets();
    const cfg = { ...settings, duration: 4, outro: 1, fps: 30 };
    const start = performance.now();
    let prev = start,
      maxLag = 0;
    const timer = setInterval(() => {
      const t = performance.now();
      maxLag = Math.max(maxLag, t - prev - 16);
      prev = t;
    }, 16);
    const stages = [],
      progress = [];
    const blob = await exportVideo(stays, cfg, {
      assets,
      onStage: (s) => {
        stages.push(s);
        console.log(s);
      },
      onProgress: (f) => {
        if (!f) console.log('start', performance.now() - start);
        progress.push(f);
      },
    });
    clearInterval(timer);
    const elapsed = performance.now() - start;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'film.mp4';
    link.id = 'download-benchmark';
    link.textContent = 'download';
    document.body.prepend(link);
    const video = document.createElement('video');
    video.src = link.href;
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = reject;
    });
    return {
      elapsed,
      maxLag,
      stages,
      progress,
      width: video.videoWidth,
      height: video.videoHeight,
      duration: video.duration,
    };
  });
  const download = page.waitForEvent('download');
  await page.locator('#download-benchmark').evaluate((a) => a.click());
  const film = await download;
  const frames = execFileSync(ffmpeg.path, [
    '-loglevel',
    'error',
    '-i',
    await film.path(),
    '-vf',
    'scale=54:96',
    '-pix_fmt',
    'gray',
    '-f',
    'rawvideo',
    '-',
  ]);
  const { progress, ...stats } = result;
  console.log(stats, 'workers', workers.length, 'frames', frames.length / (54 * 96));
  assert.equal(frames.length, 150 * 54 * 96);
  for (let i = 0; i < frames.length; i += 54 * 96) {
    const p = frames.subarray(i, i + 54 * 96);
    assert.ok(Math.max(...p) - Math.min(...p) > 35, 'blank frame');
  }
  assert.equal(progress.at(-1), 1);
  assert.equal(stats.width, 1080);
  assert.equal(stats.height, 1920);
  assert.equal(stats.duration, 5);
  assert.equal(stats.stages.length, 1, 'Worker should finish without a foreground retry');
  assert.ok(progress.every((value, i) => i === 0 || value >= progress[i - 1]));
  const aborted = await page.evaluate(async () => {
    const { exportVideo } = await import('/src/render/videoExporter.js');
    const { stays, settings } = (await import('/src/ui/project.js')).readProject();
    const controller = new AbortController();
    try {
      await exportVideo(stays, settings, {
        signal: controller.signal,
        onProgress: () => controller.abort(),
      });
    } catch (error) {
      return error.name;
    }
  });
  assert.equal(aborted, 'AbortError');
  const fallback = await page.evaluate(async () => {
    const { exportVideo } = await import('/src/render/videoExporter.js');
    const { stays, settings } = (await import('/src/ui/project.js')).readProject();
    const stages = [];
    window.VideoEncoder = undefined;
    const blob = await exportVideo(
      stays,
      { ...settings, duration: 0.1, fps: 30 },
      { onStage: (s) => stages.push(s) },
    );
    return { type: blob.type, size: blob.size, stages };
  });
  assert.ok(fallback.size > 0);
  assert.equal(fallback.type, 'video/mp4');
  assert.match(fallback.stages[0], /software/);

  assert.ok(
    workers.some((w) => w.url().includes('exportWorker')),
    'Expected isolated renderer',
  );
} finally {
  await browser.close();
  await server.close();
}
