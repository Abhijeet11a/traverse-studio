const RAD = Math.PI / 180;
const EARTH_RADIUS = 6371.0088;
const SEARCH_KM = 80;
let gazetteer;

export function distanceKm(a, b) {
  const dy = Math.sin(((b.lat - a.lat) * RAD) / 2);
  const dx = Math.sin(((b.lng - a.lng) * RAD) / 2);
  const h = dy * dy + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * dx * dx;
  return 2 * EARTH_RADIUS * Math.asin(Math.sqrt(Math.min(1, h)));
}

export const fold = (name) => name.normalize('NFKD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();
const cellKey = (y, x) => (y + 90) * 360 + ((((x + 180) % 360) + 360) % 360);

function buildIndex(text) {
  const grid = new Map();
  const names = new Map();
  const alternatives = new Map();
  const countries = new Map();
  function addToGrid(city) {
    const cell = cellKey(Math.floor(city.lat), Math.floor(city.lng));
    if (!grid.has(cell)) grid.set(cell, []);
    grid.get(cell).push(city);
  }
  for (const line of text.trimEnd().split('\n')) {
    const [placeName, alias, country, latitude, longitude] = line.split('\t');
    const city = {
      placeName,
      country,
      lat: Number(latitude),
      lng: Number(longitude),
      rank: names.size,
    };
    addToGrid(city);
    for (const spelling of new Set([placeName, alias].filter(Boolean).map(fold))) {
      // The source is ordered by population, for predictable name disambiguation.
      if (!names.has(spelling)) names.set(spelling, city);
      else {
        if (!alternatives.has(spelling)) alternatives.set(spelling, [names.get(spelling)]);
        alternatives.get(spelling).push(city);
      }
      const qualified = spelling + ', ' + country.toLowerCase();
      if (!countries.has(qualified)) countries.set(qualified, city);
    }
  }
  countries.set('new town, in', { placeName: 'New Town', lat: 22.5894, lng: 88.4748 });
  const cache = new Map();
  return {
    // Manual entry needs every homonym. Imports retain their population-first lookup.
    spellings: () => names.keys(),
    matches(key) {
      return alternatives.get(key) ?? (names.has(key) ? [names.get(key)] : []);
    },
    find(name) {
      const key = fold(name).replace(/\s*,\s*/g, ', ');
      return (
        countries.get(key) ?? names.get(key) ?? names.get(key.replace('rameshwaram', 'rameswaram'))
      );
    },
    nearest(point) {
      const key = point.lat.toFixed(3) + '/' + point.lng.toFixed(3);
      if (cache.has(key)) return cache.get(key);
      const latSpan = SEARCH_KM / EARTH_RADIUS / RAD;
      const polar = Math.abs(point.lat) + latSpan >= 90;
      const lngSpan = polar
        ? 180
        : Math.asin(Math.min(1, Math.sin(latSpan * RAD) / Math.cos(point.lat * RAD))) / RAD;
      let best, core;
      let coreDistance = 4;
      let closest = SEARCH_KM;
      const minX = Math.floor(point.lng - lngSpan);
      const maxX = Math.min(minX + 359, Math.floor(point.lng + lngSpan));
      for (
        let y = Math.max(-90, Math.floor(point.lat - latSpan));
        y <= Math.min(90, Math.floor(point.lat + latSpan));
        y++
      ) {
        for (let x = minX; x <= maxX; x++) {
          for (const city of grid.get(cellKey(y, x)) ?? []) {
            const distance = distanceKm(point, city);
            // A nearby city center can be a better label than a small suburb.
            if (city.rank < 1800 && distance < coreDistance) {
              core = city;
              coreDistance = distance;
            }
            const score = distance + Math.min(distance * 1.8, 6) * Math.min(1, city.rank / 25000);
            if (distance <= SEARCH_KM && score < closest) {
              closest = score;
              best = city;
            }
          }
        }
      }
      // A neighbourhood centroid can sit directly on a downtown observation.
      // Prefer a substantially larger city only inside its central 4 km and
      // never across the nearest settlement's country border.
      if (core && core.country === best?.country && best.rank > Math.max(1800, core.rank * 8))
        best = core;
      // Keep very large tracking logs from retaining a second copy of every fix.
      if (cache.size >= 32000) cache.clear();
      cache.set(key, best);
      return best;
    },
  };
}

async function loadText(assetUrl) {
  if (typeof document === 'undefined' && typeof process !== 'undefined' && process.versions?.node) {
    const nodeFs = 'node:fs/promises';
    const { readFile } = await import(/* @vite-ignore */ nodeFs);
    // Resolve only in Node so browser bundlers do not inline another gazetteer.
    const asset = '../../public/data/' + 'cities1000.tsv';
    return readFile(new URL(asset, import.meta.url), 'utf8');
  }
  const response = await fetch(assetUrl ?? new URL('data/cities1000.tsv', document.baseURI));
  if (!response.ok)
    throw new Error('The bundled city list could not be loaded. Reload the app and try again.');
  return response.text();
}

export function getGazetteer(assetUrl) {
  gazetteer ??= loadText(assetUrl)
    .then(buildIndex)
    .catch((error) => {
      gazetteer = undefined;
      throw error;
    });
  return gazetteer;
}
