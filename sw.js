/* Versioned application shell only. Never read or delete character storage. */
const VERSION='4.0.10';
const ROOT=new URL('./',self.registration.scope).href;
const INDEX=new URL('./index.html',ROOT).href;
const PREFIX='nocturne-shell:'+self.registration.scope+':';
const CACHE=PREFIX+VERSION;
const ASSETS=['./','./index.html','./manifest.webmanifest','./icon.svg','./icon-192.png','./icon-512.png','./apple-touch-icon.png'];
const URLS=new Set(ASSETS.map(path=>new URL(path,ROOT).href));

async function installShell(){
 try{
  const cache=await caches.open(CACHE);
  await cache.addAll([...URLS].map(url=>new Request(url,{cache:'reload',mode:'same-origin'})));
  for(const url of [ROOT,INDEX]){
   const entry=await cache.match(url);
   const html=await entry?.text();
   const version=html?.match(/<meta\s+name="app-version"\s+content="([^"]+)"\s*\/?>/i)?.[1];
   if(version!==VERSION)throw new Error('Nocturne shell version mismatch: '+url);
  }
 }catch(error){
  // Only the candidate cache is touched. An installed older worker still serves its own cache.
  await caches.delete(CACHE);
  throw error;
 }
}
self.addEventListener('install',event=>event.waitUntil(installShell()));
self.addEventListener('message',event=>{
 if(event.data?.type==='NOCTURNE_ACTIVATE_UPDATE')event.waitUntil(self.skipWaiting());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const keys=await caches.keys();
  const old=keys.filter(key=>key!==CACHE&&key.startsWith(PREFIX)&&/^\d+\.\d+\.\d+(?:-dev\.\d+)?$/.test(key.slice(PREFIX.length)));
  await Promise.all(old.map(key=>caches.delete(key)));
  await self.clients.claim();
 })());
});
self.addEventListener('fetch',event=>{
 const req=event.request;
 if(req.method!=='GET')return;
 const url=new URL(req.url);
 let key=req;
 if(req.mode==='navigate'){
  url.search='';
  if(url.href===ROOT||url.href===INDEX)key=INDEX;
 }
 if(key===req&&!URLS.has(req.url))return;
 // Keep the shell version consistent until the next worker is installed and activated.
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE);
  const hit=await cache.match(key);
  if(hit)return hit;
  return fetch(req);
 })());
});
