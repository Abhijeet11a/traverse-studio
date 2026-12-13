import assert from 'node:assert/strict';
import test from 'node:test';
import { buildFilm, detectTrips, tripChoices } from '../web/src/core/trips.js';
import { createCameraTimeline, getCameraAndAvatarState } from '../web/src/core/cameraChoreographer.js';
import { frameTimestamp, DAY_MS } from '../web/src/core/timeMath.js';
import { exportTiming } from '../web/src/render/exportSettings.js';

const cfg = { duration: 24, year: 2026, fps: 30, outro: 1 };
const cities = [
  ['London', 51.5, -0.13],
  ['Paris', 48.85, 2.35],
  ['Lyon', 45.76, 4.83],
  ['Paris', 48.856, 2.356],
  ['London', 51.51, -0.14],
  ['Oslo', 59.91, 10.75],
  ['London', 51.52, -0.15],
  ['Lisbon', 38.72, -9.13],
];
const days = ['01-01', '03-05', '03-07', '03-14', '03-16', '08-11', '08-16', '12-28'];
const stays = cities.map(([placeName, lat, lng], i) => ({
  placeName,
  lat,
  lng,
  start: new Date('2026-' + days[i]).toISOString(),
  end: new Date(days[i + 1] ? '2026-' + days[i + 1] : '2027-01-01').toISOString(),
}));
const trips = detectTrips(stays);
test('full year keeps all stays even when a saved custom trip is checked for a separate cut', () => {
  const year = 2026;
  const rows = Array.from({ length: 14 }, (_, i) => {
    const date = (n) => new Date(Date.UTC(year, 6, 16 + n)).toISOString();
    return {
      ...stays[i % stays.length],
      start: i === 0 ? '2026-01-01T00:00:00.000Z' : date(i),
      end: i === 13 ? '2027-01-01T00:00:00.000Z' : date(i + 1),
    };
  });
  const trip = { start: rows[1].start, end: rows[12].end, selected: true, custom: true, extra: 1 };
  const settings = { ...cfg, duration: 60, trips: [trip], filmScope: 'year', outro: 0 };
  const yearPlan = buildFilm(rows, settings);
  const normal = buildFilm(rows, { ...settings, trips: [] });
  assert.equal(yearPlan.rows.length, 14);
  assert.equal(yearPlan.cfg.duration, 72);
  assert.equal(yearPlan.count, 1);
  for (const [i, scene] of yearPlan.scenes.entries()) {
    const before = normal.scenes[i];
    assert.ok(
      Math.abs(scene.to - scene.from - (before.to - before.from) - (i > 0 && i < 13 ? cfg.fps : 0)) <
        1e-6,
    );
  }
  assert.equal(buildFilm(rows, { ...settings, filmScope: 'trips' }).rows.length, 12);
  assert.equal(buildFilm(rows, { ...settings, filmScope: undefined }).rows.length, 12);
  assert.equal(buildFilm(rows, { ...settings, trips: [{ ...trip, extra: 0 }] }).cfg.duration, 60);
});
test('recurring base yields 11-day round trip with a repeat city and one other trip, no open tail', () => {
  assert.deepEqual(
    trips.map((t) => [t.first, t.last, t.base]),
    [
      [1, 3, 'London'],
      [5, 5, 'London'],
    ],
  );
  assert.equal((Date.parse(trips[0].end) - Date.parse(trips[0].start)) / DAY_MS, 11);
  assert.deepEqual(detectTrips([stays[0], stays[1], stays.at(-1)]), []);
  assert.deepEqual(detectTrips([stays[0], { ...stays[1], lat: 51.54, lng: -0.13 }, stays[4]]), []);
  assert.deepEqual(detectTrips([stays[0], stays[1], { ...stays[4], lng: 90 }]), []);
  assert.equal(
    detectTrips([{ ...stays[0], lng: 179.99 }, stays[1], { ...stays[4], lng: -179.99 }]).length,
    1,
  );
});
test('year retiming adds seconds only to chosen stops and keeps scene, date and camera in sync', () => {
  for (const fps of [30, 60]) {
    const before = buildFilm(stays, { ...cfg, fps });
    const plan = buildFilm(stays, { ...cfg, fps, trips: [{ ...trips[0], extra: 2 }] });
    assert.equal(plan.limited, false);
    assert.equal(plan.cfg.duration, 30);
    assert.equal(exportTiming(plan.cfg).frames, 31 * fps);
    assert.equal(before.cfg.clock, undefined);
    for (const frame of [0, fps, 11 * fps, 17 * fps, 23 * fps]) {
      const shifted = frame < 2 * fps ? frame : frame + 6 * fps;
      assert.equal(frameTimestamp(frame, before.cfg), frameTimestamp(shifted, plan.cfg));
    }
    const timeline = createCameraTimeline(plan.rows, plan.cfg);
    for (const [i, s] of plan.scenes.entries()) {
      const old = before.scenes[i];
      assert.ok(
        Math.abs(s.to - s.from - (old.to - old.from) - (i >= 1 && i <= 3 ? 2 * fps : 0)) < 1e-6,
      );
      const frame = plan.seekFrame(i);
      assert.equal(getCameraAndAvatarState(frame / fps, timeline).index, i);
      const ms = frameTimestamp(frame, plan.cfg);
      assert.ok(ms >= s.start && ms < s.end);
    }
  }
});
test('a trip uses its whole runtime, excludes home, and freezes on the last away day in the outro', () => {
  const original = JSON.stringify(stays);
  const plan = buildFilm(stays, { ...cfg, trips: [{ ...trips[0], selected: true }] });
  assert.deepEqual(plan.indices, [1, 2, 3]);
  assert.equal(plan.seekFrame(0), null);
  assert.deepEqual(
    plan.scenes.map((s) => s.to - s.from),
    [240, 240, 240],
  );
  assert.equal(frameTimestamp(0, plan.cfg), Date.parse(stays[1].start));
  assert.equal(frameTimestamp(745, plan.cfg), Date.parse(stays[3].end) - 1);
  assert.equal(JSON.stringify(stays), original);
});
test('separate trips cut across omitted dates and never animate a fictitious connecting leg', () => {
  const plan = buildFilm(stays, {
    ...cfg,
    trips: trips.map((t, i) => ({ ...t, selected: true, extra: i ? 2 : 1 })),
  });
  assert.equal(plan.cfg.duration, 29);
  assert.deepEqual(plan.indices, [1, 2, 3, 5]);
  const tl = createCameraTimeline(plan.rows, plan.cfg);
  assert.equal(tl.segments[2].budget.travel, 0);
  assert.equal(plan.rows[3].cutBefore, true);
  assert.equal(frameTimestamp(plan.scenes[3].from, plan.cfg), Date.parse(stays[5].start));
  assert.equal(plan.seekFrame(4), null);
});
test('custom single stop overrides a proposed range, missing boundaries cannot target unrelated stays', () => {
  const trip = { start: stays[2].start, end: stays[2].end, custom: true, selected: true };
  const settings = { ...cfg, trips: [trip] };
  assert.deepEqual(
    tripChoices(stays, settings).map((t) => t.first),
    [2, 5],
  );
  assert.deepEqual(buildFilm(stays, settings).indices, [2]);
  assert.equal(buildFilm(stays.slice(3), settings).limited, false);
  assert.equal(buildFilm([], settings).rows.length, 0);
});
