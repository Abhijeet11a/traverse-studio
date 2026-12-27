import { planner } from './ui/planner.js';
import { showNearby } from './ui/nearby.js';
import { showOutings } from './ui/outings.js';
import { pruneSelections, localFor } from './core/landmarks.js';
import visitDemo from '../../examples/visits.json?raw';
import worldCSV from '../../examples/world.csv?raw';
import { setMusic } from './render/music.js';
import { editFilm } from './ui/editor.js';
import { createExportPanel } from './ui/exportPanel.js';
import { nativeApp } from './ui/share.js';
import './ui/studio.css';
import './ui/welcome.css';
import { formatField, applyFormat } from './ui/formats.js';
import { icon, loadIcons } from './ui/icons.js';
import { demoJourney } from './data/demo.js';
import { bindMenus } from './ui/appearance.js';
import { createPlayer, timecode } from './ui/player.js';
import {
  readProject,
  saveProject,
  insertStay,
  updateStay,
  leaveDemo,
  hasSavedTrip,
  initialSettings,
} from './ui/project.js';
import { normalizeStays } from './core/timelineParser.js';
import { parseTimelineInWorker } from './data/browserImporter.js';
import { distanceKm, getGazetteer } from './data/gazetteer.js';
import { tripPanel, scopeLabel } from './ui/trips.js';
import { savedTrips } from './core/trips.js';
import pkg from '../../package.json';

const $ = (id) => document.getElementById(id);
const project = readProject();
const dialog = $('dialog'),
  body = $('dialog-body');
const releaseFiles = import.meta.glob('../../releases/v*/release.json', {
  eager: true,
  import: 'default',
});
const escape = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const day = 86400000,
  pageSize = 8;
let page = 0,
  toastTimer,
  busy = false;
