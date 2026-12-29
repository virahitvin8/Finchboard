const VERSION='__BUILD_VERSION__';
const PREFIX='finchboard-shell-'+new URL(self.registration.scope).pathname.replace(/[^a-z0-9]/gi,'_')+'-';
const CACHE=PREFIX+VERSION;
const SHELL=['./index.html','./entry.js','./style.css','./study.css','./studio.css','./brand-mark.svg','./market-garden.svg','./market-garden.png','./vendor/chart.js','./table-worker.js','./export.js','./ai-worker.js','./version.json'];
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL.map(url=>new Request(new URL(url,self.registration.scope),{cache:'reload'})))));});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(PREFIX)&&key!==CACHE)await caches.delete(key);
  await self.clients.claim();
})());});
self.addEventListener('message',event=>{if(event.data?.type==='ACTIVATE_UPDATE')self.skipWaiting();});
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url),scope=new URL(self.registration.scope);
  if(req.method!=='GET'||url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    if(req.mode==='navigate')return (await cache.match(new URL('./index.html',scope).href))||fetch(req);
    const cached=await cache.match(req);if(cached)return cached;
    const response=await fetch(req);
    if(response.ok&&response.type==='basic')await cache.put(req,response.clone());
    return response;
  })());
});
