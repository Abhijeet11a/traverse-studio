import { drawLandmarks } from './landmarks.js';
import { arcPoint, wrapLongitude, interpolateCamera } from '../core/cameraChoreographer.js';
import { journey } from '../core/journey.js';
import { boundaries, contextCities } from './detail.js';
import { legs } from '../core/legs.js';

const palette = ['#ffad39', '#b28aff', '#51ddff', '#f977bc', '#66f1ba'];
const clamp = (n, l, h) => Math.max(l, Math.min(h, n));
const smooth = (n) => {
  const t = clamp(n, 0, 1);
  return t * t * (3 - 2 * t);
};
const plans = new WeakMap();
function planFor(timeline) {
  if (plans.has(timeline)) return plans.get(timeline);
  const summary = journey(timeline.segments.map((s) => s.stay));
  const plan = timeline.segments.map(({ stay, start, end }, i, all) => {
    const next = all[i + 1]?.stay;
    return {
      stay,
      start,
      end,
      ...summary.legs[i],
      summary,
      points:
        !next || !summary.legs[i + 1].distance
          ? []
          : Array.from({ length: 65 }, (_, k) => arcPoint(stay, next, k / 64)),
    };
  });
  plans.set(timeline, plan);
  return plan;
}

// Perspective strips and anchors use reciprocal transformations of the same plane.
export function earthFrame(ctx, texture, timeline, state, t, settings, world) {
  const plan = planFor(timeline);
  const { index } = state;
  const current = plan[index],
    next = plan[index + 1];
  const f = clamp((t - current.start) / (current.end - current.start), 0, 1);
  const progress = next?.distance ? smooth((f - 0.32) / 0.68) : 0;
  const finish = !next
    ? smooth(
        (t - current.start - (current.end - current.start) * 0.36) /
          Math.max(0.01, (current.end - current.start) * 0.62 + timeline.outro * 0.65),
      )
    : 0;
  const focus = (stay) => ({ ...stay, span: 22 });
  let camera = focus(current.stay);
  if (next && !next.stay.cutBefore) {
    const bridge = { ...timeline.segments[index].bridge };
    bridge.span = Math.max(22, bridge.span);
    camera =
      f < 0.64
        ? interpolateCamera(camera, bridge, (f - 0.12) / 0.52)
        : interpolateCamera(bridge, focus(next.stay), (f - 0.64) / 0.36);
  } else if (!next)
    camera = interpolateCamera(
      camera,
      { ...timeline.overview, span: Math.max(30, timeline.overview.span * 1.18) },
      finish,
    );
  if (settings.camera === 'fixed') camera = timeline.overview;
  const span = clamp(camera.span, 15, 690);
  const sy = 530 / span,
    sx = sy * Math.max(0.28, Math.cos((camera.lat * Math.PI) / 180));
  const slope = 0.055 * Math.sin(t * 0.56);
  // Compress high latitudes towards the poles so wide frames have no hard raster edge.
  const rad = Math.PI / 180;
  const mercator = (lat) => Math.asinh(Math.tan(clamp(lat, -89.999, 89.999) * rad)) / rad;
  const origin = mercator(camera.lat);
  const scaleAt = (y) => Math.max(1.075, sx * (1 + (y - 330) / 390));
  const project = (p) => {
    const dy = (origin - mercator(p.lat)) * sx;
    const z = 1 - dy / 390;
    if (z <= 0.1) return [-9000, -9000];
    const y = 330 + dy / z;
    return [180 + wrapLongitude(p.lng - camera.lng) * scaleAt(y) + slope * (y - 330), y];
  };
  ctx.save();
  ctx.setTransform(ctx.canvas.width / 360, 0, 0, ctx.canvas.height / 640, 0, 0);
  ctx.fillStyle = '#030916';
  ctx.fillRect(0, 0, 360, 640);
  const sky = ctx.createLinearGradient(0, 8, 0, 143);
  sky.addColorStop(0, '#030916');
  sky.addColorStop(0.68, '#12416b');
  sky.addColorStop(0.78, '#94e5ff');
  sky.addColorStop(1, '#134465');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 360, 146);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(0, 116);
  ctx.quadraticCurveTo(180, 81, 360, 116);
  ctx.lineTo(360, 640);
  ctx.lineTo(0, 640);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#0e4260';
  ctx.fillRect(0, 90, 360, 550);
  const latAt = (y) =>
    Math.atan(Math.sinh(rad * (origin - (y - 330) / (1 + (y - 330) / 390) / sx))) / rad;
  const step = ctx.canvas.width >= 720 ? 0.66666667 : 1;
  for (let y = 97; y < 640; y += step) {
    const top = ((90 - latAt(y)) * texture.height) / 180;
    const bottom = ((90 - latAt(y + step)) * texture.height) / 180;
    if (bottom <= 0 || top >= texture.height) continue;
    const width = 360 * scaleAt(y);
    let left = 180 + slope * (y - 330) - ((camera.lng + 180) * width) / 360;
    while (left > 0) left -= width;
    for (; left < 360; left += width)
      ctx.drawImage(texture, 0, top, texture.width, bottom - top, left, y, width, step + 0.48);
  }
  if (world) boundaries(ctx, world, project, span, camera, latAt);
  const haze = ctx.createLinearGradient(0, 96, 0, 640);
  haze.addColorStop(0, '#adeaff');
  haze.addColorStop(0.09, '#24496d77');
  haze.addColorStop(0.42, '#14304112');
  haze.addColorStop(1, '#001127aa');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 90, 360, 550);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i <= index; i++) {
    const points = plan[i].points;
    if (!points.length) continue;
    const count = i < index ? 64 : Math.round(64 * progress);
    ctx.beginPath();
    let last;
    for (let j = 0; j <= count; j++) {
      const [x, y] = project(points[j]);
      if (!last || Math.abs(x - last[0]) > 180 * scaleAt(y)) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      last = [x, y];
    }
    ctx.strokeStyle = i === 0 && settings.accent ? settings.accent : palette[i % 5];
    ctx.lineWidth = 5;
    ctx.globalAlpha = 0.23;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1.9;
    ctx.stroke();
  }
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  function pill(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fill();
  }
  const picks = timeline.segments[index].picks;
  if (picks.length && settings.camera !== 'fixed' && f < 0.43)
    drawLandmarks(
      ctx,
      picks,
      { point: (lng, lat) => project({ lng, lat }), sy },
      360,
      640,
      1 - smooth((f - 0.24) / 0.19),
      { film: true, stay: current.stay, dark: true },
    );
  const used = finish ? [{ x: 180, y: 563, width: 340, height: 100 }] : [];
  for (let i = index; i >= 0; i--) {
    const { stay, distance } = plan[i];
    const [x, y] = project(stay);
    if (settings.labels === false) break;
    if (x < 0 || x > 360 || y < 128 || y > 621) continue;
    if (!used.some((a) => Math.abs(a.x - x) < a.width / 2 + 5 && Math.abs(a.y - y) < 18))
      pill(x, y, 7, 7, '#ffffff');
    ctx.font = '600 12px Arial';
    const code = /^[A-Z]{2}$/.test(stay.country) ? stay.country : '';
    const flag = code
      ? String.fromCodePoint(...[...code].map((c) => 127397 + c.charCodeAt(0)))
      : '';
    const label = (flag ? flag + '  ' : '') + stay.placeName;
    const width = Math.min(176, ctx.measureText(label).width + 22);
    const cx = clamp(x, width / 2 + 5, 355 - width / 2);
    const cy = y - 21;
    if (
      used.some(
        (a) =>
          Math.abs(a.x - cx) < (width + a.width) / 2 + 4 &&
          Math.abs(a.y - cy) < (a.height || 16) + 16,
      )
    )
      continue;
    used.push({ x: cx, y: cy, width });
    pill(cx, cy, width, 23, '#071426ed');
    ctx.fillStyle = 'white';
    ctx.fillText(label, cx, cy, width - 14);
    if (i === index && distance && f < 0.48) {
      used.push({ x: cx, y: y + 18, width: 100 });
      pill(cx, y + 18, 100, 20, '#fffffff2');
      ctx.fillStyle = '#10263e';
      ctx.font = 'bold 11px Arial';
      ctx.fillText(
        (plan[i].approximate ? '≈ ' : '+') + Math.round(distance).toLocaleString('en-US') + ' km',
        cx,
        y + 18,
        92,
      );
    }
  }
  if (world && settings.labels !== false) contextCities(ctx, world, project, span, used, plan);
  if (progress > 0 && progress < 1) {
    const [x, y] = project(arcPoint(current.stay, next.stay, progress));
    pill(x, y, 29, 29, 'white');
    if (Object.hasOwn(legs, next.stay.leg) && typeof Path2D !== 'undefined') {
      ctx.save();
      ctx.translate(x - 10, y - 10);
      ctx.scale(0.83, 0.83);
      ctx.strokeStyle = '#10263e';
      ctx.lineWidth = 2;
      ctx.stroke(new Path2D(legs[next.stay.leg]));
      ctx.restore();
    } else pill(x, y, 12, 12, '#e36e32');
  }
  ctx.fillStyle = 'white';
  ctx.font = '600 17px Arial';
  ctx.fillText(settings.title || 'My journey', 180, 47, 320);
  if (!current.stay.leg && settings.hud !== false) {
    ctx.font = '600 11px Arial';
    ctx.fillText(
      new Date(current.stay.start).toLocaleDateString('en-GB', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      }),
      180,
      70,
    );
  }
  const caption = settings.captions?.[current.stay.start];
  if (caption && !finish) {
    ctx.font = '600 15px Arial';
    ctx.fillText(caption, 180, 573, 320);
  }
  if (finish > 0) {
    ctx.globalAlpha = finish;
    const { total, count, estimated } = current.summary;
    pill(180, 563, 306, 74, '#061929ed');
    ctx.fillStyle = '#78e5d3';
    ctx.fillRect(209, 544, 1, 38);
    ctx.font = 'bold 21px Arial';
    ctx.fillText(Math.round(total).toLocaleString('en-US') + ' km', 121, 555, 148);
    ctx.fillText(String(count), 263, 555, 72);
    ctx.font = 'bold 10px Arial';
    ctx.fillStyle = '#e4f4fa';
    ctx.fillText(estimated ? 'ESTIMATED DISTANCE' : 'TOTAL DISTANCE', 121, 578);
    ctx.fillText(count === 1 ? 'CITY' : 'CITIES', 263, 578);
  }
  ctx.restore();
  return state;
}
