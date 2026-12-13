export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;

export function exportTiming({ year = 2026, duration = 24, fps = 60, outro = 0 } = {}) {
  if (!Number.isInteger(year) || year < 1 || year > 9998) {
    throw new RangeError('Choose a calendar year between 1 and 9998.');
  }
  if (fps !== 30 && fps !== 60) throw new RangeError('Choose 30 or 60 frames per second.');
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(outro) || outro < 0) {
    throw new RangeError('Enter a positive timeline length and a nonnegative outro.');
  }
  const mainFrames = duration * fps;
  const outroFrames = outro * fps;
  for (const count of [mainFrames, outroFrames]) {
    if (!Number.isSafeInteger(Math.round(count)) || Math.abs(count - Math.round(count)) > 1e-7) {
      throw new RangeError('Each duration must contain a whole number of video frames.');
    }
  }
  if (Math.round(mainFrames) < 1) throw new RangeError('The timeline needs at least one frame.');
  return { year, duration, fps, outro, frames: Math.round(mainFrames) + Math.round(outroFrames) };
}

// WebCodecs timestamps are integers in microseconds. Adjacent frame boundaries
// share the same rounding, so the duration of 1440 frames is exactly 24 seconds.
export function frameTiming(index, fps) {
  const timestamp = Math.round((index * 1_000_000) / fps);
  const nextTimestamp = Math.round(((index + 1) * 1_000_000) / fps);
  return { timestamp, duration: nextTimestamp - timestamp };
}
