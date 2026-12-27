export const styles = {
  earth: {name:'Earth',accent:'#ffad39',ink:'white',paper:'#123a46',font:'Arial, sans-serif'},
  voyage: {
    name: 'Voyage',
    accent: '#006eae',
    ink: '#0c2f47',
    paper: '#fcfcf5',
    font: 'Newsreader,Georgia,serif',
  },
  atlas: { name: 'Atlas', accent: '#067e7a', ink: '#173c3b', paper: '#fffef6', font: 'Georgia, serif' },
  pulse: {
    name: 'Night Shift',
    accent: '#caff42',
    ink: '#eaf0ff',
    paper: '#121c36',
    font: 'Arial, sans-serif',
  },
  print: {
    name: 'Postcard',
    accent: '#dc4c28',
    ink: '#532f24',
    paper: '#fff2ce',
    font: 'Georgia, serif',
  },
  electric: {
    name: 'Blueprint',
    accent: '#fff2a8',
    ink: '#ffffff',
    paper: '#1232a3',
    font: 'monospace',
  },
};

export function gradeMap(ctx, style, w, h) {
  if (style === 'atlas' || style === 'voyage') return;
  ctx.save();
  if (style === 'print') {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = '#ffe6b6';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#99633118';
    for (let y = 0; y < h; y += 4) ctx.fillRect(0, y, w, 0.5);
  } else {
    ctx.globalCompositeOperation = 'difference';
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = style === 'pulse' ? '#05122c' : '#0e37ae';
    ctx.fillRect(0, 0, w, h);
    if (style === 'electric') {
      ctx.fillStyle = '#ffffff19';
      for (let y = 0; y < h; y += 24) ctx.fillRect(0, y, w, 0.6);
      for (let x = 0; x < w; x += 24) ctx.fillRect(x, 0, 0.6, h);
    }
  }
  ctx.restore();
}

export function drawFilmType(ctx, settings, state, stay, t, w, h) {
  const { style = 'atlas', title = '', captions = {} } = settings;
  const theme = styles[style] || styles.atlas;
  const accent = settings.accent || theme.accent;
  const opening = Math.min(1.6, settings.duration * 0.18);
  const intro = title && t < opening;
  const text = intro ? title : captions[stay.start];
  ctx.save();
  if (style !== 'atlas') {
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w * Math.min(1, t / settings.duration), 4);
    if (style === 'print') {
      ctx.strokeStyle = theme.paper;
      ctx.lineWidth = 13;
      ctx.strokeRect(0, 0, w, h);
    }
    if (style === 'pulse' && settings.camera !== 'fixed' && state.phase === 'STAY_HOLD') {
      const beat = (t * 1.6) % 1;
      ctx.globalAlpha = 0.48 * (1 - beat);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 24 + beat * 40, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }
  if (text && state.phase !== 'FINALE_OUTRO') {
    const fade = intro ? Math.min(1, (opening - t) * 5) : state.label;
    ctx.globalAlpha = Math.max(0, fade);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const y = intro ? 126 + 15 * Math.max(0, 1 - t * 4) : h - 118;
    const size = intro ? 36 : 20;
    ctx.font = (style === 'print' ? 'italic ' : 'bold ') + size + 'px ' + theme.font;
    const value = style === 'pulse' ? text.toUpperCase() : text;
    const width = Math.min(w - 38, ctx.measureText(value).width + 28);
    ctx.translate(w / 2, y);
    if (style === 'print') ctx.rotate(-0.04);
    ctx.fillStyle = theme.paper;
    ctx.fillRect(-width / 2, -size * 0.8, width, size * 1.6);
    ctx.fillStyle = theme.ink;
    ctx.fillText(value, 0, 1, width - 20);
    ctx.fillStyle = accent;
    ctx.fillRect(-width / 2, size * 0.8, width, 3);
  }
  ctx.restore();
}

// The Voyage type sits in a shaded margin so dates and labels stay readable
// as the camera crosses different backgrounds.
const calendar = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
export function drawVoyage(ctx, settings, state, stay, ms, seconds, w, h) {
  ctx.save();
  const wash = ctx.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, '#072033a6');
  wash.addColorStop(0.22, '#07203300');
  wash.addColorStop(0.59, '#07203300');
  wash.addColorStop(1, '#031a2cf5');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'white';
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const intro = settings.title && seconds < Math.min(1.8, settings.duration * 0.2);
  if (intro) {
    ctx.font = '600 24px Newsreader,Georgia,serif';
    ctx.shadowColor = '#09253690';
    ctx.shadowBlur = 6;
    ctx.fillText(settings.title, 23, 47, w - 46);
    ctx.shadowBlur = 0;
  }
  if (settings.hud !== false) {
    const date = new Date(ms);
    ctx.font = '600 17px Geist,Arial,sans-serif';
    ctx.fillText(calendar.format(date).toUpperCase(), 24, h - 116);
    ctx.fillStyle = '#ffffff65';
    ctx.fillRect(24, h - 21, w - 48, 3);
    ctx.fillStyle = '#78f1d4';
    ctx.fillRect(24, h - 21, (w - 48) * Math.min(1, seconds / settings.duration), 3);
  }
  ctx.fillStyle = 'white';
  if (settings.labels !== false) {
    ctx.font = '530 58px Newsreader,Georgia,serif';
    ctx.fillText(stay.placeName, 22, h - 55, w - 44);
  }
  const caption = settings.captions?.[stay.start];
  if (caption) {
    ctx.font = '500 16px Geist,Arial,sans-serif';
    ctx.fillText(caption, 24, h - 31, w - 48);
  }
  ctx.restore();
}
