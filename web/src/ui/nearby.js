import { stayKey, sightId, selectedFor } from '../core/landmarks.js';
import { icon } from './icons.js';
import './nearby.css';

export function showNearby(project, player, openDialog, commit, escape) {
  const $ = (id) => document.getElementById(id);
  const stays = project.stays;
  const eligible = stays.filter((s) => s.visits?.length);
  openDialog('Visited places', '<div id="poi-loading"></div>');
  const loading = $('poi-loading');
  if (!eligible.length) {
    loading.innerHTML =
      '<div class="nearby-head"><div><strong>No matching visits</strong><p>Import a Google Timeline JSON with recorded visits. Use City zoom in the itinerary to review other local stops.</p></div></div><p class="hint empty-sights">We check sights within 50 km of each stay. Only recorded stops of at least five minutes with a close match qualify. Routes, GPS tracks and manual stays alone cannot confirm a visit.</p><div class="dialog-actions"><button class="button primary" id="poi-done">Done</button></div>';
    $('poi-done').onclick = () => $('dialog').close();
    return;
  }
  const matches = (stay) => stay.visits;
  const choices = Object.fromEntries(
    eligible.map((stay) => [stayKey(stay), selectedFor({ ...project.settings, nearby: true }, stay)]),
  );
  const select = (stay) => choices[stayKey(stay)];
  const idFor = sightId;
  const date = (time) =>
    new Date(time).toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
  let active = 0,
    page = 0;
  const modal = $('dialog');
  modal.classList.add('discover');
  modal.addEventListener('close', () => modal.classList.remove('discover'), {
    once: true,
  });
  const cities = eligible
    .map(
      (s, i) =>
        '<option value="' +
        i +
        '">' +
        escape(s.placeName) +
        ' · ' +
        date(s.visits[0].from) +
        '</option>',
    )
    .join('');
  loading.outerHTML =
    '<div class="nearby-head"><div><strong>Show in film</strong><p>Check only sights you visited. Timeline matches within 50 km can be approximate. Choose up to six per stay.</p></div><input id="poi-enable" type="checkbox" role="switch" aria-label="Show selected visits in film"></div>' +
    '<div class="nearby-controls"><label class="field">Explore by<select id="poi-mode"><option value="city">City stay</option><option value="country">Country</option></select></label><label class="field"><span id="poi-label">Stay</span><select id="poi-area">' +
    cities +
    '</select></label></div>' +
    '<div class="nearby-controls"><label class="field">Search<input type="search" id="poi-search" placeholder="Find a place"></label><label class="field">Category<select id="poi-kind"><option value="">All sights</option><option>Museum</option><option>Heritage</option><option>Nature</option><option>Viewpoint</option><option>Landmark</option></select></label></div>' +
    '<div class="poi-summary"><span id="poi-total"></span><button id="poi-clear" class="text-btn">Clear</button></div>' +
    '<div id="poi-list"></div><div class="poi-summary"><span id="poi-page"></span><button class="icon-button" id="poi-prev" aria-label="Previous places">' +
    icon('chevron-left') +
    '</button><button id="poi-next" class="icon-button" aria-label="Next places">' +
    icon('chevron-right') +
    '</button></div>' +
    '<div class="dialog-actions spread"><span class="hint">Sightseeing listings · <a href="/data/landmarks-CREDITS.txt" target="_blank" rel="noopener">Wikivoyage</a></span><button class="button primary" id="poi-apply">Apply to film</button></div>';
  const enabled = $('poi-enable'),
    area = $('poi-area'),
    mode = $('poi-mode');
  enabled.checked = Boolean(project.settings.nearby);
  let visible = [],
    scope = [];
  function filter() {
    const term = $('poi-search').value.trim().toLocaleLowerCase();
    const kind = $('poi-kind').value;
    scope = mode.value === 'city' ? [eligible[Number(area.value)]] : eligible;
    visible = [];
    for (const stay of scope) {
      for (const place of matches(stay)) {
        if (mode.value === 'country' && place.country !== area.value) continue;
        if (kind && place.category !== kind) continue;
        if (term && !place.name.toLocaleLowerCase().includes(term)) continue;
        visible.push({ place, stay });
      }
    }
    page = 0;
    render();
  }
  function render() {
    $('poi-list').scrollTop = 0;
    const start = page * 6;
    const rows = visible.slice(start, start + 6);
    const count = visible.filter(({ place, stay }) =>
      select(stay).some((p) => idFor(p) === idFor(place)),
    ).length;
    $('poi-total').textContent = visible.length + ' matches · ' + count + ' selected';
    $('poi-page').textContent = rows.length
      ? start + 1 + '–' + (start + rows.length) + ' of ' + visible.length
      : '';
    $('poi-prev').disabled = !page;
    $('poi-next').disabled = start + 6 >= visible.length;
    $('poi-clear').disabled = !count;
    const total = Object.values(choices).flat().length;
    enabled.disabled = !total;
    if (!total) enabled.checked = false;
    $('poi-apply').textContent =
      enabled.checked && total
        ? 'Apply ' + total + (total === 1 ? ' visit' : ' visits')
        : 'Apply without sights';
    $('poi-list').innerHTML =
      rows
        .map(({ place, stay }, i) => {
          const picks = select(stay);
          const checked = picks.some((p) => idFor(p) === idFor(place));
          const url =
            'https://en.wikivoyage.org/wiki/' + encodeURIComponent(place.article.replaceAll(' ', '_'));
          return (
            '<div class="poi-row"><label><input type="checkbox" data-place="' +
            i +
            '" ' +
            (checked ? 'checked' : picks.length >= 6 ? 'disabled' : '') +
            '><span class="poi-icon ' +
            escape(place.category) +
            '">' +
            icon('pin') +
            '</span><span><strong>' +
            escape(place.name) +
            '</strong><small>' +
            date(place.from) +
            ' · ' +
            Math.floor((place.until - place.from) / 60000) +
            ' min · ' +
            escape(stay.placeName) +
            '</small><small>' +
            (place.named ? 'Name and location' : 'Location match') +
            ' · ' +
            place.meters +
            ' m from pin</small></span></label><a href="' +
            url +
            '" target="_blank" rel="noopener">Guide</a></div>'
          );
        })
        .join('') || '<p class="hint empty-sights">No visits match these filters.</p>';
    for (const input of $('poi-list').querySelectorAll('input'))
      input.onchange = () => {
        const { place, stay } = rows[Number(input.dataset.place)];
        active = eligible.indexOf(stay);
        if (input.checked) {
          select(stay).push(place);
          enabled.checked = true;
        } else choices[stayKey(stay)] = select(stay).filter((p) => idFor(p) !== idFor(place));
        render();
      };
  }
  mode.onchange = () => {
    const country = mode.value === 'country';
    $('poi-label').textContent = country ? 'Country' : 'Stay';
    const names = country
      ? [...new Set(eligible.flatMap((s) => matches(s).map((p) => p.country)))].sort()
      : [];
    area.innerHTML = country
      ? names.map((name) => '<option>' + escape(name) + '</option>').join('')
      : cities;
    if (!country) area.value = active;
    filter();
  };
  area.onchange = () => {
    if (mode.value === 'city') active = Number(area.value);
    filter();
  };
  $('poi-kind').onchange = filter;
  $('poi-search').oninput = filter;
  $('poi-prev').onclick = () => {
    page--;
    render();
  };
  $('poi-next').onclick = () => {
    page++;
    render();
  };
  $('poi-clear').onclick = () => {
    const ids = new Set(visible.map(({ place }) => idFor(place)));
    for (const stay of scope) choices[stayKey(stay)] = select(stay).filter((p) => !ids.has(idFor(p)));
    render();
  };
  enabled.onchange = render;
  $('poi-apply').onclick = () => {
    const stay = select(eligible[active]).length
      ? eligible[active]
      : eligible.find((s) => select(s).length) || eligible[active];
    project.settings.nearby = enabled.checked && Object.values(choices).some((p) => p.length);
    project.settings.landmarks = Object.fromEntries(
      Object.entries(choices).map(([key, places]) => [key, places.map(sightId)]),
    );
    if (project.settings.nearby) project.settings.camera = 'follow';
    modal.close();
    commit();
    const index = stays.findIndex((s) => stayKey(s) === stayKey(stay));
    player.seekStay(index);
    player.focusStay(index);
  };
  filter();
}
