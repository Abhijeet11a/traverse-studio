import { fold } from './gazetteer.js';

const cache = new Map();
let retryAt = 0;
const corrections = new Map([
  ['ahemdabad', 'Ahmedabad'],
  ['nyc', 'New York'],
  ['new york city', 'New York'],
  ['haora', 'Howrah'],
]);

export async function searchOnline(text, controller) {
  const raw = text.split(',')[0].trim().replace(/\s+/g, ' ');
  // Only allow place names, never coordinates, URLs, or a pasted itinerary.
  if (
    !/^[\p{L}\p{M} .’'‐-]{2,80}$/u.test(raw) ||
    !/\p{L}.*\p{L}/u.test(raw) ||
    /[@\d\r\n]/.test(text)
  )
    throw Error('Enter a city name without coordinates to search online.');
  const name = corrections.get(fold(raw)) || raw;
  const key = name.toLowerCase();
  if (cache.has(key)) return cache.get(key);
  if (Date.now() < retryAt)
    throw Error(
      'Please wait ' +
        Math.ceil((retryAt - Date.now()) / 1000) +
        ' seconds before searching again.',
    );
  retryAt = Date.now() + 1000;
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name, count: '10', language: 'en' });
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-store',
    });
    if (response.status === 429 || response.status >= 500) {
      const wait = response.headers.get('Retry-After');
      const delay = Number(wait) * 1000 || Date.parse(wait) - Date.now() || 0;
      retryAt = Date.now() + Math.max(response.status === 429 ? 60000 : 5000, delay);
    }
    if (!response.ok) throw Error();
    const data = await response.json();
    const results = (data.results ?? [])
      .filter(
        (c) =>
          /^PPL/.test(c.feature_code) &&
          typeof c.name === 'string' &&
          c.name.trim() &&
          /^[A-Z]{2}$/.test(c.country_code) &&
          Number.isFinite(c.latitude) &&
          Math.abs(c.latitude) <= 90 &&
          Number.isFinite(c.longitude) &&
          Math.abs(c.longitude) <= 180,
      )
      .slice(0, 6)
      .map((c) => ({
        placeName:
          c.country_code === 'US' &&
          c.admin1 === 'New York' &&
          c.name === 'New York' &&
          Math.abs(c.latitude - 40.71427) < 0.05 &&
          Math.abs(c.longitude + 74.00597) < 0.05
            ? 'New York City'
            : c.name,
        country: c.country_code,
        region: typeof c.admin1 === 'string' ? c.admin1 : '',
        lat: c.latitude,
        lng: c.longitude,
      }));
    if (cache.size >= 50) cache.delete(cache.keys().next().value);
    cache.set(key, results);
    return results;
  } catch {
    throw Error(
      'Online search unavailable. Try again later, choose a local match or enter City @ latitude, longitude.',
    );
  } finally {
    clearTimeout(timeout);
  }
}
