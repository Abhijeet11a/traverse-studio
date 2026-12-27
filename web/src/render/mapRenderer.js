import {earthFrame} from './earth.js';
import {legs} from '../core/legs.js';
import { drawPolar, drawJourney, polarLayout } from './atlas.js';
import { displayedFor } from '../core/landmarks.js';
import { drawLandmarks } from './landmarks.js';
import { styles, gradeMap, drawFilmType, drawVoyage } from './styles.js';
import {
  arcPoint,
  createCameraTimeline,
  fitLocations,
  getCameraAndAvatarState,
  wrapLongitude,
} from '../core/cameraChoreographer.js';
import { frameTimestamp } from '../core/timeMath.js';

const FONT = '"Segoe UI", Arial, sans-serif';
const SEA = '#c9dcdf';
const ACCENT = '#067e7a';
const ink = '#173c3b';
const land = ['#f0efdf', '#efefdf', '#eeeddd', '#f1eedf', '#e9ecdc', '#efeddd', '#eeefdf'];
const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const waterLabels = [
  [64.0, 14.8, 'Arabian Sea'],
  [88.6, 14.8, 'Bay of Bengal'],
  [73.5, -5.5, 'Indian Ocean'],
  [-41, 30, 'Atlantic Ocean'],
  [151, 18, 'Pacific Ocean'],
  [2, 37.6, 'Mediterranean Sea'],
  [132.5, 39.8, 'Sea of Japan'],
  [-88, 24, 'Gulf of Mexico'],
  [114.5, 14.2, 'South China Sea'],
];
const assetRequests = new Map();
const routesCache = new WeakMap();
const timelineCache = new WeakMap();
const baseCache = new WeakMap();

export async function loadMapAssets(baseURL = new URL('data/', document.baseURI)) {
  const base = new URL(baseURL, document.baseURI);
  if (!assetRequests.has(base.href)) {
    const response = fetch(new URL('map-world.json', base)).then((r) => {
      if (!r.ok) throw new Error('Could not load the offline world map.');
      return r.json();
    });
    const texture = new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not load the terrain texture.'));
      img.src = new URL('map-relief.jpg', base).href;
    });
    assetRequests.set(
      base.href,
      Promise.all([response, texture, (async()=>{const img=new Image();img.src=new URL('earth.jpg',base).href;try{await img.decode();return img}catch{return null}})()])
        .then(([world, relief, earth]) => ({ world, relief, earth }))
        .catch((error) => {
          assetRequests.delete(base.href);
          throw error;
        }),
    );
  }
  return assetRequests.get(base.href);
}

function projection(camera, w, h) {
  const sy = h / camera.span;
  const sx = sy * Math.max(0.08, Math.cos((camera.lat * Math.PI) / 180));
  const x0 = w / 2 - camera.lng * sx,
    y0 = h / 2 + camera.lat * sy;
  return {
    sx,
    sy,
    x0,
    y0,
    west: -x0 / sx,
    east: (w - x0) / sx,
    north: y0 / sy,
    south: (y0 - h) / sy,
    point(lng, lat) {
      return [w / 2 + wrapLongitude(lng - camera.lng) * sx, y0 - lat * sy];
    },
  };
}

function linePath(ctx, values, p, shift) {
  const ox = p.x0 + shift * p.sx;
  ctx.moveTo(ox + values[0] * p.sx, p.y0 - values[1] * p.sy);
  for (let i = 2; i < values.length; i += 2) {
    ctx.lineTo(ox + values[i] * p.sx, p.y0 - values[i + 1] * p.sy);
  }
}

function visible(b, p, shift) {
  return b[0] + shift <= p.east && b[2] + shift >= p.west && b[1] <= p.north && b[3] >= p.south;
}

function drawRelief(ctx, texture, p, shift) {
  if (!texture) return;
  const west = Math.max(-180, p.west - shift),
    east = Math.min(180, p.east - shift);
  const north = Math.min(90, p.north),
    south = Math.max(-90, p.south);
  if (west >= east || south >= north) return;
  const tw = texture.width / 360,
    th = texture.height / 180;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = 0.44;
  ctx.drawImage(
    texture,
    (west + 180) * tw,
    (90 - north) * th,
    (east - west) * tw,
    (north - south) * th,
    p.x0 + (west + shift) * p.sx,
    p.y0 - north * p.sy,
    (east - west) * p.sx,
    (north - south) * p.sy,
  );
  ctx.restore();
}

