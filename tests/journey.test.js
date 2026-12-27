import test from 'node:test';
import assert from 'node:assert/strict';
import { journey, attachRoutes } from '../web/src/core/journey.js';
import { contextCities } from '../web/src/render/detail.js';
const a = { placeName: 'A', lat: 0, lng: 0, start: '2026-01-01' };
const b = { placeName: 'B', lat: 1, lng: 0, start: '2026-01-02' };
test('one routed leg despite duplicate activity, duplicate stay, return and cut', () => {
  const rows = [a, { ...b }];
  const move = {
    movement: 'CAR',
    start: Date.parse(a.start) + 1,
    end: Date.parse(b.start),
    meters: 135000,
  };
  attachRoutes(rows, [move, move]);
  assert.equal(journey(rows).total, 135);
  assert.equal(journey(rows).estimated, false);
  const trip = journey([
    ...rows,
    { ...b, leg: 'Stay' },
    { ...a, placeName: ' a ' },
    { ...b, cutBefore: true },
  ]);
  assert.equal(trip.count, 2);
  assert.equal(trip.estimated, true);
  assert.equal(Math.round(trip.total), 246);
});
test('context respects zoom and reserved capsules', () => {
  const ctx = {
    save() {},
    restore() {},
    measureText() {
      return { width: 30 };
    },
    strokeText() {},
    fillText() {},
  };
  const used = [];
  const draw = (span) =>
    contextCities(
      ctx,
      {
        cities: [
          [0, 0, 'A', 5000000],
          [1, 0, 'B', 5000000],
        ],
      },
      () => [100, 200],
      span,
      used,
      [],
    );
  draw(90);
  assert.equal(used.length, 0);
  draw(22);
  assert.equal(used.length, 1);
  draw(22);
  assert.equal(used.length, 1);
});
