import { activeMusic, decodeMusic, setMusic, playMusic, stopMusic } from '../render/music.js';
import { styles } from '../render/styles.js';
import { buildFilm } from '../core/trips.js';
import { tripPanel } from './trips.js';
import { renderFrame } from '../render/mapRenderer.js';
import { exportTiming } from '../render/exportSettings.js';
import { formatField, applyFormat } from './formats.js';

export function editFilm(project, player, openDialog, onSave, escape, panel) {
  const draft = {
    style: 'atlas',
    camera: 'follow',
    ...project.settings,
    captions: { ...project.settings.captions },
  };
  let music = activeMusic;
  let plan = buildFilm(project.stays, draft);
  let rows = plan.rows;
  if (!rows.length || !player.assets) return;
  const $ = (id) => document.getElementById(id);
  const sceneOptions = () =>
    rows
      .map(
        (s, i) =>
          '<option value="' +
          i +
          '">' +
          (s.leg || new Date(s.start).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            timeZone: 'UTC',
          })) +
          ' · ' +
          escape(s.placeName) +
          '</option>',
      )
      .join('');
  const cards = Object.entries(styles)
    .map(
      ([id, theme]) =>
        '<button type="button" data-style="' +
        id +
        '" aria-pressed="' +
        (id === draft.style) +
        '"><span class="swatch ' +
        id +
        '">Aa</span>' +
        theme.name +
        '</button>',
    )
    .join('');
  openDialog(
    'Edit film',
    '<form id="film-editor"><div class="edit-monitor"><canvas width="360" height="640" id="edit-preview"></canvas><input type="range" id="edit-scrub" min="0" value="0" aria-label="Preview frame"><button class="button small" id="edit-play" type="button">Play</button></div><div class="edit-controls"><div class="looks">' +
      cards +
      '</div><label class="field">Opening title<input id="headline" maxlength="38" placeholder="Year in motion" value="' +
      escape(draft.title || '') +
      '"></label><label class="field">Scene<select id="scene">' +
      sceneOptions() +
      '</select></label><label class="field">Scene caption<input maxlength="50" id="caption" placeholder="A memory from this stop"></label><div class="form-grid"><label class="field">Camera<select id="camera"><option value="follow">Follow traveler</option><option value="fixed">Whole route</option></select></label><label class="field">Route color<input type="color" id="accent"></label></div><div class="form-grid timing"><label class="field">Seconds<input type="number" min="1" max="240" step="0.1" id="duration" required></label><label class="field">Frame rate<select id="fps"><option value="60">60 fps</option><option value="30">30 fps</option></select></label><label class="field">Outro (s)<input type="number" min="0" max="15" step="0.1" id="outro" required></label></div><details id="sound-panel"><summary>Soundtrack · <span id="track-name">Off</span></summary><label class="field">Audio file for this session<input id="track" type="file" accept="audio/*"></label><div class="form-grid"><label class="field">Start (s)<input type="number" min="0" step="0.1" id="musicStart" value="0"></label><label class="field">Volume<input type="range" min="0" max="100" id="volume"></label></div><button type="button" id="remove-track" class="text-btn">Remove music</button></details><div class="checks"><label><input type="checkbox" id="hud"> Calendar</label><label><input type="checkbox" id="labels"> City labels</label></div><p id="form-error" class="error" role="alert"></p><div class="dialog-actions spread"><span class="hint" id="runtime"></span><button class="button primary" type="submit">Apply edits</button></div></div></form>',
  );
  const modal = $('dialog');
  // Keep one draft and one preview. Reveal only the controls for the current task.
  const controls = modal.querySelector('.edit-controls');
  controls.insertAdjacentHTML('afterbegin', formatField('edit-format', draft));
  const trips = document.createElement('div');
  trips.className = 'trip-panel';
  controls.prepend(trips);
  const sections = [
    [
      'Look',
      [
        controls.querySelector('.format-field'),
        controls.querySelector('.looks'),
        $('camera').closest('.form-grid'),
        controls.querySelector('.checks'),
      ],
    ],
    ['Text', ['headline', 'scene', 'caption'].map((id) => $(id).closest('label'))],
    ['Timing', [controls.querySelector('.timing')]],
    ['Audio', [$('sound-panel')]],
    ['Trips', [trips]],
  ];
  const tabs = document.createElement('div');
  tabs.className = 'tabs edit-tabs';
  tabs.setAttribute('role', 'group');
  tabs.setAttribute('aria-label', 'Edit section');
  controls.prepend(tabs);
  function section(n) {
    sections.forEach(([, nodes], i) => {
      tabs.children[i].setAttribute('aria-pressed', String(i === n));
      for (const node of nodes) node.hidden = i !== n;
    });
    $('sound-panel').open = n === 3;
    if (n === 4) renderTrips();
    else {
      if (trips.dataset.picking === 'true') $('form-error').textContent = '';
      trips.dataset.picking = 'false';
    }
    modal.scrollTop = 0;
  }
  sections.forEach(([label, nodes], i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.dataset.panel = label.toLowerCase();
    button.onclick = () => section(i);
    if(project.source==='Manual itinerary' && label==='Trips')button.hidden=true;
    tabs.append(button);
    for (const node of nodes) node.addEventListener('invalid', () => section(i), true);
  });

  modal.classList.add('editing');
  const slider = $('edit-scrub'),
    canvas = $('edit-preview');
  for (const key of ['duration', 'fps', 'outro', 'camera']) $(key).value = draft[key];
  for (const key of ['hud', 'labels']) $(key).checked = draft[key] !== false;
  $('accent').value = draft.accent || styles[draft.style].accent;
  let index = 0,
    frame = player.frame,
    animation = 0;
  $('track-name').textContent = music?.name || 'Off';
  $('musicStart').value = draft.musicStart || 0;
  $('volume').value = draft.volume ?? 70;
  for (const key of ['volume', 'musicStart'])
    $(key).oninput = () => {
      stop();
      draft[key] = Number($(key).value);
      plan.cfg[key] = draft[key];
    };
  $('track').onchange = async () => {
    stop();
    const submit = $('film-editor').querySelector('[type=submit]');
    submit.disabled = true;
    $('form-error').textContent = '';
    try {
      music = await decodeMusic($('track').files[0]);
      $('track-name').textContent = music?.name || 'Off';
    } catch (error) {
      $('form-error').textContent = error.message;
    } finally {
      submit.disabled = false;
    }
  };
  $('remove-track').onclick = () => {
    stop();
    music = null;
    $('track').value = '';
    $('track-name').textContent = 'Off';
  };
  function stop() {
    stopMusic();
    cancelAnimationFrame(animation);
    animation = 0;
    $('edit-play').textContent = 'Play';
  }
  function compile() {
    plan = buildFilm(project.stays, draft);
    rows = plan.rows;
  }
  function renderTrips() {
    tripPanel(trips, project.stays, draft, escape, (id) => {
      if (trips.dataset.picking === 'true') $('form-error').textContent = '';
      stop();
      compile();
      $('scene').innerHTML = sceneOptions();
      index = -1;
      frame = plan.seekFrame(id) ?? 0;
      draw();
      renderTrips();
    });
  }
  function draw() {
    if (plan.cfg !== draft) {
      // Keep live text and audio edits on the compiled clock.
      for (const k of ['title', 'musicStart', 'volume']) plan.cfg[k] = draft[k];
    }
    const { frames } = exportTiming(plan.cfg);
    slider.max = frames - 1;
    frame = Math.min(frame, frames - 1);
    slider.value = frame;
    const state = renderFrame(canvas, rows, plan.cfg, frame, player.assets);
    if (index !== state.index || !$('caption').dataset.loaded) {
      index = state.index;
      $('scene').value = index;
      $('caption').value = draft.captions[rows[index].start] || '';
      $('caption').dataset.loaded = 'true';
    }
    $('runtime').textContent =
      (frame / draft.fps).toFixed(2) + ' / ' + (frames / draft.fps).toFixed(1) + ' s';
  }
  function seekScene(i) {
    frame = plan.seekFrame(plan.indices[i]);
    draw();
  }
  $('scene').onchange = () => {
    stop();
    seekScene(Number($('scene').value));
  };
  $('caption').onfocus = stop;
  $('caption').oninput = () => {
    draft.captions[rows[index].start] = $('caption').value;
    draw();
  };
  $('headline').oninput = () => {
    stop();
    draft.title = $('headline').value;
    frame = 0;
    draw();
  };
  slider.oninput = () => {
    stop();
    frame = Number(slider.value);
    draw();
  };
  $('edit-play').onclick = () => {
    if (animation) return stop();
    if (frame >= Number(slider.max)) frame = 0;
    playMusic(plan.cfg, frame / draft.fps, music);
    const start = performance.now(),
      first = frame;
    $('edit-play').textContent = 'Pause';
    function tick(now) {
      frame = first + Math.floor(((now - start) * draft.fps) / 1000);
      draw();
      if (frame >= Number(slider.max)) stop();
      else animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  };
  const original = { ...draft };
  $('edit-format').onchange = () => {
    stop();
    const fraction = frame / (plan.cfg.duration * draft.fps);
    if ($('edit-format').value) applyFormat(draft, $('edit-format').value);
    else for (const key of ['style', 'camera', 'accent', 'duration']) draft[key] = original[key];
    $('camera').value = draft.camera;
    $('duration').value = draft.duration;
    $('accent').value = draft.accent || styles[draft.style].accent;
    for (const el of modal.querySelectorAll('[data-style]'))
      el.setAttribute('aria-pressed', String(el.dataset.style === draft.style));
    compile();
    frame = Math.round(fraction * plan.cfg.duration * draft.fps);
    draw();
  };
  function customFormat() {
    for (const key of ['style', 'camera', 'accent', 'duration']) original[key] = draft[key];
    $('edit-format').selectedIndex = 0;
    $('edit-format').options[0].textContent = 'Custom · ' + draft.duration + 's';
  }
  for (const button of modal.querySelectorAll('[data-style]'))
    button.onclick = () => {
      draft.style = button.dataset.style;
      customFormat();
      draft.accent = styles[draft.style].accent;
      $('accent').value = draft.accent;
      compile();
      for (const el of modal.querySelectorAll('[data-style]'))
        el.setAttribute('aria-pressed', String(el === button));
      draw();
    };
  const timingNote = document.createElement('p');
  timingNote.className = 'trip-copy timing-note';
  timingNote.textContent = 'Seconds sets the base length. Use Trips to add time to specific stops.';
  controls.querySelector('.timing').append(timingNote);
  for (const key of ['camera', 'accent', 'hud', 'labels', 'fps', 'duration', 'outro'])
    $(key).oninput = () => {
      if (!$(key).validity.valid) return;
      stop();
      const fraction = frame / (plan.cfg.duration * draft.fps);
      draft[key] = ['labels', 'hud'].includes(key)
        ? $(key).checked
        : ['fps', 'duration', 'outro'].includes(key)
          ? Number($(key).value)
          : $(key).value;
      if (['duration', 'camera', 'accent'].includes(key)) customFormat();
      compile();
      frame = Math.round(fraction * plan.cfg.duration * draft.fps);
      draw();
    };
  modal.addEventListener(
    'close',
    () => {
      stopMusic();
      cancelAnimationFrame(animation);
      modal.classList.remove('editing');
    },
    { once: true },
  );
  $('film-editor').onsubmit = (e) => {
    e.preventDefault();
    if (trips.dataset.picking === 'true') {
      $('form-error').textContent = 'Choose at least one trip or switch back to Full year.';
      trips.querySelector('[data-trip],.manual-trip summary')?.focus();
      return;
    }
    stop();
    setMusic(music);
    project.settings = draft;
    modal.close();
    onSave();
    player.seek(frame);
  };
  if(project.source==='Manual itinerary')$('hud').closest('label').hidden=true;
  section(panel === 'trips' ? 4 : 0);
  draw();
}