function drawWorld(ctx, assets, p, w, h, theme) {
  const dark = theme === 'dark';
  const ocean = theme ? (dark ? '#12314a' : '#b8daea') : SEA;
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, w, h);
  if (!assets?.world) return;
  const { world, relief } = assets;
  const minCycle = Math.max(-2, Math.floor((p.west + 180) / 360));
  const maxCycle = Math.min(2, Math.floor((p.east + 180) / 360));
  for (let i = minCycle; i <= maxCycle; i++) {
    const shift = i * 360;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 0.78;
    ctx.strokeStyle = theme ? (dark ? '#426178' : '#a6c4ca') : '#b6bba9';
    for (const [bounds, rings, color] of world.land) {
      if (!visible(bounds, p, shift)) continue;
      ctx.beginPath();
      for (const coords of rings) {
        linePath(ctx, coords, p, shift);
        ctx.closePath();
      }
      ctx.fillStyle = theme
        ? dark
          ? '#204959'
          : '#f4f5ec'
        : land[(color - 1) % land.length] || land[0];
      ctx.fill('evenodd');
      ctx.stroke();
    }
    drawRelief(ctx, relief, p, shift);
    for (const layer of ['states', 'rivers', 'lakes']) {
      ctx.beginPath();
      for (const [bounds, coords] of world[layer]) {
        if (!visible(bounds, p, shift)) continue;
        linePath(ctx, coords, p, shift);
        if (layer === 'lakes') ctx.closePath();
      }
      if (layer === 'lakes') {
        ctx.fillStyle = ocean;
        ctx.fill();
      } else {
        ctx.lineWidth = layer === 'states' ? 0.62 : 0.65;
        ctx.strokeStyle = dark ? '#33566a' : layer === 'states' ? '#c5c7b6' : '#bacfd0';
        ctx.stroke();
      }
    }
  }
}

function labelBox(x, y, width, height) {
  return [x - 4, y - 3, x + width + 4, y + height + 3];
}

function free(box, occupied, w, h) {
  return (
    box[0] > 3 &&
    box[1] > 3 &&
    box[2] < w - 3 &&
    box[3] < h - 3 &&
    !occupied.some((b) => box[0] <= b[2] && box[2] >= b[0] && box[1] <= b[3] && box[3] >= b[1])
  );
}

function textFit(ctx, text, width) {
  const value = String(text);
  if (ctx.measureText(value).width <= width) return value;
  let lo = 0,
    hi = value.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (ctx.measureText(value.slice(0, mid) + '…').width <= width) lo = mid;
    else hi = mid - 1;
  }
  return value.slice(0, lo) + '…';
}

function routesFor(stays) {
  let data = routesCache.get(stays);
  if (data) return data;
  const places = new Map(),
    links = new Map();
  let previous, previousKey;
  stays.forEach((stay, index) => {
    const key = stay.lat + ',' + stay.lng;
    if (!places.has(key)) places.set(key, { stay, index, count: 0 });
    places.get(key).count++;
    if (previous && !stay.cutBefore && previousKey !== key) {
      const edgeKey = previousKey < key ? previousKey + '/' + key : key + '/' + previousKey;
      if (!links.has(edgeKey)) links.set(edgeKey, { a: previous, b: stay, index: index - 1 });
    }
    previous = stay;
    previousKey = key;
  });
  data = { places: [...places.values()].sort((a, b) => b.count - a.count), links: [...links.values()] };
  routesCache.set(stays, data);
  return data;
}

function drawArc(ctx, a, b, progress, p) {
  let lastX;
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const { lat, lng } = arcPoint(a, b, (progress * i) / 32);
    const [x, y] = p.point(lng, lat);
    if (!i || Math.abs(x - lastX) > 180 * p.sx) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    lastX = x;
  }
  ctx.stroke();
}

