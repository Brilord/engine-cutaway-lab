import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune} from '../src/core/sim/bench.js';
import {HYBRID_PRESETS} from '../src/core/drivetrain/hybridPresets.js';
import {vehicleSpec} from '../src/core/drivetrain/vehicle.js';
import {gearCount,gearRatio,reverseRatio,speedAtRPM} from '../src/core/drivetrain/transmission.js';
import {findVehicle,vehicleEngine,VEHICLE_PROFILES,EV_VEHICLE_PROFILES} from '../src/core/data/vehicleProfiles.js';
import {CATALOG} from '../src/core/data/powertrainCatalog.js';
import {runPowertrainChecks} from '../src/core/analysis/powertrainChecks.js';
import {runTopSpeedBenchmark,runVehicleBenchmark,runCruiseBenchmark,runBrakeBenchmark} from '../src/core/analysis/vehicleBenchmark.js';
import {runDrag} from '../src/core/analysis/drag.js';
import {audioParams,audioActive,audioTelemetryInput} from '../src/audioModel.js';
import {EV_SOC,evMotorCurve} from '../src/core/drivetrain/ev.js';
import {readSrc,readRoot} from './source-reader.js';

const src=p=>readSrc(p);
const root=p=>readRoot(p);
const E=id=>ENGINES.find(e=>e.id===id);
const PRIUS=findVehicle('prius-le'),PRIUS_ENGINE=vehicleEngine(PRIUS);
const HYBRIDS=[...ENGINES.filter(e=>e.hybrid).map(e=>({id:e.id,engine:e,spec:getSpec(e),vehicleProfile:null})),{id:'prius-le',engine:PRIUS_ENGINE,spec:getSpec(PRIUS_ENGINE),vehicleProfile:PRIUS}];
const EVS=EV_VEHICLE_PROFILES.map(p=>{const engine=vehicleEngine(p);return {id:p.id,profile:p,engine,spec:getSpec(engine)};});
function cfg(engine,overrides={}){const spec=getSpec(engine);return {engine,ignition:true,selector:'D',targetRPM:spec.maxRPM,throttle:1,brake:0,mode:'auto',load:.2,turboType:'none',boostLimit:0,tune:{...defaultTune(),payloadKg:engine.vehicleProfile?75:0},...overrides};}
const run=(s,c,n)=>{for(let i=0;i<n;i++)s=stepSimulation(s,c,.01);return s;};

// ===================== v3.19.0 hybrid stepped gearboxes =====================
test('v3.18 hybrids: all 8 hybrid powertrains use stepped multi-speed gearboxes (no e-CVT, no 1-speed electric)',()=>{
 assert.equal(HYMIDS_COUNT(),9);
 for(const {id,engine,spec,vehicleProfile} of HYBRIDS){
  const v=vehicleSpec(spec,!!engine.hybrid,vehicleProfile?75:0),n=gearCount(v);
  assert.ok(n>=5,id+' gear count '+n);
  assert.ok(v.gears.every((r,i)=>r>0&&(i===0||r<v.gears[i-1])),id+' ratios descending');
  assert.ok(!v.transmission.bench,id+' road gearbox');
  for(const kind of ['ecvt','electric'])assert.notEqual(v.transmission.kind,kind,id+' kind '+kind);
  assert.ok(!/e-cvt|single-speed electric/i.test(v.transmission.label),id+' label '+v.transmission.label);
  if(engine.hybrid){
   assert.ok(n>=6,id+' stepped hybrid');
   assert.ok(Math.abs(speedAtRPM(v.motorMaxRPM,n,v)-v.transmission.designKmh)<.6,id+' top gear design speed');
   assert.ok(gearRatio(2,v)<gearRatio(1,v),id+' real steps');
  }else{
   assert.equal(n,6,id+' 6-speed hybrid automatic');
   assert.ok(Math.abs(speedAtRPM(spec.maxRPM,n,v)-190)<1.5,id+' Prius top gear ~190 km/h at redline');
   assert.equal(v.transmission.label,'6-speed hybrid automatic');
  }
 }
 // every catalog vehicle (ICE, hybrid, EV) is free of e-CVT / 1-speed-electric kinds
 for(const item of CATALOG.filter(x=>x.kind==='vehicles')){
  const v=vehicleSpec(item.spec,!!item.engine.hybrid,75);
  assert.notEqual(v.transmission.kind,'ecvt',item.id);assert.notEqual(v.transmission.kind,'electric',item.id);
 }
 const presets=src('core/drivetrain/transmissionPresets.js');
 assert.ok(!presets.includes("'ecvt'")&&!presets.includes("kind:'electric'"));
});

