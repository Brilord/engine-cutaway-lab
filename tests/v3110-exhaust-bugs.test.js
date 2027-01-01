import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {findVehicle,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {audioParams,exhaustCharacter,exhaustSpace,EXHAUST_ROOMS,EXHAUST_SPACE_DEFAULTS,richExhaustHarmonics,richExhaustSamples,shiftCutEvent,cycleFrequency,MAX_HARMONICS,softClip} from '../src/audioModel.js';
import {readExhaustSpace,writeExhaustSpace,readExhaustTuning,writeExhaustTuning,EXHAUST_SPACE_STORAGE_KEY,EXHAUST_STORAGE_KEY,STRINGS,translate} from '../src/uiPrefs.js';
import {sweepExhaustScenario,renderExhaustOffline,buildBankTables,signalStats,windowRms,bandShares} from '../src/audioOffline.js';
import {readSrc,readRoot} from './source-reader.js';
const E=id=>ENGINES.find(e=>e.id===id);
const src=p=>readSrc(p);
const STOCK=['elantra-n','m340i','mustang-gt','gt3-992','chiron','g70-33t','prius-le'];
const memoryStorage=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k),data:m};};

// ===================== v3.11.0 exhaust model =====================
test('v3.11 fuel-cut overrun keeps the exhaust alive when the throttle is released (real hook input)',()=>{
 const i4=E('i4');
 // Real app input: power.combustion is false while fuel is cut, power.fuelCut is true.
 const overrun=audioParams({engine:i4,rpm:3800,throttle:0,load:0,combustion:false,fuelCut:true});
 const drive=audioParams({engine:i4,rpm:3800,throttle:.9,load:.9,combustion:true,fuelCut:false});
 const idle=audioParams({engine:i4,rpm:800,throttle:0,combustion:true,fuelCut:false});
 assert.equal(overrun.fuelCut,true,'fuel cut is recognised even though power.combustion is false');
 assert.ok(overrun.overrunGain>.2&&overrun.overrunGain<=.9,'overrun rumble layer is active: '+overrun.overrunGain);
 assert.ok(overrun.sourceGain>=overrun.overrunGain,'source oscillator keeps running during overrun');
 assert.ok(overrun.burbleRateHz>0&&overrun.burbleGain>0,'decel burbles are scheduled on lift-off');
 assert.ok(overrun.popRateHz>0&&overrun.popGain>0,'overrun pops are produced at road rpm');
 assert.ok(overrun.overrunGain>0&&overrun.punchGain===0&&overrun.growlGain===0,'steady combustion layers stop while the overrun layer carries the sound');
 assert.ok(drive.exhaustGain>idle.exhaustGain,'load opens the exhaust');
 // A fuel-cut request at 0 rpm (stopped engine) or in EV (combustion false, no fuelCut) stays silent.
 const stopped=audioParams({engine:i4,rpm:0,throttle:0,combustion:false,fuelCut:true});
 assert.equal(stopped.overrunGain,0);assert.equal(stopped.sourceGain,0);
 const ev=audioParams({engine:E('hybrid'),rpm:0,throttle:.4,combustion:false,fuelCut:false,motorKW:30,motorRPM:6000});
 assert.equal(ev.overrunGain,0);assert.equal(ev.sourceGain,0);assert.ok(ev.motorWhineGain>0);
 // Pop intensity 0 silences pops and burbles; drive grows with pop scale.
 const noPop=audioParams({engine:i4,rpm:3800,throttle:0,combustion:false,fuelCut:true,popIntensity:0});
 assert.equal(noPop.burbleRateHz,0);assert.equal(noPop.popRateHz,0);
 // Sanitisation across every engine: finite and bounded new fields.
 for(const e of ENGINES){
  const p=audioParams({engine:e,rpm:4000,throttle:.8,combustion:true});
  for(const k of ['lowBodyGain','howlGain','overrunGain','burbleRateHz','burbleGain','reverbWet','sourceGain','volumeBoost'])assert.ok(Number.isFinite(p[k]),e.id+' '+k);
  assert.ok(p.lowBodyHz>=60&&p.lowBodyHz<=220);assert.ok(p.howlHz>=800&&p.howlHz<=2400);
  assert.ok(p.lowBodyGain<=.85&&p.howlGain<=1&&p.overrunGain<=.9&&p.burbleRateHz<=7&&p.burbleGain<=.45);
 }
});