function drawRoutes(ctx, links, last, p, accent = ACCENT, pattern = [4.5, 4]) {
  ctx.save();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 1.9;
  ctx.setLineDash(pattern);
  ctx.lineCap = 'round';
  for (const edge of links) if (edge.index < last) drawArc(ctx, edge.a, edge.b, 1, p);
  ctx.restore();
}

function dot(ctx, x, y, r = 4.2) {
  ctx.beginPath();
  ctx.arc(x, y, r + 1.9, 0, Math.PI * 2);
  ctx.fillStyle = '#fffefa';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = ACCENT;
  ctx.fill();
}

function routeLabels(ctx, places, p, w, h, selected) {
  const occupied = [],
    labels = [];
  const priority = selected
    ? [...places].sort(
        (a, b) =>
          Number(b.stay.lat === selected.lat && b.stay.lng === selected.lng) -
          Number(a.stay.lat === selected.lat && a.stay.lng === selected.lng),
      )
    : places;
  ctx.font = '600 12px ' + FONT;
  for (const { stay } of priority) {
    const [x, y] = p.point(stay.lng, stay.lat);
    if (x < 0 || y < 0 || x > w || y > h) continue;
    const text = textFit(ctx, stay.placeName, Math.min(w * 0.4, 150));
    const width = ctx.measureText(text).width + 12;
    const positions = [
      [x + 8, y - 11],
      [x - width - 8, y - 11],
      [x - width / 2, y - 31],
      [x - width / 2, y + 10],
    ];
    for (const [px, py] of positions) {
      const box = labelBox(px, py, width, 20);
      if (!free(box, occupied, w, h)) continue;
      occupied.push(box);
      labels.push({
        text,
        px,
        py,
        width,
        active: selected?.lat === stay.lat && selected?.lng === stay.lng,
      });
      break;
    }
    occupied.push([x - 3, y - 3, x + 3, y + 3]);
  }
  return { occupied, labels };
}

function drawRouteLabels(ctx, labels) {
  ctx.font = '600 12px ' + FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const { text, px, py, width, active } of labels) {
    ctx.beginPath();
    ctx.roundRect(px, py, width, 20, 4);
    ctx.fillStyle = active ? ink : 'rgba(255,255,249,0.94)';
    ctx.fill();
    ctx.strokeStyle = active ? ink : '#b9c6ba';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.fillStyle = active ? 'white' : ink;
    ctx.fillText(text, px + 6, py + 10.1);
  }
}

function atlasLabels(ctx, world, p, w, h, occupied, span, dark = false) {
  if (!world) return;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  function place(lng, lat, text, size, type) {
    const [x, y] = p.point(lng, lat);
    if (x < 10 || x > w - 10 || y < 10 || y > h - 10) return;
    ctx.font =
      type === 'water'
        ? 'italic ' + size + 'px Georgia, serif'
        : (type === 'country' ? '600 ' : '400 ') + size + 'px ' + FONT;
    const width = ctx.measureText(text).width;
    const box = labelBox(x - width / 2, y - size / 2, width, size);
    if (!free(box, occupied, w, h)) return;
    occupied.push(box);
    ctx.fillStyle = dark
      ? '#91afc1'
      : type === 'water'
        ? '#6c939d'
        : type === 'country'
          ? '#8b927f'
          : '#8a8e81';
    ctx.fillText(text, x, y);
  }
  for (const [lng, lat, name] of waterLabels) if (span > 9) place(lng, lat, name, 13, 'water');
  for (const [lng, lat, name, rank] of world.countries) {
    if (rank > (span < 20 ? 5 : span < 60 ? 4 : 2)) continue;
    place(lng, lat, name.toUpperCase().split('').join('\u2009'), rank <= 2 ? 13 : 10, 'country');
  }
  const threshold = span > 50 ? 6_000_000 : span > 20 ? 1_500_000 : span > 7 ? 480_000 : 30_000;
  for (const [lng, lat, name, population] of world.cities) {
    if (population < threshold) break;
    place(lng, lat, name, 9.5, 'city');
  }
}

