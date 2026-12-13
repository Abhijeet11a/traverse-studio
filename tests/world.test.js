import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTimeline } from '../web/src/core/timelineParser.js';
import { getGazetteer, distanceKm } from '../web/src/data/gazetteer.js';
import {
  fitLocations,
  wrapLongitude,
  getCameraAndAvatarState,
  createCameraTimeline,
} from '../web/src/core/cameraChoreographer.js';
import { insertStay, updateStay } from '../web/src/ui/project.js';

test('global city lookup, country disambiguation, polar and remote locations', async () => {
  const index = await getGazetteer();
  for (const [name, lat, lng] of [
    ['Tokyo, JP', 35.68, 139.69],
    ['São Paulo, BR', -23.55, -46.63],
    ['Nairobi, KE', -1.29, 36.82],
    ['Sydney, AU', -33.87, 151.21],
    ['Lima, PE', -12.04, -77.03],
    ['Reykjavik, IS', 64.15, -21.94],
    ['Toronto, CA', 43.65, -79.38],
  ]) {
    const city = index.find(name);
    assert.ok(city && distanceKm(city, { lat, lng }) < 18, name);
  }
  assert.equal(index.nearest({ lat: -89.99, lng: 176 }), undefined);
  assert.ok(distanceKm(index.find('London, CA'), index.find('London, GB')) > 5000);
});
test('globe-spanning trips remain in frame across the Pacific', async () => {
  const stays = await parseTimeline(
    'start,place\n2024-01-01,Tokyo\n2024-02-29,Auckland\n2024-05-01,Honolulu\n2024-08-01,Lima\n2024-10-01,Nairobi',
    { year: 2024 },
  );
  const fit = fitLocations(stays);
  for (const point of stays) {
    assert.ok(
      Math.abs(wrapLongitude(point.lng - fit.lng)) * Math.cos((fit.lat * Math.PI) / 180) <
        (fit.span * 9) / 32,
    );
    assert.ok(Math.abs(point.lat - fit.lat) < fit.span / 2);
  }
  const timeline = createCameraTimeline(stays, { year: 2024, outro: 1 });
  for (let i = 0; i < 1500; i++) {
    const { camera, avatar } = getCameraAndAvatarState(i / 60, timeline);
    assert.ok(Number.isFinite(camera.span) && avatar.lat >= -90 && avatar.lat <= 90);
  }
});
test('a manual stay splits a prior visit and boundary edits keep continuous coverage', async () => {
  const rows = await parseTimeline('2026-01-01,,Toronto');
  const stay = {
    placeName: 'Oslo',
    lat: 59.91,
    lng: 10.75,
    start: '2026-03-01T00:00:00.000Z',
    end: '2026-04-01T00:00:00.000Z',
  };
  const added = insertStay(rows, stay, 2026);
  assert.deepEqual(
    added.map((s) => s.placeName),
    ['Toronto', 'Oslo', 'Toronto'],
  );
  const edited = updateStay(added, 1, { ...stay, end: '2026-05-01T00:00:00.000Z' }, 2026);
  assert.equal(edited[1].end, edited[2].start);
  assert.equal(edited.at(-1).end, '2027-01-01T00:00:00.000Z');
});
