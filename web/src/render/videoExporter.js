import softwareEncoderUrl from 'h264-mp4-encoder/embuild/dist/h264-mp4-encoder.web.js?url';
import { loadMapAssets } from './mapRenderer.js';
import { exportTiming, VIDEO_HEIGHT, VIDEO_WIDTH } from './exportSettings.js';
import { createNativeWriter, encodeFrames } from './encodeFrames.js';

let softwareEncoderReady;

function loadSoftwareEncoder() {
  if (!softwareEncoderReady) {
    softwareEncoderReady = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = softwareEncoderUrl;
      script.onload = () => resolve(globalThis.HME);
      script.onerror = () => {
        softwareEncoderReady = undefined;
        script.remove();
        reject(new Error('The bundled video encoder could not load. Reload the studio and retry.'));
      };
      document.head.append(script);
    });
  }
  return softwareEncoderReady;
}

async function createSoftwareWriter({ fps }) {
  const library = await loadSoftwareEncoder();
  const encoder = await library.createH264MP4Encoder();
  try {
    encoder.width = VIDEO_WIDTH;
    encoder.height = VIDEO_HEIGHT;
    encoder.frameRate = fps;
    encoder.speed = 7;
    encoder.quantizationParameter = 23;
    encoder.groupOfPictures = 2 * fps;
    encoder.initialize();
  } catch (error) {
    encoder.delete();
    throw error;
  }
  return {
    write(canvas) {
      const pixels = canvas.getContext('2d').getImageData(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
      encoder.addFrameRgba(pixels.data);
    },
    finish() {
      encoder.finalize();
      return new Blob([encoder.FS.readFile(encoder.outputFilename)], { type: 'video/mp4' });
    },
    close() {
      try {
        encoder.FS.unlink(encoder.outputFilename);
      } catch {
        /* No file before initialization completes. */
      }
      encoder.delete();
    },
  };
}

async function runWorker(stays, timing, map, { signal, onProgress, onStage }) {
  const earthMode = timing.style === 'earth' && map.earth;
  const relief = await createImageBitmap(earthMode ? map.earth : map.relief);
  let abort, worker;
  try {
    signal?.throwIfAborted();
    worker = new Worker(new URL('./exportWorker.js', import.meta.url), { type: 'module' });
    return await new Promise((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal?.addEventListener('abort', abort, { once: true });
      worker.onerror = worker.onmessageerror = () => reject(new Error('Worker unavailable.'));
      worker.onmessage = ({ data }) => {
        if (data.stage) onStage(data.stage);
        else if (data.blob) resolve(data.blob);
        else if (data.failed && data.started) resolve(null);
        else if (data.failed) reject(new Error('Worker unavailable.'));
        else onProgress(data.progress);
      };
      worker.postMessage(
        { stays, timing, map: earthMode ? { earth: relief, world: map.world } : { world: map.world, relief } },
        [relief],
      );
    });
  } finally {
    if (abort) signal?.removeEventListener('abort', abort);
    worker?.terminate();
    relief.close();
  }
}

export async function exportVideo(
  stays,
  settings,
  { assets, signal, onProgress = () => {}, onStage = () => {} } = {},
) {
  if (!stays?.length) throw new Error('Add a stay before exporting.');
  signal?.throwIfAborted();
  const timing = { ...settings, ...exportTiming(settings) };
  const map = assets ?? (await loadMapAssets());
  const options = { signal, onProgress, onStage };
  signal?.throwIfAborted();
  let retryNative = true;
  if (
    globalThis.Worker &&
    globalThis.OffscreenCanvas &&
    globalThis.VideoEncoder &&
    globalThis.createImageBitmap
  ) {
    try {
      const blob = await runWorker(stays, timing, map, options);
      if (blob) return blob;
      // An incomplete native stream must restart from frame zero in software.
      retryNative = false;
    } catch {
      signal?.throwIfAborted();
      onStage('Background encoder unavailable. Retrying on this page…');
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = VIDEO_WIDTH;
  canvas.height = VIDEO_HEIGHT;
  try {
    try {
      signal?.throwIfAborted();
      const native = retryNative && (await createNativeWriter(timing));
      if (native) return await encodeFrames(canvas, stays, timing, map, native, options, true);
    } catch (error) {
      signal?.throwIfAborted();
      if (error?.name === 'AbortError') throw error;
    }
    signal?.throwIfAborted();
    onStage('Using the software encoder…');
    return await encodeFrames(
      canvas,
      stays,
      timing,
      map,
      await createSoftwareWriter(timing),
      options,
      true,
    );
  } finally {
    canvas.width = canvas.height = 1;
  }
}
