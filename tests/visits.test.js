import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeStays, parseTimeline } from '../web/src/core/timelineParser.js';
import { matchVisit } from '../web/src/core/visits.js';
import { selectedFor, stayKey, sightId, pruneSelections } from '../web/src/core/landmarks.js';
import { updateStay } from '../web/src/ui/project.js';
const parse = (segments, options) => parseTimeline(JSON.stringify(segments), options);
const eiffel = { lat: 48.8583, lng: 2.2944 };
const stop = (day, candidate = {}, minutes = 45) => ({
  startTime: day + 'T10:00:00Z',
  endTime: day + 'T10:' + String(minutes).padStart(2, '0') + ':00Z',
  visit: { topCandidate: { placeLocation: eiffel, ...candidate } },
});
test('only recorded visits inside each stay appear, including merged points and duplicate guide entries', async () => {
  const rows = await parseTimeline(readFileSync('examples/visits.json', 'utf8'));
  assert.deepEqual(
    rows.map((s) => s.placeName),
    ['Paris', 'Rome', 'New Delhi', 'Tokyo'],
  );
  assert.deepEqual(
    rows.map((s) => s.visits.length),
    [2, 2, 2, 2],
  );
  assert.deepEqual(
    rows[0].visits.map((v) => v.name),
    ['La Tour Eiffel', 'Musée du Louvre'],
  );
  assert.equal(rows[0].visits[0].until - rows[0].visits[0].from, 2700000);
  assert.deepEqual(normalizeStays(rows), rows);
});
test('no synthetic visits for GPS, city entries, pass-throughs, short, vague or conflicting stops', async () => {
  const rows = await parse([
    { timestamp: '2026-01-01', ...eiffel },
    { startTime: '2026-01-02', timelinePath: [{ point: eiffel }] },
    stop('2026-01-03', {}, 4),
    stop('2026-01-04', { name: 'Nearby hotel' }),
    stop('2026-01-05', { probability: 0.3 }),
    stop('2026-01-06', { semanticType: 'HOME' }),
    stop('2026-01-07', { placeLocation: { ...eiffel, accuracy: 60 } }),
    {
      startTime: '2026-01-08',
      visit: { topCandidate: { placeLocation: eiffel } },
    },
    stop('2025-12-01'),
    { start: '2026-01-10', end: '2026-01-11', ...eiffel, visits: [eiffel] },
  ]);
  assert.equal(rows[0].visits, undefined);
  assert.equal((await parseTimeline('2026-01-01,,Paris,48.8583,2.2944'))[0].visits, undefined);
});
test('modern unnamed and legacy named visits match, ambiguous coordinate-only cases stay hidden', async () => {
  const [s] = await parse([
    stop('2026-01-01', {}, 5),
    {
      placeVisit: {
        location: {
          name: 'Musee du Louvre',
          latitudeE7: 488610900,
          longitudeE7: 23357500,
        },
        duration: { startTimestamp: '2026-02-01', endTimestamp: '2026-02-02' },
      },
    },
  ]);
  assert.deepEqual(
    s.visits.map((p) => p.named),
    [false, true],
  );
  const point = { lat: 0, lng: 0, evidence: { name: '' } };
  const venues = [
    { lat: 0, lng: 0, name: 'Arc' },
    { lat: 0, lng: 0.0003, name: 'Church' },
  ];
  assert.equal(matchVisit(point, venues, 0, 600000), undefined);
  assert.equal(matchVisit(point, venues.slice(1), 0, 600000), undefined);
});
test('50 km is a hard limit even with a large merge radius', async () => {
  const [s] = await parse([{ ...eiffel, lat: 48.3, start: '2026-01-01' }, stop('2026-01-02')], {
    radiusKm: 100,
  });
  assert.equal(s.visits, undefined);
});
test('selections survive reload but never leak across repeat stays or moved pins', async () => {
  const rows = await parse([
    stop('2026-01-01'),
    stop('2026-04-01', { placeLocation: { lat: 35.69, lng: 139.7 } }),
    stop('2026-07-01'),
  ]);
  const [first, , last] = rows;
  const settings = {
    nearby: true,
    landmarks: { [stayKey(first)]: [sightId(first.visits[0]), 'other'] },
  };
  assert.equal(selectedFor(settings, first).length, 1);
  assert.equal(selectedFor(settings, last).length, 0);
  const moved = updateStay(rows, 0, { ...first, lat: 48.9 }, 2026);
  assert.equal(moved[0].visits, undefined);
  pruneSelections(settings, moved);
  assert.equal(settings.nearby, false);
  assert.deepEqual(settings.landmarks, {});
});