test('v3.11 rich exhaust waveform adds pulse asymmetry, reflection, per-cylinder lope and phone-friendly harmonics',()=>{
 for(const e of ENGINES){
  const s=richExhaustSamples(e,{samples:512});
  let peak=0,mean=0;for(const v of s){assert.ok(Number.isFinite(v));peak=Math.max(peak,Math.abs(v));mean+=v;}
  assert.ok(peak>.99&&peak<1.0001,e.id+' normalised');
  assert.ok(Math.abs(mean/s.length)<1e-6,e.id+' DC free');
  const h=richExhaustHarmonics(e,{harmonics:MAX_HARMONICS});
  assert.equal(h.real.length,MAX_HARMONICS+1);assert.equal(h.real[0],0);assert.equal(h.imag[0],0);
  assert.ok([...h.real,...h.imag].some(x=>Math.abs(x)>1e-4),e.id+' has content');
 }
 // Character band distribution separates the stock vehicles (harmonics weighted by character).
 const shares=(id,{rpm=5000}={})=>{
  const v=findVehicle(id),eng=vehicleEngine(v),h=richExhaustHarmonics(eng,{vehicleId:id}),cf=cycleFrequency(rpm,eng);
  const b={low:0,mid:0,growl:0};for(let k=1;k<=h.harmonics;k++){const f=k*cf,m=Math.hypot(h.real[k],h.imag[k]);if(f<220)b.low+=m;else if(f<800)b.mid+=m;else if(f<=3500)b.growl+=m;}
  const t=b.low+b.mid+b.growl||1;return {low:b.low/t,mid:b.mid/t,growl:b.growl/t};
 };
 const gt3=shares('gt3-992'),mustang=shares('mustang-gt'),m340i=shares('m340i'),chiron=shares('chiron'),elantra=shares('elantra-n');
 assert.ok(gt3.growl>mustang.growl+.1,'flat-six screams above the crossplane V8: '+gt3.growl.toFixed(3)+' vs '+mustang.growl.toFixed(3));
 assert.ok(mustang.low>gt3.low+.08,'crossplane V8 carries more low-end rumble: '+mustang.low.toFixed(3)+' vs '+gt3.low.toFixed(3));
 assert.ok(chiron.low>m340i.low+.12,'W16 sits lower than the I6: '+chiron.low.toFixed(3)+' vs '+m340i.low.toFixed(3));
 assert.ok(m340i.growl>chiron.growl,'I6 metallic howl vs W16 low: '+m340i.growl.toFixed(3)+' vs '+chiron.growl.toFixed(3));
 assert.ok(elantra.mid>chiron.mid,'I4 crackle mid vs W16 low');
 const chars=STOCK.map(id=>exhaustCharacter(vehicleEngine(findVehicle(id)),id).id);
 assert.deepEqual(chars,STOCK,'each stock vehicle resolves its own character');
 assert.equal(exhaustCharacter(E('v8c'),'').id,'v8c');assert.equal(exhaustCharacter(E('diesel6'),'').id,'diesel');assert.equal(exhaustCharacter(E('rotary'),'').id,'rotary');
 assert.ok(exhaustCharacter(E('i4'),'mustang-gt').id==='mustang-gt','vehicle id overrides architecture');
 // Parameter character differences: pop boost, howl and low body.
 const p=(id)=>audioParams({engine:vehicleEngine(findVehicle(id)),vehicleId:id,rpm:3500,throttle:.8,combustion:true,fuelCut:false});
 assert.ok(p('gt3-992').howlGain>p('mustang-gt').howlGain,'GT3 howl above Mustang');
 assert.ok(p('mustang-gt').lowBodyGain>p('gt3-992').lowBodyGain,'Mustang low body above GT3');
 const over=(id)=>audioParams({engine:vehicleEngine(findVehicle(id)),vehicleId:id,rpm:3500,throttle:0,combustion:false,fuelCut:true});
 assert.ok(over('elantra-n').burbleGain>over('m340i').burbleGain,'Elantra N burbles more than M340i on overrun');
 assert.ok(over('elantra-n').popGain>over('m340i').popGain,'Elantra N pop map above M340i');
});