loadIcons();
const player = createPlayer(project, notify, highlight);
function notify(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $('toast').hidden = true;
  }, 4400);
}
function save() {
  try {
    saveProject(project);
  } catch {
    notify('This browser could not save the itinerary. It is available for this session.');
  }
}
function commit(stays, source, year = project.settings.year) {
  if (source !== 'Edited itinerary') {
    const demo = ['Demo journey', 'Visit demo', 'World tour'].includes(source);
    if (demo) project.settings = { ...initialSettings, style: 'earth' };
    project.demo = demo;
    if (view() !== 'studio') location.hash = 'studio';
    if(source!=='Manual itinerary' && project.source==='Manual itinerary') {
      project.settings.hud=true;
      project.settings.title='My year in motion';
    }
    project.settings.trips = [];
    project.settings.filmScope = 'year';
    toggleTrips(false);
    project.settings.captions = {};
    project.settings.landmarks = {};
    project.settings.outings = {};
    project.settings.nearby = false;
    setMusic(null);
  } else {
    const captions = {};
    for (const stay of stays) {
      const old = project.stays.find(
        (row) => row.start === stay.start || (row.end === stay.end && row.placeName === stay.placeName),
      );
      const text = old && project.settings.captions?.[old.start];
      if (text) captions[stay.start] = text;
    }
    project.settings.captions = captions;
  }
  const kept = savedTrips(stays, project.settings);
  const invalidated = kept.length < (project.settings.trips?.length || 0);
  if (invalidated) {
    project.settings.trips = kept.map(({ start, end, extra, custom, selected }) => ({
      start,
      end,
      extra,
      custom,
      selected,
    }));
  }
  pruneSelections(project.settings, stays);
  project.stays = stays;
  project.source = source;
  activeStay = 0;
  project.settings.year = year;
  page = 0;
  save();
  refresh();
  dialog.close();
  return invalidated;
}
const shortDate = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});
const qty = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const view = () => {
  if (!location.hash || location.hash === '#home') return 'home';
  return ['#itinerary', '#film', '#releases'].includes(location.hash) ? location.hash.slice(1) : 'studio';
};
let activeStay = 0;
function period(s) {
  if(s.leg)return escape(s.leg);
  const end = new Date(s.end);
  if (end.getUTCFullYear() > project.settings.year) end.setTime(+end - 1);
  return shortDate.format(new Date(s.start)) + ' – ' + shortDate.format(end);
}
function renderTable() {
  const rows = project.stays;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  page = Math.max(0, Math.min(page, pages - 1));
  const first = page * pageSize;
  $('stays').innerHTML =
    rows
      .slice(first, first + pageSize)
      .map((stay, i) => {
        const index = first + i,
          name = escape(stay.placeName);
        const days = (stay.recordedMs ?? Date.parse(stay.end) - Date.parse(stay.start)) / day;
        const length =
          days < 1 / 24
            ? Math.round(days * 1440) + ' min'
            : days < 1
              ? qty.format(days * 24) + ' h'
              : qty.format(days) + (days === 1 ? ' day' : ' days');
        const selected = localFor(project.settings, stay).length;
        const zoom = stay.outings?.length
          ? '<button class="city-zoom" data-outings="' +
            index +
            '" data-on="' +
            Boolean(selected) +
            '" aria-label="City zoom for ' +
            name +
            '">City zoom · ' +
            (selected ? selected + ' on' : stay.outings.length) +
            '</button>'
          : '';
        return (
          '<li data-stop="' +
          index +
          '"><span class="number">' +
          String(index + 1).padStart(2, '0') +
          '</span><button class="place-link" data-seek="' +
          index +
          '" title="Locate ' +
          name +
          '"><b>' +
          name +
          '</b><small>' +
          period(stay) +
          (stay.leg ? '' : ' · '+length) +
          (stay.recordedMs ? ' recorded' : '') +
          '</small></button>' +
          (stay.photo ? '<img class="visit-photo" alt="Visit photo" src="'+escape(stay.photo)+'">' : '') +
          zoom +
          '<button class="icon-button" data-edit="' +
          index +
          '" aria-label="Edit ' +
          name +
          ' stay">' +
          icon('pencil') +
          '</button></li>'
        );
      })
      .join('') || '<li class="empty">Add a stay or import a timeline to begin.</li>';
  $('row-count').textContent = rows.length + (rows.length === 1 ? ' stay' : ' stays');
  $('year-button').hidden=project.source==='Manual itinerary';
  $('year-label').textContent = project.settings.year;
  $('page-count').textContent = rows.length
    ? first + 1 + '–' + Math.min(rows.length, first + pageSize) + ' of ' + rows.length
    : '';
  $('page-jump').innerHTML = Array.from(
    { length: pages },
    (_, n) => '<option value="' + n + '">Page ' + (n + 1) + '</option>',
  ).join('');
  $('page-jump').value = page;
  $('page-prev').disabled = !page;
  $('page-next').disabled = page + 1 >= pages;
  document.querySelector('.table-foot').hidden = pages === 1;
  highlight(activeStay);
}
function highlight(index) {
  activeStay = index;
  for (const container of ['stays', 'scene-list', 'stops-preview']) {
    const node = $(container);
    node.querySelector('.current')?.classList.remove('current');
    node.querySelector('[data-stop="' + index + '"]')?.classList.add('current');
  }
}
function toggleTrips(trips) {
  $('all-stays').setAttribute('aria-pressed', String(!trips));
  $('trips-toggle').setAttribute('aria-pressed', String(trips));
  $('all-stays-panel').hidden = trips;
  $('trip-panel').hidden = !trips;
  if (trips) renderTrips();
  syncMap();
}
function renderTrips() {
  tripPanel($('trip-panel'), project.stays, project.settings, escape, (index) => {
    save();
    refresh();
    if (player.plan.seekFrame(index) != null) player.seekStay(index);
  });
}
$('all-stays').onclick = () => toggleTrips(false);
$('trips-toggle').onclick = () => toggleTrips(true);
$('film-scope').onclick = () => settingsDialog('trips');

