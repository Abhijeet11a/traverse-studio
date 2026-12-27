import { highlights, stayKey, sightId } from '../web/src/core/landmarks.js';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { demoJourney } from '../web/src/data/demo.js';
import { parseTimeline } from '../web/src/core/timelineParser.js';
import { styles } from '../web/src/render/styles.js';
import { renderFrame } from '../web/src/render/mapRenderer.js';
import { exportTiming, VIDEO_HEIGHT, VIDEO_WIDTH } from '../web/src/render/exportSettings.js';

const usage = `Usage: npm run export -- --sample --output recap.mp4
       npm run export -- --input Timeline.json --year 2026 --output recap.mp4

Options:
  --input FILE       Google Timeline JSON, Takeout JSON or a CSV itinerary
  --sample           Use the global demo journey
  --nearby           Include up to six Timeline-matched visits per stay
  --year YEAR        Calendar year (default 2026)
  --duration SEC     Main calendar duration (default 24)
  --outro SEC        Additional finale duration (default 0)
  --fps RATE         30 or 60 (default 60)
  --style NAME       earth, voyage, atlas, pulse, print or electric
  --title TEXT       Animated opening title
  --radius-km KM     City clustering radius (default 25)
  --output FILE      Destination (default traverse-recap-YEAR.mp4)

FFMPEG_PATH overrides the bundled FFmpeg executable. Existing output is preserved.`;

async function loadAssets() {
  const directory = new URL('../web/public/data/', import.meta.url);
  const world = JSON.parse(await readFile(new URL('map-world.json', directory), 'utf8'));
  const reliefPath = fileURLToPath(new URL('map-relief.jpg', directory));
  let relief;
  try {
    await access(reliefPath);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return { world, relief };
  }
  relief = await loadImage(reliefPath);
  return { world, relief, earth: await loadImage(fileURLToPath(new URL('earth.jpg', directory))) };
}

async function encode(stays, timing, output, assets) {
  const executable = process.env.FFMPEG_PATH || (await import('@ffmpeg-installer/ffmpeg')).default.path;
  const canvas = createCanvas(VIDEO_WIDTH, VIDEO_HEIGHT);
  const context = canvas.getContext('2d');
  const ffmpeg = spawn(
    executable,
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-f',
      'rawvideo',
      '-pixel_format',
      'rgba',
      '-video_size',
      VIDEO_WIDTH + 'x' + VIDEO_HEIGHT,
      '-framerate',
      String(timing.fps),
      '-i',
      'pipe:0',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-f',
      'mp4',
      '-n',
      output,
    ],
    { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true },
  );
  let diagnostics = '',
    startupError;
  ffmpeg.stderr.setEncoding('utf8');
  ffmpeg.stderr.on('data', (chunk) => {
    diagnostics = (diagnostics + chunk).slice(-4000);
  });
  // Capture errors from both the writing side and the process. Always wait for
  // the child to close before touching the partial output on Windows.
  ffmpeg.stdin.on('error', () => {});
  ffmpeg.on('error', (error) => {
    startupError = error;
  });
  const closed = new Promise((resolve) =>
    ffmpeg.once('close', (code, signal) => resolve({ code, signal })),
  );
  const cancel = () => ffmpeg.kill();
  process.once('SIGINT', cancel);
  process.once('SIGTERM', cancel);
  try {
    for (let index = 0; index < timing.frames; index++) {
      renderFrame(canvas, stays, timing, index, assets);
      const pixels = context.getImageData(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT).data;
      const buffer = Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength);
      // Await backpressure before reusing the canvas or allocating the next frame.
      await new Promise((resolve, reject) => {
        ffmpeg.stdin.write(buffer, (error) => (error ? reject(error) : resolve()));
      });
      if ((index + 1) % timing.fps === 0 || index + 1 === timing.frames) {
        process.stderr.write('Rendered ' + (index + 1) + '/' + timing.frames + ' frames\n');
      }
    }
    ffmpeg.stdin.end();
    const { code, signal } = await closed;
    if (code !== 0) throw new Error('FFmpeg exited with ' + (signal || code) + '.');
  } catch (error) {
    ffmpeg.stdin.destroy();
    ffmpeg.kill();
    await closed;
    throw new Error(diagnostics.trim() || startupError?.message || error.message, { cause: error });
  } finally {
    process.removeListener('SIGINT', cancel);
    process.removeListener('SIGTERM', cancel);
  }
}

async function main() {
  const { values: options } = parseArgs({
    options: {
      input: { type: 'string' },
      sample: { type: 'boolean' },
      nearby: { type: 'boolean' },
      year: { type: 'string' },
      duration: { type: 'string' },
      outro: { type: 'string' },
      fps: { type: 'string' },
      style: { type: 'string' },
      title: { type: 'string' },
      'radius-km': { type: 'string' },
      output: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (options.help) return console.log(usage);
  if (!!options.sample === !!options.input)
    throw new Error('Choose --sample or --input FILE.\n' + usage);
  const timing = exportTiming({
    year: Number(options.year ?? 2026),
    duration: Number(options.duration ?? 24),
    fps: Number(options.fps ?? 60),
    outro: Number(options.outro ?? 0),
  });
  timing.style = options.style ?? (options.sample ? 'voyage' : 'atlas');
  if (!Object.hasOwn(styles, timing.style)) throw new Error('Unknown film style.');
  timing.title = options.title ?? 'Year in motion';
  const radiusKm = Number(options['radius-km'] ?? 25);
  if (!Number.isFinite(radiusKm) || radiusKm < 0) throw new Error('Use a nonnegative --radius-km.');
  const output = resolve(options.output ?? 'traverse-recap-' + timing.year + '.mp4');
  try {
    await access(output);
    throw new Error('Output already exists: ' + output + '. Choose a new filename.');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const stays = options.sample
    ? demoJourney(timing.year)
    : await parseTimeline(await readFile(options.input, 'utf8'), {
        year: timing.year,
        radiusKm,
      });
  if (!stays.length) throw new Error('There are no stays in the selected year.');
  if (options.nearby) {
    if (!stays.some((s) => s.visits?.length))
      console.warn('No matching Timeline visits. No sights will be shown.');
    timing.landmarks = {};
    timing.nearby = true;
    for (const stay of stays)
      timing.landmarks[stayKey(stay)] = highlights(stay.visits || []).map(sightId);
  }
  const assets = await loadAssets();
  await mkdir(dirname(output), { recursive: true });
  const partial = output + '.' + randomUUID() + '.partial';
  try {
    await encode(stays, timing, partial, assets);
    await copyFile(partial, output, constants.COPYFILE_EXCL);
    console.log('Saved ' + output);
  } finally {
    await rm(partial, { force: true });
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
