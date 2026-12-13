import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  arcPoint,
  createCameraTimeline,
  fitLocations,
  getCameraAndAvatarState,
  phaseBudget,
  wrapLongitude,
} from '../web/src/core/cameraChoreographer.js';

const stays = [
  { placeName: 'Noida', lat: 28.5355, lng: 77.391, start: '2026-01-01', end: '2026-05-22' },
  { placeName: 'Kolkata', lat: 22.5726, lng: 88.3639, start: '2026-05-22', end: '2026-05-24' },
  { placeName: 'Noida', lat: 28.5355, lng: 77.391, start: '2026-05-24', end: '2027-01-01' },
];
const timeline = createCameraTimeline(stays, { year: 2026, duration: 24, outro: 2 });
const close = (a, b, epsilon = 1e-8) => assert.ok(Math.abs(a - b) < epsilon, a + ' vs ' + b);

test('long stays use the nominal timings and micro-trips preserve all four phases', () => {
  assert.deepEqual(phaseBudget(2), { incoming: 0.25, hold: 1.25, outgoing: 0.2, travel: 0.3 });
  for (const length of [0.001, 0.13, 0.85, 0.9, 2, 22]) {
    const b = phaseBudget(length);
    assert.ok(Object.values(b).every((x) => x > 0));
    close(
      Object.values(b).reduce((a, x) => a + x, 0),
      length,
    );
  }
  timeline.segments.slice(0, 2).forEach(({ start, budget }) => {
    let time = start;
    for (const [phase, sub] of [
      ['ZOOM_IN', 'incoming'],
      ['STAY_HOLD', 'hold'],
      ['ZOOM_OUT', 'outgoing'],
      ['TRAVEL', 'travel'],
    ]) {
      const state = getCameraAndAvatarState(time + budget[sub] / 2, timeline);
      assert.equal(state.phase, phase);
      time += budget[sub];
    }
  });
});

test('camera and avatar meet exactly at a stay boundary and random seeks are repeatable', () => {
  const boundary = timeline.segments[0].end;
  const before = getCameraAndAvatarState(boundary - 1e-9, timeline);
  const after = getCameraAndAvatarState(boundary, timeline);
  assert.equal(before.phase, 'TRAVEL');
  assert.equal(after.phase, 'ZOOM_IN');
  close(before.camera.lat, after.camera.lat);
  close(before.camera.lng, after.camera.lng);
  close(before.camera.span, after.camera.span);
  close(before.avatar.lat, after.avatar.lat);
  close(before.avatar.lng, after.avatar.lng);
  getCameraAndAvatarState(25, timeline);
  getCameraAndAvatarState(0, timeline);
  assert.deepEqual(getCameraAndAvatarState(boundary, timeline), after);
});

test('the outro expands from the final city and holds the whole route in view', () => {
  const atEnd = getCameraAndAvatarState(24, timeline);
  assert.equal(atEnd.phase, 'FINALE_OUTRO');
  close(atEnd.camera.lat, stays.at(-1).lat);
  close(atEnd.camera.span, timeline.segments.at(-1).city.span);
  const held = getCameraAndAvatarState(25.8, timeline);
  close(held.camera.lat, timeline.overview.lat);
  close(held.camera.lng, timeline.overview.lng);
  close(held.camera.span, timeline.overview.span);
});

test('nearby points across the date line take the short arc and fit a regional camera', () => {
  const a = { lat: 7, lng: 179 },
    b = { lat: 8, lng: -179 };
  const view = fitLocations([a, b]);
  assert.ok(view.span < 7);
  close(Math.abs(view.lng), 180);
  assert.ok(Math.abs(arcPoint(a, b, 0.5).lng) > 179);
  const forward = arcPoint(a, b, 0.3),
    reverse = arcPoint(b, a, 0.7);
  close(forward.lat, reverse.lat);
  close(wrapLongitude(forward.lng - reverse.lng), 0);
});
