import { attachRoutes } from './journey.js';
import { distanceKm, getGazetteer } from '../data/gazetteer.js';
import { attachVisits, visitEvidence } from './visits.js';
import { stopRows, summarizeStops } from './stops.js';
import { sampleRows } from '../data/sample.js';

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/;

function timestamp(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string' || !value.trim()) return NaN;
  const text = value.trim();
  if (/^-?\d+$/.test(text)) return Number(text); // Google timestampMs
  const calendar = text.match(ISO_DATE);
  if (!calendar) return NaN;
  const [, year, month, day] = calendar.map(Number);
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (month < 1 || month > 12 || day < 1 || day > lastDay) return NaN;
  const zoned = text.length > 10 && !/(Z|[+-]\d\d:?\d\d)$/i.test(text) ? text + 'Z' : text;
  return Date.parse(zoned);
}

function numeric(value) {
  return typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
}

function coordinates(source) {
  if (!source) return null;
  if (typeof source === 'string') {
    const pair = source.trim().match(/^(?:geo:)?\s*([-+\d.]+)\s*°?\s*,\s*([-+\d.]+)\s*°?\s*$/i);
    return pair ? coordinates({ lat: pair[1], lng: pair[2] }) : null;
  }
  if (source.latLng || source.geoPoint || source.point)
    return coordinates(source.latLng ?? source.geoPoint ?? source.point);
  const lat = numeric(source.lat ?? source.latitude ?? numeric(source.latitudeE7) / 1e7);
  const lng = numeric(source.lng ?? source.longitude ?? numeric(source.longitudeE7) / 1e7);
  return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
}

function yearBounds(year) {
  if (!Number.isInteger(year) || year < 100 || year > 9998)
    throw new Error('Choose a valid four-digit year.');
  return [Date.UTC(year, 0, 1), Date.UTC(year + 1, 0, 1)];
}

function overlaps(start, end, lower, upper) {
  // A GPS fix is an instant. A visit is a half-open interval.
  return (
    Number.isFinite(start) &&
    Number.isFinite(end) &&
    end >= start &&
    start < upper &&
    (end === start ? start >= lower : end > lower)
  );
}

function candidatesInYear(rows, lower, upper) {
  const candidates = [];
  for (const row of rows) {
    const start = timestamp(row.start);
    const end = timestamp(row.end ?? row.start);
    if (!overlaps(start, end, lower, upper)) continue;
    candidates.push({ ...row, start, end, priority: row.priority ?? 1 });
  }
  candidates.sort(
    (a, b) =>
      Math.max(lower, a.start) - Math.max(lower, b.start) ||
      b.priority - a.priority ||
      b.start - a.start,
  );
  return candidates;
}

function groupStays(candidates, lower, upper, radiusKm, index, keepRepeats = false) {
  if (!Number.isFinite(radiusKm) || radiusKm < 0)
    throw new Error('The merge radius must be zero or greater.');
  const stays = [];
  let lastStart;
  let explicitVisitEnd = -Infinity;
  for (const row of candidates) {
    const start = Math.max(row.start, lower);
    if (start === lastStart || (row.priority < 3 && start < explicitVisitEnd)) continue;
    let point = coordinates(row);
    let placeName = String(row.placeName ?? '').trim();
    if (!point && index && placeName) {
      const localName = placeName.match(/\(([^()]+)\)\s*$/)?.[1];
      point = index.find(placeName) ?? (localName && index.find(localName));
      if (!point) throw new Error('Unknown city “' + placeName + '”. Add its latitude and longitude.');
    }
    if (!point) continue;
    if (row.priority === 3) explicitVisitEnd = row.end;
    lastStart = start;
    const previous = stays.at(-1);
    const distance = previous ? distanceKm(previous, point) : Infinity;
    // Group nearby raw GPS samples before spending time on reverse geocoding.
    if (!keepRepeats && distance <= radiusKm) continue;
    placeName ||= index?.nearest(point)?.placeName ?? coordinateLabel(point);
    // Distant settlements can share a name. Keep them separate.
    if (radiusKm > 0 && distance <= 100 && previous?.placeName === placeName) continue;
    const boundary = new Date(previous ? start : lower).toISOString();
    if (previous) previous.end = boundary;
    stays.push({
      placeName,
      lat: point.lat,
      lng: point.lng,
      ...(/^[A-Z]{2}$/.test(row.country) ? {country:row.country} : {}),
      ...(row.outings?.length ? { outings: row.outings } : {}),
      ...(row.recordedMs ? { recordedMs: row.recordedMs } : {}),
      start: boundary,
      end: '',
    });
  }
  if (stays.length) stays.at(-1).end = new Date(upper).toISOString();
  return stays;
}

