import { distanceKm } from './gazetteer.js';

function contains(ring, { lat, lng }) {
  let inside = false;
  let [x, y] = ring.at(-1);
  for (const [u, v] of ring) {
    if (v > lat !== y > lat && lng < ((x - u) * (lat - v)) / (y - v) + u) inside = !inside;
    x = u;
    y = v;
  }
  return inside;
}

let index;
async function buildIndex() {
  // Vite serves JSON imports as JavaScript modules. Native Node needs the JSON attribute.
  const { default: centres } = import.meta.env?.DEV
    ? await import('./districts.json')
    : await import('./districts.json', { with: { type: 'json' } });
  const cells = new Map();
  for (const city of centres) {
    const range = city.km / 80;
    for (let x = Math.floor(city.lng - range); x <= Math.floor(city.lng + range); x++) {
      for (let y = Math.floor(city.lat - range); y <= Math.floor(city.lat + range); y++) {
        const key = y * 360 + x;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(city);
      }
    }
  }
  return cells;
}

// District containment constrains the candidates near administrative borders.
// The shared gazetteer still handles areas without a local boundary extract.
export async function metroResolver(rows) {
  if (!rows.some((p) => p.lat >= 6 && p.lat <= 38 && p.lng >= 68 && p.lng <= 98))
    return () => undefined;
  const cells = await (index ??= buildIndex());
  return (point) => {
    let best,
      closest = Infinity;
    for (const city of cells.get(Math.floor(point.lat) * 360 + Math.floor(point.lng)) ?? []) {
      const distance = distanceKm(point, city);
      if (distance > city.km || distance >= closest) continue;
      if (
        city.polygons.some(
          ([outer, ...holes]) => contains(outer, point) && !holes.some((h) => contains(h, point)),
        )
      ) {
        best = city.name;
        closest = distance;
      }
    }
    return best;
  };
}
