import assert from 'node:assert/strict';
import test from 'node:test';
import { exportTiming, frameTiming } from '../web/src/render/exportSettings.js';

test('the 60 fps output has no gaps or accumulated timestamp rounding', () => {
  const { frames, fps } = exportTiming({});
  assert.equal(frames, 1440);
  let end = 0;
  for (let i = 0; i < frames; i++) {
    const { timestamp, duration } = frameTiming(i, fps);
    assert.equal(timestamp, end);
    assert.ok(duration === 16_666 || duration === 16_667);
    end += duration;
  }
  assert.equal(end, 24_000_000);
});

test('a 30 fps finale adds frames after the complete calendar', () => {
  const timing = exportTiming({ duration: 24, fps: 30, outro: 2 });
  assert.equal(timing.frames, 780);
  assert.equal(frameTiming(720, 30).timestamp, 24_000_000);
});

test('export rejects values that cannot fit a frame-exact sequence', () => {
  for (const settings of [{ fps: 59 }, { duration: 0.001 }, { outro: -2 }, { year: NaN }]) {
    assert.throws(() => exportTiming(settings), RangeError);
  }
});
