import { localFor, pointKey, stayKey } from '../core/landmarks.js';
import './outings.css';

const date = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
function duration(ms) {
  const m = Math.round(ms / 60000);
  return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60 ? (m % 60) + ' min' : '');
}
export function showOutings(project, index, player, openDialog, commit, escape) {
  const stay = project.stays[index],
    settings = project.settings;
  const current = localFor(settings, stay);
  const entries = stay.outings
    .map(
      (p, i) =>
        '<div class="outing"><label><input type="checkbox" value="' +
        i +
        '" ' +
        (current.includes(p) ? 'checked' : '') +
        '><span><strong>' +
        escape(p.area) +
        '</strong><small>' +
        date.format(p.from) +
        ' · ' +
        duration(p.until - p.from) +
        ' · ' +
        p.distance.toFixed(1) +
        ' km' +
        (p.count > 1 ? ' · ' + p.count + ' stops' : '') +
        '</small></span></label>' +
        '<input class="outing-name" aria-label="Film label for stop ' +
        (i + 1) +
        '" type="text" maxlength="40" value="' +
        escape(p.name) +
        '"></div>',
    )
    .join('');
  openDialog(
    'Zoom into ' + stay.placeName + '?',
    '<p class="intro">Choose up to six local stops for this stay. Edit a label to change how it appears in the film.</p>' +
      '<div class="outing-head"><span>Recorded stops</span><span>Film label</span></div>' +
      '<div id="outing-list">' +
      entries +
      '</div>' +
      '<p class="hint">Area names are estimates. For repeat stops, the date and time spent refer to the longest visit. Adding stops turns on the Follow camera.</p>' +
      '<div class="dialog-actions"><button class="button" id="outing-skip">Keep city view</button><button class="button primary" id="outing-apply">Zoom in</button></div>',
  );
  const $ = (id) => document.getElementById(id);
  const checks = Array.from($('outing-list').querySelectorAll('[type=checkbox]'));
  const labels = $('outing-list').querySelectorAll('.outing-name');
  const apply = $('outing-apply');
  function sync() {
    const n = checks.filter((c) => c.checked).length;
    checks.forEach((c) => {
      c.disabled = !c.checked && n >= 6;
    });
    apply.textContent = 'Zoom in · ' + n + '/6';
    apply.disabled = !n;
  }
  function finish(include) {
    const selected = [];
    if (include)
      checks.forEach((c, i) => {
        if (!c.checked) return;
        const p = stay.outings[i];
        p.name = labels[i].value.trim() || p.area;
        selected.push(pointKey(p));
      });
    const choices = { ...settings.outings };
    if (selected.length) {
      choices[stayKey(stay)] = selected;
      settings.camera = 'follow';
    } else delete choices[stayKey(stay)];
    settings.outings = choices;
    $('dialog').close();
    commit();
    player.seekStay(index);
    player.focusStay(index);
  }
  $('outing-list').onchange = sync;
  apply.onclick = () => finish(true);
  $('outing-skip').onclick = () => finish(false);
  sync();
}
