import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const paths = readdirSync('dist', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && entry.name !== 'sw.js' && entry.name !== 'showcase.mp4')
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
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(resources.map(path=>new Request(path,{cache:'no-cache'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  // An open editor may still need the previous release's lazy export modules.
  const old=(await caches.keys()).filter(key=>/^traverse-[a-f0-9]{16}$/.test(key)&&key!==cacheName);
  await Promise.all(old.slice(0,-1).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
  const path=url.pathname==='/'?'/index.html':url.pathname;
  if(event.request.mode==='navigate' && path==='/index.html'){
    event.respondWith((async()=>{
      try{
        const fresh=await fetch(event.request,{cache:'no-cache',signal:AbortSignal.timeout(4500)});
        if(fresh.ok)return fresh;
      }catch{}
      return (await (await caches.open(cacheName)).match('/index.html'))||fetch(event.request);
    })());
  }else if(resources.includes(path)){
    event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(path))||fetch(event.request)));
  }else if(path.startsWith('/assets/')){
    event.respondWith(caches.match(path).then(hit=>hit||fetch(event.request)));
  }
});
`,
);