test('v3.11 room space presets, loudness boost and storage are normalised and backward compatible',()=>{
 assert.deepEqual(Object.keys(EXHAUST_ROOMS),['off','street','tunnel','dyno']);
 const off=exhaustSpace({room:'off'}),street=exhaustSpace({room:'street'}),tunnel=exhaustSpace({room:'tunnel'}),dyno=exhaustSpace({room:'dyno'});
 assert.equal(off.wet,0);assert.ok(street.wet>0&&street.wet<dyno.wet&&dyno.wet<tunnel.wet);
 assert.ok(tunnel.decay>dyno.decay&&dyno.decay>street.decay);assert.ok(tunnel.flutter>0);
 assert.equal(EXHAUST_SPACE_DEFAULTS.room,'street');assert.equal(EXHAUST_SPACE_DEFAULTS.boost,1);
 assert.equal(exhaustSpace({room:'space',boost:9}).room,'street');assert.equal(exhaustSpace({room:'tunnel',boost:9}).boost,2);
 assert.equal(exhaustSpace({room:'dyno',boost:.2}).boost,1);
 assert.equal(exhaustSpace({room:'tunnel',boost:NaN}).boost,1);
 const base=audioParams({engine:E('i4'),rpm:3000,throttle:.7,combustion:true,room:'off'});
 const wet=audioParams({engine:E('i4'),rpm:3000,throttle:.7,combustion:true,room:'tunnel'});
 assert.equal(base.reverbWet,0,'off has no wet signal');
 assert.ok(wet.reverbWet>0&&wet.roomId==='tunnel');
 const loud=audioParams({engine:E('i4'),rpm:3000,throttle:.7,combustion:true,volumeBoost:1.8});
 assert.equal(loud.volumeBoost,1.8);assert.ok(base.volumeBoost===1);
 const ev=audioParams({engine:E('hybrid'),rpm:0,throttle:.2,combustion:false,motorKW:20,motorRPM:5000,room:'tunnel'});
 assert.equal(ev.reverbWet,0,'no exhaust room wash while the ICE is off');
 // Storage: own key, sanitised, legacy tuning record stays byte-compatible.
 const store=memoryStorage();
 assert.deepEqual(readExhaustSpace(store),{room:'street',boost:1});
 writeExhaustSpace(store,{room:'tunnel',boost:1.5});
 assert.equal(store.data.get(EXHAUST_SPACE_STORAGE_KEY),JSON.stringify({room:'tunnel',boost:1.5}));
 assert.deepEqual(readExhaustSpace(store),{room:'tunnel',boost:1.5});
 store.setItem(EXHAUST_SPACE_STORAGE_KEY,'{broken');
 assert.deepEqual(readExhaustSpace(store),{room:'street',boost:1});
 store.setItem(EXHAUST_SPACE_STORAGE_KEY,JSON.stringify({room:'lava',boost:'loud'}));
 assert.deepEqual(readExhaustSpace(store),{room:'street',boost:1});
 assert.deepEqual(readExhaustSpace(null),{room:'street',boost:1});
 // v3.5 tuning key unchanged.
 writeExhaustTuning(store,{preset:'track',popIntensity:.8,balance:.4});
 assert.deepEqual(JSON.parse(store.data.get(EXHAUST_STORAGE_KEY)),{preset:'track',popIntensity:.8,balance:.4});
 assert.deepEqual(readExhaustTuning(store),{preset:'track',popIntensity:.8,balance:.4});
});