/** Fill unobserved time with the last known city, including the end of the year. */
export function normalizeStays(rows, { year = 2026, radiusKm = 25, keepRepeats = false } = {}) {
  const [lower, upper] = yearBounds(year);
  const stays = groupStays(candidatesInYear(rows, lower, upper), lower, upper, radiusKm, undefined, keepRepeats);
  const originals = new Map(rows.map((s) => [s.start, s]));
  for (const stay of stays) {
    const row = originals.get(stay.start);
    delete stay.outings;
    if (
      row?.end !== stay.end ||
      row?.start !== stay.start ||
      row?.lat !== stay.lat ||
      row?.lng !== stay.lng
    )
      delete stay.recordedMs;
    if (row?.lat !== stay.lat || row?.lng !== stay.lng) continue;
    const outings = row.outings?.filter(
      (p) =>
        p.from >= Date.parse(stay.start) &&
        p.until <= Date.parse(stay.end) &&
        p.until - p.from >= 900000 &&
        distanceKm(stay, p) <= 50,
    );
    if (outings?.length) stay.outings = outings;
    if (!Array.isArray(row.visits)) continue;
    const visits = row.visits.filter(
      (p) =>
        p.from >= Date.parse(stay.start) &&
        p.until <= Date.parse(stay.end) &&
        p.until - p.from >= 300000 &&
        distanceKm(stay, p) <= 50,
    );
    if (visits.length) stay.visits = visits;
  }
  return stays;
}

export function sampleItinerary(year = 2026) {
  return normalizeStays(sampleRows(year), { year });
}

function coordinateLabel(point) {
  return point.lat.toFixed(3) + '°, ' + point.lng.toFixed(3) + '°';
}

function* getPoints(document) {
  function* fix(location, start, end = start, priority = 1) {
    const point = coordinates(location);
    if (point)
      yield {
        ...point,
        start,
        end,
        priority,
        accuracy: Number(location.accuracyMeters ?? location.accuracy),
      };
  }
  const locationTime = (location) => location?.timestamp ?? location?.timestampMs;
  const segmentStart = (segment) =>
    segment.startTime ?? segment.duration?.startTimestamp ?? segment.duration?.startTimestampMs;
  const segmentEnd = (segment) =>
    segment.endTime ?? segment.duration?.endTimestamp ?? segment.duration?.endTimestampMs;

  const items = Array.isArray(document)
    ? document
    : (document?.semanticSegments ??
      document?.timelineObjects ??
      document?.locations ??
      document?.rawSignals);
  if (!Array.isArray(items))
    throw new Error('Choose a Google Timeline or Takeout JSON file, or paste itinerary CSV.');
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    if (item.position) {
      yield* fix(
        item.position,
        locationTime(item.position) ?? locationTime(item) ?? item.position.time,
      );
    }
    if (item.visit || item.placeVisit) {
      const visit = item.visit ?? item.placeVisit;
      const location =
        visit.topCandidate?.placeLocation ?? visit.placeLocation ?? visit.location ?? visit;
      const point = coordinates(location);
      if (point)
        yield {
          ...point,
          start: segmentStart(item) ?? segmentStart(visit),
          end: segmentEnd(item) ?? segmentEnd(visit),
          priority: 3,
          locality: typeof location.city === 'string' ? location.city.trim() : undefined,
          home: /HOME|RESIDENCE/i.test(
            visit.topCandidate?.semanticType ?? visit.semanticType ?? location.semanticType,
          ),
          evidence: visitEvidence(visit, location),
        };
    }
    const activity = item.activity ?? item.activitySegment;
    if (activity) {
      const start = segmentStart(item) ?? segmentStart(activity);
      const end = segmentEnd(item) ?? segmentEnd(activity);
      yield { start, end, meters: Number(activity.distanceMeters ?? activity.distance), movement: activity.topCandidate?.type || activity.activityType || 'MOVING' };
    }
    if (Array.isArray(item.timelinePath)) {
      const first = timestamp(segmentStart(item));
      for (const waypoint of item.timelinePath) {
        if (!waypoint) continue;
        const offset = numeric(waypoint.durationMinutesOffsetFromStartTime);
        const inferred = first + offset * 60000;
        const time = waypoint.time ?? locationTime(waypoint) ?? inferred;
        yield* fix(waypoint.point ?? waypoint, time);
      }
    }
    if (item.start && (item.placeName || item.lat != null || item.lng != null)) {
      yield manualRow(item);
    } else if (locationTime(item) != null) {
      yield* fix(item, locationTime(item));
    }
  }
}

