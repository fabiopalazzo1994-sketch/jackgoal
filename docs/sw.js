// Prima la rete, la copia salvata solo se manca la connessione.
const C='jackgoal-21';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  const k=e.request.mode==='navigate'?'./':e.request;
  e.respondWith(fetch(e.request.mode==='navigate'?e.request.url:e.request,{cache:'no-cache'}).then(r=>{if(r.ok){const c=r.clone();e.waitUntil(caches.open(C).then(x=>x.put(k,c)))}return r}).catch(async()=>await caches.match(k)||Response.error()));
});
// Notifiche: arrivano dalla centralina (server/centralina.js).
self.addEventListener('push',e=>{let d={};try{d=e.data.json().data||{}}catch{}
  e.waitUntil(self.registration.showNotification(d.t||'Jackgoal',{body:d.b||'',icon:'jackgoal-icona-192.png',badge:'jackgoal-badge.png',tag:d.k||undefined,data:d.u||'./'}))});
self.addEventListener('notificationclick',e=>{e.notification.close();const u=new URL(e.notification.data,self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(w=>{const c=w.find(x=>x.url.startsWith(self.registration.scope));return c?c.focus():self.clients.openWindow(u)}))});