function renderScenes() {
  const { rows, indices, scenes, cfg } = player.plan;
  $('film-scope').textContent = scopeLabel(player.plan) + ' · Trips & pace';
  $('film-scope').disabled = !rows.length;
  $('film-scope').hidden = !rows.length || project.source==='Manual itinerary';
  $('trips-toggle').hidden = project.source==='Manual itinerary';
  $('trip-strip').hidden = !rows.length;
  $('scene-count').textContent = rows.length + (rows.length === 1 ? ' scene' : ' scenes');
  const stamps = rows.map((s, i) => {
    const at = scenes[i].from / cfg.fps;
    return (
      '<button data-stop="' +
      indices[i] +
      '" data-seek="' +
      indices[i] +
      '"><span class="number">' +
      String(i + 1).padStart(2, '0') +
      '</span><span><b>' +
      escape(s.placeName) +
      '</b><small>' +
      period(s) +
      '</small></span><time>' +
      timecode(at) +
      '</time></button>'
    );
  });
  $('scene-list').innerHTML = stamps.join('') || '<p class="empty">Add a stay to start your film.</p>';
  $('stops-preview').innerHTML = stamps.slice(0, 3).join('');
  highlight(activeStay);
}
function syncMap() {
  const scoped = player.plan.limited && view() === 'itinerary' && !$('trip-panel').hidden;
  player.setMapScope(scoped);
  const rows = scoped ? player.plan.rows : project.stays;
  const distance = rows.reduce(
    (sum, s, i) => sum + (i && !s.cutBefore ? distanceKm(s, rows[i - 1]) : 0),
    0,
  );
  $('stat-distance').innerHTML = Math.round(distance).toLocaleString() + ' <small>km</small>';
  $('stat-places').textContent = new Set(
    rows.map((s) => s.placeName + '|' + s.lat.toFixed(2) + '|' + s.lng.toFixed(2)),
  ).size;
  $('stat-stays').textContent = rows.length;
}
function refresh() {
  const rows = project.stays;
  $('source').innerHTML = '<span class="status-dot"></span>' + escape(project.source);
  $('source').title = project.source;
  $('nearby').disabled = !rows.length;
  $('nearby').dataset.enabled = Boolean(project.settings.nearby);
  const sample = project.demo || project.source === 'Sample itinerary';
  document.body.dataset.demo = Boolean(sample);
  $('return-trip').hidden = !project.demo || !hasSavedTrip();
  if (sample)
    $('source').textContent = project.demo && hasSavedTrip() ? 'Demo · trip saved' : 'Demo journey';
  $('source').title = sample ? 'Fictional travel data' : project.source;
  $('map-empty').hidden = Boolean(rows.length);
  $('view-title').textContent =
    view() === 'itinerary'
      ? 'Itinerary'
      : view() === 'film'
        ? 'Your film'
        : project.settings.title || 'My year in motion';
  $('import').classList.toggle('primary', !rows.length);
  $('export').classList.toggle('primary', !!rows.length);
  renderTable();
  player.refresh();
  syncMap();
  renderScenes();
  if (!$('trip-panel').hidden) renderTrips();
}
function openDialog(title, html) {
  player.pause();
  $('dialog-title').textContent = title;
  body.innerHTML = html;
  loadIcons(body);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function dismiss() {
  if (!busy) dialog.close();
}
$('close-dialog').onclick = dismiss;
dialog.oncancel = (e) => {
  if (busy) e.preventDefault();
};
dialog.onclick = (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dismiss();
  }
};
function setBusy(value) {
  busy = value;
  $('close-dialog').disabled = value;
}
function showError(error) {
  const el = $('form-error');
  if (el) el.textContent = error?.message || String(error);
}
function field(label, input) {
  return '<label class="field">' + label + input + '</label>';
}
function btn(label, id, primary = false, type = 'button') {
  return (
    '<button type="' +
    type +
    '" class="button' +
    (primary ? ' primary' : '') +
    '" id="' +
    id +
    '">' +
    label +
    '</button>'
  );
}
const errors = '<p class="error" id="form-error" role="alert"></p>';

