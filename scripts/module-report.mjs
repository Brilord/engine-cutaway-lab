// v3.16.0 module guard report (warn mode for legacy files, enforced for the new module folders including render/).
// Usage: node scripts/module-report.mjs [--json] [--strict]
//   default : prints a Markdown report; exits 1 only if an enforced (new) module breaks a cap
//   --json  : machine-readable summary
//   --strict: also fail on legacy files over the cap (used from stage 4 when every file is migrated)
import {readdirSync,statSync,readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve,relative} from 'node:path';

const SRC=resolve(dirname(fileURLToPath(import.meta.url)),'../src');
const walk=(dir,out=[])=>{for(const name of readdirSync(resolve(SRC,dir))){const p=dir?dir+'/'+name:name;if(statSync(resolve(SRC,p)).isDirectory())walk(p,out);else out.push(p);}return out;};
const normalize=p=>{const parts=[];for(const seg of p.split('/')){if(!seg||seg==='.')continue;if(seg==='..')parts.pop();else parts.push(seg);}return parts.join('/');};
const specifiers=source=>[...source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map(m=>m[1]);
// Files that are never imported by another src file but are legitimate entry points / shims / test-only modules.
const ENTRY=['main.jsx','audioOffline.js','useCockpitViewport.js'];
const ENFORCED=/^(core\/|audio\/model\/|audio\/prefs\.js$|ui\/|platform\/|features\/cluster\/|render\/|app\/|styles\/)/;

export function limitsFor(path,text){
 const isCss=path.endsWith('.css'),dataOnly=text.split('\n')[0].includes('data-only');
 return isCss?{warn:350,fail:400,byteWarn:20*1024,byteFail:32*1024,unit:'lines'}
  :dataOnly?{warn:350,fail:450,byteWarn:20*1024,byteFail:64*1024,unit:'lines'}
  :{warn:250,fail:300,byteWarn:20*1024,byteFail:32*1024,unit:'lines'};
}

export function buildReport(root=SRC){
 const base=relative(process.cwd(),root)!==''?root:SRC;
 const files=walkFrom(root,'').filter(p=>/\.(js|jsx|css)$/.test(p));
 const sources=new Map();
 for(const p of files)sources.set(p,readFileSync(resolve(root,p),'utf8'));
 const fanIn=new Map(files.map(p=>[p,0]));
 for(const [p,text] of sources){
  if(p.endsWith('.css'))continue;
  for(const spec of specifiers(text)){
   if(!spec.startsWith('.'))continue;
   const target=normalize(p.split('/').slice(0,-1).join('/')+'/'+spec);
   if(fanIn.has(target))fanIn.set(target,fanIn.get(target)+1);
  }
 }
 const rows=files.map(p=>{
  const text=sources.get(p),lines=text.split('\n').length-(text.endsWith('\n')?1:0),bytes=Buffer.byteLength(text),lim=limitsFor(p,text);
  const over=lines>lim.fail||bytes>lim.byteFail, warn=!over&&(lines>lim.warn||bytes>lim.byteWarn);
  const enforced=ENFORCED.test(p)&&!(p==='styles/base.css'&&lines<=lim.fail); // base.css = legacy style.css, line cap only
  const orphan=!p.endsWith('.css')&&!ENTRY.includes(p)&&fanIn.get(p)===0;
  return {path:p,lines,bytes,fanIn:fanIn.get(p),status:over?'FAIL':warn?'WARN':'ok',enforced,orphan};
 }).sort((a,b)=>b.lines-a.lines||a.path.localeCompare(b.path));
 const enforcedViolations=rows.filter(r=>r.enforced&&(r.status==='FAIL'||r.orphan));
 const legacyViolations=rows.filter(r=>!r.enforced&&r.status==='FAIL');
 return {total:files.length,totalLines:rows.reduce((s,r)=>s+r.lines,0),rows,enforcedViolations,legacyViolations,enforcedCount:rows.filter(r=>r.enforced).length};
}
function walkFrom(root,dir,out=[]){for(const name of readdirSync(resolve(root,dir))){const p=dir?dir+'/'+name:name;if(statSync(resolve(root,p)).isDirectory())walkFrom(root,p,out);else out.push(p);}return out;}

const isMain=process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url);
if(isMain){
 const args=new Set(process.argv.slice(2)),r=buildReport(SRC);
 if(args.has('--json')){console.log(JSON.stringify({total:r.total,totalLines:r.totalLines,enforcedCount:r.enforcedCount,enforcedViolations:r.enforcedViolations,legacyViolations:r.legacyViolations.map(x=>({path:x.path,lines:x.lines,bytes:x.bytes}))},null,1));}
 else{
  console.log('# Engine Cutaway Lab — module report (v3.16.0)\n');
  console.log(`- src files: **${r.total}** · total lines: **${r.totalLines}** · enforced new-module files: **${r.enforcedCount}**`);
  console.log(`- enforced violations (new modules): **${r.enforcedViolations.length}** · legacy over-cap files (pending stages 2–3): **${r.legacyViolations.length}**\n`);
  console.log('| path | lines | bytes | fan-in | status | scope |');console.log('|---|---:|---:|---:|---|---|');
  for(const row of r.rows)console.log(`| \`${row.path}\` | ${row.lines} | ${row.bytes} | ${row.fanIn} | ${row.status}${row.orphan?' · orphan':''} | ${row.enforced?'enforced':'legacy'} |`);
  if(r.legacyViolations.length){console.log('\n## Legacy files over the cap (tolerated until their stage)\n');for(const row of r.legacyViolations)console.log(`- \`${row.path}\` — ${row.lines} lines / ${row.bytes} B`);}
  const orphans=r.rows.filter(x=>x.orphan);if(orphans.length){console.log('\n## Orphans (not imported by src)\n');for(const o of orphans)console.log(`- \`${o.path}\` (${o.enforced?'enforced':'legacy'})`);}
 }
 if(r.enforcedViolations.length||(args.has('--strict')&&r.legacyViolations.length))process.exitCode=1;
}