function HYMIDS_COUNT(){return HYBRID_PRESETS.length+1;}

test('v3.18 hybrids: WOT in D shifts up through multiple gears and the motor/engine speed drops on upshift',()=>{
 for(const {id,engine,spec} of HYBRIDS){
  const c=cfg(engine),v=vehicleSpec(spec,!!engine.hybrid,engine.vehicleProfile?75:0);
  let s=initialSimulation(engine),prevGear=1,prevShaft=0,prevRpm=0,gears=new Set([1]),shaftDrops=0,rpmDrops=0,shiftCount=0;
  for(let i=0;i<1200;i++){
   prevShaft=s.vehicle.shaftRPM;prevRpm=s.power.rpm;
   s=stepSimulation(s,c,.01);gears.add(s.vehicle.gear);
   if(s.vehicle.gear>prevGear){
    shiftCount++;
    if(s.vehicle.shaftRPM<prevShaft*.85)shaftDrops++;
    if(s.power.rpm<prevRpm-10)rpmDrops++;
   }
   prevGear=s.vehicle.gear;
  }
  assert.ok(gears.size>=3,id+' visits multiple gears: '+[...gears].join(','));
  assert.ok(shiftCount>=2,id+' shifted '+shiftCount+' times');
  assert.ok(shaftDrops>=1,id+' shaft RPM drops on upshift');
  if(id==='prius-le')assert.ok(rpmDrops>=1,id+' engine RPM drops on upshift (converter follows gear)');
  assert.ok(s.vehicle.speed>20,id+' still accelerates');
  assert.ok(gearCount(v)>=5);
 }
});

test('v3.18 hybrids: manual M mode shifts up and down with over-rev protection; R uses first gear',()=>{
 for(const id of ['hybrid','hybrid_v8','prius-le']){
  const H=HYBRIDS.find(x=>x.id===id),engine=H.engine,spec=H.spec,v=vehicleSpec(spec,!!engine.hybrid,H.vehicleProfile?75:0);
  const c=cfg(engine,{selector:'M',throttle:1,brake:0});
  let s=run(initialSimulation(engine),c,100);
  const g1=s.vehicle.gear;
  s={...s,vehicle:{...s.vehicle,shiftRequest:1}};s=run(s,c,100);
  const g2=s.vehicle.gear;
  assert.equal(g2,g1+1,id+' manual upshift '+g1+'→'+g2);
  // slow down so a downshift stays below redline, then request −1
  s=run(s,{...c,throttle:0,brake:.5},80);
  s={...s,vehicle:{...s.vehicle,shiftRequest:-1}};s=run(s,c,100);
  assert.equal(s.vehicle.gear,g1,id+' manual downshift '+g2+'→'+s.vehicle.gear);
  assert.ok(s.power.rpm<=(engine.hybrid?v.motorMaxRPM:spec.maxRPM)+1e-6,id+' over-rev protection');
  // reverse uses the first gear reduction and is limited to 20 km/h
  assert.equal(reverseRatio(v),gearRatio(1,v),id+' reverse ratio = first gear');
  const rv=run(initialSimulation(engine),cfg(engine,{selector:'R'}),400);
  assert.ok(rv.vehicle.speed<0&&Math.abs(rv.vehicle.speed*3.6)<=20.05,id+' reverse speed '+(rv.vehicle.speed*3.6).toFixed(1));
  assert.equal(rv.vehicle.gear,1,id+' reverse gear 1');
 }
});

