import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createIndex, highlights, sightId, stayKey, selectedFor } from '../web/src/core/landmarks.js';
import { createCameraTimeline, getCameraAndAvatarState } from '../web/src/core/cameraChoreographer.js';
import { parseTimeline } from '../web/src/core/timelineParser.js';
test('50 km cutoff includes the inner edge and wraps across the date line', () => {
  const rows = [
    [0, 49.999 / 111.19508, 'In'],
    [0, 50.001 / 111.19508, 'Out'],
    [0, -179.95, 'Pacific'],
    [89.99, 120, 'Polar'],
  ];
  const nearby = createIndex(
    rows.map((r) => [1, ...r, 'Nature', 'Country', 'Guide'].join('\t')).join('\n'),
  );
  assert.deepEqual(
    nearby({ lat: 0, lng: 0 }).map((p) => p.name),
    ['In'],
  );
  assert.equal(nearby({ lat: 0, lng: 179.98 })[0].name, 'Pacific');
  assert.equal(nearby({ lat: 89.99, lng: -100 })[0].name, 'Polar');
});
test('real listings stay nearby, selection is opt-in and timing stays locked', async () => {
  const nearby = createIndex(gunzipSync(readFileSync('web/public/data/landmarks.bin')).toString());
  const rows = await parseTimeline(readFileSync('examples/nearby.csv', 'utf8'));
  const settings = { year: 2026, duration: 24, landmarks: {} };
  for (const stay of rows) {
    const places = nearby(stay);
    assert.ok(places.length > 10, stay.placeName);
    assert.ok(places.every((p) => p.distance <= 50));
    stay.visits = highlights(places);
    settings.landmarks[stayKey(stay)] = stay.visits.map(sightId);
    assert.deepEqual(selectedFor(settings, stay), []);
  }
  assert.ok(nearby(rows[0]).some((p) => p.country === 'France' && /Eiffel/i.test(p.name)));
  const plain = createCameraTimeline(rows, settings);
  settings.nearby = true;
  const tour = createCameraTimeline(rows, settings);
  for (let k = 0; k < 1440; k++)
    assert.equal(
      getCameraAndAvatarState(k / 60, tour).index,
      getCameraAndAvatarState(k / 60, plain).index,
    );
  for (let frame = 0; frame < 1440; frame++) {
    const { camera, avatar, phase } = getCameraAndAvatarState(frame / 60, tour);
    if (phase !== 'ZOOM_IN' && phase !== 'ZOOM_OUT') continue;
    const dx = Math.abs(avatar.lng - camera.lng) * Math.cos((camera.lat * Math.PI) / 180);
    assert.ok(
      dx < (camera.span * 9) / 32 && Math.abs(avatar.lat - camera.lat) < camera.span / 2,
      'traveler left the frame at ' + frame,
    );
  }
  assert.equal(tour.segments[0].picks.length, 6);
  assert.ok(tour.segments[0].city.span < plain.segments[0].city.span);
});
