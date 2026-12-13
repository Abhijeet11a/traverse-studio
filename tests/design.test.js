import test from 'node:test';
import assert from 'node:assert/strict';
import { demoJourney } from '../web/src/data/demo.js';
import { distanceKm } from '../web/src/data/gazetteer.js';
import { normalizeStays, parseTimeline } from '../web/src/core/timelineParser.js';
import { fitLocations } from '../web/src/core/cameraChoreographer.js';
import { polarLayout, traceLeg } from '../web/src/render/atlas.js';
import { selectedFor, localFor } from '../web/src/core/landmarks.js';

test('the demo is a continuous travel year with optional stops and no default choices', () => {
  for (const year of [2024, 2026]) {
    const stays = demoJourney(year);
    assert.deepEqual(stays, normalizeStays(stays, { year, radiusKm: 0 }));
    assert.equal(stays[3].end, new Date(Date.UTC(year + 1, 0, 1)).toISOString());
    assert.equal(Math.round(stays.slice(1).reduce((d, s, i) => d + distanceKm(stays[i], s), 0)), 26401);
    for (const [i, s] of stays.entries()) {
      if (i) assert.equal(s.start, stays[i - 1].end);
      assert.deepEqual(selectedFor({ nearby: true }, s), []);
      assert.deepEqual(localFor({}, s), []);
      for (const p of [...(s.visits || []), ...(s.outings || [])])
        assert.ok(p.from >= Date.parse(s.start) && p.until <= Date.parse(s.end) && p.distance <= 50);
    }
  }
});
test('wide journeys in both hemispheres keep labels clear of map controls', () => {
  for (const sign of [-1, 1]) {
    const stays = demoJourney().map((s) => ({ ...s, lat: s.lat * sign }));
    const center = fitLocations(stays).lng;
    const places = stays.map((stay) => ({ stay }));
    for (const [w, h] of [
      [288, 310],
      [358, 360],
      [840, 500],
      [650, 480],
    ]) {
      const p = polarLayout(places, center, w, h, { panX: 0, panY: 0, zoom: 1, stats: w > 500 });
      for (const { stay } of places) {
        const [x, y] = p.point(stay.lng, stay.lat);
        assert.ok(x >= 64 && x <= w - 64 && y >= 94 && y <= h - 79);
      }
    }
    assert.equal(polarLayout(places, center, 320, 480, { focus: stays[0] }), undefined);
  }
});
test('offset times crossing the date line stay chronological in the recap year', async () => {
  const stays = await parseTimeline(
    'start,place\n2026-01-02T08:00:00+13:00,Auckland\n2026-01-01T21:00:00-10:00,Honolulu',
  );
  assert.deepEqual(
    stays.map((s) => s.placeName),
    ['Auckland', 'Honolulu'],
  );
  assert.equal(stays[1].start, '2026-01-02T07:00:00.000Z');
});

test('routes crossing the map seam join both markers by the short arc', () => {
  const lines = [];
  const pen = {
    moveTo(x, y) {
      lines.push([x, y]);
    },
    quadraticCurveTo(cx, cy, x, y) {
      lines.at(-1).push(x, y);
    },
  };
  traceLeg(pen, 5, 10, 355, 20, 1);
  traceLeg(pen, 355, 20, 5, 10, 1);
  traceLeg(pen, 5, 10, 355, 20, undefined);
  assert.deepEqual(lines, [
    [5, 10, -5, 20],
    [365, 10, 355, 20],
    [355, 20, 365, 10],
    [-5, 20, 5, 10],
    [5, 10, 355, 20],
  ]);
});