test('v3.18 smoothness: launch, upshift hand-off and lift-off regen are slew-limited (no torque jolts)',()=>{
 for(const {id,engine} of HYBRIDS.filter(h=>!h.spec?.hybridProfile?.parallel)){
  const c=cfg(engine);let s=initialSimulation(engine),prevA=0,maxJerk=0,maxShiftJerk=0,prevShift=0;
  for(let i=0;i<1200;i++){
   const wasShift=prevShift>0||s.vehicle.shiftTime>0;
   s=stepSimulation(s,c,.01);
   const j=Math.abs(s.vehicle.acceleration-prevA);
   maxJerk=Math.max(maxJerk,j);if(wasShift||s.vehicle.shiftTime>0)maxShiftJerk=Math.max(maxShiftJerk,j);
   prevA=s.vehicle.acceleration;prevShift=s.vehicle.shiftTime;
  }
  assert.ok(maxJerk<2.6,id+' max acceleration step '+maxJerk.toFixed(2)+' m/s² per 10 ms');
  assert.ok(maxShiftJerk<1.3,id+' shift hand-off jerk '+maxShiftJerk.toFixed(2));
 }
 for(const {id,engine} of EVS){
  const c=cfg(engine);let s=initialSimulation(engine),prevA=0,maxJerk=0;
  for(let i=0;i<600;i++){s=stepSimulation(s,c,.01);const j=Math.abs(s.vehicle.acceleration-prevA);maxJerk=Math.max(maxJerk,j);prevA=s.vehicle.acceleration;}
  assert.ok(maxJerk<1.2,id+' EV launch jerk '+maxJerk.toFixed(2));
  // lift-off regen fades in over ~200 ms (240 ms pedal release)
  s=run(initialSimulation(engine),c,500);prevA=s.vehicle.acceleration;let liftJerk=0;
  for(let i=0;i<60;i++){s=stepSimulation(s,{...c,throttle:Math.max(0,1-(i+1)/24)},.01);liftJerk=Math.max(liftJerk,Math.abs(s.vehicle.acceleration-prevA));prevA=s.vehicle.acceleration;}
  assert.ok(liftJerk<.5,id+' lift-off regen jerk '+liftJerk.toFixed(2));
  assert.ok(s.vehicle.regenKW>0,id+' lift-off recovers energy');
 }
 const veh=src('core/drivetrain/vehicle.js');
 for(const token of ['motorRamp','shiftEase','regenEase','easeRate=dt/.09','rampRate=dt/.16','regenEase+dt/.2'])assert.ok(veh.includes(token),'vehicle.js smoothing token '+token);
 assert.ok(veh.includes('motorRamp:elecDrive?motorRamp:1'),'smoothing stays on electric drive only (ICE calibrations unchanged)');
});

// ===================== v3.19.0 pure EVs (Tesla-style) =====================
test('v3.18 EV: Model 3 Performance and Model S Plaid are catalog stock EVs with 1-speed direct drive',()=>{
 assert.equal(EVS.length,2);
 const keys=CATALOG.filter(x=>x.kind==='vehicles').map(x=>x.key);
 assert.ok(keys.includes('vehicle:tesla-m3p')&&keys.includes('vehicle:tesla-ms-plaid'));
 assert.equal(CATALOG.length,53);
 const m3=EVS.find(x=>x.id==='tesla-m3p'),plaid=EVS.find(x=>x.id==='tesla-ms-plaid');
 assert.equal(m3.spec.fuel,'Electric');assert.equal(m3.profile.evProfile.batteryKWh,75);assert.equal(m3.profile.evProfile.motorKW,380);
 assert.equal(plaid.profile.evProfile.batteryKWh,100);assert.equal(plaid.profile.evProfile.motorKW,760);
 for(const {id,engine,spec,profile} of EVS){
  const v=vehicleSpec(spec,false,75);
  assert.equal(spec.evProfile.motorMaxRPM,spec.maxRPM,id);
  assert.equal(gearCount(v),1,id+' single-speed');
  assert.equal(v.transmission.kind,'ev',id);
  assert.ok(v.transmission.label.includes('1-speed direct drive (EV)'),id+' label '+v.transmission.label);
  assert.equal(v.layout,'AWD');assert.equal(v.ev,true);assert.equal(engine.ev,true);
  assert.ok(profile.peakKW/0.745699872>500,id+' power class');
  assert.ok(spec.cylinders===0&&spec.liters===0,id+' no cylinders');
 }
});