export function renderOverview(canvas, stays, assets, options = {}) {
  const ctx = canvas.getContext('2d');
  const w = canvas.clientWidth || canvas.width,
    h = canvas.clientHeight || canvas.height;
  if (!w || !h) return;
  const { places, links } = routesFor(stays);
  const dark = options.dark;
  const blocked = options.blocked ?? [];
  const top = options.top ?? 58,
    bottom = options.bottom ?? 56;
  const space = Math.max(80, h - top - bottom);
  const camera = options.focus
    ? { ...options.focus }
    : fitLocations(stays, Math.max(100, w - 136) / space, 1.1);
  const polar = polarLayout(places, camera.lng, w, h, { zoom: 1, panX: 0, panY: 0, ...options });
  camera.span *= h / space / Math.max(0.2, Math.min(1024, options.zoom || 1));
  const initial = projection(camera, w, h);
  camera.lng = wrapLongitude(camera.lng - (options.panX || 0) / initial.sx);
  camera.lat = Math.max(-90, Math.min(90, camera.lat + (options.panY || 0) / initial.sy));
  const p = polar ?? projection(camera, w, h);
  if (!polar) {
    const dy = (top - bottom) / 2;
    const pt = p.point;
    p.point = (lng, lat) => {
      const [x, y] = pt(lng, lat);
      return [x, y + dy];
    };
    p.y0 += dy;
    p.north += dy / p.sy;
    p.south += dy / p.sy;
  }
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  if (polar) drawPolar(ctx, polar, assets, dark, w, h);
  else drawWorld(ctx, assets, p, w, h, dark ? 'dark' : 'light');
  const selected = stays[options.selectedIndex];
  const targets = drawJourney(ctx, places, links, p, w, h, selected, dark, blocked);
  if (!polar) atlasLabels(ctx, assets?.world, p, w, h, blocked, camera.span, dark);
  if (!polar && options.settings && camera.span < 4) {
    const seen = new Set();
    const picks = [];
    for (const stay of selected ? [selected] : stays) {
      for (const place of displayedFor(options.settings, stay)) {
        const key = place.lat + ',' + place.lng;
        if (!seen.has(key)) {
          seen.add(key);
          picks.push(place);
        }
      }
    }
    drawLandmarks(ctx, picks, p, w, h, Math.min(1, (4 - camera.span) / 2.3), { dark });
  }
  ctx.restore();
  return targets;
}

function videoTimeline(stays, settings) {
  const key = [settings.year, settings.duration, settings.outro, settings.style].join('/');
  const cached = timelineCache.get(stays);
  if (
    cached &&
    cached.key === key &&
    cached.clock === settings.clock &&
    cached.picks === settings.landmarks &&
    cached.outings === settings.outings &&
    cached.nearby === settings.nearby
  )
    return cached.timeline;
  const timeline = createCameraTimeline(stays, settings);
  timelineCache.set(stays, {
    key,
    clock: settings.clock,
    timeline,
    outings: settings.outings,
    picks: settings.landmarks,
    nearby: settings.nearby,
  });
  return timeline;
}

function makeBuffer(canvas) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(canvas.width, canvas.height);
  if (canvas.ownerDocument) {
    const buffer = canvas.ownerDocument.createElement('canvas');
    buffer.width = canvas.width;
    buffer.height = canvas.height;
    return buffer;
  }
  // Node canvas implementations expose the same constructor on their surface.
  try {
    return new canvas.constructor(canvas.width, canvas.height);
  } catch {
    return null;
  }
}

function videoBasemap(canvas, ctx, assets, camera, p, w, h, style) {
  let cache = baseCache.get(canvas);
  if (!cache || cache.width !== canvas.width || cache.height !== canvas.height) {
    cache = { buffer: makeBuffer(canvas), width: canvas.width, height: canvas.height };
    baseCache.set(canvas, cache);
  }
  const key = [camera.lat, camera.lng, camera.span, style].join('/');
  if (cache.key !== key || cache.assets !== assets || !cache.buffer) {
    const dest = cache.buffer
      ? cache.buffer.getContext('2d', { willReadFrequently: canvas.width >= 1080 })
      : ctx;
    dest.save();
    dest.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    drawWorld(dest, assets, p, w, h, style === 'voyage' ? 'light' : undefined);
    // Keep room clear for the title, date HUD and the avatar at city scale.
    const occupied = [
      [8, 8, 143, 55],
      [12, h - 73, w - 12, h - 10],
    ];
    if (camera.span < 4 || style === 'voyage')
      occupied.push([w / 2 - 80, h / 2 - 38, w / 2 + 80, h / 2 + 39]);
    if (style === 'voyage') occupied.push([0, h - 160, w, h], [0, 0, w, 67]);
    if (style !== 'voyage' || camera.span < 50)
      atlasLabels(dest, assets?.world, p, w, h, occupied, camera.span);
    gradeMap(dest, style, w, h);
    dest.restore();
    cache.key = key;
    cache.assets = assets;
  }
  if (cache.buffer) ctx.drawImage(cache.buffer, 0, 0, w, h);
}