function importDialog(start, editIndex) {
  let collect;
  const editing=editIndex!==undefined;
  let mode = 'file';
  openDialog(
    start === 'paste' ? 'Plan an itinerary' : start === 'manual' ? 'Enter trips manually' : 'Import timeline',
    '<p class="intro">Choose a year to read from your file. Timeline stays require 15 stationary minutes. A new import replaces your saved trip. Demos open separately.</p><form id="import-form"><div class="tabs" role="tablist" aria-label="Timeline source"><button type="button" role="tab" id="file-tab" aria-selected="true">Upload file</button><button type="button" role="tab" id="paste-tab" aria-selected="false">Paste itinerary</button><button type="button" role="tab" id="manual-tab" aria-selected="false">Manual</button></div><div id="file-pane"><label class="file-drop">' +
      icon('upload') +
      '<strong id="file-name">Choose or drop a timeline</strong><small>Google Timeline JSON, Takeout JSON, or CSV</small><input id="file" type="file" accept=".json,.csv,.txt,.tsv" aria-label="Choose timeline file"></label>' +
      `<details class="timeline-help">
        <summary>Where do I find my Timeline file?</summary>
        <p>On the phone that recorded your trips, open Google Maps → your profile → <strong>Your Timeline</strong>. Check that your trips appear there.</p>
        <h3>Android</h3>
        <ol>
          <li>Open your phone’s <strong>Settings → Location → Location services → Timeline</strong>.</li>
          <li>Tap <strong>Export Timeline data → Continue</strong>.</li>
          <li>Choose <strong>Downloads → Save</strong>. Look for the JSON file, usually <strong>Timeline.json</strong>.</li>
        </ol>
        <h3>iPhone or iPad</h3>
        <ol>
          <li>In Google Maps, tap your profile → <strong>Settings → Location &amp; Privacy</strong>.</li>
          <li>Tap <strong>Export Timeline data → Save to Files</strong>.</li>
          <li>Choose a folder and tap <strong>Save</strong>. Look for <strong>location-history.json</strong> in Files.</li>
        </ol>
        <h3>Back in Traverse</h3>
        <p>If you’re on a computer, first transfer the file privately. Select <strong>Choose or drop a timeline</strong> above, pick the JSON, set the <strong>Recap year</strong> and select <strong>Import itinerary</strong>. Your file is read on this device.</p>
      </details>
      <p class="hint">No file? Choose <strong>Manual</strong> above to add your own trips.</p></div><div id="paste-pane" hidden>
      <p class="hint">Use one line per stay. For example, 2026-04-10 to 2026-04-14: Paris. Match the recap year to your plans.</p>` +
      field(
        'Itinerary CSV or text',
        '<textarea id="paste" rows="5" placeholder="start,end,place&#10;2026-01-01,2026-02-01,Paris&#10;2026-02-01,2026-03-14,Tokyo"></textarea>',
      ) +
      `</div><div id="manual-pane" hidden class="timeline-help"></div><div class="form-grid">` +
      field(
        'Recap year',
        '<input id="import-year" required type="number" min="1000" max="9998" value="' +
          project.settings.year +
          '">',
      ) +
      field(
        'Merge radius (km)',
        '<input id="radius" required type="number" min="0" max="1000" step="0.1" value="25">',
      ) +
      '</div>' +
      formatField('start-format', project.settings) +
      errors +
      '<div class="dialog-actions spread"><button type="button" class="text-btn" id="load-sample">Global demo</button><button type="button" class="text-btn" id="load-visits">Visit demo</button><button type="button" class="text-btn" id="load-world">World tour</button>' +
      btn('Import itinerary', 'submit-import', true, 'submit') +
      '</div></form>',
  );
  function tab(next) {
    mode = next;
    if (typeof start === 'string') {
      $('dialog-title').textContent = { file: 'Import timeline', paste: 'Plan an itinerary', manual: 'Enter trips manually' }[mode];
    }
    for (const t of ['file', 'paste', 'manual']) {
      $(t + '-pane').hidden = t !== next;
      $(t + '-tab').setAttribute('aria-selected', String(t === next));
    }
    const manual=mode==='manual';
    $('import-year').closest('.form-grid').hidden=manual;
    $('import-year').disabled=$('radius').disabled=manual;
    $('start-format').closest('label').hidden=manual;
    if(manual && !collect){
      const initial=editing?[...project.stays]:[];
      if(editIndex===null)initial.push({placeName:''});
      collect=planner($('manual-pane'),initial,editIndex??Math.max(0,initial.length-1));
    }
    if(editing)body.querySelector('.tabs').hidden=true;
    for(const id of ['load-sample','load-visits','load-world'])$(id).hidden=manual||typeof start==='string';

    $('submit-import').textContent = mode === 'manual' ? 'Save itinerary' :
      mode === 'paste' && typeof start === 'string' ? 'Build itinerary' : 'Import itinerary';
    $('form-error').textContent = '';
  }
  for (const t of ['file', 'paste', 'manual']) $(t + '-tab').onclick = () => tab(t);
  if (start === 'manual' || start === 'paste') tab(start);
  if (typeof start === 'string') {
    body.querySelector('.intro').textContent = editing ? 'Arrange your stops. Photos stay in this itinerary on your device.' : hasSavedTrip()
      ? 'Starting a new itinerary replaces your saved trip on this device.'
      : 'Your itinerary stays on this device.';
    for (const id of ['load-sample', 'load-visits', 'load-world']) $(id).hidden = true;
  }
  $('file').onchange = () => {
    $('file-name').textContent = $('file').files[0]?.name || 'Choose or drop a timeline';
  };
  $('load-world').onclick = async () => {
    const sourceButton = $('load-world');
    if (busy) return;
    setBusy(true);
    sourceButton.disabled = true;
    try {
      const rows = await parseTimelineInWorker(worldCSV, {
        year: 2026,
        radiusKm: 0,
      });
      commit(rows, 'World tour', 2026);
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
      sourceButton.disabled = false;
    }
  };
  $('load-visits').onclick = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const rows = await parseTimelineInWorker(visitDemo, { year: 2026 });
      commit(rows, 'Visit demo', 2026);
      notify('Fictional trips loaded. Open Visited places to choose sights.');
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
    }
  };
  $('load-sample').onclick = () => {
    if (busy) return;
    commit(demoJourney(), 'Demo journey', 2026);
    notify('Loaded the global demo.');
  };
  $('import-form').onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const year = Number($('import-year').value),
      file = $('file').files[0];
    if (mode === 'manual') {
      setBusy(true);
      try {
        const rows=await collect(project.settings.year);
        project.settings={...(editing?project.settings:{...initialSettings,style:'earth',title:'My journey'}),hud:false};
        if(editing){
          const captions={};
          for(const row of rows){
            const old=project.settings.captions?.[row.priorStart];
            if(old)captions[row.start]=old;
            delete row.priorStart;
          }
          project.settings.captions=captions;
          project.stays=rows;
          activeStay=page=0;
          save();refresh();dialog.close();
        }else commit(rows,'Manual itinerary');
      }catch(error){showError(error)}finally{setBusy(false)}
      return;
    }
    if (mode === 'file' && !file) {
      showError('Choose a file to import.');
      return;
    }
    const submit = $('submit-import');
    setBusy(true);
    const controls = [...e.currentTarget.elements];
    controls.forEach((el) => (el.disabled = true));
    submit.textContent = 'Reading itinerary…';
    try {
      const rows = await parseTimelineInWorker(mode === 'file' ? file : $('paste').value, {
        year,
        radiusKm: Number($('radius').value),
      });
      if (!rows.length) throw new Error('No stays were found in that year.');
      applyFormat(project.settings, $('start-format').value);
      commit(rows, mode === 'file' ? file.name : 'Pasted itinerary', year);
      const local = rows.filter((s) => s.outings?.length).length;
      notify(
        'Imported ' + rows.length + ' stays.' + (local ? ' Use City zoom to review local stops.' : ''),
      );
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
      controls.forEach((el) => (el.disabled = false));
      submit.textContent = mode === 'paste' && typeof start === 'string' ? 'Build itinerary' : 'Import itinerary';
    }
  };
}
function stayDialog(index = null) {
  if(project.source==='Manual itinerary')return importDialog('manual',index);
  const year = project.settings.year,
    rows = project.stays,
    current = rows[index];
  const lower = new Date(Date.UTC(year, 0, 1)).toISOString(),
    upper = new Date(Date.UTC(year + 1, 0, 1)).toISOString();
  const stay = current || {
    placeName: '',
    lat: '',
    lng: '',
    start: rows.length ? new Date(Date.UTC(year, 0, 2)).toISOString() : lower,
    end: rows.length ? new Date(Date.UTC(year, 0, 3)).toISOString() : upper,
  };
  const fixedFirst = !rows.length || index === 0,
    fixedLast = !rows.length || index === rows.length - 1;
  const dateInput = (id, val, locked) =>
    '<input type="datetime-local" step="0.001" required id="' +
    id +
    '" value="' +
    val.slice(0, -1) +
    '" min="' +
    lower.slice(0, -1) +
    '" max="' +
    upper.slice(0, -1) +
    '" ' +
    (locked ? 'readonly' : '') +
    '>';
  openDialog(
    current ? 'Edit stay' : 'Add stay',
    '<form id="stay-form">' +
      field(
        'Place name',
        '<input id="place" required maxlength="140" placeholder="City or town" value="' +
          escape(stay.placeName) +
          '">',
      ) +
      '<div class="form-grid">' +
      field(
        'Latitude',
        '<input id="lat" type="number" min="-90" max="90" step="any" placeholder="Optional" value="' +
          stay.lat +
          '">',
      ) +
      field(
        'Longitude',
        '<input id="lng" type="number" min="-180" max="180" step="any" placeholder="Optional" value="' +
          stay.lng +
          '">',
      ) +
      '</div><p class="hint">Leave both coordinates empty to look up the city offline.</p>' +
      field('Arrival (UTC)', dateInput('arrival', stay.start, fixedFirst)) +
      field('Departure (UTC)', dateInput('departure', stay.end, fixedLast)) +
      '<p class="hint">' +
      (rows.length
        ? current
          ? 'Adjacent stays adjust to keep the year continuous.'
          : 'This stay takes the selected dates in your itinerary.'
        : 'The first stay covers the year. Add another to divide it.') +
      '</p>' +
      errors +
      '<div class="dialog-actions ' +
      (current ? 'spread' : '') +
      '">' +
      (current
        ? '<button type="button" class="text-btn danger" id="delete-stay">Delete stay</button>'
        : '') +
      btn('Save stay', 'save-stay', true, 'submit') +
      '</div></form>',
  );
  if (current)
    $('delete-stay').onclick = () => {
      const reset = commit(
        normalizeStays(
          rows.filter((_, i) => i !== index),
          { year, radiusKm: 0 },
        ),
        'Edited itinerary',
      );
      notify(reset ? 'Stay deleted. Review Trips before exporting.' : 'Stay deleted.');
    };
  $('stay-form').onsubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    $('save-stay').disabled = true;
    try {
      const placeName = $('place').value.trim();
      if (!placeName) throw new Error('Enter a place name.');
      const start = new Date($('arrival').value + 'Z').toISOString(),
        end = new Date($('departure').value + 'Z').toISOString();
      if (start >= end || start < lower || end > upper)
        throw new Error('Choose a departure after arrival within the recap year.');
      let point;
      if ($('lat').value === '' && $('lng').value === '')
        point = (await getGazetteer()).find(placeName);
      else if ($('lat').value !== '' && $('lng').value !== '')
        point = { lat: Number($('lat').value), lng: Number($('lng').value) };
      if (!point) throw new Error('Enter both coordinates, or choose a city in the offline index.');
      const edited = { placeName, start, end, lat: point.lat, lng: point.lng };
      const reset = commit(
        current ? updateStay(rows, index, edited, year) : insertStay(rows, edited, year),
        'Edited itinerary',
      );
      const changed = project.stays.findIndex((s) => s.start <= start && start < s.end);
      page = Math.floor(Math.max(0, changed) / pageSize);
      renderTable();
      notify(reset ? 'Stay saved. Trip dates changed. Review Trips before exporting.' : 'Stay saved.');
    } catch (error) {
      showError(error);
    } finally {
      setBusy(false);
      if ($('save-stay')) $('save-stay').disabled = false;
    }
  };
}
function settingsDialog(panel) {
  editFilm(
    project,
    player,
    openDialog,
    () => {
      save();
      refresh();
      notify('Film edits saved.');
    },
    escape,
    panel,
  );
}
const exportDialog = createExportPanel({ player, openDialog, settingsDialog, notify, btn });
let disposeGlobe, routeAnimation;
function enterView(home) {
  disposeGlobe?.();
  disposeGlobe = undefined;
  routeAnimation?.cancel();
  if (home && !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData) {
    import('./globe.js').then(({mountGlobe}) => {
      if (view() === 'home' && !disposeGlobe)
        disposeGlobe = mountGlobe(document.querySelector('.travel-print'));
    }).catch(() => { /* The poster remains visible without WebGL. */ });
  }
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    routeAnimation = $('main').animate(
      [{ opacity: 0.65, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' }],
      { duration: 300, easing: 'cubic-bezier(.2,.75,.25,1)' },
    );
  }
}
$('watch-demo')?.addEventListener('click', () => {
  openDialog('A year in motion', '<video id="showcase" aria-label="Traverse sample journey" controls playsinline poster="/showcase.webp" src="/showcase.mp4"></video><details class="hint"><summary>Video description</summary><p>A silent tour of Traverse. Follow New York, Paris and Tokyo on the map, edit the film and save a portrait MP4.</p></details>');
  const video = $('showcase');
  video.play().catch(() => {
    if (video.error) notify('The showcase is unavailable. Try the sample trip instead.');
  });
  dialog.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }, { once: true });
});
function route() {
  const current = view();
  const home = current === 'home';
  document.documentElement.toggleAttribute('data-welcome', home);
  $('welcome').hidden = !home;
  $('resume').hidden = !hasSavedTrip();
  if (home && document.activeElement !== document.body) $('start-heading').focus({ preventScroll: true });
  document.querySelector('.expanded #preview-expand,.expanded #map-expand')?.click();
  const release = current === 'releases';
  document.body.dataset.view = current;
  $('studio-view').hidden = release || home;
  $('release-view').hidden = !release;
  for (const link of ['studio', 'itinerary', 'film', 'releases']) {
    if (link === current) $(link + '-nav').setAttribute('aria-current', 'page');
    else $(link + '-nav').removeAttribute('aria-current');
  }
  $('view-title').textContent =
    current === 'itinerary'
      ? 'Itinerary'
      : current === 'film'
        ? 'Your film'
        : project.settings.title || 'My year in motion';
  if (current !== 'film') player.pause();
  if (current === 'itinerary') {
    page = Math.floor(activeStay / pageSize);
    renderTable();
  }
  syncMap();
  window.scrollTo(0, 0);
  $('main').scrollTop = 0;
  enterView(home);
}
function selectStay(index, focus = true) {
  if (!project.stays[index]) return;
  player.seekStay(index);
  if (focus) player.focusStay(index);
  highlight(index);
}
$('atlas').addEventListener('selectstay', (e) => selectStay(e.detail));
function chooseScene(e) {
  const key = e.target.closest('[data-seek]');
  if (key) selectStay(Number(key.dataset.seek), view() !== 'film');
}
$('scene-list').onclick = $('stops-preview').onclick = chooseScene;
$('page-jump').onchange = (e) => {
  page = Number(e.target.value);
  renderTable();
};
$('first-stay').onclick = () => stayDialog();
$('dock-play').onclick = () => {
  location.hash = 'film';
  player.play();
};
$('dock-open').onclick = () => {
  location.hash = 'film';
};
$('dock-edit').onclick = settingsDialog;
$('return-trip').onclick = () => {
  toggleTrips(false);
  Object.assign(project, { demo: false }, leaveDemo());
  setMusic(null);
  page = 0;
  activeStay = 0;
  location.hash = 'studio';
  refresh();
};
$('menu-import').onclick = importDialog;
document.querySelector('.skip').onclick = (event) => {
  event.preventDefault();
  $('main').focus();
};
for (const option of document.querySelectorAll('[data-start]'))
  option.onclick = () => importDialog(option.dataset.start);