test('v3.18 EV: pure electric physics — no fuel/combustion, battery limiting, regen, powertrain checks',()=>{
 for(const {id,engine,spec,profile} of EVS){
  const c=cfg(engine),v=vehicleSpec(spec,false,75);
  let s=initialSimulation(engine);
  assert.equal(s.power.soc,90,id+' starts charged');
  let maxMotor=0,maxRegen=0,minSoc=s.power.soc,steps=0;
  for(let i=0;i<800;i++){
   const prevSoc=s.power.soc;s=stepSimulation(s,c,.01);steps++;
   const x=s.power;
   assert.equal(x.combustion,false,id+' no combustion');
   assert.equal(x.generatorKW,0,id+' no generator');
   assert.equal(s.rates.fuelLph,0,id+' no fuel');assert.equal(s.meter.fuelL,0,id);
   assert.equal(s.bench.co2,0,id+' zero CO2');
   assert.equal(s.vehicle.driveForce>0,s.vehicle.wheelKW>0,id+' force/wheel');
   assert.ok(s.vehicle.wheelKW<=x.motorAvailableKW*v.efficiency+1e-4,id+' wheel ≤ motor capability');
   assert.ok(Math.abs(x.batteryKW-(x.motorKW/.9-x.regenKW))<1e-6,id+' DC bus accounting');
   assert.ok(x.motorKW<=x.motorAvailableKW+1e-9&&x.motorKW<=Math.max(0,prevSoc-2)*profile.evProfile.batteryKWh*.01*3600/.01/1000+.01,id+' discharge limited');
   maxMotor=Math.max(maxMotor,x.motorKW);minSoc=Math.min(minSoc,x.soc);
  }
  assert.ok(maxMotor>profile.evProfile.motorKW*.4,id+' motor delivers '+maxMotor.toFixed(0)+' kW');
  assert.ok(minSoc<s.power.soc+20&&minSoc<90,id+' battery drains');
  const socAfterDrive=s.power.soc;
  // brake: strong regen recovers energy into the pack
  for(let i=0;i<400;i++){s=stepSimulation(s,{...c,throttle:0,brake:.6},.01);maxRegen=Math.max(maxRegen,s.vehicle.regenKW);}
  assert.ok(maxRegen>30,id+' regen power '+maxRegen.toFixed(0)+' kW');
  assert.ok(s.vehicle.regenEnergy>0,id+' regen energy');
  assert.ok(s.power.soc>socAfterDrive,id+' braking charges the battery '+socAfterDrive.toFixed(2)+'→'+s.power.soc.toFixed(2));
  assert.ok(s.power.soc>=2&&s.power.soc<=100,id+' SOC guard');
  // battery reserve floor
  let low={...initialSimulation(engine),power:{...initialSimulation(engine).power,soc:2.2}};
  low=run(low,cfg(engine,{throttle:1}),600);
  assert.ok(low.power.soc>=2&&low.power.motorKW>=0,id+' reserve floor holds');
  // full deterministic powertrain check suite
  const pc=runPowertrainChecks(engine);
  assert.equal(pc.passed,pc.total,id+' checks: '+pc.checks.filter(x=>!x.pass).map(x=>x.label).join(', '));
  assert.ok(pc.peakKW>100&&pc.regenWh>0,id+' peak '+pc.peakKW.toFixed(0)+' kW, regen '+pc.regenWh.toFixed(0)+' Wh');
 }
});

test('v3.18 EV: acceleration, top speed, braking, cruise energy, drag and motor curve are realistic',()=>{
 const targets={'tesla-m3p':[2.9,3.6],'tesla-ms-plaid':[1.9,2.6]};
 for(const {id,engine,spec,profile} of EVS){
  const b=runVehicleBenchmark(profile,75);
  assert.ok(b.seconds>targets[id][0]&&b.seconds<targets[id][1],id+' 0–100 '+b.seconds.toFixed(2)+' s');
  const t=runTopSpeedBenchmark(profile,75);
  assert.ok(t.stable&&Math.abs(t.errorPercent)<1,id+' top speed '+t.finalSpeed.toFixed(1)+' km/h err '+t.errorPercent.toFixed(2)+'%');
  assert.ok(t.maximum<=t.target+.01&&t.gearMax===1&&t.health>=99&&t.peakCoolant<110,id+' top run');
  const br=runBrakeBenchmark(profile,75);
  assert.ok(br.distance>20&&br.distance<50&&br.regenWh>0,id+' brake '+br.distance.toFixed(1)+' m, regen '+br.regenWh.toFixed(0)+' Wh');
  const cr=runCruiseBenchmark(profile,75,120.7008);
  assert.equal(cr.fuelLph,0);assert.equal(cr.mpg,null);assert.ok(cr.kwhPer100>12&&cr.kwhPer100<26,id+' cruise '+cr.kwhPer100.toFixed(1)+' kWh/100km');
  const d=runDrag('vehicle:'+id);
  assert.equal(d.valid,true,id+' drag');assert.ok(d.zeroTo100>1.8&&d.zeroTo100<4,id+' drag 0–100 '+d.zeroTo100);
  assert.ok(d.quarterSeconds>8&&d.quarterSeconds<14,id+' ¼ mile '+d.quarterSeconds);
  const curve=evMotorCurve(profile.evProfile);
  assert.ok(curve.length>=20&&Math.max(...curve.map(p=>p.kw))>spec.evProfile.motorKW*.95,id+' motor curve');
  assert.ok(Math.max(...curve.map(p=>p.torque))<=profile.peakNm+1e-6,id+' torque cap');
 }
});

