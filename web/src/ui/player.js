import { displayedFor } from '../core/landmarks.js';
import { fitLocations, interpolateCamera } from '../core/cameraChoreographer.js';
import { playMusic, stopMusic } from '../render/music.js';
import { loadMapAssets, renderFrame, renderOverview } from '../render/mapRenderer.js';
import { exportTiming } from '../render/exportSettings.js';
import { icon } from './icons.js';

const byId = (id) => document.getElementById(id);
export function timecode(seconds) {
  const t = Math.floor(seconds);
  return [Math.floor(t / 60), t % 60].map((v) => String(v).padStart(2, '0')).join(':');
}
import { buildFilm } from '../core/trips.js';
export function createPlayer(project, report, onSelection) {
  const atlas = byId('atlas'),
    film = byId('film'),
    scrub = byId('scrub'),
    poster = byId('poster');
  const surface = byId('map-surface'),
    previewCard = document.querySelector('.preview-card');
  let assets,
    frame = 0,
    playing = false,
    animation = 0,
    cover = true,
    mapRequest = 0;
  let targets = [],
    active = -1;
  let camera = { zoom: 1, panX: 0, panY: 0 },
    drag;
  let plan = buildFilm(project.stays, project.settings);
  const frameCount = () => exportTiming(plan.cfg).frames;
  function seekStay(index) {
    const position = plan.seekFrame(index);
    if (position === null) {
      pause();
      report('Outside the film. Choose Trips to change your selection.');
      return;
    }
    seek(position);
  }
  let scopedMap = false;
  function setMapScope(value) {
    if (scopedMap !== value) {
      scopedMap = value;
      cancelAnimationFrame(zoomAnimation);
      camera = { zoom: 1, panX: 0, panY: 0 };
    }
    drawMap();
  }
  function drawMap() {
    cancelAnimationFrame(mapRequest);
    mapRequest = requestAnimationFrame(() => {
      if (!assets || !atlas.clientWidth) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.round(atlas.clientWidth * ratio),
        h = Math.round(atlas.clientHeight * ratio);
      if (atlas.width !== w || atlas.height !== h) {
        atlas.width = w;
        atlas.height = h;
      }
      const r = atlas.getBoundingClientRect();
      const blocked = [];
      let stats = false;
      for (const el of document.querySelectorAll('#nearby,.atlas-controls,.map-legend,.stats')) {
        const box = el.getBoundingClientRect();
        if (!box.width || box.top >= r.bottom || box.bottom <= r.top) continue;
        if (el.matches('.stats')) stats = true;
        blocked.push([box.left - r.left, box.top - r.top, box.right - r.left, box.bottom - r.top]);
      }
      const selected = camera.selectedIndex ?? Math.max(0, active);
      targets =
        renderOverview(atlas, scopedMap ? plan.rows : project.stays, assets, {
          ...camera,
          selectedIndex: scopedMap ? plan.indices.indexOf(selected) : selected,
          dark: document.documentElement.dataset.theme === 'dark',
          blocked,
          stats,
          top: 76,
          bottom: stats ? 124 : 64,
          settings: project.settings,
        }) ?? [];
      if (scopedMap) for (const target of targets) target.index = plan.indices[target.index];
    });
  }
  let zoomAnimation;
  function focusStay(index) {
    cancelAnimationFrame(zoomAnimation);
    const stay = project.stays[index];
    const picks = displayedFor(project.settings, stay);
    if (!atlas.clientWidth || !atlas.clientHeight) {
      camera = {
        zoom: 1,
        panX: 0,
        panY: 0,
        selectedIndex: index,
        focus: {
          lat: stay.lat,
          lng: stay.lng,
          span: picks.length ? Math.max(0.42, ...picks.map((p) => p.distance / 30)) : 2.9,
        },
      };
      return;
    }
    const from = fitLocations(project.stays, atlas.clientWidth / atlas.clientHeight, 1.36);
    const span = !picks.length ? 2.9 : Math.max(0.42, Math.max(...picks.map((p) => p.distance)) / 30);
    const start = performance.now();
    function move(now) {
      const t = matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 1
        : Math.min(1, (now - start) / 900);
      camera = {
        zoom: 1,
        panX: 0,
        panY: 0,
        selectedIndex: index,
        focus: interpolateCamera(from, { lat: stay.lat, lng: stay.lng, span }, t),
      };
      drawMap();
      if (t < 1) zoomAnimation = requestAnimationFrame(move);
    }
    zoomAnimation = requestAnimationFrame(move);
  }
  function showFrame() {
    scrub.value = String(frame);
    scrub.style.setProperty('--played', (100 * frame) / Math.max(1, Number(scrub.max)) + '%');
    scrub.setAttribute('aria-valuetext', timecode(frame / project.settings.fps));
    byId('current-time').textContent = timecode(frame / project.settings.fps);
    poster.hidden = playing || cover;
    if (assets && plan.rows.length && !cover) {
      const state = renderFrame(film, plan.rows, plan.cfg, frame, assets);
      const index = plan.indices[state.index];
      if (active !== index) {
        active = index;
        onSelection(active);
        if (playing) camera = { zoom: 1, panX: 0, panY: 0 };
        drawMap();
      }
    }
    if (!playing) {
      const thumb = byId('thumbnail');
      thumb.getContext('2d').drawImage(film, 0, 0, thumb.width, thumb.height);
    }
  }
  function pause() {
    stopMusic();
    playing = false;
    poster.hidden = cover;
    cancelAnimationFrame(animation);
    byId('play').innerHTML = icon('play');
    byId('play').setAttribute('aria-label', 'Play preview');
  }
  function seek(index) {
    if (camera.selectedIndex != null) {
      camera = { zoom: 1, panX: 0, panY: 0 };
      cancelAnimationFrame(zoomAnimation);
      drawMap();
    }
    pause();
    cover = false;
    frame = Math.max(0, Math.min(frameCount() - 1, Math.round(index)));
    showFrame();
  }
  function play() {
    if (playing) return pause();
    if (!assets || !project.stays.length) return;
    if (frame >= frameCount() - 1) frame = 0;
    cover = false;
    playing = true;
    playMusic(plan.cfg, frame / project.settings.fps);
    const origin = performance.now(),
      first = frame;
    byId('play').innerHTML = icon('pause');
    byId('play').setAttribute('aria-label', 'Pause preview');
    function tick(now) {
      if (!playing) return;
      frame = Math.min(
        frameCount() - 1,
        first + Math.floor(((now - origin) * project.settings.fps) / 1000),
      );
      showFrame();
      if (frame >= frameCount() - 1) pause();
      else animation = requestAnimationFrame(tick);
    }
    tick(origin);
  }
  function refresh(resetMap = true) {
    pause();
    frame = 0;
    plan = buildFilm(project.stays, project.settings);
    cover = !plan.rows.length;
    active = -1;
    const thumb = byId('thumbnail');
    if (cover) {
      for (const c of [film, thumb]) c.getContext('2d').clearRect(0, 0, c.width, c.height);
    }
    byId('dock-time').textContent = timecode(frameCount() / project.settings.fps) + ' · 9:16';
    for (const id of ['dock-open', 'dock-play', 'dock-edit']) byId(id).disabled = !assets || cover;
    cancelAnimationFrame(zoomAnimation);
    if (resetMap) camera = { zoom: 1, panX: 0, panY: 0 };
    scrub.max = String(frameCount() - 1);
    byId('total-time').textContent = timecode(frameCount() / project.settings.fps);

    byId('play').disabled = poster.disabled = scrub.disabled = !assets || !project.stays.length;
    byId('settings').disabled = byId('export').disabled = !assets || !project.stays.length;
    drawMap();
    showFrame();
  }
  function expand(el, button, label) {
    const expanded = el.classList.toggle('expanded');
    document.body.classList.toggle('has-expanded', expanded);
    button.innerHTML = icon(expanded ? 'minimize' : 'maximize');
    button.setAttribute('aria-label', (expanded ? 'Restore ' : 'Expand ') + label);
    const bounds = film.getBoundingClientRect();
    film.width = Math.max(360, Math.round((bounds.height * 9) / 16));
    film.height = Math.round((film.width * 16) / 9);
    drawMap();
    showFrame();
  }
  byId('map-expand').onclick = (e) => expand(surface, e.currentTarget, 'map');
  byId('preview-expand').onclick = (e) => expand(previewCard, e.currentTarget, 'preview');
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !byId('dialog').open) {
      if (surface.classList.contains('expanded')) byId('map-expand').click();
      if (previewCard.classList.contains('expanded')) byId('preview-expand').click();
    }
  });
  for (const [id, multiplier] of [
    ['zoom-in', 1.35],
    ['zoom-out', 1 / 1.35],
  ]) {
    byId(id).onclick = () => {
      cancelAnimationFrame(zoomAnimation);
      const start = performance.now(),
        initial = camera.zoom;
      const target = Math.max(0.25, Math.min(camera.focus ? 12 : 1024, initial * multiplier));
      const x = camera.panX,
        y = camera.panY;
      function animate(now) {
        const fraction = matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 1
          : Math.min(1, (now - start) / 280);
        const scale = Math.pow(target / initial, 1 - (1 - fraction) ** 3);
        camera.zoom = initial * scale;
        camera.panX = x * scale;
        camera.panY = y * scale;
        drawMap();
        if (fraction < 1) zoomAnimation = requestAnimationFrame(animate);
      }
      zoomAnimation = requestAnimationFrame(animate);
    };
  }
  byId('map-reset').onclick = () => {
    cancelAnimationFrame(zoomAnimation);
    camera = { zoom: 1, panX: 0, panY: 0 };
    drawMap();
  };
  atlas.onpointerdown = (e) => {
    cancelAnimationFrame(zoomAnimation);
    drag = { x: e.clientX, y: e.clientY, dx: camera.panX, dy: camera.panY };
    atlas.setPointerCapture(e.pointerId);
  };
  atlas.onpointermove = (e) => {
    if (drag) {
      camera.panX = drag.dx + e.clientX - drag.x;
      camera.panY = drag.dy + e.clientY - drag.y;
      drawMap();
    }
  };
  atlas.onpointerup = (e) => {
    if (!drag || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 6) return;
    const hit = targets.find(
      ({ box: [l, t, r, b] }) => e.offsetX >= l && e.offsetX <= r && e.offsetY >= t && e.offsetY <= b,
    );
    if (hit) atlas.dispatchEvent(new CustomEvent('selectstay', { detail: hit.index }));
  };
  atlas.onlostpointercapture = () => {
    drag = null;
  };
  byId('play').onclick = poster.onclick = play;
  scrub.oninput = () => seek(Number(scrub.value));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  new ResizeObserver(drawMap).observe(surface);
  loadMapAssets()
    .then((result) => {
      assets = result;
      byId('map-loading').hidden = true;
      refresh();
    })
    .catch((error) => {
      byId('map-loading').textContent = 'Atlas unavailable';
      report(error.message);
    });
  return {
    refresh,
    play,
    drawMap,
    setMapScope,
    focusStay,
    seekStay,
    get plan() {
      return plan;
    },
    pause,
    seek,
    get assets() {
      return assets;
    },
    get frame() {
      return frame;
    },
  };
}
