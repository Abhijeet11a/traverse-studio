import { styles } from '../render/styles.js';

// Presets only fill existing editor controls. The original film clock and
// any per-trip time adjustments remain in charge of the final runtime.
const formats = [
  { name: 'Quick reel', duration: 15, style: 'pulse', camera: 'follow' },
  { name: 'Travel diary', duration: 30, style: 'voyage', camera: 'follow' },
  { name: 'Year in review', duration: 60, style: 'atlas', camera: 'follow' },
  { name: 'Route overview', duration: 45, style: 'print', camera: 'fixed' },
];

export function formatField(id, settings) {
  const options = formats.map(({ name, duration, style, camera }) => {
    const matches = settings.style === style && settings.duration === duration &&
      settings.camera === camera && (!settings.accent || settings.accent === styles[style].accent);
    return `<option value="${style}"${matches ? ' selected' : ''}>${name} · ${duration}s · ${styles[style].name}</option>`;
  });
  return `<label class="field format-field">Recap format<select id="${id}">
    <option value="">Keep current settings · ${Number(settings.duration)}s</option>
    ${options.join('')}</select></label>`;
}

export function applyFormat(settings, value) {
  const preset = formats.find((item) => item.style === value);
  if (!preset) return;
  const { duration, style, camera } = preset;
  Object.assign(settings, { duration, style, camera, accent: styles[style].accent });
}
