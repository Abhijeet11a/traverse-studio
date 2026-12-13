// A pole-centred, equidistant overview for wide routes in one hemisphere.
// The canvas is painted once per hemisphere and palette. Panning and zooming
// reuse that raster. Local views keep the normal north-up projection.
const rad = Math.PI / 180;
let texture;
export function polarLayout(places, center, w, h, options) {
  if (options.focus || places.length < 3) return;
  const sign = Math.sign(places[0].stay.lat);
  if (!places.every(({ stay }) => stay.lat * sign >= 20)) return;
  const [west, east] = places.reduce(
    ([lo, hi], { stay }) => {
      const d = ((stay.lng - center + 540) % 360) - 180;
      return [Math.min(lo, d), Math.max(hi, d)];
    },
    [180, -180],
  );
  if (east - west < 155) return;
  function point(lng, lat) {
    const a = (lng - center) * rad,
      r = 90 - lat * sign;
    return [Math.sin(a) * r, Math.cos(a) * r * sign];
  }
  let l = Infinity,
    r = -Infinity,
    t = Infinity,
    b = -Infinity;
  for (const { stay } of places) {
    const [x, y] = point(stay.lng, stay.lat);
    l = Math.min(l, x);
    r = Math.max(r, x);
    t = Math.min(t, y);
    b = Math.max(b, y);
  }
  const top = 95,
    bottom = options.stats ? 134 : 80;
  const scale =
    Math.max(0.5, Math.min((w - 130) / Math.max(1, r - l), (h - top - bottom) / Math.max(1, b - t))) *
    options.zoom;
  const cx = w / 2 + options.panX - ((r + l) * scale) / 2;
  const cy = (h + top - bottom) / 2 + options.panY - ((b + t) * scale) / 2;
  return {
    cx,
    cy,
    scale,
    sign,
    center,
    point(lng, lat) {
      const [x, y] = point(lng, lat);
      return [cx + x * scale, cy + y * scale];
    },
  };
}

function createTexture(assets, dark, sign, compact) {
  const size = compact ? 1024 : 1600,
    half = size / 2,
    unit = half / 130;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const ocean = ctx.createRadialGradient(half, half, 10, half, half, half);
  ocean.addColorStop(0, dark ? '#174563' : '#e1f2f6');
  ocean.addColorStop(1, dark ? '#06182b' : '#91c3dd');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, size, size);
  ctx.strokeStyle = dark ? '#50809a88' : '#96b7bf';
  ctx.lineWidth = 0.85;
  for (const [bounds, rings, n] of assets.world.land) {
    if ((sign === 1 ? bounds[3] : -bounds[1]) < -42) continue;
    ctx.beginPath();
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i += 2) {
        const a = ring[i] * rad,
          r = unit * (90 - sign * ring[i + 1]);
        const x = half + Math.sin(a) * r,
          y = half + sign * Math.cos(a) * r;
        if (i) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
      }
      ctx.closePath();
    }
    ctx.fillStyle = (dark ? ['#18455a', '#1a4252', '#1d4b59'] : ['#f0f5ed', '#e4eee9', '#f6f7ef'])[
      n % 3
    ];
    ctx.fill('evenodd');
    ctx.stroke();
  }
  // Sample the same Natural Earth relief at a bounded resolution.
  if (assets.relief && !compact) {
    const src = document.createElement('canvas');
    src.width = 1600;
    src.height = 800;
    const sc = src.getContext('2d');
    sc.drawImage(assets.relief, 0, 0, 1600, 800);
    const rgb = sc.getImageData(0, 0, 1600, 800).data,
      im = ctx.getImageData(0, 0, size, size);
    for (let j = -half; j < half; j++)
      for (let i = -half; i < half; i++) {
        const x = Math.floor((((Math.atan2(i, j * sign) / rad + 540) % 360) * 1600) / 360);
        const y = Math.floor(((90 - sign * (90 - Math.sqrt(i * i + j * j) / unit)) * 800) / 180);
        const delta = (rgb[4 * (y * 1600 + x)] - 226) * (dark ? 0.26 : 0.3) || 0;
        const k = ((j + half) * size + i + half) * 4;
        im.data[k] += delta;
        im.data[k + 1] += delta;
        im.data[k + 2] += delta;
      }
    ctx.putImageData(im, 0, 0);
  }
  ctx.strokeStyle = dark ? '#acd5ff25' : '#426e9026';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  for (let i = 0; i < 360; i += 15) {
    ctx.moveTo(half, half);
    ctx.lineTo(half + half * Math.cos(i * rad), half + half * Math.sin(i * rad));
  }
  for (let i = 15; i <= 130; i += 15) {
    ctx.moveTo(half + i * unit, half);
    ctx.arc(half, half, i * unit, 0, 2 * Math.PI);
  }
  ctx.stroke();
  return canvas;
}
export function drawPolar(ctx, p, assets, dark, w, h) {
  const compact = w < 600;
  if (!texture || texture.dark !== dark || texture.sign !== p.sign || texture.compact !== compact)
    texture = { sign: p.sign, dark, compact, canvas: createTexture(assets, dark, p.sign, compact) };
  ctx.save();
  ctx.fillStyle = dark ? '#06182b' : '#91c3dd';
  ctx.fillRect(0, 0, w, h);
  ctx.translate(p.cx, p.cy);
  ctx.rotate(p.sign * p.center * rad);
  const radius = p.scale * 130;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(texture.canvas, -radius, -radius, 2 * radius, 2 * radius);
  ctx.restore();
}
// Repeat a seam-crossing link one world apart, so each end joins its marker.
export function traceLeg(path, x, y, u, v, sx) {
  const bend = sx ? 0.1 : 0.16;
  const wrap = sx && Math.abs(x - u) > 180 * sx ? Math.sign(x - u) * 360 * sx : 0;
  const end = u + wrap;
  const cx = (x + end) / 2 + (v - y) * bend;
  const cy = (y + v) / 2 - (end - x) * bend;
  path.moveTo(x, y);
  path.quadraticCurveTo(cx, cy, end, v);
  if (wrap) {
    path.moveTo(x - wrap, y);
    path.quadraticCurveTo(cx - wrap, cy, u, v);
  }
}

