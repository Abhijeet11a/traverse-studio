import { distanceKm } from '../data/gazetteer.js';
import { timestampToVideoTime, DAY_MS } from './timeMath.js';

// Match returning cities by coordinates, never by the label alone. A
// three-dimensional grid also works at the antimeridian and at the poles.
function possibleBases(stays) {
  const grid = new Map(),
    groups = [];
  for (const [index, stay] of stays.entries()) {
    const lat = (stay.lat * Math.PI) / 180,
      lng = (stay.lng * Math.PI) / 180;
    const cell = [Math.cos(lat) * Math.cos(lng), Math.cos(lat) * Math.sin(lng), Math.sin(lat)].map(
      (v) => Math.floor((v * 6371) / 25),
    );
    const [x, y, z] = cell;
    let found,
      best = Infinity;
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (let k = z - 1; k <= z + 1; k++) {
          for (const base of grid.get([i, j, k].join()) || []) {
            const distance = distanceKm(stay, base.pin);
            const sameName =
              stay.placeName.trim().toLowerCase() === base.pin.placeName.trim().toLowerCase();
            if (distance < best && distance <= (sameName ? 25 : 3)) {
              found = base;
              best = distance;
            }
          }
        }
    if (!found) {
      found = { pin: stay, visits: [], weight: 0 };
      const key = cell.join();
      if (!grid.has(key)) grid.set(key, []);
      grid.get(key).push(found);
      groups.push(found);
    }
    found.visits.push(index);
    // Limit the influence of calendar padding at either end of a year.
    found.weight += Math.min(
      30,
      (stay.recordedMs ?? Date.parse(stay.end) - Date.parse(stay.start)) / DAY_MS,
    );
  }
  return groups
    .filter((g) => g.visits.length > 1)
    .sort((a, b) => b.weight - a.weight || b.visits.length - a.visits.length);
}

const suggestions = new WeakMap();
export function detectTrips(stays) {
  if (suggestions.has(stays)) return suggestions.get(stays);
  const list = [];
  // Prefer the longest recurring base. Do not interpret a revisit inside a
  // holiday as a second trip or guess where an unfinished journey ends.
  for (const { pin, visits } of possibleBases(stays)) {
    for (let i = 1; i < visits.length; i++) {
      const first = visits[i - 1] + 1,
        last = visits[i] - 1;
      if (first > last || !stays.slice(first, last + 1).some((s) => distanceKm(s, pin) >= 10)) continue;
      list.push({ first, last, base: pin.placeName, start: stays[first].start, end: stays[last].end });
    }
    if (list.length) break;
  }
  suggestions.set(stays, list);
  return list;
}

export const overlaps = (a, b) => a.start < b.end && b.start < a.end;
export function savedTrips(stays, settings) {
  const entries = Array.isArray(settings.trips) ? settings.trips : [];
  if (!entries.length) return [];
  const starts = new Map(stays.map((s, i) => [s.start, i])),
    ends = new Map(stays.map((s, i) => [s.end, i]));
  const valid = [];
  for (const entry of [...entries].sort((a, b) => String(a?.start).localeCompare(String(b?.start)))) {
    if (!entry) continue;
    const { start, end } = entry,
      first = starts.get(start),
      last = ends.get(end);
    if (first == null || last == null || last < first || valid.at(-1)?.last >= first) continue;
    const extra = [1, 2, 4].includes(entry.extra) ? entry.extra : 0;
    if (entry.selected || extra || entry.custom)
      valid.push({
        first,
        last,
        start,
        end,
        extra,
        selected: Boolean(entry.selected),
        custom: Boolean(entry.custom),
      });
  }
  return valid;
}
export function tripChoices(stays, settings) {
  const saved = savedTrips(stays, settings);
  const choices = [...saved];
  let n = 0;
  for (const trip of detectTrips(stays)) {
    while (n < saved.length && saved[n].end <= trip.start) n++;
    const match = saved[n];
    if (!match || !overlaps(trip, match)) choices.push({ ...trip, selected: false, extra: 0 });
    else if (!match.custom && match.start === trip.start && match.end === trip.end)
      match.base = trip.base;
  }
  return choices.sort((a, b) => a.first - b.first);
}

// Compile once per edit. Persist only the date ranges, never a reduced copy
// of the user's route. Every consumer uses the same frame boundaries.
export function buildFilm(stays, settings) {
  const { year, duration, fps } = settings;
  const ranges = savedTrips(stays, settings);
  // Older projects inferred scope from the checked trips. An explicit year
  // keeps that selection available for the next trip-only cut.
  const limited = settings.filmScope !== 'year' && ranges.some((r) => r.selected);
  const altered = limited || ranges.some((r) => r.extra);
  const indices = [],
    extras = [];
  let n = 0;
  for (let i = 0; i < stays.length; i++) {
    while (n < ranges.length && ranges[n].last < i) n++;
    const trip = ranges[n]?.first <= i ? ranges[n] : null;
    if (limited && !trip?.selected) continue;
    indices.push(i);
    extras.push((trip?.extra || 0) * fps);
  }
  const rows = limited
    ? indices.map((i, j) =>
        j && i !== indices[j - 1] + 1 ? { ...stays[i], cutBefore: true } : stays[i],
      )
    : stays;
  const cal = (iso) => timestampToVideoTime(iso, year, duration);
  const baseFrames = Math.max(rows.length, Math.round(duration * fps));
  let bonus = 0;
  const scenes = rows.map((row, i) => {
    const start = limited ? Math.round((baseFrames * i) / rows.length) : cal(row.start) * fps;
    const end = limited ? Math.round((baseFrames * (i + 1)) / rows.length) : cal(row.end) * fps;
    const from = start + bonus;
    const offset = !limited && !extras[i] ? bonus : null;
    bonus += extras[i];
    return { from, offset, to: end + bonus, start: Date.parse(row.start), end: Date.parse(row.end) };
  });
  const cfg = altered
    ? {
        ...settings,
        clock: scenes,
        calendarDuration: duration,
        duration: ((limited ? baseFrames : Math.round(duration * fps)) + bonus) / fps,
      }
    : settings;
  const positions = new Map(indices.map((id, i) => [id, i]));
  function seekFrame(sourceIndex) {
    const scene = scenes[positions.get(sourceIndex)];
    if (!scene) return null;
    return Math.max(
      Math.ceil(scene.from),
      Math.min(Math.ceil(scene.to) - 1, Math.round(scene.from + (scene.to - scene.from) * 0.45)),
    );
  }
  return {
    rows,
    indices,
    scenes,
    cfg,
    limited,
    seekFrame,
    count: ranges.filter((r) => (limited ? r.selected : r.extra > 0)).length,
  };
}