function traveler(ctx, x, y, arrival = 0, accent = ACCENT) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(20,78,76,0.12)';
  ctx.beginPath();
  ctx.ellipse(0, 1, 10, 3, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.translate(0, -4 * Math.sin(Math.PI * arrival));
  ctx.fillStyle = accent;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-1, -3, -11, -12, -11, -18);
  ctx.arc(0, -18, 11, Math.PI, 0);
  ctx.bezierCurveTo(11, -12, 1, -3, 0, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(0, -21, 3.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -13.4, 5.6, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function cityTag(ctx, name, x, y, alpha, w, h) {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '600 17px ' + FONT;
  const text = textFit(ctx, name, w - 58);
  const width = ctx.measureText(text).width + 24;
  const left = Math.max(8, Math.min(w - width - 8, x - width / 2));
  const top = Math.max(57, Math.min(h - 110, y + 10 + 3 * (1 - alpha)));
  ctx.fillStyle = '#fffef8';
  ctx.beginPath();
  ctx.roundRect(left, top, width, 32, 6);
  ctx.fill();
  ctx.strokeStyle = '#9eafa5';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.save();
  ctx.beginPath();
  ctx.rect(left, top, width * alpha, 32);
  ctx.clip();
  ctx.fillText(text, left + 12, top + 16.2);
  ctx.restore();
  ctx.restore();
}

function hud(ctx, timestamp, settings, w, h) {
  const theme = styles[settings.style] || styles.atlas;
  const accent = settings.accent || theme.accent;
  const date = new Date(timestamp);
  const month = date.getUTCMonth(),
    day = date.getUTCDate();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.ink;
  ctx.beginPath();
  ctx.roundRect(16, 17, 104, 33, settings.style === 'atlas' ? 17 : 4);
  ctx.fill();
  ctx.fillStyle = theme.paper;
  ctx.font = '600 16px ' + FONT;
  ctx.fillText('Recap ' + String(settings.year).slice(-2), 32, 34);
  ctx.fillStyle = theme.paper;
  ctx.beginPath();
  ctx.roundRect(16, h - 68, w - 32, 52, 9);
  ctx.fill();
  ctx.strokeStyle = '#bac5ba';
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.fillStyle = theme.ink;
  ctx.font = '600 20px ' + FONT;
  ctx.fillText(
    monthNames[month] + ' ' + String(day).padStart(2, '0') + ', ' + settings.year,
    29,
    h - 42,
  );
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i <= month ? accent : '#98a69e80';
    ctx.beginPath();
    ctx.roundRect(w - 130 + i * 8, h - 48.5, 4, 13, 2);
    ctx.fill();
  }
}

export function renderFrame(canvas, stays, settings, frameIndex, assets) {
  const ctx = canvas.getContext('2d');
  const w = 360,
    h = 640;
  const fps = settings.fps || 60;
  const timeline = videoTimeline(stays, settings);
  const state = getCameraAndAvatarState(frameIndex / fps, timeline);
  if(settings.style==='earth' && assets.earth && state.index>=0)return earthFrame(ctx,assets.earth,timeline,state,frameIndex/fps,settings,assets.world);
  if (settings.camera === 'fixed') state.camera = timeline.overview;
  const voyage = settings.style === 'voyage';
  if (voyage && settings.camera !== 'fixed' && state.index === 0 && state.phase === 'ZOOM_IN') {
    const start = { ...stays[0], span: Math.max(34, timeline.segments[0].city.span) };
    const t = frameIndex / fps / Math.max(0.001, timeline.segments[0].budget.incoming);
    state.camera = {
      ...start,
      span: start.span + (timeline.segments[0].city.span - start.span) * t * t * (3 - 2 * t),
    };
  }
  const p = projection(state.camera, w, h);
  ctx.save();
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
  const style = Object.hasOwn(styles, settings.style) ? settings.style : 'atlas';
  const accent = settings.accent || styles[style].accent;
  videoBasemap(canvas, ctx, assets, state.camera, p, w, h, style);
  const { places, links } = routesFor(stays);
  drawRoutes(
    ctx,
    links,
    state.index,
    p,
    accent,
    style === 'pulse' ? [] : style === 'print' ? [9, 4] : [4.5, 4],
  );
  if (state.travelProgress > 0 && stays[state.index + 1]) {
    ctx.save();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = accent;
    ctx.setLineDash([1.2, 4.5]);
    ctx.lineCap = 'round';
    drawArc(ctx, stays[state.index], stays[state.index + 1], state.travelProgress, p);
    ctx.restore();
  }
  for (const { stay, index } of places) {
    if (index > state.index) continue;
    const [x, y] = p.point(stay.lng, stay.lat);
    if (x >= -5 && y >= -5 && x <= w + 5 && y <= h + 5) dot(ctx, x, y, 3.7);
  }
  if (settings.labels !== false && state.phase === 'FINALE_OUTRO' && state.label < 0.05) {
    const { labels } = routeLabels(ctx, places, p, w, h);
    drawRouteLabels(
      ctx,
      labels.filter((label) => label.py > 52 && label.py + 20 < h - 75),
    );
  }
  const segment = timeline.segments[state.index];
  if (segment.picks.length && settings.camera !== 'fixed') {
    const elapsed = frameIndex / fps - segment.start;
    const { incoming, hold } = segment.budget;
    const zoom = Math.min(1, segment.city.span / state.camera.span);
    const reveal = Math.min(
      1,
      (elapsed - incoming * 0.62) / Math.max(0.001, incoming * 0.38 + Math.min(0.54, hold * 0.65)),
    );
    const arrival = state.phase === 'ZOOM_IN' || state.phase === 'STAY_HOLD';
    const progress = arrival
      ? reveal * Math.pow(zoom, 0.25)
      : state.phase === 'ZOOM_OUT' || state.phase === 'FINALE_OUTRO'
        ? state.label * zoom
        : 0;
    drawLandmarks(ctx, segment.picks, p, w, h, progress, {
      film: true,
      stay: segment.stay,
      dark: style === 'pulse' || style === 'electric',
      caption: Boolean(settings.captions?.[segment.stay.start]),
      title: state.index === 0 && Boolean(settings.title),
    });
  }
  if (state.avatar) {
    const [x, y] = p.point(state.avatar.lng, state.avatar.lat);
    const mode = state.phase==='TRAVEL' && stays[state.index+1]?.leg;
    if(mode && Object.hasOwn(legs,mode) && typeof Path2D!=='undefined'){
      ctx.save();
      ctx.translate(x,y);
      ctx.fillStyle='#073e40';
      ctx.beginPath();ctx.arc(0,0,21,0,Math.PI*2);ctx.fill();
      ctx.translate(-12,-12);
      ctx.strokeStyle='white';ctx.lineWidth=2;
      ctx.stroke(new Path2D(legs[mode]));
      ctx.restore();
    }else     if (voyage) {
      ctx.fillStyle = '#ff775744';
      ctx.beginPath();
      ctx.arc(x, y, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff663d';
      ctx.strokeStyle = 'white';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else traveler(ctx, x, y, state.phase === 'STAY_HOLD' ? state.label : 0, accent);
    if (!voyage && settings.labels !== false)
      cityTag(ctx, stays[state.index].placeName, x, y, state.label, w, h);
  }
  if (voyage)
    drawVoyage(
      ctx,
      settings,
      state,
      stays[state.index],
      frameTimestamp(frameIndex, settings),
      frameIndex / fps,
      w,
      h,
    );
  else {
    if (settings.hud !== false) hud(ctx, frameTimestamp(frameIndex, settings), settings, w, h);
    drawFilmType(ctx, settings, state, stays[state.index], frameIndex / fps, w, h);
  }
  ctx.restore();
  return state;
}
