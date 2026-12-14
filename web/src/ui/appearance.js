import { Capacitor, SystemBars } from '@capacitor/core';
import { icon } from './icons.js';

export function bindMenus(redraw) {
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const keys = ['theme', 'more'];
  function close(key, focus = false) {
    $(key + '-panel').hidden = true;
    $(key).setAttribute('aria-expanded', 'false');
    if (focus) $(key).focus();
  }
  for (const key of keys) {
    const trigger = $(key),
      panel = $(key + '-panel');
    trigger.onclick = () => {
      const open = panel.hidden;
      keys.forEach((k) => close(k));
      if (open) {
        panel.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        const items = [...panel.querySelectorAll('button,a')].filter(item => item.getClientRects().length);
        (items.find(item => item.getAttribute('aria-pressed') === 'true') || items[0])?.focus();
      }
    };
    panel.addEventListener('click', (e) => {
      if (e.target.closest('button,a')) close(key);
    });
    trigger.parentElement.addEventListener('focusout', (e) => {
      if (!trigger.parentElement.contains(e.relatedTarget) && e.relatedTarget) close(key);
    });
  }
  document.addEventListener('pointerdown', (e) =>
    keys.forEach((k) => {
      if (!$(k).parentElement.contains(e.target)) close(k);
    }),
  );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') for (const k of keys) if (!$(k + '-panel').hidden) close(k, true);
  });
  const media = matchMedia('(prefers-color-scheme: dark)');
  const choices = document.querySelectorAll('[data-scheme]');
  function sync() {
    const setting = root.dataset.mode;
    const dark = setting === 'dark' || (setting === 'system' && media.matches);
    root.dataset.theme = dark ? 'dark' : 'light';
    root.style.colorScheme = root.dataset.theme;
    root.style.backgroundColor = '';
    document.querySelector('meta[name=theme-color]').content = dark ? '#091627' : '#f7f9f9';
    for (const choice of choices)
      choice.setAttribute('aria-pressed', String(setting === choice.dataset.scheme));
    $('theme').innerHTML = icon(setting);
    $('theme').setAttribute('aria-label', 'Appearance, ' + setting);
    if (Capacitor.getPlatform() === 'android') {
      // Capacitor 9 pads the native window below WebView 140. Only newer
      // WebViews paint the studio background underneath the system icons.
      const major = Number(navigator.userAgent.match(/Chrome\/(\d+)/)?.[1]);
      const style = major >= 140 ? (dark ? 'DARK' : 'LIGHT') : 'DEFAULT';
      SystemBars.setStyle({ style }).catch(() => {});
    }
    redraw();
  }
  for (const choice of choices)
    choice.onclick = () => {
      root.dataset.mode = choice.dataset.scheme;
      try {
        localStorage.setItem('traverse.appearance', root.dataset.mode);
      } catch {}
      sync();
      $('theme').focus();
    };
  media.addEventListener('change', sync);
  sync();
}