test('v3.18 EV: compare summary and 3D stage support pure EVs without combustion FX',()=>{
 const cat=CATALOG.find(x=>x.key==='vehicle:tesla-m3p');
 assert.equal(cat.spec.fuel,'Electric');assert.ok(cat.engine.ev);
 const scene=src('scene.js'),hy=src('hybridScene.js'),stage=src('EngineStage.jsx'),wb=src('Workbench.jsx'),cmp=src('CompareDialog.jsx'),show=src('Showroom.jsx');
 for(const token of ['if(engine.ev)','buildEv','updateEv','this.ev=null'])assert.ok(scene.includes(token),'scene.js EV token '+token);
 assert.ok(hy.includes('export function buildEv')&&hy.includes('export function updateEv'));
 assert.ok(scene.indexOf('if(engine.ev)')<scene.indexOf('this.systems=buildSystems(this.root,span,engine)'),'EV returns before engine/FX builders');
 for(const token of ['spec.evProfile','Electric ·','!spec.evProfile&&tune.labels','spec.evProfile?`${(paused?0:output.kw).toFixed(1)} kW'])assert.ok(stage.includes(token),'EngineStage EV token '+token);
 assert.ok(wb.includes('!lab.spec.evProfile&&<Section title={t(\'eng.combustion\')')&&wb.includes('ev={!!lab.engine.ev}'),'Workbench EV panels');
 assert.ok(cmp.includes('whPerKm')&&cmp.includes('kWh/100km'),'compare EV energy row');
 assert.ok(show.includes('tesla-m3p')&&show.includes('tesla-ms-plaid')&&show.includes('1-speed EV'),'showroom EV cards');
 const i18n=src('ui/i18n/en.js')+src('ui/i18n/ko.js');
 for(const k of ["'ev.title'","'ev.desc'","'ev.hud.aria'","'phase.ev'","'spec.electric'"])assert.ok(i18n.includes(k),'EV i18n key '+k);
});

// ===================== v3.19.0 quieter electric motor audio =====================
const OLD={standby:.18,max:.18+.34,assist:.085}; // v3.17.0 evHumGain floor / full-load ceiling, combustion assist
const whineRms=gain=>gain*Math.sqrt(1/3+1/2); // sawtooth (1/√3) + sine (1/√2) at unit gain
const whinePeak=gain=>gain*2;
const db=a=>20*Math.log10(a);