test('v3.11 shift-cut / ignition-cut transient fires only under power and is bounded',()=>{
 const ig=shiftCutEvent({rpm:5200,throttle:1,fuelCut:false},{rpm:5000,throttle:1,fuelCut:true});
 assert.equal(ig.trigger,true);assert.equal(ig.kind,'ignition-cut');assert.ok(ig.intensity>.2&&ig.intensity<=1);
 const drop=shiftCutEvent({rpm:5600,throttle:.9,fuelCut:false},{rpm:4200,throttle:.9,fuelCut:false});
 assert.equal(drop.trigger,true);assert.equal(drop.kind,'shift-drop');assert.ok(drop.intensity>0&&drop.intensity<=1);
 assert.equal(shiftCutEvent({rpm:900,throttle:0,fuelCut:false},{rpm:880,throttle:0,fuelCut:true}).trigger,false,'idle drop is not a shift');
 assert.equal(shiftCutEvent({rpm:3000,throttle:.5,fuelCut:false},{rpm:2900,throttle:.5,fuelCut:false}).trigger,false);
 assert.equal(shiftCutEvent({},{}).trigger,false);
 for(const bad of [{rpm:NaN,throttle:NaN,fuelCut:true},{rpm:-1,throttle:9,fuelCut:false}]){const r=shiftCutEvent(bad,{rpm:NaN,throttle:9,fuelCut:true});assert.ok(Number.isFinite(r.intensity)&&r.intensity>=0);}
});

// ===================== v3.11.0 continuous drive-sweep verification =====================
const TIMELINE=[
 {seconds:.8,throttle:0,label:'idle'},
 {seconds:2.2,throttle:1,label:'wot'},
 {seconds:1.6,throttle:0,label:'liftoff'},
 {seconds:1.3,throttle:1,label:'reaccel'},
 {seconds:1.7,throttle:0,brake:.8,label:'brake'},
 {seconds:.6,throttle:0,label:'idle2'},
];
const SR=22050;
const results={};
function renderVehicle(id,space={room:'street',boost:1}){
 const key=id+'|'+JSON.stringify(space);
 if(results[key])return results[key];
 const v=findVehicle(id),eng=vehicleEngine(v),spec=getSpec(eng);
 const sc=sweepExhaustScenario({vehicleId:id,timeline:TIMELINE,sampleDt:.01,volume:.55,space});
 const tables=buildBankTables(eng,id);
 const wav=renderExhaustOffline({frames:sc.frames,sampleDt:.01,tables,engine:eng,vehicleId:id,sampleRate:SR,volume:.55,drive:1.35});
 return results[key]={sc,wav,stats:signalStats(wav),win:windowRms(wav,SR,50)};
}
test('v3.11 offline sweep (idle → WOT → lift-off → re-accel → brake/stop) has no NaN, drop-outs or clipping for all 7 stock vehicles',()=>{
 for(const id of STOCK){
  const r=renderVehicle(id);
  const {stats,win}=r;
  assert.equal(stats.nan,0,id+' NaN samples');
  assert.ok(stats.peak<=.65&&stats.peak>.03,id+' peak '+stats.peak);
  assert.ok(stats.rms>.015,id+' audible rms '+stats.rms);
  // Loudness never collapses: WOT opens up, lift-off (overrun) stays well above silence.
  const idleMax=Math.max(...win.filter(w=>w.t>=.25&&w.t<.78).map(w=>w.rms));
  const wotMax=Math.max(...win.filter(w=>w.t>=2.0&&w.t<2.95).map(w=>w.rms));
  const liftMin=Math.min(...win.filter(w=>w.t>=3.06&&w.t<4.5).map(w=>w.rms));
  const liftMax=Math.max(...win.filter(w=>w.t>=3.06&&w.t<4.5).map(w=>w.rms));
  assert.ok(wotMax>idleMax*1.15,id+' WOT opens the exhaust '+idleMax.toFixed(3)+'→'+wotMax.toFixed(3));
  assert.ok(liftMin>wotMax*.33,id+' no lift-off drop-out: '+liftMin.toFixed(3)+' vs WOT '+wotMax.toFixed(3));
  assert.ok(liftMin>idleMax*.55,id+' overrun stays audible vs idle: '+liftMin.toFixed(3)+' vs '+idleMax.toFixed(3));
  // No sudden silence window anywhere while the engine is running (crank-in at 0–0.6 s excluded; the Prius stops its ICE in EV standby).
  if(id!=='prius-le'){
   const floors=win.filter(w=>w.t>.62&&w.t<8.1).map(w=>w.rms);
   assert.ok(Math.min(...floors)>.010,id+' silent window inside the sweep: '+Math.min(...floors));
  }
  // No large envelope jumps between adjacent 50 ms windows (>12 dB in 50 ms) around the lift-off / re-accel transitions.
  for(let i=1;i<win.length;i++){const a=win[i-1].rms,b=win[i].rms;if(a>.008&&b>.008){const db=20*Math.log10(Math.max(a,b)/Math.min(a,b));assert.ok(db<14,id+' envelope jump '+db.toFixed(1)+' dB at '+win[i].t+' s');}}
  // No hard sample click: adjacent-sample jump stays under 35% of full scale.
  assert.ok(stats.maxJump<.35,id+' click-like sample jump '+stats.maxJump);
 }
});

