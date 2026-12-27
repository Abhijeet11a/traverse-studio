import test from 'node:test';
import assert from 'node:assert/strict';
import { getGazetteer } from '../web/src/data/gazetteer.js';
import { resolvePlace, suggestPlaces, describeCity } from '../web/src/data/placeSearch.js';
import { journey } from '../web/src/core/journey.js';

const index = await getGazetteer();
const resolve = (text) => resolvePlace(index, text);
test('manual aliases use canonical records and preserve repeat stay distances', () => {
  const stops = [' Ahemdabad ', 'New   York', 'New York City', 'NYC', 'Hāora', 'Ahmedabad'].map(
    resolve,
  );
  assert.equal(stops[0].placeName, 'Ahmedabad');
  assert.equal(stops[4], resolve('Howrah, India'));
  assert.equal(resolve('SAO PAULO, br'), resolve('São Paulo, Brazil'));
  const stats = journey(stops);
  assert.equal(stats.count, 3);
  assert.equal(stats.legs[2].distance, 0);
  assert.equal(stats.legs[3].distance, 0);
  assert.equal(stats.total, journey([stops[0], stops[1], stops[4], stops[5]]).total);
  assert.equal(stats.estimated, true);
});
test('ambiguous names and fuzzy results never auto-select', () => {
  for (const q of ['Springfield, US', 'Howrah', 'Ahmedabd', 'NYC, Canada', 'Unlisted XYZZZ'])
    assert.equal(resolve(q), undefined);
  assert.equal(resolve('Howrah, Tasmania, AU').country, 'AU');
  assert.match(describeCity(suggestPlaces(index, 'Howrah')[0]), /West Bengal.*India/);
  assert.equal(suggestPlaces(index, 'Ahmedabd')[0], resolve('Ahmedabad'));
  assert.ok(suggestPlaces(index, 'Springfield').length <= 6);
  assert.equal(suggestPlaces(index, 'Mumb')[0].placeName, 'Mumbai');
});
test('explicit local coordinate fallback validates both axes', () => {
  assert.deepEqual(resolve('Test @ -12.3, 170'), { placeName: 'Test', lat: -12.3, lng: 170 });
  for (const q of ['Test @ 91, 0', 'Test @ 0, -181', 'Test @ NaN, 0', '@ 0,0'])
    assert.equal(resolve(q), undefined);
});

test('online lookups omit coordinates and credentials, handle interruption and respect server backoff', async (t) => {
  const { searchOnline } = await import('../web/src/data/onlineCities.js');
  const clock = t.mock.method(Date, 'now', () => 100000);
  const request = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    if (options.signal.aborted) throw Error();
    return new Response('', { status: 429, headers: { 'Retry-After': '120' } });
  });
  const lookup = (name, controller = new AbortController()) => searchOnline(name, controller);
  await assert.rejects(lookup('Town @ 12.1, 76.7'), /without coordinates/);
  assert.equal(request.mock.callCount(), 0);
  const cancelled = new AbortController();
  cancelled.abort();
  await assert.rejects(lookup('New York', cancelled), /unavailable/);
  clock.mock.mockImplementation(() => 102000);
  await assert.rejects(lookup('Ahemdabad, IN'), /unavailable/);
  assert.equal(request.mock.calls[1].arguments[0].searchParams.get('name'), 'Ahmedabad');
  await assert.rejects(lookup('Mumbai'), /120 seconds/);
  assert.equal(request.mock.callCount(), 2);
});
