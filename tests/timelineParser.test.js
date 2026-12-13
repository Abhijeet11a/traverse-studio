import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeStays, parseTimeline, sampleItinerary } from '../web/src/core/timelineParser.js';

const json = (value) => parseTimeline(JSON.stringify(value));
const startOf = (date) => date + 'T00:00:00.000Z';
const noida = { lat: 28.5355, lng: 77.391 };
const kolkata = { lat: 22.5726, lng: 88.3639 };

test('the exact sample preserves all 20 visits, repeated destinations and gap boundaries', () => {
  const stays = sampleItinerary();
  assert.equal(stays.length, 20);
  assert.equal(new Set(stays.map((stay) => stay.placeName)).size, 9);
  assert.equal(stays[0].start, startOf('2026-01-01'));
  assert.equal(stays.at(-1).end, startOf('2027-01-01'));
  assert.equal(stays[7].end, startOf('2026-07-23'));
  assert.equal(stays[10].end, startOf('2026-08-01'));
  assert.equal(stays[15].end, startOf('2026-09-01'));
  assert.equal(stays[16].end, startOf('2026-09-04'));
  stays.slice(1).forEach((stay, index) => assert.equal(stays[index].end, stay.start));
  assert.deepEqual(stays, normalizeStays(stays));
  assert.equal(sampleItinerary(2024).at(-1).end, startOf('2025-01-01'));
});

test('on-device visits take priority over activity endpoints and moving timeline paths', async () => {
  const stays = await json({
    semanticSegments: [
      {
        startTime: '2025-12-15',
        endTime: '2026-01-02',
        visit: { topCandidate: { placeLocation: { latLng: '28.5355°, 77.391°' } } },
      },
      {
        startTime: '2026-02-01',
        endTime: '2026-02-02T05:30:00+05:30',
        activity: {
          start: { latLng: '28.5355°, 77.391°' },
          end: { latLng: '22.5726°, 88.3639°' },
        },
      },
      {
        startTime: '2026-07-08',
        timelinePath: [
          { point: '22.5726°, 88.3639°', time: '2026-07-08T00:00:00Z' },
          { point: '11.4102°, 76.695°', durationMinutesOffsetFromStartTime: '90' },
        ],
      },
    ],
  });
  assert.deepEqual(
    stays.map((s) => s.placeName),
    ['Noida'],
  );
  assert.equal(stays[0].end, startOf('2027-01-01'));
});

test('unrelated noisy GPS fixes inside an explicit visit do not introduce new stays', async () => {
  const stays = await json([
    {
      startTime: '2026-01-01',
      endTime: '2026-03-01',
      visit: { topCandidate: { placeLocation: 'geo:28.5355,77.391' } },
    },
    {
      startTime: '2026-02-01',
      timelinePath: [{ point: 'geo:22.5726,88.3639', durationMinutesOffsetFromStartTime: 0 }],
    },
  ]);
  assert.deepEqual(
    stays.map((s) => s.placeName),
    ['Noida'],
  );
});

test('legacy Records accepts E7, timestampMs, unordered fixes, and filters other years', async () => {
  const stays = await json({
    locations: [
      ...[8, 16].flatMap((m) => [
        {
          latitudeE7: 285355000,
          longitudeE7: 773910000,
          timestampMs: String(Date.UTC(2026, 5, 3, 0, m)),
        },
        {
          latitudeE7: 225726000,
          longitudeE7: 883639000,
          timestampMs: String(Date.UTC(2026, 5, 2, 0, m)),
        },
      ]),
      { latitudeE7: 285355000, longitudeE7: 773910000, timestampMs: String(Date.UTC(2026, 5, 3)) },
      { latitudeE7: 225726000, longitudeE7: 883639000, timestamp: '2025-12-20' },
      { latitudeE7: 225726000, longitudeE7: 883639000, timestamp: '2026-06-02' },
      { latitudeE7: 225726000, longitudeE7: 883639000, timestamp: '2027-01-01' },
    ],
  });
  assert.deepEqual(
    stays.map((s) => s.placeName),
    ['Kolkata', 'Noida'],
  );
  assert.equal(stays[1].start, startOf('2026-06-03'));
});

test('older semantic history supports placeVisit and activitySegment with duration objects', async () => {
  const stays = await json({
    timelineObjects: [
      {
        placeVisit: {
          location: { latitudeE7: 285355000, longitudeE7: 773910000 },
          duration: { startTimestamp: '2026-01-10', endTimestamp: '2026-04-01' },
        },
      },
      {
        activitySegment: {
          startLocation: { latitudeE7: 285355000, longitudeE7: 773910000 },
          endLocation: { latitudeE7: 225726000, longitudeE7: 883639000 },
          duration: {
            startTimestampMs: String(Date.UTC(2026, 3, 1)),
            endTimestampMs: String(Date.UTC(2026, 3, 2)),
          },
        },
      },
    ],
  });
  assert.deepEqual(
    stays.map((s) => s.placeName),
    ['Noida'],
  );
  assert.equal(stays[0].end, startOf('2027-01-01'));
});

test('pasted text and CSV resolve names locally, with optional explicit coordinates', async () => {
  const csv =
    'Start date,End date,City,Latitude,Longitude\r\n2026-01-01,2026-03-01,"Paris, FR",,\r\n2026-03-01,2026-12-31,"Cabin, north",45,-72';
  const stays = await parseTimeline(csv);
  assert.deepEqual(
    stays.map((s) => s.placeName),
    ['Paris, FR', 'Cabin, north'],
  );
  assert.ok(stays[0].lat > 48 && stays[0].lat < 50);
  assert.equal(stays[1].lng, -72);
  const named = await parseTimeline(
    '2026-01-01 to 2026-03-07: Jammu & Kashmir (Srinagar)\n2026-03-07 to 2026-12-31: Rameshwaram',
  );
  assert.equal(named.length, 2);
  assert.equal(named[1].placeName, 'Rameshwaram');
});

test('manual clustering respects the radius and half-open year boundaries', () => {
  const make = (name, point, start, end) => ({ ...point, placeName: name, start, end });
  const rows = [
    make('Old stop', kolkata, '2025-02-01', '2026-01-01'),
    make('Noida', noida, '2026-03-01', '2026-03-02'),
    make('Nearby', { lat: 28.5455, lng: 77.391 }, '2026-04-01', '2026-04-02'),
    make('Kolkata', kolkata, '2026-06-01', '2027-02-01'),
  ];
  assert.equal(normalizeStays(rows).length, 2);
  assert.equal(normalizeStays(rows, { radiusKm: 0 }).length, 3);
  assert.equal(normalizeStays(rows)[0].end, startOf('2026-06-01'));
});

test('manual input reports invalid dates, coordinates, unknown cities and empty years', async () => {
  await assert.rejects(parseTimeline('2026-02-31,2026-03-02,Paris'), /valid start/);
  await assert.rejects(parseTimeline('2026-02-01,2026-03-02,Paris,-95,2'), /latitude/);
  await assert.rejects(parseTimeline('2026-02-01,2026-03-02,Offworld99'), /Unknown city/);
  await assert.rejects(
    parseTimeline('2024-01-01,2025-01-01,Paris'),
    /No valid locations found for 2026/,
  );
  await assert.rejects(parseTimeline('{broken JSON'), /JSON could not be read/);
  await assert.rejects(parseTimeline('{}'), /Google Timeline/);
});
