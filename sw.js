/* CULINARA Service Worker · Juwelenkästchen
   Strategie: App-Shell precachen, Bilder lazy cachen (cache-first),
   API (TheMealDB) network-first mit Cache-Fallback. */
const CACHE='netcook-v2-iconfix';
const SHELL=[
  './manifest_netcook_white.json',
  './NETCOOK_PWA.html',
  './manifest_netcook_white.json',
  './icons/culinara-192.png',
  './icons/culinara-512.png',
  './icons/culinara-180.png'
];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting()));
});

self.addEventListener('message',function(e){if(e.data==='SKIP_WAITING_AND_RELOAD'){self.skipWaiting();}});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(keys=>
    Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k)))
  ).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET')return;

  // Bilder & Fonts: cache-first, dann Netz
  if(url.pathname.match(/\.(png|jpg|jpeg|webp|svg|woff2?)$/i)||url.hostname==='images.unsplash.com'){
    e.respondWith(
      caches.match(e.request).then(hit=>hit||fetch(e.request).then(resp=>{
        const cp=resp.clone();
        caches.open(CACHE).then(c=>c.put(e.request,cp));
        return resp;
      }).catch(()=>caches.match('./icons/culinara-192.png')))
    );
    return;
  }

  // App-Shell & Sonstiges: network-first mit Cache-Fallback (Offline-fähig)
  e.respondWith(
    fetch(e.request).then(resp=>{
      const cp=resp.clone();
      caches.open(CACHE).then(c=>c.put(e.request,cp));
      return resp;
    }).catch(()=>caches.match(e.request).then(hit=>hit||caches.match('./NETCOOK_PWA.html')))
  );
});
