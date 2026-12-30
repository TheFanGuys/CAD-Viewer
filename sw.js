// Keeps a copy for offline use. Page and code: newest first, saved copy when offline. Change the name when fonts, icons or the STEP reader or CAD engine change.
const name='cad-viewer-3',core=['./','./index.html','./app.webmanifest','./viewer.js','./build.js','./sketch.js','./say.js','./sheet.js','./icons.js','./step-reader.js','./edit/worker.js','./edit/engine.js','./edit/replicad.js','./edit/letters.ttf','./lib/three.module.min.js','./lib/controls/OrbitControls.js','./lib/environments/RoomEnvironment.js','./lib/utils/BufferGeometryUtils.js','./lib/libs/fflate.module.js',...['STL','OBJ','PLY','GLTF'].map(n=>'./lib/loaders/'+n+'Loader.js'),'./fonts/fredoka.woff2'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(name).then(c=>c.addAll(core.map(u=>new Request(u,{cache:'reload'})))))});
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('cad-viewer-')&&k!==name)await caches.delete(k);await clients.claim()})()));
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||!u.href.startsWith(self.registration.scope))return;
  const keep=res=>{if(res.ok){const c=res.clone();e.waitUntil(caches.open(name).then(k=>k.put(u.origin+u.pathname,c)))}return res},kept=()=>caches.open(name).then(c=>c.match(u.origin+u.pathname));
  if(/\.(wasm|woff2|ttf|png)$/.test(u.pathname))e.respondWith(kept().then(h=>h||fetch(r).then(keep)));
  else e.respondWith(fetch(r,r.mode==='navigate'?{}:{cache:'no-cache'}).then(keep).catch(async()=>await kept()||Response.error()))});
