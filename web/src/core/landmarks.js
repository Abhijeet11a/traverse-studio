import { distanceKm } from '../data/gazetteer.js';
export const pointKey = (point) => point.lat + ',' + point.lng;
export const radius = 50;
// Boost widely recognized landmarks when many guide entries have the same metadata.
const featured = new Set([
  'La Tour Eiffel',
  'Musée du Louvre',
  'Notre-Dame de Paris',
  "l'Arc de Triomphe",
  "Musée d'Orsay",
  'Opéra Garnier',
  'Colosseum',
  'The Roman Forum',
  'The Pantheon',
  'Trevi Fountain',
  'The Spanish Steps',
  "St. Peter's Basilica",
  'Red Fort',
  'India Gate',
  "Humayun's Tomb",
  'Qutb Minar',
  'Bahá’í Lotus Temple',
  "Bahá'í Lotus Temple",
  'Jantar Mantar',
  'Tokyo Tower',
  'Tokyo Skytree',
  'Imperial Palace',
  'Shibuya Crossing',
  'Meiji Shrine',
  'Kaminarimon',
  'Taj Mahal',
  'Gateway of India',
  'Howrah Bridge',
  'Victoria Memorial',
  'Hawa Mahal',
  'Golden Temple',
  'Tower of London',
  'Tower Bridge',
  'Big Ben',
  'Buckingham Palace',
  'British Museum',
  'London Eye',
  'Statue of Liberty',
  'Empire State Building',
  'Central Park',
  'Brooklyn Bridge',
  'Times Square',
  'Golden Gate Bridge',
  'Sydney Opera House',
  'Sydney Harbour Bridge',
  'Christ the Redeemer',
  'Machu Picchu',
  'Chichén Itzá',
  'Burj Khalifa',
  'Petra',
  'Great Pyramid of Giza',
  'Great Sphinx',
  'Table Mountain',
  'Robben Island',
  'Nairobi National Park',
  'Sagrada Família',
  'Park Güell',
  'Acropolis',
  'Brandenburg Gate',
  'Hagia Sophia',
  'Blue Mosque',
  'Prague Castle',
  'Angkor Wat',
  'Forbidden City',
  'Great Wall of China',
  'Marina Bay Sands',
  'Gardens by the Bay',
  'Grand Palace',
  'Wat Arun',
  'Gyeongbokgung',
  'Taipei 101',
  'Fushimi Inari Shrine',
  'Kinkaku-ji',
  'Osaka Castle',
  'Mount Fuji',
]);
let data;
async function readCatalog(url) {
  if (typeof process !== 'undefined' && process.versions?.node) {
    const fs = 'node:fs/promises';
    const zlib = 'node:zlib';
    const { readFile } = await import(/* @vite-ignore */ fs);
    const { gunzipSync } = await import(/* @vite-ignore */ zlib);
    const asset = '../../public/data/' + 'landmarks.bin';
    return createIndex(gunzipSync(await readFile(new URL(asset, import.meta.url))).toString());
  }
  return fetch(url ?? new URL('data/landmarks.bin', document.baseURI)).then(async (response) => {
    if (!response.ok)
      throw new Error('The sightseeing catalog is unavailable. Reload the studio and try again.');
    const stream = response.body.pipeThrough(new DecompressionStream('gzip'));
    return createIndex(await new Response(stream).text());
  });
}
export function loadLandmarks(url) {
  data ??= readCatalog(url).catch((error) => {
    data = undefined;
    throw error;
  });
  return data;
}
export function createIndex(text) {
  const buckets = new Map();
  const key = (y, x) => y * 360 + (((x % 360) + 360) % 360);
  for (const line of text.split('\n')) {
    if (!line) continue;
    const [, lat, lng] = line.split('\t', 3);
    const cell = key(Math.floor(+lat), Math.floor(+lng));
    if (!buckets.has(cell)) buckets.set(cell, []);
    buckets.get(cell).push(line);
  }
  return function nearby(stay) {
    const results = [];
    const width =
      Math.abs(stay.lat) > 89.5
        ? 180
        : Math.min(180, Math.ceil(0.46 / Math.cos(((Math.abs(stay.lat) + 0.46) * Math.PI) / 180)));
    const center = Math.floor(stay.lng);
    for (let y = Math.floor(stay.lat - 0.46); y <= Math.floor(stay.lat + 0.46); y++) {
      for (let x = center - width; x <= center + Math.min(179, width); x++) {
        for (const line of buckets.get(key(y, x)) || []) {
          const [score, lat, lng, name, category, country, article] = line.split('\t');
          const place = {
            lat: +lat,
            lng: +lng,
            name,
            category,
            country,
            article,
            score:
              +score + (featured.has(name) && (name !== 'Hawa Mahal' || article === 'Jaipur') ? 15 : 0),
          };
          const distance = distanceKm(stay, place);
          if (distance <= radius) results.push({ ...place, distance });
        }
      }
    }
    return results.sort((a, b) => b.score - a.score || a.distance - b.distance);
  };
}
export function highlights(places, limit = 6) {
  const picks = [];
  for (const gap of [0.4, 0.15, 0]) {
    for (const place of places) {
      if (picks.length >= limit) return picks;
      if (!picks.some((p) => p.name === place.name || distanceKm(p, place) <= gap)) picks.push(place);
    }
  }
  return picks;
}

// A return trip to the same coordinates has its own evidence and choices.
export const stayKey = (stay) => stay.start + '/' + pointKey(stay);
export const sightId = (place) => pointKey(place) + '/' + place.name;
export function selectedFor(settings, stay) {
  if (!settings.nearby || !stay?.visits?.length) return [];
  const ids = settings.landmarks?.[stayKey(stay)];
  if (!Array.isArray(ids)) return [];
  return stay.visits.filter((p) => ids.includes(sightId(p))).slice(0, 6);
}
export function localFor(settings, stay) {
  const ids = settings.outings?.[stayKey(stay)];
  return Array.isArray(ids)
    ? (stay.outings ?? []).filter((p) => ids.includes(pointKey(p))).slice(0, 6)
    : [];
}
export function displayedFor(settings, stay) {
  const sights = selectedFor(settings, stay);
  const locals = localFor(settings, stay).filter((p) => !sights.some((s) => distanceKm(s, p) < 0.1));
  return [...sights, ...locals];
}
export function pruneSelections(settings, stays) {
  const outings = {};
  for (const stay of stays) {
    const picks = localFor(settings, stay);
    if (picks.length) outings[stayKey(stay)] = picks.map(pointKey);
  }
  settings.outings = outings;
  const landmarks = {};
  for (const stay of stays) {
    const picks = selectedFor({ ...settings, nearby: true }, stay);
    if (picks.length) landmarks[stayKey(stay)] = picks.map(sightId);
  }
  settings.landmarks = landmarks;
  settings.nearby = Boolean(settings.nearby && Object.keys(landmarks).length);
}
