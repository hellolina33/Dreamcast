const V='album-v3';
const SHELL=['/','/app.css','/app.js','/vendor/jszip.min.js','/manifest.webmanifest','/icon.svg','/icon-192.png','/world/coast.webp','/world/crab.webp','/world/i-photo.webp','/world/i-video.webp','/world/i-audio.webp','/world/i-msg.webp'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V&&k!=='shared-files').map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method==='POST'&&u.pathname==='/share'){
  e.respondWith((async()=>{
   const fd=await e.request.formData();const c=await caches.open('shared-files');
   for(const k of await c.keys())await c.delete(k);
   let i=0;for(const f of fd.getAll('files')){if(typeof f==='string')continue;await c.put('/shared/'+(i++),new Response(f,{headers:{'X-Name':encodeURIComponent(f.name||'export.zip'),'Content-Type':f.type||'application/octet-stream'}}))}
   return Response.redirect('/?shared=1',303);
  })());
  return;
 }
 if(e.request.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith(fetch(e.request).then(r=>{if(r.ok){const cl=r.clone();caches.open(V).then(c=>c.put(e.request,cl))}return r}).catch(()=>caches.match(e.request).then(r=>r||caches.match('/'))));
});
