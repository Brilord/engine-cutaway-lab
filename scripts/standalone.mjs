// Build a single-file, fully offline edition from the production bundle.
// The app's source and 3D engine, audio, UI, CSS and artwork are embedded.
import {readFileSync,writeFileSync,readdirSync,mkdirSync,statSync} from 'node:fs';
import {join} from 'node:path';
const dist='dist',release='Engine-Lab-Full.html';
const mime={png:'image/png',webp:'image/webp',jpg:'image/jpeg',jpeg:'image/jpeg',svg:'image/svg+xml',woff2:'font/woff2'};
const toData=(file)=>'data:'+mime[file.split('.').at(-1)]+';base64,'+readFileSync(file).toString('base64');
const walk=d=>readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(join(d,e.name)):[join(d,e.name)]);
const assets=walk(dist).filter(f=>mime[f.split('.').at(-1)]);
function embedAssets(text){
 for(const file of assets){
  const path='/'+file.slice(dist.length+1).replaceAll('\\','/');
  const data=toData(file);
  for(const ref of [path,'./'+path.slice(1)])text=text.replaceAll(ref,data);
 }
 return text;
}
let html=readFileSync(join(dist,'index.html'),'utf8');
let scripts=0,styles=0;
html=html.replace('<html lang="en">','<html lang="en" data-standalone="true">')
 .replace(/<link\s+rel="manifest"[^>]*>/gi,'')
 .replace(/<script\s+type="module"[^>]*\ssrc="([^"]+)"[^>]*><\/script>/g,(_,src)=>{
  scripts++;const js=embedAssets(readFileSync(join(dist,src.replace(/^\.?\//,'')),'utf8'));
  if(/\bimport\s*\(/.test(js))throw Error('Standalone builder: unexpected dynamic import; bundle it before release.');
  return '<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>';
 })
 .replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g,(_,src)=>{
  styles++;const css=embedAssets(readFileSync(join(dist,src.replace(/^\.?\//,'')),'utf8'));
  return '<style>'+css.replace(/<\/style/gi,'<\\/style')+'</style>';
 });
if(scripts!==1||styles!==1)throw Error('Standalone builder expected one production JS and CSS bundle.');
html=embedAssets(html);
if(/(?:src|href)="(?:\.?\/assets\/|\/icons\/)/.test(html))throw Error('Standalone builder left an external local asset reference.');
mkdirSync(join(dist,'downloads'),{recursive:true});
writeFileSync(join(dist,'downloads',release),html);
console.log('Full offline app:',release,Math.round(statSync(join(dist,'downloads',release)).size/1024)+' KiB');
