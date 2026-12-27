import { distanceKm } from './gazetteer.js';

// A fictional travel year. No generated matches are added to imported projects.
export function demoJourney(year = 2026) {
  const dates = ['01-01', '04-10', '04-24', '05-15'];
  const cities = [
    ['New York', 40.7128, -74.006],
    ['Paris', 48.8566, 2.3522],
    ['Tokyo', 35.6762, 139.6503],
    ['New York', 40.7128, -74.006],
  ];
  const start = (i) =>
    new Date(i === 4 ? Date.UTC(year + 1, 0, 1) : year + '-' + dates[i] + 'T00:00:00Z').toISOString();
  const stays = cities.map(([placeName, lat, lng], i) => ({
    placeName,
    country: ['US','FR','JP','US'][i],
    lat,
    lng,
    start: start(i),
    end: start(i + 1),
  }));
  function point(index, day, lat, lng, name, category, country, article) {
    const from = Date.parse(year + '-' + day),
      stay = stays[index],
      distance = distanceKm(stay, { lat, lng });
    const p = { lat, lng, name, category, distance, from, until: from + 5400000 };
    if (article) (stay.visits ??= []).push({ ...p, country, article, named: true, meters: 0 });
    else (stay.outings ??= []).push({ ...p, area: name, count: 1 });
  }
  point(
    1,
    '04-12T14:00:00+02:00',
    48.8583,
    2.2944,
    'La Tour Eiffel',
    'Landmark',
    'France',
    'Paris/7th arrondissement',
  );
  point(
    1,
    '04-16T10:00:00+02:00',
    48.86109,
    2.33575,
    'Musée du Louvre',
    'Museum',
    'France',
    'Paris/1st arrondissement',
  );
  point(1, '04-19T11:00:00+02:00', 48.8049, 2.1204, 'Versailles', 'Local stop');
  point(
    2,
    '04-26T18:00:00+09:00',
    35.65861,
    139.74556,
    'Tokyo Tower',
    'Viewpoint',
    'Japan',
    'Tokyo/Minato',
  );
  point(
    2,
    '05-01T13:00:00+09:00',
    35.71014,
    139.81083,
    'Tokyo Skytree',
    'Landmark',
    'Japan',
    'Tokyo/Sumida',
  );
  point(2, '05-03T13:00:00+09:00', 35.7148, 139.7967, 'Asakusa', 'Local stop');
  point(2, '05-09T18:30:00+09:00', 35.6595, 139.7005, 'Shibuya', 'Local stop');
  return stays;
}