// Handles quoted commas, embedded line breaks, doubled quotes and TSV.
function delimitedRows(text) {
  const firstLine = text.split(/\r?\n/, 1)[0];
  const separator = firstLine.includes('\t') ? '\t' : ',';
  const rows = [];
  let fields = [],
    buffer = '',
    quote = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quote && text[i + 1] === '"') {
        buffer += '"';
        i++;
      } else quote = !quote;
    } else if (char === separator && !quote) {
      fields.push(buffer.trim());
      buffer = '';
    } else if ((char === '\r' || char === '\n') && !quote) {
      fields.push(buffer.trim());
      if (fields.some(Boolean)) rows.push(fields);
      fields = [];
      buffer = '';
      if (char === '\r' && text[i + 1] === '\n') i++;
    } else buffer += char;
  }
  if (quote) throw new Error('A CSV field is missing its closing quotation mark.');
  fields.push(buffer.trim());
  if (fields.some(Boolean)) rows.push(fields);
  return rows;
}

const fieldNames = new Map(
  Object.entries({
    start: 'start',
    startdate: 'start',
    starttime: 'start',
    date: 'start',
    end: 'end',
    enddate: 'end',
    endtime: 'end',
    city: 'placeName',
    place: 'placeName',
    placename: 'placeName',
    name: 'placeName',
    lat: 'lat',
    latitude: 'lat',
    lng: 'lng',
    lon: 'lng',
    longitude: 'lng',
  }),
);

function manualRow(input, line) {
  const prefix = line ? 'Row ' + line + ': ' : '';
  const start = timestamp(input.start);
  const end = input.end != null && input.end !== '' ? timestamp(input.end) : start;
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    throw new Error(prefix + 'use a valid start and end date in YYYY-MM-DD or ISO timestamp format.');
  }
  const placeName = String(input.placeName ?? '').trim();
  const point = coordinates(input);
  if (!point && [input.lat, input.lng].some((value) => value !== '' && value != null)) {
    throw new Error(prefix + 'provide both latitude (−90 to 90) and longitude (−180 to 180).');
  }
  if (!placeName && !point) throw new Error(prefix + 'enter a city name or its coordinates.');
  return { start, end, placeName, ...point, manual: true };
}

function parseCSV(text) {
  const ranges = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rangePattern =
    /^(?:[-•]\s*)?`?(\d{4}-\d\d-\d\d)`?\s+(?:to|[-–—])\s+`?(\d{4}-\d\d-\d\d)`?\s*:\s*(.+)$/i;
  if (rangePattern.test(ranges[0])) {
    return ranges.map((line, index) => {
      const parts = line.match(rangePattern);
      if (!parts)
        throw new Error(
          'Row ' + (index + 1) + ': use YYYY-MM-DD to YYYY-MM-DD followed by a colon and city name.',
        );
      return manualRow({ start: parts[1], end: parts[2], placeName: parts[3] }, index + 1);
    });
  }
  const rows = delimitedRows(text);
  const header = rows[0]?.map((s) => fieldNames.get(s.toLowerCase().replace(/[\s_-]/g, ''))) ?? [];
  const hasHeader = header.includes('start');
  const columns = hasHeader ? header : ['start', 'end', 'placeName', 'lat', 'lng'];
  return rows.slice(hasHeader ? 1 : 0).map((fields, index) => {
    const input = Object.fromEntries(columns.map((key, i) => [key, fields[i]]).filter(([key]) => key));
    return manualRow(input, index + (hasHeader ? 2 : 1));
  });
}

export async function parseTimeline(
  text,
  { year = 2026, radiusKm = 25, cityDataUrl, catalogUrl } = {},
) {
  if (typeof text !== 'string' || !text.trim())
    throw new Error('Choose a Timeline file or paste your itinerary.');
  const contents = text.trim();
  const [lower, upper] = yearBounds(year);
  let observations;
  if (/^[\[{]/.test(contents)) {
    let document;
    try {
      document = JSON.parse(contents);
    } catch {
      throw new Error('The JSON could not be read. Choose a complete Timeline or Takeout export.');
    }
    observations = getPoints(document);
  } else observations = parseCSV(contents);

  const rows = candidatesInYear(observations, lower, upper);
  if (!rows.length)
    throw new Error('No valid locations found for ' + year + '. Check the year and file contents.');
  if (!Number.isFinite(radiusKm) || radiusKm < 0)
    throw new Error('The merge radius must be zero or greater.');
  const { stops, observations: recorded } = stopRows(rows, lower, upper);
  const needsCityIndex = stops.some((row) => !row.placeName || !coordinates(row));
  const index = needsCityIndex ? await getGazetteer(cityDataUrl) : undefined;
  const manual = stops.some((r) => r.manual);
  const stays = manual
    ? groupStays(stops, lower, upper, radiusKm, index)
    : groupStays(await summarizeStops(stops, index, radiusKm, coordinateLabel), lower, upper, 0, index);
  attachRoutes(stays, rows);
  await attachVisits(stays, recorded, catalogUrl);
  return stays;
}
