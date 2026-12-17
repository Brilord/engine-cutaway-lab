import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
function walk(dir){return readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(dir,e.name)):[join(dir,e.name)]);}
const files=walk('dist').filter(x=>!x.endsWith('sw.js')).sort();
const hash=createHash('sha256');for(const f of files)hash.update(f).update(readFileSync(f));const version=hash.digest('hex').slice(0,16);
const urls=files.map(f=>'/'+f.slice(5).replaceAll('\\','/'));
const script="const CACHE='engine-lab-"+version+"';\nconst ASSETS="+JSON.stringify(urls)+";\n"+`
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS))));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const key of await caches.keys())if(key.startsWith('engine-lab-')&&key!==CACHE)await caches.delete(key);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const req=event.request,url=new URL(req.url);if(req.method!=='GET'||url.origin!==self.location.origin)return;
 if(req.mode==='navigate'){event.respondWith(caches.open(CACHE).then(async c=>(await c.match('/index.html'))||fetch(req)));return;}
 if(ASSETS.includes(url.pathname)){event.respondWith(caches.open(CACHE).then(async c=>(await c.match(url.pathname))||fetch(req)));}
});`;
writeFileSync('dist/sw.js',script);
