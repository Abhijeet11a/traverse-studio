import { addSoundtrack, activeMusic } from '../render/music.js';
import { exportTiming } from '../render/exportSettings.js';
import { scopeLabel } from './trips.js';
import { canShareFilm, shareFilm, nativeApp } from './share.js';
import { icon } from './icons.js';
import './export.css';

export function createExportPanel({ player, openDialog, settingsDialog, notify, btn }) {
  const dialog = document.getElementById('dialog');
  const tray = document.createElement('button');
  tray.id = 'film-job';
  tray.className = 'button primary';
  tray.hidden = true;
  tray.setAttribute('aria-haspopup', 'dialog');
  document.body.append(tray);
  let panel,
    controller,
    url,
    saved = false;
  function show() {
    openDialog('Export film', '');
    document.getElementById('dialog-body').append(panel);
    tray.hidden = true;
  }
  tray.onclick = show;
  dialog.addEventListener('close', () => {
    if (!panel || !dialog.contains(panel) || dialog.open) return;
    panel.querySelector('video')?.pause();
    if (saved && !panel.querySelector('#new-export:disabled')) reset();
    else if (controller || url || panel.querySelector('#retry')) tray.hidden = false;
  });
  function reset() {
    if (url) URL.revokeObjectURL(url);
    url = panel = null;
    saved = false;
    tray.hidden = true;
  }
  window.addEventListener('pagehide', (e) => {
    controller?.abort();
    if (!e.persisted) reset();
  });
  function warn(e) {
    e.preventDefault();
    e.returnValue = true;
  }
  function configure() {
    if (controller) return show();
    reset();
    const { rows, cfg, limited } = player.plan;
    const timing = exportTiming(cfg);
    const name = (limited ? 'traverse-trip-' : 'traverse-recap-') + timing.year + '.mp4';
    panel = document.createElement('section');
    panel.innerHTML = `
      <p class="intro"></p>
      <dl class="summary-list">
        <div><dt>Format</dt><dd>H.264 MP4</dd></div>
        <div><dt>Portrait resolution</dt><dd>1080 × 1920</dd></div>
        <div><dt>Frame rate</dt><dd>${timing.fps} fps</dd></div>
        <div><dt>Runtime</dt><dd>${timing.frames / timing.fps} s · ${timing.frames.toLocaleString()} frames</dd></div>
      </dl>
      <div id="export-progress" hidden>
        <progress aria-label="Film progress" max="1" value="0"></progress>
        <p class="hint" id="export-status" role="status">Preparing encoder…</p>
      </div>
      <p class="hint" id="job-tip">Keep this tab open. You can edit while this version renders. Reloading stops the export.</p>
      <p class="error" id="form-error" role="alert"></p>
      <div class="dialog-actions" id="export-actions">${btn('Film settings', 'export-settings')}${btn('Export MP4', 'start-export', true)}</div>`;
    const find = (selector) => panel.querySelector(selector);
    find('.intro').textContent = [cfg.title, timing.year, scopeLabel(player.plan), 'On this device']
      .filter(Boolean)
      .join(' · ');
    show();
    find('#export-settings').onclick = settingsDialog;
    find('#start-export').onclick = async () => {
      if (controller) return;
      const snapshot =
        typeof structuredClone === 'function'
          ? structuredClone({ rows, cfg })
          : JSON.parse(JSON.stringify({ rows, cfg }));
      const music = activeMusic;
      controller = new AbortController();
      const { signal } = controller;
      const actions = find('#export-actions'),
        status = find('#export-status'),
        progress = find('progress'),
        error = find('#form-error');
      const progressBox = find('#export-progress');
      const tip = find('#job-tip');
      progressBox.hidden = false;
      panel.querySelector('dl').hidden = true;
      actions.innerHTML =
        btn('Cancel export', 'cancel-export') + btn('Keep editing', 'minimize-export', true);
      find('#minimize-export').onclick = () => dialog.close();
      find('#minimize-export').focus();
      find('#cancel-export').onclick = (event) => {
        event.currentTarget.disabled = true;
        controller.abort();
      };
      tray.textContent = 'Preparing film…';
      window.addEventListener('beforeunload', warn);
      try {
        const { exportVideo } = await import('../render/videoExporter.js');
        let previous = -1,
          stage = 'Rendering';
        const silent = await exportVideo(snapshot.rows, snapshot.cfg, {
          assets: player.assets,
          signal,
          onStage(label) {
            stage = label;
            status.textContent = label;
            previous = -1;
          },
          onProgress(f) {
            progress.value = f;
            const percent = Math.floor(f * 100);
            if (percent === previous) return;
            previous = percent;
            status.textContent = f === 1 ? 'Finalizing film…' : stage + ' · ' + percent + '%';
            tray.textContent = 'Export · ' + percent + '%';
          },
        });
        if (music) tray.textContent = status.textContent = 'Mixing soundtrack…';
        const blob = await addSoundtrack(silent, snapshot.cfg, signal, music);
        signal.throwIfAborted();
        const file = new File([blob], name, { type: 'video/mp4' });
        url = URL.createObjectURL(blob);
        progress.hidden = tip.hidden = true;
        status.textContent = 'Film ready · ' + (blob.size / 1048576).toFixed(1) + ' MB';
        actions.innerHTML = btn('New export', 'new-export');
        find('#new-export').onclick = configure;
        if (!nativeApp) {
          const link = document.createElement('a');
          link.id = 'save-film';
          link.className = 'button primary';
          link.href = url;
          link.download = name;
          link.innerHTML = icon('download') + 'Save MP4';
          link.onclick = () => {
            saved = true;
          };
          actions.append(link);
        }
        if (canShareFilm(file)) {
          const share = document.createElement('button');
          share.className = 'button primary';
          share.textContent = nativeApp ? 'Save or share' : 'Share film';
          share.onclick = async () => {
            const owner = panel;
            const next = find('#new-export');
            share.disabled = next.disabled = true;
            try {
              await shareFilm(file);
              if (owner === panel) saved = true;
            } catch (e) {
              if (e.name !== 'AbortError') error.textContent = e.message;
            } finally {
              share.disabled = next.disabled = false;
            }
          };
          actions.append(share);
        }
        const video = document.createElement('video');
        video.src = url;
        video.controls = video.playsInline = true;
        video.className = 'result-video';
        video.setAttribute('aria-label', 'Exported film');
        progressBox.prepend(video);
        tray.textContent = 'Film ready · Open';
        if (tray.hidden) actions.querySelector('.primary')?.focus();
        else notify('Your film is ready.');
      } catch (e) {
        if (signal.aborted) {
          if (panel && dialog.contains(panel)) dialog.close();
          reset();
          notify('Export canceled.');
        } else {
          progressBox.hidden = tip.hidden = true;
          error.textContent = e.message || 'Export failed. Try again.';
          actions.innerHTML = btn('Try again', 'retry', true);
          find('#retry').onclick = configure;
          if (tray.hidden) find('#retry').focus();
          tray.textContent = 'Export failed · Review';
          if (!tray.hidden) notify('Export failed. Open details to retry.');
        }
      } finally {
        window.removeEventListener('beforeunload', warn);
        controller = null;
      }
    };
  }
  return () => (controller || url || panel?.querySelector('#retry') ? show() : configure());
}
