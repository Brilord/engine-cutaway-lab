import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune} from '../src/core/sim/bench.js';
import {VEHICLE_PROFILES,EV_VEHICLE_PROFILES,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {baselineInduction} from '../src/core/data/engineOperatingProfiles.js';
import {audioParams,audioActive,audioTelemetryInput,audioAudibility,cycleFrequency,MAX_HARMONICS} from '../src/audioModel.js';
import {sweepExhaustScenario,renderExhaustOffline,bandShares} from '../src/audioOffline.js';
import {CLUSTER_STYLE_IDS,readClusterStyle,writeClusterStyle,nextClusterStyle} from '../src/ui/prefs.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';
import {translate} from '../src/ui/i18n/index.js';
import {readSrc,readRoot} from './source-reader.js';

const src=p=>readSrc(p);
const root=p=>readRoot(p);
const ALL=[...ENGINES.map(e=>({key:'engine:'+e.id,engine:e,vehicle:null})),...[...VEHICLE_PROFILES,...EV_VEHICLE_PROFILES].map(p=>({key:'vehicle:'+p.id,engine:vehicleEngine(p),vehicle:p}))];
const run=(s,c,n)=>{for(let i=0;i<n;i++)s=stepSimulation(s,c,.01);return s;};
function config(engine,vehicle,overrides={}){
 const spec=getSpec(engine),ind=vehicle?{type:vehicle.induction,boost:vehicle.boost}:baselineInduction(engine);
 return {engine,ignition:true,selector:'D',targetRPM:spec.maxRPM,throttle:0,brake:vehicle?1:0,mode:'auto',load:0,turboType:ind.type,boostLimit:ind.boost,tune:vehicle?{...defaultTune(),payloadKg:75}:defaultTune(),...overrides};
}

// ===================== v3.19.0 Issue 1: every powertrain is audible =====================
test('v3.17/3.18 audio: all 48 powertrains are audioActive and finite at idle, with a soft EV standby hum on every hybrid and EV',()=>{
 assert.equal(ALL.length,48);
 for(const {key,engine,vehicle} of ALL){
  const spec=getSpec(engine),c=config(engine,vehicle),s=run(initialSimulation(engine),c,260);
  const inp=audioTelemetryInput(s,c,spec),p=audioParams({...inp,engine,vehicleId:vehicle?.id||''});
  assert.equal(audioActive({ignition:true,power:s.power,engine,vehicle:s.vehicle}),true,key+' audioActive at idle');
  for(const [k,v] of Object.entries(p))if(typeof v==='number')assert.ok(Number.isFinite(v),key+' finite '+k);
  const hybrid=!!engine.hybrid||!!spec.vehicleProfile?.powerSplit||!!engine.ev;
  if(hybrid&&!p.combustion){
   // v3.17 root cause: hybrids in EV / auto-stop standby used to return audioActive false, 0 Hz and 0 gain.
   // v3.19.0: the hum stays softly audible (>0.02) but was dialled down ~16 dB to max 0.10 (user: no huge motor noise).
   assert.ok(p.evHumGain>=.002&&p.evHumGain<=.02,key+' EV standby hum gain '+p.evHumGain);
   assert.ok(p.motorWhineGain>=.002&&p.motorWhineGain<=.02,key+' EV standby motorWhineGain '+p.motorWhineGain);
   assert.ok(p.motorWhineHz>=92,key+' EV standby hum frequency '+p.motorWhineHz);
  }else{
   const aud=audioAudibility(engine,p,{vehicleId:vehicle?.id||''});
   assert.ok(aud.total>.2,key+' idle mix output '+aud.total);
   assert.ok(aud.mid>.15,key+' idle audible (>100 Hz) output '+aud.mid);
   assert.ok(aud.midShare>=.45,key+' idle >100 Hz share '+aud.midShare);
  }
 }
});

test('v3.17/3.18 audio: all 42 powertrains run with audible output at full throttle (ICE mid-band; EV soft motor hum)',()=>{
 for(const {key,engine,vehicle} of ALL){
  const spec=getSpec(engine),c=config(engine,vehicle,{throttle:1,brake:0,load:1}),s=run(initialSimulation(engine),c,150);
  const p=audioParams({...audioTelemetryInput(s,c,spec),engine,vehicleId:vehicle?.id||''});
  assert.equal(audioActive({ignition:true,power:s.power,engine,vehicle:s.vehicle}),true,key+' WOT audioActive');
  if(engine.ev){
   // v3.19.0 pure EV: no combustion layers at all; a quiet, smooth motor hum stays audible.
   assert.equal(p.running,false,key+' pure EV has no combustion');
   assert.equal(p.exhaustGain,0,key+' no exhaust audio');
   assert.ok(p.motorWhineGain>.002&&p.motorWhineGain<=.02,key+' EV WOT motor hum '+p.motorWhineGain);
   assert.ok(p.motorWhineHz>92,key+' EV WOT motor hum rises with motor speed '+p.motorWhineHz);
   continue;
  }
  assert.equal(p.running,true,key+' engine running at WOT '+p.rpm);
  const aud=audioAudibility(engine,p,{vehicleId:vehicle?.id||''});
  assert.ok(aud.mid>1,key+' WOT audible output '+aud.mid);
  assert.ok(aud.midShare>.6,key+' WOT >100 Hz share '+aud.midShare);
 }
});

test('v3.17 audio: hybrid EV drive raises the inverter hum with motor power and stays audible',()=>{
 for(const e of ENGINES.filter(x=>x.hybrid&&!getSpec(x).hybridProfile?.parallel)){
  const spec=getSpec(e),c=config(e,null,{throttle:.35,brake:0,load:.35,mode:'auto'});
  const s=run(initialSimulation(e),c,200);
  const p=audioParams({...audioTelemetryInput(s,c,spec),engine:e});
  assert.equal(p.combustion,false,e.id+' stays in EV under light demand');
  assert.ok(p.motorWhineGain>.003&&p.motorWhineGain<=.02,e.id+' EV drive whine gain stays soft '+p.motorWhineGain);
  assert.ok(p.motorWhineHz>=92,e.id+' EV whine frequency '+p.motorWhineHz);
  assert.ok(p.evHumGain>p.motorWhineGain*.65,e.id+' EV layer present');
  assert.equal(audioActive({ignition:true,power:s.power,engine:e,vehicle:s.vehicle}),true,e.id+' EV audioActive');
  // at speed the inverter whine climbs above the 92 Hz standstill floor
  const fast=config(e,null,{throttle:.8,brake:0,load:.8,mode:'ev'});
  const s2=run(initialSimulation(e),fast,300);
  const p2=audioParams({...audioTelemetryInput(s2,fast,spec),engine:e});
  assert.equal(p2.combustion,false,e.id+' EV mode keeps the engine off');
  assert.ok(p2.motorWhineHz>92,e.id+' EV whine rises with motor speed '+p2.motorWhineHz);
  // ignition off still silences the whole hybrid through the volume gate
  assert.equal(audioActive({ignition:false,power:{combustion:false,phase:'off',motorKW:0,regenKW:0},engine:e}),false,e.id+' off is silent');
 }
});

test('v3.17 audio: rotary and two-stroke ring oscillators moved out of the sub-bass into the audible band',()=>{
 const ts=audioParams({engine:ENGINES.find(e=>e.id==='two250'),rpm:1500,throttle:0});
 const rot=audioParams({engine:ENGINES.find(e=>e.id==='rotary'),rpm:850,throttle:0});
 assert.ok(ts.twoStrokeHz>=600&&ts.twoStrokeHz<=4500,'two-stroke ring audible: '+ts.twoStrokeHz);
 assert.ok(rot.rotaryHz>=200&&rot.rotaryHz<=5000,'rotary buzz audible: '+rot.rotaryHz);
 assert.ok(ts.twoStrokeGain>0&&rot.rotaryGain>0);
 // 256 harmonics cover diesel/marine low cycle frequencies up to ~800 Hz
 assert.ok(MAX_HARMONICS>=256,'harmonic ceiling raised');
});

test('v3.17 audio: slow / low-firing engines keep >100 Hz energy at idle (offline render, phone speaker band)',()=>{
 const SR=22050,ids=['single','i3','i4','boxer4','marine100','truck13','diesel6','rotary','two250'];
 for(const id of ids){
  const e=ENGINES.find(x=>x.id===id);
  const sc=sweepExhaustScenario({vehicleId:'',engine:e,timeline:[{seconds:2.2,throttle:0,brake:0,selector:e.radial||id==='marine100'?'N':'D',label:'idle'}]});
  const wav=renderExhaustOffline({frames:sc.frames,sampleDt:.01,engine:e,sampleRate:SR,volume:.55});
  const tail=wav.slice(Math.floor(SR*1.2));
  const b=bandShares(tail,SR,[{id:'sub',lo:20,hi:100},{id:'audible',lo:100,hi:4000}]);
  assert.ok(b.audible>=.30,id+' idle audible energy share (>100 Hz) '+JSON.stringify(b));
 }
});

test('v3.17 audio: the presence layer and diesel/single harmonic tilt live in the graph, model and offline renderer',()=>{
 const audio=src('audio.js'),offline=src('audioOffline.js'),params=src('audio/model/params.js'),wave=src('audio/model/waveform.js');
 for(const token of ['presenceFilter','presenceGain','presenceHz','presenceQ'])assert.ok(audio.includes(token),'audio.js missing '+token);
 for(const token of ['presence.set','presenceGain','presenceHz','presenceQ'])assert.ok(offline.includes(token),'audioOffline.js missing '+token);
 assert.ok(params.includes('presenceGain')&&params.includes('evHumGain')&&params.includes('motorWhineHz=clamp(Math.max(motorRPM/60*6,hybridArch?92:0)'));
 assert.ok(wave.includes('spacingTilt')&&wave.includes('dieselTilt'));
 // every diesel-family engine gets the diesel tilt, single/twins the spacing tilt
 const h1=audioAudibility(ENGINES.find(e=>e.id==='single'),audioParams({engine:ENGINES.find(e=>e.id==='single'),rpm:1250,throttle:0}));
 assert.ok(h1.midShare>.5,'single idle mid share '+h1.midShare);
});

test('v3.17 audio: engine switching resets audio state cleanly (timers, smoothed params, periodic wave)',()=>{
 const audio=src('audio.js'),hook=src('useEngineLab.js');
 // setEngine re-arms the periodic wave, drops cached params/state and cancels pending burst timers
 for(const token of ['this.exhaust[i].osc.setPeriodicWave','this.lastParams=null;this.lastState=null;','clearTimeout(this.popTimer)','clearTimeout(this.misfireTimer)','clearTimeout(this.burbleTimer)'])assert.ok(audio.includes(token),'audio.js setEngine missing '+token);
 assert.ok(hook.includes('if(audio.current?.ctx)audio.current.setEngine(engine,1,selectedVehicle?.id||\'\')'),'engine change re-attaches the audio node');
 assert.ok(hook.includes('audioActive({ignition:c.ignition,power:s.power,engine:c.engine,vehicle:s.vehicle})'),'volume gate follows the live engine');
 // switching powertrains changes the character and returns finite, audible parameters
 const a=audioParams({engine:ENGINES.find(e=>e.id==='i4'),rpm:800,throttle:0,combustion:true});
 const b=audioParams({engine:ENGINES.find(e=>e.id==='v8c'),rpm:700,throttle:0,combustion:true});
 assert.notEqual(a.characterId,b.characterId);assert.ok(audioAudibility(ENGINES.find(e=>e.id==='v8c'),b).mid>.15);
});

// ===================== v3.19.0 Issue 2: analog cluster visible on mobile + clear picker =====================
test('v3.17 cluster: Simple-mode portrait phones show Classic Analog dials and never hide them',()=>{
 const css=src('styles/v317-mobile.css'),index=src('styles/index.css');
 assert.ok(index.trim().endsWith("@import './v317-mobile.css';"),'v3.17 overrides are imported last');
 assert.ok(css.includes('.workbench[data-mode=simple] .instrumentCluster[data-cluster-style="classic"]>.clusterDial{display:flex'),'classic tach dial visible in Simple');
 assert.ok(css.includes('.workbench[data-mode=simple] .instrumentCluster[data-cluster-style="classic"]>.stageSpeedDial{display:block'),'classic speed dial visible in Simple');
 assert.ok(!/\.workbench\[data-mode=simple\] \.instrumentCluster\[data-cluster-style="classic"\][^{]*clusterDial\{display:none/.test(css),'v3.17 must not hide the dials again');
 assert.ok(css.includes('grid-template-columns:minmax(0,1fr) minmax(56px,.42fr) minmax(0,1fr)'),'three-column dial/centre/dial grid on phones');
 assert.ok(css.includes('clamp(84px,24vw,106px)')&&css.includes('clamp(68px,21vw,80px)'),'responsive dial sizes for Pixel 7 and 320×480');
 // Classic keeps the round-dial markup on every screen size (InstrumentCluster never swaps classic for a compact strip)
 const ic=src('InstrumentCluster.jsx');
 assert.ok(ic.includes("if(normalized==='classic')return <ClassicCluster lab={lab}/>"));
 assert.ok(ic.includes('clusterDial')&&ic.includes('stageSpeedDial'));
});

test('v3.17 cluster: the style chip is labelled ("Cluster · Classic") and opens the 8-style picker',()=>{
 const controls=src('ClusterControls.jsx'),css=src('styles/v317-mobile.css');
 assert.ok(controls.includes("t('cluster.button')")&&controls.includes('clusterStyleLabel')&&controls.includes('clusterStyleName'));
 assert.ok(css.includes('.clusterStyleLabel{color:#8fd9c0'),'chip label styled');
 assert.ok(css.includes('.workbench .clusterStyleMain{font-size:12px;padding:0 11px;gap:5px}'),'44 px phone chip with larger text');
 // i18n labels exist in EN and KO with matching value keys
 assert.equal(EN['cluster.button'],'Cluster');assert.equal(KO['cluster.button'],'계기판');
 assert.equal(translate('ko','cluster.style.classic.short'),'클래식');
 assert.deepEqual(Object.keys(EN).sort(),Object.keys(KO).sort());
 // style ids and persistence unchanged; one ⇄ tap cycles
 assert.deepEqual(CLUSTER_STYLE_IDS,['classic','digital-bar','f1-shift','sport-gt','jdm-amber','cyber-neon','minimal','track']);
 assert.equal(nextClusterStyle('classic',1),'digital-bar');
 const mem={data:{},getItem(k){return this.data[k]??null;},setItem(k,v){this.data[k]=String(v);}};
 assert.equal(writeClusterStyle(mem,'jdm-amber'),'jdm-amber');assert.equal(readClusterStyle(mem),'jdm-amber');
});

test('v3.17 docs/version: 3.19.0 metadata, EN/KO subtitle and changelog',()=>{
 const pkg=JSON.parse(root('package.json')),lock=JSON.parse(root('package-lock.json'));
 assert.equal(pkg.version,'4.2.0');assert.equal(lock.version,'4.2.0');assert.equal(lock.packages[''].version,'4.2.0');
 assert.ok(EN['app.subtitle'].includes('V4.20')&&EN['app.subtitle'].includes('Maximum graphics'));
 assert.ok(KO['app.subtitle'].includes('V4.20')&&KO['app.subtitle'].includes('최고 화질'));
 assert.ok(root('CHANGELOG.md').includes('## v3.20.0'));assert.ok(root('README.md').includes('## V4.20'));
 assert.ok(root('ARCHITECTURE.md').includes('v3.20.0'));
});
