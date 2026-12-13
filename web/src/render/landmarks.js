const palette = {
  'Local stop': '#146d67',
  Museum: '#7155ba',
  Heritage: '#bb552e',
  Nature: '#247453',
  Viewpoint: '#166f9c',
  Landmark: '#ac446e',
};
function smooth(value) {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
}
// A stable order keeps existing labels still as more points enter the view.
export function drawLandmarks(ctx, places, p, w, h, progress, options = {}) {
  if (!places.length || progress <= 0) return;
  const dark = options.dark;
  const top = options.film ? (options.title ? 175 : 76) : 20;
  const bottom = h - (options.film ? (options.caption ? 155 : 90) : 42);
  const center = h / 2;
  const occupied = [[w / 2 - 84, center - 35, w / 2 + 84, center + 50]];
  if (!options.film) occupied.push([w - 55, 0, w, 174]);
  const labels = [];
  ctx.save();
  ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  if (options.film && options.stay) {
    const [cx, cy] = p.point(options.stay.lng, options.stay.lat);
    ctx.save();
    ctx.globalAlpha = Math.min(1, progress) * 0.42;
    ctx.strokeStyle = dark ? '#c8deff' : '#5a8c85';
    ctx.lineWidth = 0.85;
    ctx.setLineDash([2, 4]);
    const interval = [1, 2, 5, 10, 20, 50].find((km) => (km * p.sy) / 111.195 >= 52) || 50;
    for (let ring = 1; ring <= 3; ring++) {
      const km = interval * ring;
      const r = (km * p.sy) / 111.195;
      if (km > 50 || r > h * 0.46) break;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = dark ? 'white' : '#234c48';
      ctx.font = '10px monospace';
      ctx.textAlign = 'center';
      if (cy + r < h - 142) ctx.fillText(km + ' km', cx, cy + r + 8);
    }
    ctx.restore();
  }
  let visibleIndex = 0;
  for (const place of places) {
    const [x, y] = p.point(place.lng, place.lat);
    if (x < 4 || x > w - 4 || y < 5 || y > h - 5) continue;
    const alpha = smooth((progress - visibleIndex++ * Math.min(0.093, 0.68 / places.length)) / 0.32);
    if (!alpha) continue;
    const width = Math.min(w * 0.47, ctx.measureText(place.name).width + 30);
    const side = x < w / 2 ? -1 : 1;
    let position;
    for (const offset of [0, -34, 34, -68, 68, -102, 102, -136, 136, -170, 170]) {
      for (const direction of [side, -side]) {
        const left = direction === 1 ? w - width - 12 : 12;
        const cy = Math.min(bottom, Math.max(top, y + offset));
        const box = [left, cy - 15, left + width, cy + 15];
        if (
          occupied.some(
            (b) => box[0] < b[2] + 4 && box[2] > b[0] - 4 && box[1] < b[3] + 3 && box[3] > b[1] - 3,
          )
        )
          continue;
        occupied.push(box);
        position = { left, cy, direction };
        break;
      }
      if (position) break;
    }
    if (!position) continue;
    const { left, cy, direction } = position;
    const color = palette[place.category] || palette.Landmark;
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = dark ? '#f8edcf' : color;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(direction === 1 ? left : left + width, cy);
    ctx.stroke();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.strokeStyle = 'white';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, 4 * alpha, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    labels.push({ place, left, cy, width, color, alpha });
  }
  for (const { place, left, cy, width, color, alpha } of labels) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(left, cy - 8 * (1 - alpha));
    ctx.scale(0.92 + 0.08 * alpha, 0.92 + 0.08 * alpha);
    ctx.shadowColor = '#0f302d35';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = dark ? '#18243a' : '#fffefa';
    ctx.beginPath();
    ctx.roundRect(0, -13, width, 26, 8);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(13, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'white';
    ctx.font = 'bold 10px Arial';
    ctx.fillText('★', 8.4, 0.5);
    ctx.fillStyle = dark ? 'white' : '#1b3430';
    ctx.font = '600 12px "Segoe UI", Arial, sans-serif';
    ctx.fillText(place.name, 24, 0, width - 29);
    ctx.restore();
  }
  ctx.restore();
}
