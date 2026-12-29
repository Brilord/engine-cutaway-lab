import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ENGINES,cylinders} from '../src/core/engine/engine.js';
import {getSpec,customSpec} from '../src/core/sim/consumption.js';
import {summary,currentEntry,resolveCompareEntry} from '../src/core/analysis/compare.js';
import {camAngle,valveEventCenter,camLobePhaseOffset} from '../src/mechanicalModel.js';
import {EngineAudio} from '../src/audio.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';

const src=p=>readFileSync(new URL('../src/'+p,import.meta.url),'utf8');
const root=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const E=id=>ENGINES.find(e=>e.id===id);

// ===================== v3.14.0 bug fixes =====================
test('v3.14 cam lobes follow each cylinder firing offset (was half a cycle out on every cylinder but the firing-0 one)',()=>{
 // crank angle (deg, 0..720) at which the cam rotation makes the lobe point straight down (rotation = π mod 2π)
 const lobeDown=(kind,timing,firing)=>{for(let a=0;a<720;a+=0.05){const rot=camAngle(a*Math.PI/180)+camLobePhaseOffset(kind,timing,false,firing);const m=((rot-Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI);if(m<0.0003||m>2*Math.PI-0.0003)return a;}return null;};
 let checked=0;
 for(const e of ENGINES){
  if(e.rotary||e.twoStroke||e.radial)continue; // no camshaft in these builders
  for(const c of cylinders(e)){
   for(const kind of ['intake','exhaust']){
    const expected=((c.firing*180/Math.PI)+valveEventCenter(kind,0))%720;
    const got=lobeDown(kind,0,c.firing);
    assert.ok(got!==null,`${e.id} cyl ${c.number} ${kind} lobe reaches the lifter`);
    const diff=Math.min(Math.abs(got-expected),720-Math.abs(got-expected));
    assert.ok(diff<0.06,`${e.id} cyl ${c.number} ${kind}: lobe tip down at ${got}° but the valve lift peaks at ${expected}°`);
    checked++;
   }
  }
 }
 assert.ok(checked>=150,'valve events checked: '+checked);
 // the v3.13 formula (firing offset omitted): inline-four cylinder 2 was 180° of crank (90° of cam) out
 const i4=cylinders(E('i4'));
 const cyl2=i4.find(c=>c.number===2);
 const oldDown=lobeDown('intake',0,0);
 const actual=(cyl2.firing*180/Math.PI+valveEventCenter('intake'))%720;
 assert.ok(Math.abs(oldDown-actual)>90,'without the firing offset cylinder 2 is 180° out: '+oldDown+' vs '+actual);
 // valve timing advance keeps every lobe aligned with its shifted lift window
 for(const kind of ['intake','exhaust'])for(const c of i4){
  const expected=((c.firing*180/Math.PI)+valveEventCenter(kind,20))%720;
  const got=lobeDown(kind,20,c.firing);
  const diff=Math.min(Math.abs(got-expected),720-Math.abs(got-expected));
  assert.ok(diff<0.06,`timing ${kind} cyl ${c.number}: ${got} vs ${expected}`);
 }
 assert.equal(camLobePhaseOffset('intake',0),camLobePhaseOffset('intake',0,false,0),'default firing offset 0 keeps the v3.9 API/result');
 assert.equal(camLobePhaseOffset('intake',0,false,NaN),camLobePhaseOffset('intake',0,false,0));
 assert.ok(src('mechanicalDetail.js').includes('camLobePhaseOffset(cm.kind,tune.valveTiming||0,twoStroke,cd.c.firing||0)'),'mechanicalDetail passes the cylinder firing phase');
});

test('v3.14 diesel hardware is chosen from the fuel spec, covering hybrid_diesel, hybrid_truck, truck13 and marine100 too',()=>{
 const scene=src('scene.js');
 assert.ok(!scene.includes("engine.id.startsWith('diesel')"),'old id-prefix diesel check is gone');
 assert.ok(scene.includes("const dieselFuel=getSpec(engine).fuel==='Diesel'"),'diesel recognised by fuel');
 assert.ok(scene.includes('const diesel=dieselFuel;'),'cylinder hardware uses the fuel-based flag');
 const diesels=ENGINES.filter(e=>getSpec(e).fuel==='Diesel').map(e=>e.id).sort();
 assert.deepEqual(diesels,['diesel4','diesel6','hybrid_diesel','hybrid_truck','marine100','truck13']);
 assert.deepEqual(diesels.filter(id=>!id.startsWith('diesel')),['hybrid_diesel','hybrid_truck','marine100','truck13'],'these four were drawn with a petrol spark plug before v3.14');
 // the other 3D builders already went by fuel
 assert.ok(scene.includes('this.mechanics=buildMechanicalDetail(this.root,this.parts,engine,span,this.fly,{steel,dark,bright,brass},getSpec(engine).fuel);'));
 assert.ok(scene.includes('fuel:getSpec(engine).fuel'));
});

test('v3.14 instrument cluster arcs stay inside their viewBox (Digital Bar full arc, Sport GT compact, Cyber Neon mini)',()=>{
 const ic=src('InstrumentCluster.jsx'),css=src('styles/clusters.css');
 // --- Digital Bar full cluster: viewBox 440×172 cut the bottom ~50 units off both ends of the 250° arc
 assert.ok(ic.includes('viewBox="0 0 440 232"'),'Digital Bar viewBox grown to fit the sweep');
 assert.ok(!ic.includes('viewBox="0 0 440 172"'));
 assert.ok(css.includes('.cbArc svg{display:block;width:100%;height:auto;max-height:176px}'),'SVG cap raised for the taller arc');
 const cx=220,cy=150,r=126,half=125,stroke=11,H=232,W=440;
 assert.ok(cy-r*Math.cos(half*Math.PI/180)+stroke/2<=H-2,'Digital Bar arc bottom fits: '+(cy-r*Math.cos(half*Math.PI/180)+stroke/2));
 assert.ok(cy-r-stroke/2>=0&&cx+r*Math.sin(half*Math.PI/180)+stroke/2<=W&&cx-r*Math.sin(half*Math.PI/180)-stroke/2>=0);
 assert.ok(cy-r*Math.cos(half*Math.PI/180)+stroke/2>172,'the same geometry overflowed the old 172-high viewBox');
 // --- Cyber Neon compact mini arc: r18 at cy26 with ±130° reached y≈37.6 inside a 34-high viewBox
 assert.ok(ic.includes('progressArc(24,26,18,-108,216,pct)')&&ic.includes('arcPath(24,26,18,-108,108)'));
 assert.ok(26-18*Math.cos(108*Math.PI/180)+4/2<=34,'Neon mini arc fits its 34-high viewBox');
 assert.ok(26-18*Math.cos(130*Math.PI/180)+4/2>34,'the old ±130° mini arc was clipped');
 // --- Sport GT compact: r38 at cy44 with ±125° reached y≈65.8 inside a 46-high viewBox; now a 180° sweep on the centre line
 assert.ok(ic.includes('progressArc(60,44,38,-90,180,m.rpmPct)')&&ic.includes('arcPath(60,44,38,-90,90)'));
 assert.ok(ic.includes('const deg=-90+180*clamp01(m.rpmPct)'),'needle sweep matches the 180° arc');
 assert.ok(44+3/2<=46&&44-38-3/2>=0,'Sport GT compact semicircle fits its 46-high viewBox');
 assert.ok(44-38*Math.cos(125*Math.PI/180)+3/2>46,'the old ±125° compact arc overflowed the viewBox');
 for(const pct of [0,.25,.5,.75,1]){const rad=(-90+180*pct)*Math.PI/180;const x=60+Math.sin(rad)*30,y=44-Math.cos(rad)*30;assert.ok(Math.abs(Math.hypot(x-60,y-44)-30)<1e-9&&y<=44.0001&&y>=14);}
});

test('v3.14 audio misfire pops follow misfirePopHz instead of a fixed 90 ms (~11 Hz) retry',()=>{
 const a=new EngineAudio();
 a.ctx={state:'running',currentTime:0};
 a.lastParams={misfirePopHz:4,misfirePopGain:.3,popRateHz:0,burbleRateHz:0};
 const scheduled=[];const origST=globalThis.setTimeout,origCT=globalThis.clearTimeout;
 globalThis.setTimeout=(fn,ms)=>{scheduled.push(ms);return {fn};};globalThis.clearTimeout=()=>{};
 let bursts=0;
 try{
  a.emitBurst=()=>{bursts++;};
  a.scheduleMisfire();
  assert.deepEqual(scheduled,[95],'first misfire is armed once the engine runs');
  const loop=a.misfireTimer.fn;
  loop();
  assert.equal(bursts,1);
  const interval=scheduled[scheduled.length-1];
  assert.ok(interval>=Math.floor(1000/4*.45)&&interval<=Math.ceil(1000/4*1.55),'4 Hz misfire interval follows 1000/misfirePopHz: '+interval);
  assert.notEqual(interval,90,'the old constant 90 ms retry is gone');
  a.lastParams={...a.lastParams,misfirePopHz:1.6};
  a.misfireTimer.fn();
  const slow=scheduled[scheduled.length-1];
  assert.ok(slow>=Math.floor(1000/1.6*.45)&&slow<=Math.ceil(1000/1.6*1.55),'1.6 Hz misfire interval '+slow);
  assert.notEqual(slow,90);
 }finally{globalThis.setTimeout=origST;globalThis.clearTimeout=origCT;}
 assert.ok(src('audio.js').includes('this.misfireTimer=setTimeout(loop,Math.max(70,Math.min(1200,ms)));'),'misfire timer uses the computed ms like pop/burble');
});

test('v3.14 Compare resolves the live current entry, so a custom engine build is compared with its own curves',()=>{
 const base=E('single');
 const customEngine={...base,customSpec:customSpec(base,{bore:110,stroke:110})};
 const cur=currentEntry({engine:customEngine,selectedVehicle:null});
 assert.equal(cur.key,'engine:single');assert.equal(cur.custom,true);assert.ok(cur.name.includes('1.0 L'),cur.name);
 assert.equal(resolveCompareEntry('engine:single',cur).engine,customEngine,'current key resolves to the live custom engine');
 assert.equal(resolveCompareEntry('__current__',cur),cur);
 const stock=resolveCompareEntry('engine:single',null);
 assert.equal(stock.engine.id,'single');assert.ok(!stock.engine.customSpec);
 assert.ok(stock.name.includes('0.25 L'));
 assert.ok(summary(cur,75).peakKW>summary(stock,75).peakKW*1.5,'custom 1.0 L single peaks far above the stock 0.25 L ('+summary(cur,75).peakKW.toFixed(1)+' vs '+summary(stock,75).peakKW.toFixed(1)+' kW)');
 const plain=currentEntry({engine:base,selectedVehicle:null});
 assert.equal(plain.custom,false);
 assert.equal(resolveCompareEntry('engine:single',plain).name,plain.name,'a stock engine still resolves as before');
 assert.equal(resolveCompareEntry('',cur),null);
 const x=src('CompareDialog.jsx');
 assert.ok(x.includes('resolveCompareEntry(aKey,current)')&&x.includes('resolveCompareEntry(bKey,current)'));
 assert.ok(x.includes('current={current}')&&x.includes('current?.custom&&x.key===current.key?current.name:x.name'),'dropdown shows the custom build name on its key');
});

test('v3.14 smoke keeps the throttle held while tapping the boost badge and waits for async state (CI Build and test #43 flake hardening)',()=>{
 const smoke=root('scripts/smoke.mjs');
 // CI #43 attempt 1: .statusBadge.first() detached mid-click (Boost → Fuel Cut swap after the mouse release)
 assert.ok(!smoke.includes("await hold(p,'.cockpitBar .acceleratorPedal',1500);assert.ok(Number((await p.getByTestId('analog-rpm')"),'mouse-release before the badge tap is gone');
 assert.ok(smoke.includes("await p.locator('.workHeader').click({position:{x:600,y:10}});"),'keyboard throttle needs focus off the buttons');
 assert.ok(smoke.includes("await p.keyboard.down('ArrowUp');await p.waitForTimeout(1500);"));
 assert.ok(smoke.includes("await p.locator('.statusBadge').first().click({timeout:15000});await p.keyboard.up('ArrowUp');"),'badge tapped while the boost badge is still mounted');
 assert.ok(smoke.includes("await hold(p,'.cockpitBar .brakePedal',1800);"),'longer brake hold after the keyboard throttle');
 assert.ok(!/await page\.locator\('\.soundToggle:visible'\)\.click\(\);\s*\n\s*assert\.equal/.test(smoke),'sound toggle assertion no longer races AudioContext.resume()');
 assert.ok(smoke.includes("await page.waitForFunction(()=>document.querySelector('.soundToggle')?.getAttribute('aria-pressed')==='true',null,{timeout:5000});"));
 assert.ok(smoke.includes("await page.waitForFunction(()=>document.querySelector('.soundToggle')?.getAttribute('aria-pressed')==='false',null,{timeout:5000});"));
 for(const marker of [
  "localStorage.getItem('engine-lab-exhaust-tuning')).popIntensity===.8",
  "localStorage.getItem('engine-lab-exhaust-space')).room==='tunnel'",
  "localStorage.getItem('engine-lab-exhaust-space')).boost===1.5",
  "localStorage.getItem('engine-lab-graphics-choice')==='user'&&document.querySelector('.viewport')?.getAttribute('data-graphics')==='adaptive'",
  "localStorage.getItem('engine-lab-combustion-fx')==='basic'&&document.querySelector('.workStagePanel')?.getAttribute('data-fx')==='basic'",
  "document.querySelector('.viewport')?.getAttribute('data-graphics')==='high'",
  "document.querySelector('.viewport')?.getAttribute('data-shadows')==='off'",
 ])assert.ok(smoke.includes(marker),'smoke waits for effect-written state: '+marker);
});

test('v3.14 version metadata and docs are bumped',()=>{
 const pkg=JSON.parse(root('package.json'));assert.equal(pkg.version,'3.16.0');
 const lock=JSON.parse(root('package-lock.json'));assert.equal(lock.version,'3.16.0');assert.equal(lock.packages[''].version,'3.16.0');
 assert.ok(EN['app.subtitle'].includes('V3.16')&&KO['app.subtitle'].includes('V3.16'));
 assert.ok(root('CHANGELOG.md').includes('## v3.14.0'));assert.ok(root('README.md').includes('## V3.14'));
 assert.ok(root('ARCHITECTURE.md').includes('v3.14.0'));
 assert.ok(root('scripts/smoke.mjs').includes("offlineHtml.includes('V3.16')"));
 assert.deepEqual(Object.keys(EN).sort(),Object.keys(KO).sort());assert.equal(Object.keys(EN).length,672);
});