export function drawJourney(ctx, places, links, p, w, h, selected, dark, occupied) {
  const accent = dark ? '#75f3d8' : '#006bb1';
  const active = dark ? '#79f3d9' : '#006d65';
  const route = new Path2D();
  for (const { a, b } of links) {
    const [x, y] = p.point(a.lng, a.lat),
      [u, v] = p.point(b.lng, b.lat);
    traceLeg(route, x, y, u, v, p.sx);
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = dark ? '#102031bb' : '#ffffffdf';
  ctx.lineWidth = 5;
  ctx.stroke(route);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.4;
  if (dark) {
    ctx.shadowColor = '#20f8e5';
    ctx.shadowBlur = 6;
  }
  ctx.stroke(route);
  ctx.shadowBlur = 0;
  const markers = [];
  for (const { stay, index } of places) {
    const [x, y] = p.point(stay.lng, stay.lat);
    if (x < 0 || x > w || y < 0 || y > h) continue;
    const current = stay.lat === selected?.lat && stay.lng === selected?.lng;
    markers.push({ x, y, stay, index, current });
    for (const [r, c] of [
      [current ? 13 : 9, accent + '42'],
      [current ? 7 : 5.6, '#fff'],
      [current ? 5 : 3.6, current ? '#007e70' : '#0068ae'],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 2 * Math.PI);
      ctx.fillStyle = c;
      ctx.fill();
    }
  }
  ctx.font = '600 14px Geist, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const boxes = [];
  for (const m of markers.sort((a, b) => Number(b.current) - Number(a.current))) {
    const { x, y, current, stay, index } = m;
    const width = Math.min(ctx.measureText(stay.placeName).width + 18, w * 0.42, 190);
    const left = Math.max(6, Math.min(w - width - 6, x - width / 2));
    const positions = [
      [left, y - 41],
      [left, y + 14],
      [x + 14, y - 14],
      [x - 14 - width, y - 14],
    ];
    if (current) positions.unshift(positions.splice(1, 1)[0]);
    for (const [a, b] of positions) {
      const end = a + width,
        base = b + 27;
      if (
        a < 4 ||
        b < 4 ||
        end > w - 4 ||
        base > h - 4 ||
        occupied.some(([l, t, r, d]) => a < r + 3 && end > l - 3 && b < d + 3 && base > t - 3)
      )
        continue;
      const box = [a, b, end, base];
      occupied.push(box);
      boxes.push({ index, box });
      ctx.shadowColor = '#0a243e33';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = current ? active : dark ? '#0e2035' : '#ffffff';
      ctx.beginPath();
      ctx.roundRect(a, b, width, 27, 7);
      ctx.fill();
      ctx.shadowBlur = ctx.shadowOffsetY = 0;
      ctx.fillStyle = current ? (dark ? '#052b31' : 'white') : dark ? '#f7fbff' : '#0d2a3c';
      ctx.fillText(stay.placeName, a + 9, b + 14, width - 18);
      break;
    }
    occupied.push([x - 5, y - 5, x + 5, y + 5]);
  }
  return boxes.concat(
    markers.map(({ x, y, index }) => ({ index, box: [x - 13, y - 13, x + 13, y + 13] })),
  );
}
