import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import softwareEncoderUrl from 'h264-mp4-encoder/embuild/dist/h264-mp4-encoder.web.js?url';
import { loadMapAssets, renderFrame } from './mapRenderer.js';
import { exportTiming, frameTiming, VIDEO_HEIGHT, VIDEO_WIDTH } from './exportSettings.js';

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

async function createNativeWriter({ fps, frames }) {
  if (!globalThis.VideoEncoder || !globalThis.VideoFrame) return null;
  const level = fps === 60 ? '2a' : '28';
  for (const profile of ['4200', '4d00', '6400']) {
    const config = {
      codec: 'avc1.' + profile + level,
      width: VIDEO_WIDTH,
      height: VIDEO_HEIGHT,
      framerate: fps,
      bitrate: fps === 60 ? 12_000_000 : 8_000_000,
      // Prevent B-frame reordering: each sample has the supplied frame index.
      latencyMode: 'realtime',
      avc: { format: 'avc' },
    };
    const { supported } = await VideoEncoder.isConfigSupported(config);
    if (!supported) continue;
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: { codec: 'avc', width: VIDEO_WIDTH, height: VIDEO_HEIGHT, frameRate: fps },
      fastStart: { expectedVideoChunks: frames },
    });
    let error,
      chunks = 0;
    const encoder = new VideoEncoder({
      output(chunk, meta) {
        try {
          muxer.addVideoChunk(chunk, meta);
          chunks++;
        } catch (cause) {
          error = cause;
        }
      },
      error(cause) {
        error = cause;
      },
    });
    try {
      encoder.configure(config);
    } catch {
      if (encoder.state !== 'closed') encoder.close();
      continue;
    }
    return {
      async write(canvas, index) {
        if (error) throw error;
        // Copy a complete CPU-backed frame before the canvas is repainted. Some
        // GPU-backed canvases lose their texture while the encoder is queued.
        const pixels = canvas.getContext('2d').getImageData(0, 0, VIDEO_WIDTH, VIDEO_HEIGHT);
        const frame = new VideoFrame(pixels.data, {
          format: 'RGBA',
          codedWidth: VIDEO_WIDTH,
          codedHeight: VIDEO_HEIGHT,
          ...frameTiming(index, fps),
        });
        try {
          encoder.encode(frame, { keyFrame: index % (2 * fps) === 0 });
        } finally {
          frame.close();
        }
        // A flush drains backpressure. No source frame can be skipped.
        if (encoder.encodeQueueSize >= 10) await encoder.flush();
      },
      async finish() {
        await encoder.flush();
        if (error) throw error;
        if (chunks !== frames)
          throw new Error('The native encoder returned an incomplete frame sequence.');
        muxer.finalize();
        return new Blob([target.buffer], { type: 'video/mp4' });
      },
      close() {
        if (encoder.state !== 'closed') encoder.close();
      },
    };
  }
  return null;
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

// Yield to input and progress paints; elapsed wall time never controls animation.
function yieldToUI() {
  if (globalThis.scheduler?.yield) return scheduler.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function exportVideo(stays, settings, { assets, signal, onProgress = () => {} } = {}) {
  if (!stays?.length) throw new Error('Add a stay before exporting.');
  signal?.throwIfAborted();
  const timing = { ...settings, ...exportTiming(settings) };
  const map = assets ?? (await loadMapAssets());
  const canvas = document.createElement('canvas');
  canvas.width = VIDEO_WIDTH;
  canvas.height = VIDEO_HEIGHT;
  const context = canvas.getContext('2d', { willReadFrequently: true });

  async function encode(writer) {
    try {
      onProgress(0);
      for (let index = 0; index < timing.frames; index++) {
        signal?.throwIfAborted();
        renderFrame(canvas, stays, timing, index, map);
        if (context.isContextLost?.()) throw new Error('Video canvas unavailable. Restart the export.');
        await writer.write(canvas, index);
        onProgress((index + 1) / (timing.frames + 1));
        if (index % 4 === 0) await yieldToUI();
      }
      signal?.throwIfAborted();
      const result = await writer.finish();
      signal?.throwIfAborted();
      onProgress(1);
      return result;
    } finally {
      writer.close();
    }
  }

  try {
    // Hardware encoders can pass capability checks and still fail to initialize
    // or silently discard a frame under load. Retry from frame zero in software.
    try {
      const native = await createNativeWriter(timing);
      if (native) return await encode(native);
    } catch (error) {
      signal?.throwIfAborted();
      if (error?.name === 'AbortError') throw error;
    }
    signal?.throwIfAborted();

    return await encode(await createSoftwareWriter(timing));
  } finally {
    canvas.width = canvas.height = 1;
  }
}
