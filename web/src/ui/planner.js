import { searchOnline } from '../data/onlineCities.js';
import { legs } from '../core/legs.js';
import { getGazetteer } from '../data/gazetteer.js';
import { describeCity, resolvePlace, suggestPlaces } from '../data/placeSearch.js';
import './planner.css';

async function thumbnail(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8000000)
    throw Error('Choose a JPG, PNG or WebP up to 8 MB.');
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1, 480 / Math.max(image.width, image.height));
    canvas.width = Math.max(1, Math.round(image.width * ratio));
    canvas.height = Math.max(1, Math.round(image.height * ratio));
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.76);
  } finally {
    image.close();
  }
}

export function planner(host, rows, focus = 0) {
  const draft = rows.map(({ placeName, leg, photo, start, lat, lng, country }) => ({
    placeName,
    leg,
    photo,
    start,
    point:
      Number.isFinite(lat) && Number.isFinite(lng) ? { placeName, lat, lng, country } : undefined,
  }));
  const form = host.closest('form');
  const error = form.querySelector('#form-error');
  let pending = 0;
  function add() {
    draft.push({ placeName: '', leg: 'Flight' });
    draw(draft.length - 1);
  }
  let timer, request;
  function cancelSearch() {
    clearTimeout(timer);
    const old = request;
    request = undefined;
    old?.abort();
  }
  host.closest('dialog')?.addEventListener('close', cancelSearch, { once: true });
  function draw(selected) {
    cancelSearch();
    host.replaceChildren();
    const notice = document.createElement('p');
    notice.className = 'lookup-note';
    notice.innerHTML =
      'Search online sends only the city name to <a target="_blank" rel="noreferrer" href="https://open-meteo.com/en/docs/geocoding-api">Open-Meteo</a>. Choose a result to use it. Data from <a target="_blank" rel="noreferrer" href="https://www.geonames.org/">GeoNames</a> · <a target="_blank" rel="noreferrer" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>.';
    host.append(notice);
    draft.forEach((item, i) => {
      const card = document.createElement('div');
      card.className = 'destination';
      card.innerHTML =
        '<label class="field">' +
        (i ? 'Destination ' + (i + 1) : 'Starting city') +
        '<input maxlength="100" placeholder="City, country" autocomplete="off"></label><div class="order"></div><div class="legs" role="group" aria-label="Travel to destination ' +
        (i + 1) +
        '"></div><div class="picture"></div>';
      const input = card.querySelector('input');
      input.value = item.placeName;
      const choices = document.createElement('div');
      choices.className = 'city-choices';
      choices.id = 'city-choices-' + i;
      input.setAttribute('aria-describedby', choices.id);
      input.spellcheck = false;
      card.querySelector('.order').after(choices);
      const online = button(
        card,
        'Search online with Open-Meteo',
        'Search online · Open-Meteo',
        async () => {
          cancelSearch();
          const controller = new AbortController();
          request = controller;
          online.disabled = true;
          show(null, 'Searching…');
          try {
            const results = await searchOnline(input.value, controller);
            if (request === controller)
              show(
                null,
                results.length
                  ? 'Choose a result from Open-Meteo'
                  : 'No city found. Check the spelling or try a nearby town.',
                results,
              );
          } catch (e) {
            const local = await getGazetteer().catch(() => null);
            if (request === controller) show(local, e.message);
          } finally {
            if (request === controller) request = undefined;
            online.disabled = false;
          }
        },
      );
      online.className = 'city-search';
      choices.before(online);
      choices.setAttribute('aria-live', 'polite');
      function show(cities, message, results) {
        choices.replaceChildren();
        if (message) {
          const note = document.createElement('p');
          note.textContent = message;
          choices.append(note);
        }
        for (const city of results ?? suggestPlaces(cities, input.value)) {
          const label = describeCity(city);
          button(choices, label, label, () => {
            item.point = city;
            item.placeName = input.value = city.placeName;
            clear();
            input.focus();
          });
        }
      }
      function clear() {
        choices.replaceChildren();
        if (input.hasAttribute('aria-invalid')) error.textContent = '';
        input.removeAttribute('aria-invalid');
      }
      input.oninput = () => {
        cancelSearch();
        item.point = undefined;
        item.placeName = input.value;
        clear();
        const value = input.value;
        if (value.trim().length < 2) return;
        timer = setTimeout(async () => {
          try {
            const cities = await getGazetteer();
            if (
              input.isConnected &&
              input === document.activeElement &&
              input.value === value &&
              !request &&
              !input.hasAttribute('aria-invalid')
            )
              show(cities);
          } catch (e) {
            if (input.isConnected && input === document.activeElement)
              show(null, 'Search online or enter City @ latitude, longitude.');
          }
        }, 160);
      };
      card.addEventListener('focusout', (e) => {
        if (!card.contains(e.relatedTarget) && !input.hasAttribute('aria-invalid'))
          choices.replaceChildren();
      });
      input.onkeydown = (e) => {
        if (e.key === 'ArrowDown' && choices.querySelector('button')) {
          e.preventDefault();
          choices.querySelector('button').focus();
        }
        if (e.key === 'Escape' && choices.childElementCount) {
          e.preventDefault();
          choices.replaceChildren();
        }
      };
      input.reportPlace = (cities, message) => {
        input.setAttribute('aria-invalid', 'true');
        show(cities, message);
        input.focus({ preventScroll: true });
        input.scrollIntoView({ block: 'center' });
      };
      function button(group, label, text, action, disabled = false) {
        const b = document.createElement('button');
        b.type = 'button';
        b.title = label;
        b.setAttribute('aria-label', label);
        b.textContent = text;
        b.onclick = action;
        b.disabled = disabled;
        group.append(b);
        return b;
      }
      const order = card.querySelector('.order');
      for (const delta of [-1, 1]) {
        const to = i + delta;
        button(
          order,
          (delta < 0 ? 'Move up ' : 'Move down ') + (i + 1),
          delta < 0 ? '↑' : '↓',
          () => {
            draft.splice(i, 1);
            draft.splice(to, 0, item);
            draw(to);
          },
          !draft[to],
        );
      }
      button(
        order,
        'Remove destination ' + (i + 1),
        '×',
        () => {
          draft.splice(i, 1);
          draw(Math.min(i, draft.length - 1));
        },
        draft.length === 1,
      );
      const modes = card.querySelector('.legs');
      if (i) {
        item.leg ||= 'Flight';
        for (const [label, path] of Object.entries(legs)) {
          const b = button(modes, label, '', () => {
            item.leg = label;
            for (const option of modes.children)
              option.setAttribute('aria-pressed', String(option === b));
          });
          b.innerHTML =
            '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>' + label;
          b.setAttribute('aria-pressed', String(item.leg === label));
        }
      } else modes.remove();
      const photos = card.querySelector('.picture');
      const file = document.createElement('input');
      file.type = 'file';
      file.accept = 'image/jpeg,image/png,image/webp';
      file.hidden = true;
      photos.append(file);
      file.onchange = async () => {
        if (!file.files.length) return;
        pending++;
        error.textContent = 'Preparing photo…';
        try {
          item.photo = await thumbnail(file.files[0]);
          error.textContent = '';
          draw();
        } catch {
          error.textContent = 'Choose a readable JPG, PNG or WebP up to 8 MB.';
        } finally {
          pending--;
        }
      };
      if (item.photo) {
        const img = new Image();
        img.src = item.photo;
        img.alt = 'Visit photo';
        photos.append(img);
        button(photos, 'Remove photo ' + (i + 1), 'Remove photo', () => {
          delete item.photo;
          draw(i);
        });
      } else button(photos, 'Add photo ' + (i + 1), '+ Add photo', () => file.click());
      host.append(card);
    });
    const more = document.createElement('button');
    more.type = 'button';
    more.className = 'button';
    more.textContent = '+ Add stay';
    more.onclick = add;
    host.append(more);
    if (selected >= 0)
      host.querySelectorAll('.destination input:not([type=file])')[selected]?.focus();
  }
  if (!draft.length) draft.push({ placeName: '' });
  draw(focus);
  return async (year) => {
    if (pending) throw Error('Wait for the photo to finish.');
    if (JSON.stringify(draft).length > 1800000) throw Error('Remove a photo to fit local storage.');
    cancelSearch();
    const cities = draft.every((d) => d.point) ? null : await getGazetteer().catch(() => null);
    const from = Date.UTC(year, 0, 1),
      span = Date.UTC(year + 1, 0, 1) - from;
    const boundary = (i) => new Date(from + Math.round((i * span) / draft.length)).toISOString();
    return draft.map((d, i) => {
      const point = d.point || resolvePlace(cities, d.placeName);
      if (!point) {
        const row = i ? 'Destination ' + (i + 1) : 'Starting city (1)';
        const message =
          row +
          (d.placeName.trim() ? ' “' + d.placeName.trim() + '”' : '') +
          ' — search online, choose a match or enter City @ latitude, longitude.';
        host.querySelectorAll('.destination .field input')[i].reportPlace(cities, message);
        throw Error(message);
      }
      return {
        priorStart: d.start,
        placeName: point.placeName,
        country: point.country,
        lat: point.lat,
        lng: point.lng,
        start: boundary(i),
        end: boundary(i + 1),
        leg: i ? d.leg : 'Start',
        photo: d.photo,
      };
    });
  };
}