test('v3.11 rendered tone differs clearly between vehicles and loudness boost / room change the output',()=>{
 // Steady 4,000 rpm WOT tone per vehicle through the full filter chain (FFT band energy).
 const steady=id=>{
  const v=findVehicle(id),eng=vehicleEngine(v);
  const p=audioParams({engine:eng,vehicleId:id,rpm:4000,throttle:.85,load:.85,combustion:true,fuelCut:false,exhaustPreset:'stock'});
  const frames=Array.from({length:120},(_,i)=>({t:i*.01,p}));
  const wav=renderExhaustOffline({frames,sampleDt:.01,tables:buildBankTables(eng,id),engine:eng,vehicleId:id,sampleRate:SR,volume:.55});
  return bandShares(wav.subarray(Math.floor(.4*SR),Math.floor(1.1*SR)),SR);
 };
 const mustang=steady('mustang-gt'),gt3=steady('gt3-992'),m340i=steady('m340i'),chiron=steady('chiron'),elantra=steady('elantra-n');
 assert.ok(gt3.growl>mustang.growl+.25,'GT3 high-band scream beats Mustang: '+JSON.stringify({gt3,mustang}));
 assert.ok(m340i.growl>chiron.growl+.15,'M340i metallic howl beats W16 low: '+JSON.stringify({m340i,chiron}));
 assert.ok(mustang.mid>gt3.mid+.2,'Mustang crossplane mid growl vs GT3 top: '+JSON.stringify({mustang,gt3}));
 assert.ok(mustang.low>gt3.low+.05,'Mustang low body beats GT3: '+mustang.low+' vs '+gt3.low);
 assert.ok(chiron.low>gt3.low+.1,'W16 low body beats GT3: '+chiron.low+' vs '+gt3.low);
 assert.ok(elantra.mid>gt3.mid+.1,'Elantra mid crackle vs GT3 top: '+elantra.mid+' vs '+gt3.mid);
 // Volume boost 200 % increases rendered loudness without clipping.
 const boosted=renderVehicle('m340i',{room:'street',boost:2});
 const baseRms=renderVehicle('m340i').stats.rms;
 assert.ok(boosted.stats.rms>baseRms*1.5,'boost raises RMS '+baseRms+'→'+boosted.stats.rms);
 assert.ok(boosted.stats.peak<=1&&boosted.stats.nan===0);
 // Room ambience (tunnel) changes the rendered tail after the exhaust source without breaking continuity.
 const dry=renderVehicle('m340i',{room:'off'}),wet=renderVehicle('m340i',{room:'tunnel'});
 let diff=0;for(let i=0;i<wet.wav.length;i++)diff+=(wet.wav[i]-dry.wav[i])**2;
 const diffRms=Math.sqrt(diff/wet.wav.length);
 assert.ok(diffRms>.0005,'tunnel room adds an audible wet tail: '+diffRms);
 assert.ok(wet.stats.maxJump<.35&&wet.stats.nan===0,'room tail stays smooth');
});