$('resume').onclick = () => {
  if (project.demo) Object.assign(project, leaveDemo());
  activeStay = page = 0;
  location.hash = 'studio';
  refresh();
};
$('explore').onclick = () => commit(demoJourney(), 'Demo journey', 2026);
$('menu-export').onclick = () => {
  if (!$('export').disabled) exportDialog();
  else notify('Add a stay and wait for the map to load.');
};
bindMenus(player.drawMap);
$('release-list').innerHTML = Object.values(releaseFiles)
  .sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))
  .map(
    (r) =>
      '<article class="card release-card"><div class="release-meta"><b>v' +
      escape(r.version) +
      '</b><span>' +
      escape(r.date) +
      '</span></div><h2>' +
      escape(r.title) +
      '</h2><ul>' +
      r.changes.map((c) => '<li>' + escape(c) + '</li>').join('') +
      '</ul></article>',
  )
  .join('');
$('app-version').textContent = 'v' + pkg.version;
$('import').onclick = $('year-button').onclick = importDialog;
$('add-stay').onclick = () => stayDialog();
$('nearby').onclick = () =>
  showNearby(
    project,
    player,
    openDialog,
    () => {
      save();
      refresh();
    },
    escape,
  );
$('settings').onclick = settingsDialog;
$('export').onclick = exportDialog;
$('page-prev').onclick = () => {
  page--;
  renderTable();
  $('itinerary-list').scrollIntoView({ block: 'start' });
};
$('page-next').onclick = () => {
  page++;
  renderTable();
  $('itinerary-list').scrollIntoView({ block: 'start' });
};
$('stays').onclick = (e) => {
  const edit = e.target.closest('[data-edit]'),
    seek = e.target.closest('[data-seek]');
  const zoom = e.target.closest('[data-outings]');
  if (zoom)
    showOutings(
      project,
      Number(zoom.dataset.outings),
      player,
      openDialog,
      () => {
        save();
        refresh();
        if (matchMedia('(max-width:839px)').matches) location.hash = 'studio';
      },
      escape,
    );
  if (edit) stayDialog(Number(edit.dataset.edit));
  if (seek) {
    if (matchMedia('(max-width: 839px)').matches) location.hash = 'studio';
    selectStay(Number(seek.dataset.seek));
  }
};
$('help').onclick = () =>
  openDialog(
    'Studio guide',
    '<div class="help-copy"><p>Play the global demo, or use <strong>Import timeline</strong> to open your own file. Select a year during import. You can also paste CSV or start an empty manual itinerary.</p><p>Open Itinerary and choose a stay to focus the map. In Film, select a scene to move the playhead. Use the pencil to edit a stay and the sliders above the film to change its timing.</p><p>Use <strong>City zoom</strong> on a stay to add local stops you recorded for at least 15 minutes. You can edit the suggested area names and leave any stop out. Arrival and departure show the film calendar. Recorded duration only counts actual stops.</p><p>In Itinerary or Edit film, open <strong>Trips</strong> to select one or more trips, or choose a custom range. In <strong>Full year</strong>, check the trips you want to slow down. In <strong>Trips only</strong>, check the trips to include. Extra seconds per stop carry over when switching modes. Suggestions use returns to a recurring location and can be wrong.</p><p>Open <strong>Visited places</strong> to choose sights matched to recorded Timeline stops. Check each match before adding it. Only checked sights appear in your film.</p><p>The studio saves the itinerary, matched visits and film settings locally on this device. Clear app or site data to remove them. The original JSON and music are never saved in the project. Sharing sends the film to the destination you choose. Guide links open Wikivoyage. Calendar boundaries are calculated in UTC. Distances are straight-line estimates between successive stays.</p><p>Edit film changes the title, captions, camera, colors and timing. The MP4 opens on the animated map. Share film opens the system share sheet when available.</p><p>Atlas data from Natural Earth. Online city searches send the city name to Open-Meteo. City names from GeoNames under CC BY 4.0. <a href="./data/cities-LICENSE.txt" target="_blank" rel="noopener">City data credits</a> · <a href="./data/districts-LICENSE.txt" target="_blank" rel="noopener">geoBoundaries district data (ODbL)</a></p></div>',
  );
