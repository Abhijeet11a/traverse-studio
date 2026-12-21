import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';

// Real UI states are captured with a fresh sample project, never a personal profile.
await mkdir('exports', { recursive: true });
const server = await createServer({
  cacheDir: '../node_modules/.vite-showcase',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
});
await server.listen();
const url = server.resolvedUrls.local[0];
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const fps = 24,
  master = 'exports/Traverse-showcase-1080p.mp4';
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    colorScheme: 'light',
  });
  page.on('pageerror', console.error);
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.click('#explore');
  await page.locator('#settings:enabled').waitFor();
  await page.evaluate(() => document.fonts.ready);
  const shots = [];
  async function capture(selector = 'body') {
    shots.push(
      'data:image/png;base64,' +
        (await page.locator(selector).screenshot({ animations: 'disabled' })).toString('base64'),
    );
  }
  await capture();
  await page.click('#settings');
  await capture('#dialog');
  await page.click('[data-panel=timing]');
  await page.fill('#duration', '4');
  await page.selectOption('#fps', '30');
  await page.fill('#outro', '1');
  await capture('#dialog');
  await page.click('#film-editor [type=submit]');
  await page.click('#export');
  await capture('#dialog');
  await page.click('#start-export');
  await page.waitForSelector('#save-film', { timeout: 120000 });
  await page.locator('.result-video').evaluate(
    (v) =>
      new Promise((resolve) => {
        v.pause();
        v.controls = false;
        v.onseeked = () => resolve();
        v.currentTime = 1.4;
      }),
  );
  await page.waitForFunction(() => document.querySelector('.result-video').readyState >= 3);
  await capture('#dialog');
  const film = await page.locator('#save-film').evaluate((a) => a.href);
  const source = await page.evaluate(async (href) => {
    const file = await (await fetch(href)).blob();
    return new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.readAsDataURL(file);
    });
  }, film);
  console.log('Captured journey, editor and MP4');
  await page.route('**/stage.html', (r) =>
    r.fulfill({
      contentType: 'text/html',
      body: `<!doctype html><style>
@font-face{font-family:Geist;src:url(/fonts/geist.woff2)}
@font-face{font-family:Newsreader;src:url(/fonts/newsreader.woff2)}
body{margin:0;background:radial-gradient(ellipse at 73% 40%,#174747 0%,#09252d 46%,#06171d 82%);overflow:hidden;color:#fffaf0;font:500 32px Geist;perspective:2500px}
#stage{width:1920px;height:1080px;position:relative;overflow:hidden;perspective:2400px}
#orb{position:absolute;width:1080px;height:1080px;left:800px;top:0}
#brand{position:absolute;top:90px;left:120px;display:flex;align-items:center;gap:20px;font:650 46px Geist;letter-spacing:-2px}
#brand img{width:62px}
#copy{position:absolute;left:120px;top:392px;width:830px}
#tag{font-size:25px;letter-spacing:5px;color:#ffb477;text-transform:uppercase}
h1{font:480 115px/.98 Newsreader;letter-spacing:-5px;margin:40px 0 0}
em{color:#9be1ca}
#plate{position:absolute;left:760px;top:70px;width:1120px;height:940px;display:grid;place-items:center;transform-style:preserve-3d}
#plate>*{max-width:100%;max-height:930px;border-radius:24px;box-shadow:0 36px 100px #0007}
#plate img{width:100%;object-fit:contain}
#plate video{height:925px}
#rail{position:absolute;left:120px;bottom:93px;height:3px;background:#ffffff38;width:570px}
#rail div{height:100%;background:#ffb477;transform-origin:left}
</style><div id="stage"><div id="orb"></div><div id="brand"><img src="/traverse.svg">Traverse</div><div id="copy"><div id="tag"></div><h1></h1></div><div id="plate"></div><div id="rail"><div></div></div></div>`,
    }),
  );
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto(url + 'stage.html');
  await page.evaluate(
    async ({ shots, source }) => {
      const { mountGlobe } = await import('/src/globe.js');
      const orb = document.querySelector('#orb');
      const globe = mountGlobe(orb);
      const images = await Promise.all(
        shots.map(async (src) => {
          const img = new Image();
          img.src = src;
          await img.decode();
          return img;
        }),
      );
      const v = document.createElement('video');
      v.muted = true;
      v.src = source;
      await new Promise((res, rej) => {
        v.onloadeddata = res;
        v.onerror = rej;
      });
      const scenes = [
        [0, 'New York  /  Paris  /  Tokyo', 'Your travels,<br><em>in motion.</em>'],
        [3, '01   /   Journey', 'Follow<br><em>your route.</em>', images[0]],
        [5.8, '02   /   Film', 'Choose<br><em>your look.</em>', images[1]],
        [8, '03   /   Timing', 'Set<br><em>the pace.</em>', images[2]],
        [10, '04   /   Export', 'Make it<br><em>a film.</em>', images[3]],
        [11.8, '04   /   Export', 'Save your<br><em>MP4.</em>', images[4]],
        [13.6, '1080 × 1920   /   MP4', 'A year in<br><em>five seconds.</em>', v],
        [18.6, 'Traverse Studio', 'Where to<br><em>next?</em>'],
      ];
      const plate = document.querySelector('#plate'),
        copy = document.querySelector('#copy');
      const ease = (x) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;
      window.ready = () => globe.seek(0);
      window.paint = async (t) => {
        const index = scenes.findLastIndex(([s]) => s <= t);
        const [s, tag, headline, art] = scenes[index];
        const dt = t - s,
          out = index === scenes.length - 1 ? 1 : ease((scenes[index + 1][0] - t) / 0.36),
          enter = ease(dt / 0.7);
        const alpha = Math.min(out, ease((dt + 0.025) / 0.34));
        document.querySelector('#tag').textContent = tag;
        document.querySelector('h1').innerHTML = headline;
        copy.style.opacity = alpha;
        copy.style.transform = 'translateY(' + (1 - enter) * 48 + 'px)';
        document.querySelector('#brand').style.transform =
          'translateX(' + -48 * (1 - ease(t / 0.9)) + 'px)';
        document.querySelector('#rail div').style.transform = 'scaleX(' + t / 21 + ')';
        orb.style.opacity = art ? 0 : out;
        if (!art) {
          globe.seek(index === 0 ? dt : 2.8);
          orb.style.transform =
            'scale(' + (index === 0 ? 1 + 0.45 * (1 - ease(dt / 3)) : 0.94 + 0.06 * enter) + ')';
        }
        if (plate.firstChild !== art) plate.replaceChildren(...(art ? [art] : []));
        plate.style.opacity = alpha;
        plate.style.transform =
          'translate3d(' +
          80 * (1 - enter) +
          'px,0,' +
          -270 * (1 - enter) +
          'px) rotateY(' +
          (-17 * (1 - enter) - 3 + Math.min(dt, 3)) +
          'deg)';
        if (art === v) {
          await new Promise((resolve) => {
            v.onseeked = resolve;
            v.currentTime = Math.min(4.98, dt);
          });
        }
        await document.fonts.ready;
      };
    },
    { shots, source },
  );
  await page.waitForFunction(() => window.ready());
  await page.evaluate(() => window.paint(1));
  const encoder = spawn(
    ffmpeg.path,
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      String(fps),
      '-i',
      '-',
      '-c:v',
      'libx264',
      '-threads',
      '3',
      '-preset',
      'veryfast',
      '-crf',
      '15',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      master,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'], windowsHide: true },
  );
  const exit = once(encoder, 'exit');
  try {
    for (let frame = 0; frame < 21 * fps; frame++) {
      await page.evaluate((t) => window.paint(t), frame / fps);
      const jpg = await page.screenshot({ type: 'jpeg', quality: 96 });
      if (!encoder.stdin.write(jpg)) await once(encoder.stdin, 'drain');
      if (frame % 72 === 0) console.log('Rendered', frame / fps, 's');
    }
  } finally {
    encoder.stdin.end();
  }
  if ((await exit)[0] !== 0) throw Error('Master encode failed');
  const transcode = (...args) =>
    execFileSync(ffmpeg.path, ['-loglevel', 'error', '-y', '-i', master, ...args]);
  transcode(
    '-vf',
    'scale=1280:720',
    '-c:v',
    'libx264',
    '-threads',
    '3',
    '-crf',
    '21',
    '-preset',
    'fast',
    '-movflags',
    '+faststart',
    'web/public/showcase.mp4',
  );
  transcode('-ss', '2.5', '-vf', 'scale=1280:720', '-frames:v', '1', 'web/public/showcase.webp');
} finally {
  await browser.close();
  await server.close();
}