test('v3.18 audio: electric motor / inverter whine is >12 dB quieter than v3.17 but still softly audible',()=>{
 const h=E('hybrid');
 const standby=audioParams({engine:h,rpm:0,throttle:0,combustion:false,motorKW:0,motorRPM:0,regenKW:0});
 const loaded=audioParams({engine:h,rpm:0,throttle:.8,combustion:false,motorKW:45,motorRPM:9000,regenKW:0});
 // new gains stay inside the soft ceiling and remain > 0 (not dead mute)
 assert.ok(standby.evHumGain>=.002&&standby.evHumGain<=.02,'standby evHumGain '+standby.evHumGain);
 assert.ok(standby.motorWhineGain>=.002&&standby.motorWhineGain<=.02,'standby motorWhineGain '+standby.motorWhineGain);
 assert.ok(loaded.evHumGain>.005&&loaded.motorWhineGain<=.02,'loaded gain '+loaded.motorWhineGain);
 assert.equal(standby.motorWhineHz,92);assert.ok(loaded.motorWhineHz>92);
 // before / after comparison (v3.17 formula vs v3.18 formula, same motor state)
 const oldStandby=OLD.standby,oldLoaded=OLD.standby+.34*Math.min(1,45/55);
 const dStandby=db(oldStandby/standby.motorWhineGain),dLoaded=db(oldLoaded/loaded.motorWhineGain);
 assert.ok(dStandby>=12,'standby whine reduction '+dStandby.toFixed(1)+' dB');
 assert.ok(dLoaded>=12,'loaded whine reduction '+dLoaded.toFixed(1)+' dB');
 assert.ok(whineRms(loaded.motorWhineGain)<whineRms(oldLoaded)*.25,'RMS layer drops by ≥12 dB: '+whineRms(loaded.motorWhineGain).toFixed(4)+' vs '+whineRms(oldLoaded).toFixed(4));
 assert.ok(whinePeak(loaded.motorWhineGain)<.2&&whinePeak(oldLoaded)>whinePeak(loaded.motorWhineGain)*4,'peak layer '+whinePeak(loaded.motorWhineGain).toFixed(3)+' vs '+whinePeak(oldLoaded).toFixed(3));
 // combustion running: the motor layer is only a faint assist now (was 0.085)
 const running=audioParams({engine:h,rpm:2500,throttle:.8,load:.8,combustion:true,motorKW:45,motorRPM:9000});
 assert.ok(running.motorWhineGain>0&&running.motorWhineGain<=.005,'combustion assist whine '+running.motorWhineGain);
 assert.ok(running.exhaustGain>.8&&running.punchGain>0&&running.growlGain>0,'ICE exhaust layers unchanged');
 assert.ok(db(OLD.assist/running.motorWhineGain)>=12,'combustion assist reduction '+db(OLD.assist/running.motorWhineGain).toFixed(1)+' dB');
 // pure EV at WOT: quiet but alive, no exhaust
 for(const {id,engine,spec} of EVS){
  const c=cfg(engine),s=run(initialSimulation(engine),c,150);
  const inp=audioTelemetryInput(s,c,spec),p=audioParams({...inp,engine,vehicleId:id});
  assert.equal(audioActive({ignition:true,power:s.power,engine,vehicle:s.vehicle}),true,id+' EV audioActive');
  assert.equal(p.running,false);assert.equal(p.exhaustGain,0);
  assert.ok(p.motorWhineGain>.002&&p.motorWhineGain<=.02,id+' EV WOT whine '+p.motorWhineGain);
  assert.ok(p.motorWhineHz>92,id+' EV WOT pitch rises '+p.motorWhineHz);
 }
 // darker filter and slower smoothing (no pitch/gain jolts on gear shifts)
 const audio=src('audio.js'),params=src('audio/model/params.js');
 assert.ok(audio.includes('smooth(this.motorOsc.frequency,Math.max(1,p.motorWhineHz),ctx,.18)'));
 assert.ok(audio.includes('smooth(this.motorFilter.frequency,Math.max(420,p.motorWhineHz*2+420),ctx,.2)'));
 assert.ok(audio.includes('smooth(this.motorGain.gain,p.motorWhineGain,ctx,.2)'));
 assert.ok(params.includes('ELECTRIC_NOISE.evStandby+ELECTRIC_NOISE.evLoad*clamp(motorPower/55,0,1)')&&params.includes('motorPower/70,0,1)*ELECTRIC_NOISE.combustionAssist'));
});

test('v3.18 metadata: version 3.19.0, changelog, README, architecture and catalog counts',()=>{
 const pkg=JSON.parse(root('package.json')),lock=JSON.parse(root('package-lock.json'));
 assert.equal(pkg.version,'4.4.0');assert.equal(lock.version,'4.4.0');assert.equal(lock.packages[''].version,'4.4.0');
 assert.ok(root('CHANGELOG.md').includes('## v3.20.0'));assert.ok(root('README.md').includes('## V4.20'));assert.ok(root('ARCHITECTURE.md').includes('v3.20.0'));
 assert.ok(root('ARCHITECTURE.md').includes('drivetrain/ev.js'));
 const engines=CATALOG.filter(x=>x.kind==='engines').length,vehicles=CATALOG.filter(x=>x.kind==='vehicles').length;
 assert.equal(engines,42);assert.equal(vehicles,11);assert.equal(CATALOG.length,53);
 const en=root('src/ui/i18n/en.js'),ko=root('src/ui/i18n/ko.js');
 assert.ok(en.includes('V4.40')&&ko.includes('V4.40'));
});
