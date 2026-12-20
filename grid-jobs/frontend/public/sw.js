const cacheName='gridjobs-shell-v1';
const shell=['/','/style.css','/browser.js','/icon-192.png','/manifest.webmanifest','/gridjobs-logo-dark.svg','/gridjobs-logo-light.svg'];
self.addEventListener('install',event=>event.waitUntil(caches.open(cacheName).then(cache=>cache.addAll(shell))));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(url.origin!==self.location.origin||event.request.method!=='GET'||url.searchParams.has('workspace'))return;
  const feed=url.pathname==='/api/jobs'&&!url.searchParams.has('detail')&&[...url.searchParams.keys()].every(k=>k==='catalog');
  if(!feed&&!shell.includes(url.pathname))return;
  const key=feed?url.href:url.pathname;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName);
    try{
      const response=await fetch(event.request);
      if(response.ok)await cache.put(key,response.clone()).catch(()=>{});
      return response;
    }catch{return (await cache.match(key))||Response.error();}
  })());
});
