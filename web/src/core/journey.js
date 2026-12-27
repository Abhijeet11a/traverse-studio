import { distanceKm } from '../data/gazetteer.js';

export function journey(stays) {
  const cities = new Map();
  let total = 0,
    estimated = false;
  const legs = stays.map((stay, i) => {
    const name = stay.placeName.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' ');
    const matches = cities.get(name) || [];
    if (
      !matches.some(
        (p) =>
          (!p.country || !stay.country || p.country === stay.country) && distanceKm(p, stay) < 50,
      )
    )
      matches.push(stay);
    cities.set(name, matches);
    const prev = stays[i - 1];
    if (!prev || stay.cutBefore || stay.leg === 'Stay' || !distanceKm(prev, stay))
      return { distance: 0 };
    const routed =
      Number.isFinite(stay.routeKm) &&
      stay.routeKm > 0 &&
      (!stay.routeFrom || stay.routeFrom === originKey(prev, stay));
    const distance = routed ? stay.routeKm : distanceKm(prev, stay);
    total += distance;
    estimated ||= !routed;
    return { distance, approximate: !routed };
  });
  return {
    legs,
    total,
    estimated,
    count: [...cities.values()].reduce((n, a) => n + a.length, 0),
  };
}

function originKey(a, b) {
  return [a.start, a.lat, a.lng, b.lat, b.lng].join('/');
}

// Accept non-overlapping activity intervals between consecutive arrivals.
export function attachRoutes(stays, rows) {
  const moves = rows.filter((r) => r.movement && r.end > r.start);
  let j = 0;
  for (let i = 1; i < stays.length; i++) {
    const a = stays[i - 1],
      b = stays[i],
      end = Date.parse(b.start);
    let cursor = Date.parse(a.start),
      meters = 0,
      complete = true;
    const seen = new Set();
    while (j < moves.length && moves[j].start < end) {
      const r = moves[j++];
      if (r.end <= Date.parse(a.start)) continue;
      const key = [r.start, r.end, r.meters].join('/');
      if (seen.has(key)) continue;
      seen.add(key);
      if (r.start < cursor || r.end > end || !Number.isFinite(r.meters) || r.meters <= 0)
        complete = false;
      cursor = r.end;
      meters += r.meters;
    }
    if (complete && meters && meters >= distanceKm(a, b) * 950) {
      b.routeKm = meters / 1000;
      b.routeFrom = originKey(a, b);
    }
  }
}
