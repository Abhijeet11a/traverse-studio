import { distanceKm } from '../data/gazetteer.js';
import { loadLandmarks } from './landmarks.js';

const canonical = (value) =>
  String(value ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]/gu, '');

export function visitEvidence(visit, location) {
  const candidate = visit.topCandidate ?? visit;
  const name = canonical(
    location.name ?? candidate.placeName ?? candidate.name ?? visit.placeName ?? visit.name,
  );
  const probabilities = [
    visit.probability,
    candidate.probability,
    candidate.confidence,
    visit.visitConfidence,
    visit.locationConfidence,
    location.locationConfidence,
  ];
  const reliable = probabilities.every((value) => {
    if (value == null) return true;
    const n = Number(value);
    return Number.isFinite(n) && n <= 100 && (n > 1 ? n / 100 : n) >= 0.8;
  });
  const accuracy =
    location.accuracyMeters ??
    location.accuracy ??
    candidate.accuracyMeters ??
    candidate.accuracy ??
    visit.accuracyMeters ??
    visit.accuracy;
  if (!reliable || (accuracy != null && !(Number(accuracy) >= 0 && Number(accuracy) <= 30))) return;
  if (
    [candidate.semanticType, visit.semanticType, location.semanticType].some((type) =>
      /HOME|WORK|SCHOOL|RESIDENCE/i.test(String(type)),
    )
  )
    return;
  if (/LOW|MEDIUM|UNKNOWN/i.test(String(visit.placeConfidence))) return;
  return { name };
}

export function matchVisit(row, nearby, from, until) {
  if (!row.evidence || until - from < 300000) return;
  const { name } = row.evidence;
  const options = nearby
    .map((place) => ({ place, meters: distanceKm(row, place) * 1000 }))
    .filter(({ place, meters }) =>
      name ? meters <= 100 && canonical(place.name) === name : meters <= 60,
    )
    .sort((a, b) => a.meters - b.meters);
  if (!options.length) return;
  const { place, meters } = options[0];
  // Without a place name, reject a block with multiple plausible venues.
  if (
    !name &&
    (meters > 25 || options.some((other) => canonical(other.place.name) !== canonical(place.name)))
  )
    return;
  return {
    ...place,
    from,
    until,
    meters: Math.round(meters),
    named: Boolean(name),
  };
}

// Use only original semantic intervals. The editor's year-filling clock is never dwell evidence.
export async function attachVisits(stays, rows, catalogUrl) {
  if (!stays.length || !rows.some((row) => row.evidence)) return;
  const query = await loadLandmarks(catalogUrl);
  let index = 0,
    nearby,
    seen = new Set();
  for (const row of rows) {
    if (!row.evidence) continue;
    while (index + 1 < stays.length && row.start >= Date.parse(stays[index].end)) {
      index++;
      nearby = undefined;
      seen.clear();
    }
    const stay = stays[index];
    const from = Math.max(row.start, Date.parse(stay.start));
    const until = Math.min(row.end, Date.parse(stay.end));
    if (until - from < 300000) continue;
    nearby ??= query(stay);
    const place = matchVisit(row, nearby, from, until);
    if (!place || seen.has(canonical(place.name))) continue;
    seen.add(canonical(place.name));
    (stay.visits ??= []).push(place);
  }
}
