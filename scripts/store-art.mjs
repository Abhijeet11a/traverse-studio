import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { readFileSync, writeFileSync } from 'node:fs';

// A polar projection of the same Natural Earth map used in the editor.
const { land } = JSON.parse(readFileSync('web/public/data/map-world.json'));
const canvas = createCanvas(1024, 500);
const ctx = canvas.getContext('2d');
const circle = (x, y, r, fill) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
};
ctx.fillStyle = '#0c2234';
ctx.fillRect(0, 0, 1024, 500);
const rad = Math.PI / 180;
function project(lon, lat) {
  const a = (lon - 29) * rad,
    r = ((90 - lat) * 264) / 64;
  return [760 + r * Math.sin(a), 230 + r * Math.cos(a)];
}
circle(760, 230, 277, '#15364c');
ctx.save();
ctx.clip();
for (const [bounds, rings] of land) {
  if (bounds[3] < 20) continue;
  ctx.beginPath();
  for (const ring of rings) {
    let pen = false;
    for (let i = 0; i < ring.length; i += 2) {
      const [x, y] = project(ring[i], ring[i + 1]);
      if (pen) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      pen = true;
    }
    ctx.closePath();
  }
  ctx.fillStyle = '#265369';
  ctx.fill('evenodd');
}
ctx.strokeStyle = '#7cc3fa40';
ctx.lineWidth = 1;
for (let i = 1; i <= 7; i++) {
  ctx.beginPath();
  ctx.arc(760, 230, 40 * i, 0, Math.PI * 2);
  ctx.stroke();
}
for (let i = 0; i < 360; i += 15) {
  ctx.beginPath();
  ctx.moveTo(760, 230);
  ctx.lineTo(...project(i, 0));
  ctx.stroke();
}
ctx.restore();
const stops = [
  [-74.006, 40.7128],
  [2.3522, 48.8566],
  [139.6503, 35.6762],
].map((c) => project(...c));
ctx.lineWidth = 3;
ctx.strokeStyle = '#73f5d3';
ctx.beginPath();
ctx.moveTo(...stops[0]);
ctx.quadraticCurveTo(600, 300, ...stops[1]);
ctx.quadraticCurveTo(836, 242, ...stops[2]);
ctx.quadraticCurveTo(760, 178, ...stops[0]);
ctx.stroke();
ctx.textAlign = 'center';
ctx.font = 'bold 20px Arial';
for (const [i, [x, y]] of stops.entries()) {
  circle(x, y, 17, '#73f5d333');
  circle(x, y, 9, '#f4ffff');
  circle(x, y, 6, '#008477');
  ctx.fillStyle = '#f4ffff';
  ctx.fillText(['New York', 'Paris', 'Tokyo'][i], x, y + (i === 1 ? 38 : -23));
}
ctx.textAlign = 'left';
const logo = await loadImage(readFileSync('web/public/traverse.svg'));
ctx.drawImage(logo, 63, 111, 98, 98);
GlobalFonts.registerFromPath('web/public/fonts/manrope.woff2', 'Manrope');
GlobalFonts.registerFromPath('web/public/fonts/newsreader.woff2', 'Newsreader');
ctx.fillStyle = '#f4ffff';
ctx.font = 'bold 84px Manrope, Arial';
ctx.fillText('Traverse', 68, 287);
ctx.fillStyle = '#ace5ec';
ctx.font = '38px Newsreader, Georgia';
ctx.fillText('Your travels, in motion.', 72, 350);
writeFileSync('docs/play-feature.jpg', canvas.toBuffer('image/jpeg', 95));
