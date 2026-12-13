import { distanceKm } from '../data/gazetteer.js';
import { metroResolver } from '../data/metro.js';

const minute = 60000,
  minStay = 15 * minute;
const dwell = (row) => row.end - row.start;

// A timed sequence of fixes can establish dwell, but never venue evidence.
// Require real timestamps and restart on movement or a gap in coverage.
function stationary(rows) {
  const stops = [];
  let first,
    last,
    count = 0;
  function finish() {
    if (count >= 3 && last.start - first.start >= minStay) stops.push({ ...first, end: last.start });
    first = last = undefined;
    count = 0;
  }
  for (const row of rows) {
    if (row.movement || row.inTransit || row.accuracy > 200 || row.accuracy < 0) {
      finish();
      continue;
    }
    if (last && (row.start - last.start > 15 * minute || distanceKm(first, row) > 0.2)) finish();
    if (last && last.start === row.start) continue;
    first ??= row;
    last = row;
    count++;
  }
  finish();
  return stops;
}

export function stopRows(rows, lower, upper) {
  const movement = rows.filter((r) => r.movement && r.end > r.start);
  const rail = movement.filter((r) => /TRAIN|RAIL|SUBWAY|METRO|TRAM/i.test(r.movement));
  const semantic = rows.some((r) => r.priority === 3 || r.manual);
  const observations = [];
  let m = 0,
    until = -Infinity,
    train = 0,
    previous = -Infinity;
  for (const row of rows) {
    if (row.movement) {
      if (!semantic) observations.push(row);
      continue;
    }
    if (row.manual) {
      observations.push(row);
      continue;
    }
    if (semantic && row.priority !== 3) continue;
    const start = Math.max(row.start, lower),
      end = Math.min(row.end, upper);
    while (m < movement.length && movement[m].start <= start)
      until = Math.max(until, movement[m++].end);
    if (!semantic) {
      observations.push({ ...row, inTransit: start < until });
      continue;
    }
    while (train < rail.length && rail[train].start <= start)
      previous = Math.max(previous, rail[train++].end);
    // A short station pause between rail legs is a transfer.
    const next = rail[train]?.start ?? Infinity;
    if (
      start < previous ||
      next < end ||
      (start - previous <= 10 * minute && next - end <= 10 * minute && end - start < 60 * minute)
    )
      continue;
    if (end > start) observations.push({ ...row, start, end });
  }
  const stops = semantic
    ? observations.filter((r) => r.manual || dwell(r) >= minStay)
    : stationary(observations);
  if (!stops.length)
    throw new Error(
      'No stationary stays of at least 15 minutes were found. Try a Timeline export with recorded visits or enter stays manually.',
    );
  return { stops, observations };
}

function winner(rows) {
  const groups = new Map();
  let best;
  for (const r of rows) {
    const g = groups.get(r.placeName) ?? { duration: 0, point: r };
    groups.set(r.placeName, g);
    g.duration += dwell(r);
    if (dwell(r) > dwell(g.point)) g.point = r;
    if (!best || g.duration > best.duration) best = g;
  }
  return best.point;
}

// A nearby move becomes a separate stay when the new city has a full
// day's recorded dwell. Shorter excursions remain available for city zoom.
function splitMoves(rows) {
  const blocks = [];
  let primary;
  for (let i = 0; i < rows.length;) {
    const first = rows[i];
    let duration = 0,
      j = i;
    while (j < rows.length && rows[j].placeName === first.placeName) duration += dwell(rows[j++]);
    if (duration >= 24 * 60 * minute) {
      if (primary && primary !== first.placeName) blocks.push([]);
      primary = first.placeName;
    }
    if (!blocks.length) blocks.push([]);
    for (; i < j; i++) blocks.at(-1).push(rows[i]);
  }
  return blocks;
}

export async function summarizeStops(rows, index, radiusKm, coordinateLabel) {
  const resolve = await metroResolver(rows);
  const clusters = [];
  let anchor;
  for (const row of rows) {
    row.placeName =
      row.locality || (resolve(row) ?? index.nearest(row)?.placeName ?? coordinateLabel(row));
    if (!anchor || distanceKm(anchor, row) > radiusKm) {
      clusters.push([]);
      anchor = row;
    } else if (dwell(row) > dwell(anchor)) anchor = row;
    clusters.at(-1).push(row);
  }
  return clusters.flatMap(splitMoves).map((block) => {
    const base = winner(block);
    const outings = [];
    let recordedMs = 0,
      lastEnd = -Infinity;
    for (const r of block) {
      // Count actual time once, even with duplicate intervals in an export.
      recordedMs += Math.max(0, r.end - Math.max(lastEnd, r.start));
      lastEnd = Math.max(lastEnd, r.end);
      const distance = distanceKm(base, r);
      if (distance < 1 || distance > 50 || r.home) continue;
      const same = outings.find((p) => p.area === r.placeName && distanceKm(p, r) < 1);
      if (same) {
        same.count++;
        if (dwell(r) <= same.until - same.from) continue;
      }
      const item = same ?? { area: r.placeName, count: 1, category: 'Local stop' };
      Object.assign(item, {
        name: r.placeName,
        lat: r.lat,
        lng: r.lng,
        distance,
        from: r.start,
        until: r.end,
      });
      if (!same) outings.push(item);
    }
    return {
      recordedMs,
      placeName: base.placeName,
      lat: base.lat,
      lng: base.lng,
      start: block[0].start,
      end: block.at(-1).end,
      ...(outings.length ? { outings: outings.sort((a, b) => a.from - b.from) } : {}),
    };
  });
}
