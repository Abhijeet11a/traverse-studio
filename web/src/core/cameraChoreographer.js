import { displayedFor } from './landmarks.js';
import { timestampToVideoTime } from './timeMath.js';

const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const wrapLongitude = (lng) => ((((lng + 180) % 360) + 360) % 360) - 180;
const cosine = (latitude) => Math.max(0.08, Math.cos((latitude * Math.PI) / 180));
const lerp = (a, b, t) => a + (b - a) * t;
function ease(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

// A camera span is the vertical field of view, measured in latitude degrees.
export function fitLocations(points, aspect = 9 / 16, padding = 1.34) {
  if (!points.length) return { lat: 15, lng: 0, span: 150 };
  const longitudes = points.map((p) => wrapLongitude(p.lng)).sort((a, b) => a - b);
  let gap = -1,
    west = longitudes[0];
  let south = 90,
    north = -90;
  points.forEach(({ lat }) => {
    south = Math.min(south, lat);
    north = Math.max(north, lat);
  });
  for (let i = 0; i < longitudes.length; i++) {
    const next = longitudes[(i + 1) % longitudes.length];
    const diff = next + (i === longitudes.length - 1 ? 360 : 0) - longitudes[i];
    if (diff > gap) {
      gap = diff;
      west = next;
    }
  }
  const lat = (south + north) / 2;
  const width = 360 - gap;
  const span = Math.max(3, north - south, (width * cosine(lat)) / aspect) * padding;
  return { lat, lng: wrapLongitude(west + width / 2), span };
}

export function arcPoint(a, b, progress) {
  const t = clamp(progress, 0, 1);
  const deltaLon = wrapLongitude(b.lng - a.lng);
  const deltaLat = b.lat - a.lat;
  const cos = cosine((a.lat + b.lat) / 2);
  // Choosing the bend by direction keeps return journeys on the same arc.
  const direction = deltaLon === 0 ? Math.sign(deltaLat) : Math.sign(deltaLon);
  const bend = 0.14 * direction * 4 * t * (1 - t);
  return {
    lat: clamp(a.lat + deltaLat * t + deltaLon * cos * bend, -89.9, 89.9),
    lng: wrapLongitude(a.lng + deltaLon * t - (deltaLat / cos) * bend),
  };
}

export function interpolateCamera(a, b, t) {
  const p = ease(t);
  if (p === 0) return { ...a };
  if (p === 1) return { ...b };
  const span = Math.exp(lerp(Math.log(a.span), Math.log(b.span), p));
  // Move the center in screen space. A linear geographic pan outruns the
  // shrinking field of view on long international approaches.
  const fraction = Math.abs(a.span - b.span) < 1e-8 ? p : (span - a.span) / (b.span - a.span);
  const anchored = b.span < a.span ? 1 - (1 - fraction) * (1 - p) : fraction * p;
  return {
    lat: lerp(a.lat, b.lat, anchored),
    lng: wrapLongitude(a.lng + wrapLongitude(b.lng - a.lng) * anchored),
    span,
  };
}

export function phaseBudget(length, hasDestination = true) {
  if (!hasDestination) {
    const incoming = Math.min(0.25, length * 0.35);
    return { incoming, hold: length - incoming, outgoing: 0, travel: 0 };
  }
  if (length >= 0.9) {
    return { incoming: 0.25, hold: length - 0.75, outgoing: 0.2, travel: 0.3 };
  }
  return { incoming: length * 0.2, hold: length * 0.3, outgoing: length * 0.2, travel: length * 0.3 };
}

export function createCameraTimeline(stays, settings) {
  const { year, duration = 24, outro = 2 } = settings;
  const overview = fitLocations(stays);
  const segments = stays.map((stay, i) => {
    const scene = settings.clock?.[i];
    const start = scene ? scene.from / settings.fps : timestampToVideoTime(stay.start, year, duration);
    const end = scene ? scene.to / settings.fps : timestampToVideoTime(stay.end, year, duration);
    const destination = stays[i + 1]?.cutBefore ? null : stays[i + 1];
    const picks = displayedFor(settings, stay);
    const reach = Math.max(0, ...picks.map((place) => place.distance));
    const city = {
      lat: stay.lat,
      lng: stay.lng,
      span: picks.length ? Math.max(0.29, reach / 25) : settings.style === 'voyage' ? 16 : 2.9,
    };
    const bridge = destination
      ? fitLocations([stay, destination, arcPoint(stay, destination, 0.5)])
      : city;
    const budget = phaseBudget(end - start, Boolean(destination));
    if (picks.length) {
      const extension = Math.min(0.55, budget.hold * 0.24);
      budget.incoming += extension;
      budget.hold -= extension;
    }
    return { stay, start, end, city, bridge, budget, picks };
  });
  return { overview, segments, duration, outro };
}

function findSegment(segments, t) {
  let low = 0,
    high = segments.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (segments[mid].end <= t) low = mid + 1;
    else high = mid;
  }
  return low;
}

// All animation state comes from absolute video time. Seeking needs no replay.
export function getCameraAndAvatarState(t, timeline) {
  const { overview, segments, duration, outro } = timeline;
  if (!segments.length) return { phase: 'EMPTY', camera: overview, index: -1, avatar: null };
  const index = findSegment(segments, t);
  const { stay, start, city, bridge, budget } = segments[index];
  const state = { index, avatar: stay, camera: city, label: 1, travelProgress: 0 };
  if (t >= duration) {
    const progress = outro ? (t - duration) / (outro * 0.7) : 1;
    return {
      ...state,
      phase: 'FINALE_OUTRO',
      camera: interpolateCamera(city, overview, progress),
      label: 1 - ease(progress),
    };
  }
  const elapsed = Math.max(0, t - start);
  if (elapsed < budget.incoming) {
    const origin = index === 0 || stay.cutBefore ? overview : segments[index - 1].bridge;
    const progress = elapsed / budget.incoming;
    return { ...state, phase: 'ZOOM_IN', camera: interpolateCamera(origin, city, progress), label: 0 };
  }
  const holdTime = elapsed - budget.incoming;
  if (holdTime < budget.hold || !segments[index + 1]) {
    return {
      ...state,
      phase: 'STAY_HOLD',
      label: ease(holdTime / Math.max(0.001, Math.min(0.16, budget.hold / 2))),
    };
  }
  const departureTime = holdTime - budget.hold;
  if (departureTime < budget.outgoing) {
    const progress = departureTime / budget.outgoing;
    return {
      ...state,
      phase: 'ZOOM_OUT',
      camera: interpolateCamera(city, bridge, progress),
      label: 1 - ease(progress),
    };
  }
  const progress = ease((departureTime - budget.outgoing) / budget.travel);
  return {
    ...state,
    phase: 'TRAVEL',
    camera: bridge,
    label: 0,
    travelProgress: progress,
    avatar: arcPoint(stay, segments[index + 1].stay, progress),
  };
}
