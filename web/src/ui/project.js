import { demoJourney } from '../data/demo.js';
import { normalizeStays } from '../core/timelineParser.js';
import { pruneSelections } from '../core/landmarks.js';
import { exportTiming } from '../render/exportSettings.js';

const storageKey = 'traverse.studio.project.v1';
const demoKey = 'traverse.studio.demo.v1';
export function hasSavedTrip() {
  try {
    return Boolean(localStorage.getItem(storageKey));
  } catch {
    return false;
  }
}
export function leaveDemo() {
  try {
    sessionStorage.removeItem(demoKey);
  } catch {}
  return readProject();
}
export const initialSettings = {
  year: 2026,
  duration: 24,
  fps: 60,
  outro: 0,
  style: 'atlas',
  title: 'My year in motion',
  camera: 'follow',
};
export function readProject() {
  try {
    let example;
    try {
      example = sessionStorage.getItem(demoKey);
    } catch {}
    const stored = JSON.parse(example || localStorage.getItem(storageKey));
    if (stored?.schema === 1 && Array.isArray(stored.stays)) {
      exportTiming(stored.settings);
      const stays = normalizeStays(stored.stays, {
        year: stored.settings.year,
        keepRepeats: stored.source === 'Manual itinerary',
        radiusKm: 0,
      });
      if (stored.source === 'Manual itinerary') {
        for (const [i, row] of stays.entries()) {
          const saved = stored.stays[i];
          if (saved?.start !== row.start) continue;
          row.leg = saved.leg;
          row.country = saved.country;
          if (/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(saved.photo))
            row.photo = saved.photo;
        }
      }
      pruneSelections(stored.settings, stays);
      return {
        ...stored,
        stays,
        source: String(stored.source || 'My itinerary'),
      };
    }
  } catch {
    /* A fresh project also works when local storage is unavailable. */
  }
  return {
    schema: 1,
    source: 'Demo journey',
    demo: true,
    settings: { ...initialSettings, style: 'earth' },
    stays: demoJourney(),
  };
}
export function saveProject(project) {
  if (project.demo) {
    sessionStorage.setItem(demoKey, JSON.stringify(project));
  } else {
    localStorage.setItem(storageKey, JSON.stringify(project));
    try {
      sessionStorage.removeItem(demoKey);
    } catch {}
  }
}

// A new stay takes the chosen interval. Keep the original city on either side.
export function insertStay(stays, stay, year) {
  const result = [];
  for (const old of stays) {
    if (old.end <= stay.start || old.start >= stay.end) result.push(old);
    else {
      if (old.start < stay.start) result.push({ ...old, recordedMs: undefined, end: stay.start });
      if (stay.end < old.end) result.push({ ...old, recordedMs: undefined, start: stay.end });
    }
  }
  return normalizeStays([...result, stay], { year, radiusKm: 0 });
}
export function updateStay(stays, index, stay, year) {
  const rows = stays.map((s) => ({ ...s }));
  const before = rows[index - 1],
    after = rows[index + 1];
  if ((before && stay.start <= before.start) || (after && stay.end >= after.end)) {
    throw new Error('Keep each neighboring stay at least one moment long, or delete it first.');
  }
  if (before && before.end !== stay.start) delete before.recordedMs;
  if (after && after.start !== stay.end) delete after.recordedMs;
  if (before) before.end = stay.start;
  if (after) after.start = stay.end;
  rows[index] = {
    ...stay,
    recordedMs: ['lat', 'lng', 'start', 'end'].every((k) => rows[index][k] === stay[k])
      ? rows[index].recordedMs
      : undefined,
    outings:
      rows[index].lat === stay.lat && rows[index].lng === stay.lng
        ? rows[index].outings
        : undefined,
    visits:
      rows[index].lat === stay.lat && rows[index].lng === stay.lng ? rows[index].visits : undefined,
  };
  return normalizeStays(rows, { year, radiusKm: 0 });
}
