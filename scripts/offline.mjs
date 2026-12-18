import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);}
const files=walk('dist').filter(x=>!x.endsWith('sw.js')&&!x.replaceAll('\\','/').includes('/downloads/')).sort();
const hash=createHash('sha256');for(const f of files)hash.update(f).update(readFileSync(f));const version=hash.digest('hex').slice(0,16);
const urls=files.map(f=>'/'+f.slice(5).replaceAll('\\','/'));
const script="const CACHE='engine-lab-"+version+"';\nconst ASSETS="+JSON.stringify(urls)+";\n"+`
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await cache.addAll(ASSETS.map(url=>new Request(url,{cache:'reload'})));await self.skipWaiting();})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('engine-lab-')&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const req=event.request,url=new URL(req.url);if(req.method!=='GET'||url.origin!==self.location.origin)return;
 if(req.mode==='navigate'){event.respondWith((async()=>{try{const res=await fetch(req,{cache:'no-store'});if(res.ok)return res;}catch{}const cached=await (await caches.open(CACHE)).match('/index.html');return cached||new Response('Engine Lab offline files are unavailable. Reconnect and reload.',{status:503,headers:{'Content-Type':'text/plain'}});})());return;}
 if(ASSETS.includes(url.pathname)){event.respondWith(caches.open(CACHE).then(async c=>(await c.match(url.pathname))||fetch(req)));}
});`;
writeFileSync('dist/sw.js',script);
