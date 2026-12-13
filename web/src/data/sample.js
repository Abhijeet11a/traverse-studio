export const sampleCities = {
  Noida: [28.5355, 77.391],
  Kolkata: [22.5726, 88.3639],
  Srinagar: [34.0837, 74.7973],
  Coimbatore: [11.0168, 76.9558],
  Rameshwaram: [9.2876, 79.3129],
  Ooty: [11.4102, 76.695],
  Rishikesh: [30.0869, 78.2676],
  Mussoorie: [30.4598, 78.0644],
  Chakrata: [30.7044, 77.8639],
};

// Original date ranges, before extending the previous stay through gaps.
const sample = [
  ['01-01', '01-22', 'Noida'],
  ['01-22', '02-09', 'Kolkata'],
  ['02-09', '03-03', 'Noida'],
  ['03-03', '03-07', 'Srinagar'],
  ['03-07', '05-22', 'Noida'],
  ['05-22', '07-13', 'Kolkata'],
  ['07-13', '07-16', 'Noida'],
  ['07-16', '07-22', 'Kolkata'],
  ['07-23', '07-26', 'Coimbatore'],
  ['07-26', '07-28', 'Rameshwaram'],
  ['07-28', '07-31', 'Coimbatore'],
  ['08-01', '08-02', 'Ooty'],
  ['08-02', '08-04', 'Coimbatore'],
  ['08-04', '08-08', 'Kolkata'],
  ['08-08', '08-28', 'Noida'],
  ['08-28', '08-30', 'Rishikesh'],
  ['09-01', '09-03', 'Mussoorie'],
  ['09-04', '10-18', 'Noida'],
  ['10-18', '10-22', 'Chakrata'],
  ['10-22', '12-31', 'Noida'],
];

export function sampleRows(year) {
  return sample.map(([start, end, placeName]) => {
    const [lat, lng] = sampleCities[placeName];
    return { placeName, lat, lng, start: year + '-' + start, end: year + '-' + end };
  });
}
