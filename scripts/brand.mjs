import { createCanvas, loadImage } from '@napi-rs/canvas';
import { existsSync, readdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
const logo = await loadImage(readFileSync('web/public/traverse.svg'));
function draw(path, w, h, size, transparent = false) {
  const canvas = createCanvas(w, h),
    ctx = canvas.getContext('2d');
  if (!transparent) {
    ctx.fillStyle = '#0c2d42';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(logo, (w - size) / 2, (h - size) / 2, size, size);
  writeFileSync(path, canvas.toBuffer('image/png'));
}
for (const size of [192, 512]) draw('web/public/icon-' + size + '.png', size, size, size);
for (const root of ['app/android/app/src/main/res', 'app/ios/App/App/Assets.xcassets']) {
  if (!existsSync(root)) continue;
  for (const item of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!item.isFile() || !/(^ic_launcher|^splash|^AppIcon).*\.png$/i.test(item.name)) continue;
    const path = join(item.parentPath, item.name);
    const { width, height } = await loadImage(readFileSync(path));
    const adaptive = item.name.includes('foreground');
    const ratio = item.name.startsWith('splash') ? 0.28 : adaptive ? 0.6 : 1;
    draw(path, width, height, Math.round(Math.min(width, height) * ratio), adaptive);
  }
}
