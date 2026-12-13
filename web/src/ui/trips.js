import { buildFilm, tripChoices, overlaps } from '../core/trips.js';
import { icon } from './icons.js';
import './trips.css';

const date = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });
const seconds = (n) => number.format(n) + ' s';
const period = (t) => date.format(Date.parse(t.start)) + ' – ' + date.format(Date.parse(t.end));
export function scopeLabel(plan) {
  return plan.limited
    ? plan.count +
        (plan.count === 1 ? ' trip' : ' trips') +
        ' · ' +
        plan.rows.length +
        (plan.rows.length === 1 ? ' stop' : ' stops')
    : 'Full year' +
        (plan.count ? ' · ' + plan.count + (plan.count === 1 ? ' trip slowed' : ' trips slowed') : '');
}

// Shared by the saved itinerary and the editor's private draft.
export function tripPanel(root, stays, settings, escape, onChange, picking = false) {
  const film = buildFilm(stays, settings);
  const openRows = new Set(
    [...root.querySelectorAll('details[open]')].map((el) => el.closest('[data-start]')?.dataset.start),
  );
  const trips = tripChoices(stays, settings);
  const total = seconds(film.cfg.duration + film.cfg.outro);
  const limited = film.limited || picking;
  root.dataset.picking = String(picking);
  const byStay = new Map(film.indices.map((index, i) => [index, film.scenes[i]]));
  const query = (selector) => root.querySelector(selector);
  const button = (label, key) =>
    '<button type="button" class="text-btn" data-' + key + '>' + label + '</button>';
  function save(rows, focus, seek, only = limited) {
    settings.filmScope = only && rows.some((t) => t.selected) ? 'trips' : 'year';
    settings.trips = rows
      .filter((t) => t.selected || t.extra || t.custom)
      .map(({ start, end, selected, extra, custom }) => ({ start, end, selected, extra, custom }));
    onChange(seek);
    if (focus) query(focus)?.focus({ preventScroll: true });
  }
  function item(t, i) {
    const checked = limited ? t.selected : t.extra > 0;
    const stops = stays.slice(t.first, t.last + 1);
    const names = stops.map((s) => escape(s.placeName));
    const title = names.length <= 3 ? names.join(' → ') : names[0] + ' → … → ' + names.at(-1);
    const bonus = t.extra * stops.length;
    const span = byStay.has(t.first)
      ? (byStay.get(t.last).to - byStay.get(t.first).from) / film.cfg.fps
      : 0;
    const timing =
      limited && !t.selected
        ? 'Full year only · +' + seconds(bonus)
        : 'Screen time · ' +
          (span - bonus < 0.05 ? '&lt;0.1 s' : seconds(span - bonus)) +
          ' → ' +
          seconds(span);
    const days = (Date.parse(t.end) - Date.parse(t.start)) / 86400000;
    const length =
      days >= 1
        ? number.format(days) + (days === 1 ? ' day' : ' days')
        : number.format(days * 24) + ' h';
    const pace = [0, 1, 2, 4]
      .map(
        (n) =>
          '<option value="' +
          n +
          '" ' +
          (t.extra === n ? 'selected' : '') +
          '>' +
          (n ? '+' + n + ' s / stop' : 'Normal') +
          '</option>',
      )
      .join('');
    return (
      '<article class="trip-row" data-start="' +
      escape(t.start) +
      '" data-chosen="' +
      checked +
      '">' +
      '<label class="trip-check"><input type="checkbox" data-trip="' +
      i +
      '" ' +
      (checked ? 'checked' : '') +
      ' aria-label="' +
      (limited ? 'Include ' : 'Slow down ') +
      title +
      ', ' +
      period(t) +
      '"' +
      '><span><small>' +
      period(t) +
      ' · ' +
      length +
      '</small><strong>' +
      title +
      '</strong></span></label>' +
      '<div class="trip-tools"><details ' +
      (openRows.has(t.start) ? 'open' : '') +
      '><summary>' +
      names.length +
      (names.length === 1 ? ' stop' : ' stops') +
      '</summary><ol>' +
      stops
        .map((s, n) => '<li>' + date.format(Date.parse(s.start)) + ' · ' + names[n] + '</li>')
        .join('') +
      '</ol></details>' +
      '<label>Slow down<select data-pace="' +
      i +
      '" ' +
      (limited && !checked ? 'disabled' : '') +
      ' aria-label="Slow down trip ' +
      (i + 1) +
      '">' +
      pace +
      '</select></label></div>' +
      (t.extra ? '<small class="extra-time">' + timing + '</small>' : '') +
      (t.custom ? button('Remove custom trip', 'remove-trip="' + i + '"') : '') +
      '</article>'
    );
  }
  const base = trips.find((t) => t.base)?.base;
  root.innerHTML =
    '<div class="scope-tabs" role="group" aria-label="Film coverage">' +
    '<button type="button" data-all-trips aria-pressed="' +
    !limited +
    '">Full year</button>' +
    '<button type="button" data-only-trips aria-pressed="' +
    limited +
    '">Trips only</button></div>' +
    '<div class="trip-status" aria-live="polite"><strong>' +
    (picking ? 'Choose a trip' : scopeLabel(film)) +
    '</strong><span>' +
    (picking ? 'Full year until selected' : total) +
    '</span></div>' +
    '<p class="trip-copy">' +
    (limited
      ? 'Check trips to include them in the film. Set the pace for each one.'
      : 'Every stay is included. Check a trip to slow it down. All other stops keep their pace.') +
    '</p>' +
    (base
      ? '<p class="trip-origin">' +
        icon('route') +
        '<span>Round trips from ' +
        escape(base) +
        ' · away stops only</span></p>'
      : '') +
    (trips.length
      ? trips.map(item).join('')
      : '<p class="trip-empty">' +
        (stays.length
          ? 'No clear round trip. Choose the first and last stays below.'
          : 'Add a stay to start a trip.') +
        '</p>') +
    (stays.length
      ? '<details class="manual-trip" ' +
        (!trips.length ? 'open' : '') +
        '><summary>' +
        icon('plus') +
        'Choose a custom trip</summary><div class="trip-fields"></div></details>'
      : '');
  if (root.id === 'trip-panel' && stays.length && !picking)
    root.insertAdjacentHTML(
      'beforeend',
      '<a class="button primary trip-preview" href="#film">' + icon('film') + 'Preview film</a>',
    );
  query('[data-all-trips]').onclick = () => {
    if (limited) save(trips, '[data-all-trips]', trips.find((t) => t.extra)?.first, false);
  };
  query('[data-only-trips]').onclick = () => {
    if (limited) return;
    const first = trips.find((t) => t.selected);
    if (first) save(trips, '[data-only-trips]', first.first, true);
    else {
      tripPanel(root, stays, settings, escape, onChange, true);
      query('[data-trip],.manual-trip summary')?.focus({ preventScroll: true });
    }
  };
  root.querySelectorAll('[data-trip]').forEach(
    (input) =>
      (input.onchange = () => {
        const t = trips[input.dataset.trip];
        if (limited) t.selected = input.checked;
        else t.extra = input.checked ? 2 : 0;
        save(trips, '[data-trip="' + input.dataset.trip + '"]', t.first);
      }),
  );
  root.querySelectorAll('[data-pace]').forEach(
    (select) =>
      (select.onchange = () => {
        const t = trips[select.dataset.pace];
        t.extra = Number(select.value);
        save(trips, '[data-pace="' + select.dataset.pace + '"]', t.first);
      }),
  );
  root.querySelectorAll('[data-remove-trip]').forEach(
    (b) =>
      (b.onclick = () => {
        trips.splice(Number(b.dataset.removeTrip), 1);
        save(trips, '.manual-trip summary');
      }),
  );
  const manual = query('.manual-trip');
  if (!manual) return;
  function fields() {
    const pane = query('.trip-fields');
    if (!manual.open || pane.children.length) return;
    const options = stays
      .map(
        (s, i) =>
          '<option value="' +
          i +
          '">' +
          date.format(Date.parse(s.start)) +
          ' · ' +
          escape(s.placeName) +
          '</option>',
      )
      .join('');
    pane.innerHTML =
      '<label class="field">First stay<select data-first>' +
      options +
      '</select></label><label class="field">Last stay<select data-last>' +
      options +
      '</select></label><p role="alert" class="error"></p><button type="button" class="button" data-add-trip>' +
      (limited ? 'Add to film' : 'Slow down in full year') +
      '</button>';
    const first = query('[data-first]'),
      last = query('[data-last]');
    last.value = stays.length - 1;
    first.onchange = () => {
      if (+first.value > +last.value) last.value = first.value;
    };
    query('[data-add-trip]').onclick = () => {
      const a = Number(first.value),
        b = Number(last.value);
      const error = pane.querySelector('.error');
      if (a > b) {
        error.textContent = 'Choose a last stay on or after the first.';
        return;
      }
      const t = {
        start: stays[a].start,
        end: stays[b].end,
        custom: true,
        selected: limited,
        extra: limited ? 0 : 2,
      };
      const other = trips.filter((r) => r.selected || r.extra || r.custom);
      if (other.some((r) => overlaps(r, t))) {
        error.textContent =
          'These stops overlap a saved trip. Remove that trip or reset its selection and pace first.';
        return;
      }
      save([...other, t], '[data-trip]:checked', a);
    };
  }
  manual.ontoggle = fields;
  fields();
}
