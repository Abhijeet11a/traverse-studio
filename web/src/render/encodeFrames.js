import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { renderFrame } from './mapRenderer.js';
import { frameTiming, VIDEO_HEIGHT, VIDEO_WIDTH } from './exportSettings.js';

export async function createNativeWriter({ fps, frames }) {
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
    // Driver discovery can block for several seconds. Keep hardware selection
    // on responsive devices, but accept WebCodecs' software H.264 path when
    // available rather than waiting on a slow probe. Both use the same preset.
    const native = VideoEncoder.isConfigSupported(config);
    let timer;
    const fast = await Promise.race([
      native,
      new Promise((resolve) => {
        timer = setTimeout(resolve, 400);
      }),
    ]).finally(() => clearTimeout(timer));
    if (fast && !fast.supported) continue;
    if (!fast) {
      const software = { ...config, hardwareAcceleration: 'prefer-software' };
      if ((await VideoEncoder.isConfigSupported(software)).supported)
        config.hardwareAcceleration = 'prefer-software';
      else if (!(await native).supported) continue;
    }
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
        // Offscreen exports are CPU backed. VideoFrame snapshots the surface
        // before the next draw without a JS-side 8 MB readback per frame.
        const frame = new VideoFrame(canvas, frameTiming(index, fps));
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

// Yield to input and progress paints; elapsed wall time never controls animation.
function yieldToUI() {
  if (globalThis.scheduler?.yield) return scheduler.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

export async function encodeFrames(
  canvas,
  stays,
  timing,
  map,
  writer,
  { signal, onProgress, onStage },
  foreground,
) {
  try {
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('A video canvas is unavailable.');
    onProgress(0);
    for (let index = 0; index < timing.frames; index++) {
      signal?.throwIfAborted();
      renderFrame(canvas, stays, timing, index, map);
      if (context.isContextLost?.())
        throw new Error('Video canvas unavailable. Restart the export.');
      await writer.write(canvas, index);
      onProgress((index + 1) / (timing.frames + 1));
      if (foreground) await yieldToUI();
    }
    signal?.throwIfAborted();
    onStage('Finalizing MP4…');
    const result = await writer.finish();
    signal?.throwIfAborted();
    onProgress(1);
    return result;
  } finally {
    writer.close();
  }
}