const pages = {
  'Features':'Plan stops in order, choose your transport or import Google Timeline. Preview the route and export a portrait film.',
  'How it works':'Start with a city, add stays, then choose Save itinerary. Open Film to preview. Choose Export film and keep this tab open until the MP4 is ready.',
  'FAQ':'Can I work offline? After the editor and maps have been cached, yes. Can I edit while exporting? Choose Keep editing. Reloading cancels the export.',
  'Privacy':'Trips and small photo previews stay in this browser or app. Clearing site data removes them. Search online sends the city name to Open-Meteo. Hosting requests fetch public assets. Sharing a film sends it to the destination you choose.',
  'Terms':'Use only content you have permission to share. Verify approximate routes and place matches before publishing. Keep a separate copy of your source files.',
  'About':'Traverse is a local-first travel film editor. Its atlas uses Natural Earth data and its city search uses GeoNames. Open Studio guide for data credits.'
};
for(const [title,copy] of Object.entries(pages)){
  const link=document.createElement('button');
  link.textContent=title;
  link.onclick=()=>openDialog(title,'<p>'+copy+'</p>');
  document.querySelector('.footer-links').append(link);
}
addEventListener('hashchange', route);
refresh();
route();
import './ui/editor.css';

if (import.meta.env.PROD && !nativeApp && 'serviceWorker' in navigator) {
  const controlled = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (controlled) notify('Update ready. Refresh when you’ve finished editing.');
  });
  navigator.serviceWorker
    .register('/sw.js', { updateViaCache: 'none' })
    .catch(() => notify('Offline installation unavailable. The studio still works online.'));
}
