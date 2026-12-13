import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const paths = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name !== 'sw.js')
  .map((entry) => entry.parentPath.replaceAll('\\', '/').replace(/^dist/, '') + '/' + entry.name)
  .sort();
const hash = createHash('sha256');
for (const path of paths) hash.update(path).update(readFileSync('dist' + path));
const version = 'traverse-' + hash.digest('hex').slice(0, 16);
writeFileSync(
  'dist/sw.js',
  `
const cacheName=${JSON.stringify(version)};
const resources=${JSON.stringify(paths)};
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(resources))));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('traverse-')&&key!==cacheName).map(key=>caches.delete(key))))));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
  const path=url.pathname==='/'?'/index.html':url.pathname;
  if(resources.includes(path))event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(path))||fetch(event.request)));
});
`,
);
