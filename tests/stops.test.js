import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTimeline, normalizeStays } from '../web/src/core/timelineParser.js';
import {
  localFor,
  pointKey,
  stayKey,
  selectedFor,
  pruneSelections,
} from '../web/src/core/landmarks.js';
import { createCameraTimeline } from '../web/src/core/cameraChoreographer.js';
import { updateStay } from '../web/src/ui/project.js';

const parse = (semanticSegments, options) =>
  parseTimeline(JSON.stringify({ semanticSegments }), options);
const time = (m) => new Date(Date.UTC(2026, 0, 1, 0, m)).toISOString();
const visit = ([lat, lng], start, end, semanticType) => ({
  startTime: time(start),
  endTime: time(end),
  visit: { topCandidate: { placeLocation: { lat, lng }, semanticType } },
});
const train = (a, b) => ({
  startTime: time(a),
  endTime: time(b),
  activity: { topCandidate: { type: 'IN_TRAIN' } },
});
const paris = [48.8566, 2.3522],
  berlin = [52.52, 13.405],
  versailles = [48.8049, 2.1204];
const names = (rows) => rows.map((r) => r.placeName);

test('rail legs, transfers, moving samples and too-short visits never become cities or sights', async () => {
  const path = Array.from({ length: 900 }, (_, i) => ({
    point: { lat: 48 + i / 500, lng: 2 + i / 100 },
    time: time(80 + i / 60),
  }));
  const rows = await parse([
    visit(paris, 0, 60),
    train(60, 140),
    visit([48.8583, 2.2944], 80, 110),
    visit([50.94, 6.96], 140, 170),
    train(170, 300),
    visit(berlin, 301, 315),
    { timelinePath: path },
  ]);
  assert.deepEqual(names(rows), ['Paris']);
  assert.equal(rows[0].visits, undefined);
  assert.equal(rows[0].recordedMs, 60 * 60000);
  await assert.rejects(parse([{ timelinePath: path }]), /stationary/);
  await assert.rejects(parse([train(0, 20), visit(paris, 2, 19)]), /stationary/);
  await assert.rejects(parse([visit(paris, -720, 14)]), /stationary/);
  assert.equal((await parse([visit(paris, -720, 15)])).length, 1);
});
test('legacy GPS fallback requires stationary, reliable and consistently timed samples', async () => {
  const raw = (minutes) =>
    minutes.map((m, i) => ({ position: { lat: 35.68 + i * 0.0001, lng: 139.69, time: time(m) } }));
  const points = raw([0, 8, 16]);
  assert.equal((await parse(points)).length, 1);
  await assert.rejects(parse([...points, train(0, 20)]), /stationary/);
  await assert.rejects(parse([...points, train(9, 12)]), /stationary/);
  await assert.rejects(parse(raw([0, 8, 60])), /stationary/);
  await assert.rejects(parse(raw([0, 0, 15])), /stationary/);
  points[1].position.accuracyMeters = 1000;
  await assert.rejects(parse(points), /stationary/);
  await assert.rejects(
    parse([
      {
        startTime: time(0),
        endTime: time(18),
        timelinePath: raw([0, 9, 18]).map((p) => ({ point: p.position })),
      },
    ]),
    /No valid locations/,
  );
});
test('the dominant city wins globally and a return trip has independent local choices', async () => {
  const rows = await parse([
    visit(versailles, 30, 60),
    visit(paris, 70, 170),
    visit(versailles, 180, 225),
    visit(paris, 240, 300),
    visit(berlin, 400, 500),
    visit(paris, 600, 800),
    visit(versailles, 840, 900),
  ]);
  assert.deepEqual(names(rows), ['Paris', 'Berlin', 'Paris']);
  assert.equal(rows[0].recordedMs, 235 * 60000);
  const first = rows[0],
    point = first.outings[0];
  assert.equal(point.count, 2);
  assert.equal(point.until - point.from, 45 * 60000);
  assert.deepEqual(normalizeStays(rows), rows);
  const settings = { year: 2026, outings: {} };
  assert.deepEqual(createCameraTimeline(rows, settings).segments[0].picks, []);
  settings.outings[stayKey(first)] = [pointKey(point)];
  const segments = createCameraTimeline(rows, settings).segments;
  assert.deepEqual(segments[0].picks, [point]);
  assert.ok(segments[0].city.span < 1);
  assert.deepEqual(segments[2].picks, []);
  assert.deepEqual(selectedFor({ ...settings, nearby: true }, first), []);
  const moved = updateStay(rows, 0, { ...first, lat: 49 }, 2026);
  assert.equal(moved[0].outings, undefined);
  pruneSelections(settings, moved);
  assert.deepEqual(settings.outings, {});
  assert.deepEqual(localFor(settings, first), []);
});
test('public city centres on opposite sides of district borders are resolved independently', async () => {
  const howrah = [22.62, 88.34],
    town = [22.5894, 88.4748];
  const rows = await parse([
    visit([22.5726, 88.3639], 0, 22),
    visit(howrah, 60, 2000, 'INFERRED_HOME'),
    visit(town, 2020, 2200),
    visit(howrah, 2230, 4000),
    visit([28.58, 77.33], 5000, 7000),
    visit([28.66535, 77.43915], 7200, 9300),
  ]);
  assert.deepEqual(names(rows), ['Howrah', 'Noida', 'Ghaziabad']);
  assert.deepEqual(
    rows[0].outings.map((o) => o.area),
    ['Kolkata', 'New Town'],
  );
  assert.deepEqual(normalizeStays(rows, { radiusKm: 0 }), rows);
});
test('a structured city label wins over a nearby centre and private home labels stay hidden', async () => {
  const first = visit(paris, 0, 400);
  first.visit.topCandidate.placeLocation.city = 'Recorded city';
  const [row] = await parse([first, visit(versailles, 410, 440, 'INFERRED_HOME')]);
  assert.equal(row.placeName, 'Recorded city');
  assert.equal(row.outings, undefined);
});
