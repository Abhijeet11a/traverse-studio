import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DAY_MS,
  daysInMonth,
  frameTimestamp,
  monthStart,
  timestampToVideoTime,
  videoTimeToTimestamp,
} from '../web/src/core/timeMath.js';

const near = (actual, expected, epsilon = 1e-11) =>
  assert.ok(Math.abs(actual - expected) < epsilon, actual + ' vs ' + expected);

test('January 1 and the exclusive year end map to the video endpoints', () => {
  assert.equal(timestampToVideoTime('2026-01-01T00:00:00Z', 2026), 0);
  assert.equal(timestampToVideoTime('2027-01-01T00:00:00Z', 2026), 24);
  const lastMs = timestampToVideoTime('2026-12-31T23:59:59.999Z', 2026);
  near(24 - lastMs, 2 / (31 * DAY_MS));
  assert.equal(videoTimeToTimestamp(24, 2026), Date.UTC(2027, 0, 1));
});

test('each month receives exactly two seconds and every day within it has equal duration', () => {
  for (const year of [1900, 2000, 2024, 2026, 2100]) {
    for (let m = 0; m < 12; m++) {
      const start = monthStart(year, m),
        days = daysInMonth(year, m + 1);
      assert.equal(timestampToVideoTime(start, year), m * 2);
      assert.equal(timestampToVideoTime(monthStart(year, m + 1), year), m * 2 + 2);
      assert.equal(videoTimeToTimestamp(m * 2, year), start);
      for (let d = 0; d < days; d++) {
        const t0 = timestampToVideoTime(start + d * DAY_MS, year);
        const t1 = timestampToVideoTime(start + (d + 1) * DAY_MS, year);
        near(t1 - t0, 2 / days);
        assert.ok(t1 > t0);
        const noon = timestampToVideoTime(start + (d + 0.5) * DAY_MS, year);
        near(noon, (t0 + t1) / 2);
      }
    }
  }
  assert.deepEqual(
    [1900, 2000, 2024, 2026, 2100].map((y) => daysInMonth(y, 2)),
    [28, 29, 29, 28, 28],
  );
});

test('all 1440 frames map directly to their month and day, independent of earlier frames', () => {
  for (const year of [2024, 2026]) {
    let previous = -Infinity;
    for (let k = 0; k < 1440; k++) {
      const m = Math.floor(k / 120),
        offset = k % 120,
        days = daysInMonth(year, m + 1);
      const expected = new Date(Date.UTC(year, m, 1) + Math.round((offset * days * DAY_MS) / 120));
      const ms = frameTimestamp(k, { year, duration: 24, fps: 60 });
      assert.equal(ms, expected.getTime());
      assert.equal(new Date(ms).getUTCDate(), Math.floor((offset * days) / 120) + 1);
      assert.ok(ms > previous);
      previous = ms;
      near(timestampToVideoTime(ms, year), k / 60);
    }
    assert.equal(new Date(frameTimestamp(1440, { year, duration: 24, fps: 60 })).getUTCFullYear(), year);
  }
});

test('timestamps including fractional days and month boundaries round-trip to the millisecond', () => {
  for (const year of [2024, 2026]) {
    for (const duration of [12, 24, 36, 60]) {
      for (let m = 0; m < 12; m++) {
        for (const offset of [
          0,
          1,
          70_073,
          DAY_MS - 1,
          11 * DAY_MS + 12345,
          daysInMonth(year, m + 1) * DAY_MS - 1,
        ]) {
          const stamp = monthStart(year, m) + offset;
          assert.equal(
            videoTimeToTimestamp(timestampToVideoTime(stamp, year, duration), year, duration),
            stamp,
          );
        }
      }
    }
  }
});

test('cross-month stays tile the year and their lengths telescope to the exact endpoint', () => {
  const endpoints = [
    '2026-01-01',
    '2026-01-22',
    '2026-02-09',
    '2026-03-03',
    '2026-05-22',
    '2026-07-13',
    '2026-07-16',
    '2026-10-18',
    '2027-01-01',
  ];
  const times = endpoints.map((stamp) => timestampToVideoTime(stamp, 2026));
  near(times[5] - times[4], 6 * 2 + (12 * 2) / 31 - (4 * 2 + (21 * 2) / 31));
  near(
    times.slice(1).reduce((sum, t, i) => sum + t - times[i], 0),
    24,
  );
});
