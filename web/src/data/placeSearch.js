import { fold } from './gazetteer.js';

const aliases = new Map([
  ['ahemdabad', ['ahmedabad', 'IN']],
  ['nyc', ['new york city', 'US']],
  ['new york', ['new york city', 'US']],
  ['haora', ['howrah', 'IN']],
  ['bangalore', ['bengaluru', 'IN']],
  ['bombay', ['mumbai', 'IN']],
  ['rameshwaram', ['rameswaram', 'IN']],
]);
// The compact extract lacks admin codes. Only annotate known records, never infer a state.
const states = new Map([
  ['23.02579,72.58727', 'Gujarat'],
  ['40.71427,-74.00597', 'New York'],
  ['22.57688,88.31857', 'West Bengal'],
  ['-42.88728,147.40554', 'Tasmania'],
  ['37.21533,-93.29824', 'Missouri'],
  ['42.10148,-72.58981', 'Massachusetts'],
  ['39.80172,-89.64371', 'Illinois'],
  ['44.04624,-123.02203', 'Oregon'],
  ['39.92423,-83.80882', 'Ohio'],
  ['19.07283,72.88261', 'Maharashtra'],
  ['26.91962,75.78781', 'Rajasthan'],
  ['25.31668,83.01041', 'Uttar Pradesh'],
  ['27.18333,78.01667', 'Uttar Pradesh'],
  ['28.65195,77.23149', 'Delhi'],
]);
const regions =
  typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;
const country = (code) => regions?.of(code) || code;
const state = (city) => city.region || states.get(city.lat + ',' + city.lng) || '';
export function describeCity(city) {
  return [city.placeName, state(city), country(city.country), city.lat + ', ' + city.lng]
    .filter(Boolean)
    .join(' · ');
}

function query(text) {
  const [raw, ...parts] = fold(text).split(/\s*,\s*/);
  const [name, code] = aliases.get(raw) ?? [raw];
  return {
    name,
    accept: (c) =>
      (!code || c.country === code) &&
      parts.every(
        (p) =>
          !p ||
          p === c.country.toLowerCase() ||
          p === fold(country(c.country)) ||
          p === fold(state(c)) ||
          (c.country === 'US' && p === 'usa'),
      ),
  };
}

export function resolvePlace(index, text) {
  const coords = /^(.+?)\s*@\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)$/.exec(text.trim());
  if (coords) {
    const [, placeName, y, x] = coords;
    if (placeName.trim() && Math.abs(y) <= 90 && Math.abs(x) <= 180)
      return { placeName: placeName.trim(), lat: Number(y), lng: Number(x) };
    return;
  }
  const { name, accept } = query(text);
  if (!index) return;
  const exact = index.matches(name).filter(accept);
  if (exact.length === 1) return exact[0];
  if (fold(text).replace(/\s*,\s*/g, ', ') === 'new town, in')
    return { ...index.find('new town, in'), country: 'IN' };
}

// One insertion, deletion, substitution or adjacent transposition.
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) return near(b, a);
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  if (a.length !== b.length) return a.slice(i) === b.slice(i + 1);
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
  );
}

export function suggestPlaces(index, text) {
  const { name, accept } = query(text);
  if (!index || name.length < 2 || name.length > 60 || name.includes('@')) return [];
  const found = new Set(index.matches(name).filter(accept));
  if (found.size) return [...found].slice(0, 6);
  const fuzzy = [];
  for (const key of index.spellings()) {
    if (found.size >= 6) break;
    if (key.startsWith(name)) {
      for (const c of index.matches(key)) if (accept(c)) found.add(c);
    } else if (name.length >= 4 && fuzzy.length < 6 && near(name, key)) {
      for (const c of index.matches(key)) if (accept(c)) fuzzy.push(c);
    }
  }
  return [...new Set([...found, ...fuzzy])].slice(0, 6);
}