// ===================== v3.11.0 bug-fix wiring & hidden-bug audit =====================
test('v3.11 bug fixes are wired: lift-off volume floor, fuel-cut input, audio resume/room graph, pedal cleanup, no raw storage write',()=>{
 const lab=src('src/useEngineLab.js'),audio=src('src/audio.js'),pedal=src('src/useMomentaryPedal.js'),wb=src('src/Workbench.jsx'),tw=src('src/TuningWorkshop.jsx');
 // Lift-off must not collapse the master volume (v3.10 bug: .30+.70*sqrt(throttle) → -10 dB on release).
 assert.ok(!lab.includes('.30+.70*Math.sqrt'),'old lift-off volume collapse removed');
 assert.ok(lab.includes('.78+.22*Math.sqrt'),'v3.11 volume floor');
 assert.ok(lab.includes('electricFactor'),'electric factor still declared before use');
 assert.ok(lab.includes('audioTelemetryInput(s,c,curSpec)')&&lab.includes('const curSpec=getSpec(c.engine)'),'v3.13: telemetry is mapped with the current engine spec into the audio player');
 assert.ok(lab.includes('vehicleId:selectedVehicle?.id')&&lab.includes('exhaustRoom,exhaustBoost'),'hook state includes vehicle and space settings');
 assert.ok(lab.includes('audioActive({ignition:power.phase!==\'off\'||power.rpm>0,power,engine,vehicle})'),'volume gate uses the same hybrid-aware gate as the tick');
 assert.ok(!lab.includes("localStorage.setItem('engine-lab-graphics'"),'duplicate raw localStorage write removed (storage is handled by graphicsModel try/catch)');
 assert.ok(lab.includes('exhaustCharacterId')&&lab.includes('setExhaustRoom')&&lab.includes('setExhaustBoost'));
 // audio.js: new layers, convolver room, resume handling and bounded bursts.
 for(const token of ['lowBodyFilter','howlFilter','overrunFilter','reverbSend','createConvolver','makeRoomImpulse','setRoom','resumeIfNeeded','visibilitychange','makeup','shiftCutEvent','scheduleBurble','emitBurst','richExhaustHarmonics'])assert.ok(audio.includes(token),'audio.js missing '+token);
 assert.ok(audio.includes('this.exhaustBus.gain,p.running?.82+.18*p.load:0'),'steady bands gate to running combustion');
 assert.ok(audio.includes('Math.max(.05,len-duration-.1)'),'burst noise offset cannot run past the 2 s buffer');
 assert.ok(audio.includes('onstatechange')&&audio.includes('dispose()')&&audio.includes("removeEventListener('visibilitychange'"),'context state and listener cleanup');
 // Pedal: release on unmount + context menu guard + primary pointer only.
 assert.ok(pedal.includes('releaseRef')&&pedal.includes('()=>()=>{if(active.current!==null)'),'pedal releases when unmounted while pressed');
 assert.ok(pedal.includes('onContextMenu')&&pedal.includes('e.isPrimary===false'));
 // v3.16.0: exhaust room/boost controls moved from settings to the Lab Tuning Workshop tab.
 assert.ok(tw.includes("t('sound.room')")&&tw.includes('lab.setExhaustRoom(e.target.value)')&&tw.includes("['off','street','tunnel','dyno']"));
 assert.ok(tw.includes("t('sound.boost')")&&tw.includes('lab.setExhaustBoost(+e.target.value)')&&tw.includes('lab.exhaustCharacterId'));
 assert.ok(wb.includes("t('tuning.movedNote')")&&!wb.includes('className="exhaustTuning"'),'settings dialog points to the Tuning Workshop instead of duplicating exhaust controls');
 // Translations complete in both languages.
 for(const lang of ['en','ko'])for(const k of ['sound.room','sound.room.off','sound.room.street','sound.room.tunnel','sound.room.dyno','sound.boost','sound.characterNote',...STOCK.map(id=>'sound.character.'+id)])assert.ok(STRINGS[lang][k]&&STRINGS[lang][k].length>1,lang+' '+k);
 assert.ok(translate('en','app.subtitle').includes('V3.20')&&translate('ko','app.subtitle').includes('V3.20'));
});

test('v3.11 version metadata is bumped to 3.11.0 with matching subtitle',()=>{
 const pkg=JSON.parse(src('package.json'));
 assert.equal(pkg.version,'3.20.0');
 const lock=JSON.parse(src('package-lock.json'));
 assert.equal(lock.version,'3.20.0');assert.equal(lock.packages[''].version,'3.20.0');
 const en=src('src/ui/i18n/en.js'),ko=src('src/ui/i18n/ko.js');assert.ok(en.includes('V3.20')&&ko.includes('V3.20'));
});
