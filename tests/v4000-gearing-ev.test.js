// v4.0.0 — gear ratio audit + EV-specific UI + frame/memory optimization guards.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {vehicleSpec} from '../src/core/drivetrain/vehicle.js';
import {gearCount,gearRatio,speedAtRPM} from '../src/core/drivetrain/transmission.js';
import {VEHICLE_PROFILES,EV_VEHICLE_PROFILES,vehicleEngine,findVehicle} from '../src/core/data/vehicleProfiles.js';
import {transmissionProfile} from '../src/core/drivetrain/transmissionPresets.js';
import {fxBudget} from '../src/render/model/fxModel.js';
import {statusBadges} from '../src/ui/status.js';
import {TERMS} from '../src/ui/i18n/terms.js';
import {EN} from '../src/ui/i18n/en.js';
import {KO} from '../src/ui/i18n/ko.js';

const root=fileURLToPath(new URL('..',import.meta.url));
const read=p=>readFileSync(root+p,'utf8');
const src=p=>read(p.startsWith('src/')?p:'src/'+p);
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,(msg||'')+a+' != '+b);
const steps=v=>{const n=gearCount(v);return Array.from({length:n-1},(_,i)=>gearRatio(i+1,v)/gearRatio(i+2,v));};
const rpmAtKmh=(kmh,g,v)=>kmh/3.6/(2*Math.PI*v.radius)*60*gearRatio(g,v);

test('v4.0.0 stock vehicles: every gear is shorter than the one below and documented ratios match published specs',()=>{
 for(const p of [...VEHICLE_PROFILES,...EV_VEHICLE_PROFILES]){
  const v=vehicleSpec(getSpec(vehicleEngine(p)),false,0,null,p),n=gearCount(v);
  for(let g=2;g<=n;g++)assert.ok(gearRatio(g,v)<gearRatio(g-1,v),p.id+' gear '+g);
  const s=steps(v);
  // GM/Ford/ZF 8–10 speed automatics and the 812's DCT legitimately have steps near 1.08; nothing may collapse below it.
  for(const st of s)assert.ok(st>=1.07,p.id+' step '+st.toFixed(3));
 }
 const el=vehicleSpec(getSpec(vehicleEngine(findVehicle('elantra-n'))));
 assert.deepEqual(el.gears.map(x=>+x.toFixed(4)),[3.714,2.261,1.5527,1.1577,.927,.767,.6271,.4985]);
 near(gearRatio(1,el),3.714*3.8,1e-9); near(gearRatio(3,el),2.174*2.714,1e-9); near(gearRatio(7,el),.878*2.714,1e-9); near(gearRatio(8,el),.698*2.714,1e-9);
 near(speedAtRPM(6750,8,el),439.3,1);
 const gt=findVehicle('gt3-992'),gtv=vehicleSpec(getSpec(vehicleEngine(gt)));
 assert.equal(gt.transmission.finalDrive,4.54);
 near(speedAtRPM(9000,7,gtv),321.4,.5); assert.ok(speedAtRPM(9000,7,gtv)>318&&speedAtRPM(9000,7,gtv)<324);
 assert.deepEqual(gt.transmission.ratios,[3.75,2.38,1.72,1.34,1.11,.96,.84]);
 const g70=findVehicle('g70-33t'),gv=vehicleSpec(getSpec(vehicleEngine(g70)));
 assert.equal(g70.transmission.finalDrive,3.538);
 assert.deepEqual(g70.transmission.ratios,[3.665,2.396,1.61,1.19,1,.826,.643,.556]);
 near(speedAtRPM(6800,8,gv),430.8,.5);
 const fox=findVehicle('mustang-gt'),fv=vehicleSpec(getSpec(vehicleEngine(fox)));
 assert.equal(fox.transmission.finalDrive,3.55); assert.equal(gearCount(fv),10); assert.ok(steps(fv).every(x=>x>=1.08));
 const rx=vehicleSpec(getSpec(vehicleEngine(findVehicle('rx7-fd'))));
 assert.deepEqual(Array.from(rx.gears),Array.from(findVehicle('rx7-fd').transmission.ratios));
 const f8=vehicleSpec(getSpec(vehicleEngine(findVehicle('ferrari-812'))));
 assert.equal(findVehicle('ferrari-812').transmission.finalDrive,4.375); assert.ok(steps(f8).every(x=>x>=1.22));
});

test('v4.0.0 generic engine gearboxes: progressive steps, real overdrives and realistic final drives/cruise rpm',()=>{
 const road=['single','two250','i2','i3','i4','i5','i6','v6','v8c','v8f','diesel4','diesel6','ethanol4','lpg4','boxer4','boxer6','v10','v12','w16','rotary','truck13','hydrogen4'];
 const seen={};
 for(const id of road){
  const e=ENGINES.find(x=>x.id===id),s=getSpec(e),v=vehicleSpec(s),n=gearCount(v);
  assert.ok(v.gears.every((r,i)=>r>0&&(i===0||r<v.gears[i-1])),id+' monotonic');
  assert.ok(v.gears[n-1]<1,id+' top gear is an overdrive'); assert.ok(v.gears[n-1]<=.82,id+' top overdrive ratio');
  for(const st of steps(v))assert.ok(st>=1.19,id+' step '+st.toFixed(3));
  const moto=id==='single'||id==='two250'||id==='i2';
  if(moto){assert.ok(v.finalDrive>5.5&&v.finalDrive<9,id+' combined chain/primary reduction '+v.finalDrive);}
  else{assert.ok(v.finalDrive>2.4&&v.finalDrive<5,id+' final drive '+v.finalDrive);}
  const rpm=rpmAtKmh(100,n,v),pct=100*rpm/s.maxRPM;
  assert.ok(rpm>=1200&&rpm<=(moto?6000:4500),id+' 100 km/h top-gear rpm '+rpm); assert.ok(pct<=70,id+' cruise share '+pct);
  seen[id]={fd:v.finalDrive,rpm,steps:steps(v)};
 }
 near(seen.i4.fd,4.210,.002); near(seen.i6.fd,3.776,.002); near(seen.v8c.fd,3.465,.002); near(seen.v12.fd,3.675,.002);
 near(seen.w16.fd,2.621,.002); near(seen.diesel4.fd,3.314,.002); near(seen.rotary.fd,3.927,.002); near(seen.truck13.fd,3.757,.002);
 near(seen.i4.rpm,2373,1); near(seen.v12.rpm,1889,1); near(seen.rotary.rpm,2278,1); near(seen.truck13.rpm,1533,1); near(seen.single.rpm,5143,1);
 assert.ok(seen.truck13.steps.every(x=>x>=1.29),'12-speed truck progressive');
 // stepped hybrids shift on the motor redline and stay below 65 % at 100 km/h
 for(const id of ['hybrid','hybrid_i3','hybrid_i4_25','hybrid_diesel','hybrid_v6','hybrid_v8','hybrid_truck']){
  const e=ENGINES.find(x=>x.id===id),s=getSpec(e),v=vehicleSpec(s,true),n=gearCount(v),red=s.hybridProfile.motorMaxRPM;
  near(speedAtRPM(red,n,v),v.transmission.designKmh,1e-6);
  for(const st of steps(v))assert.ok(st>=1.19,id+' hybrid step '+st.toFixed(3));
  assert.ok(v.gears[n-1]<1,id+' hybrid overdrive');
  const rpm=rpmAtKmh(100,n,v); assert.ok(rpm<=.65*red+1,id+' motor cruise '+rpm+' / '+red);
 }
 // preset table itself: no road preset has a step below 1.19 and every multi-speed road top gear is an overdrive
 const sample=getSpec(ENGINES.find(x=>x.id==='i4'));
 for(const [id,e] of ENGINES.entries()){
  const p=getSpec(e);if(['marine100','radial9'].includes(e.id)||/^(f1_|bike_)/.test(e.id))continue; // v4.2.0 motorsport boxes are covered by tests/v4100-fuel-f1-bikes.test.js
  const tr=transmissionProfile(p,0.32,e.hybrid?p.hybridProfile:null);
  const s2=tr.ratios.slice(1).map((r,i)=>tr.ratios[i]/r);
  assert.ok(s2.every(x=>x>=1.19),e.id+' preset step '+s2.map(x=>x.toFixed(3)).join(','));
  assert.ok(tr.ratios.at(-1)<1,e.id+' preset overdrive');
 }
 assert.ok(sample.maxRPM===7000);
});

test('v4.0.0 EV UI: EV wording, quick tip, battery badge and 808-key i18n parity',()=>{
 for(const k of ['ev.powerOn','ev.powerOff','ev.powerOnShort','ev.powerOffShort','ev.state.off','pedal.powerToDrive','tips.2.ev','badge.battery','badge.battery.ok','badge.battery.low']){
  assert.ok(EN[k]&&KO[k],'missing '+k);
 }
 assert.equal(EN['ev.powerOn'],'Power on'); assert.equal(EN['ev.powerOff'],'Power off');
 assert.equal(EN['pedal.powerToDrive'],'TAP POWER TO DRIVE'); assert.equal(KO['pedal.powerToDrive'],'전원 켜고 밟기');
 assert.equal(Object.keys(EN).length,1012); assert.deepEqual(Object.keys(EN).sort(),Object.keys(KO).sort());
 assert.ok(TERMS.battery&&TERMS.battery.ko[1].length>15);
 const acc=src('features/engine/Accelerator.jsx');
 assert.ok(acc.includes('ev=false')&&acc.includes("t(ev?'pedal.powerToDrive':'pedal.startToRev')"));
 const wb=src('app/Workbench.jsx');
 assert.ok(wb.includes("lab.engine.ev?t(lab.ignition?'ev.powerOff':'ev.powerOn')"));
 assert.ok(wb.includes("lab.ignition?'ev.powerOffShort':'ev.powerOnShort'")&&wb.includes("lab.power.phase==='ev'?'phase.ev':'ev.state.off'"));
 assert.ok(wb.includes('ev={!!lab.engine.ev}'));
 assert.ok(src('features/drive/Pedals.jsx').includes('ev={!!lab.engine.ev}'));
 const st=src('features/stage/EngineStage.jsx');
 assert.ok(st.includes("power.phase==='off'&&spec.evProfile?t('ev.state.off')")&&st.includes('<QuickGuide ev={!!spec.evProfile}/>'));
 assert.ok(src('features/shared/UiWidgets.jsx').includes("i===2&&ev?t('tips.2.ev'):t('tips.'+i)"));
 const ev=statusBadges({spec:{coolingType:'liquid',fuel:'Electric',evProfile:{batteryKWh:75}},bench:{coolant:60,thermal:{blockTemp:65}},power:{combustion:false,phase:'ev',soc:78},turbo:{boost:0},vehicle:{brakeFade:0},boostLimit:0});
 assert.deepEqual(ev.map(b=>b.id),['temp','battery','brakeFade']);
 assert.equal(ev[1].statusKey,'badge.battery.ok'); assert.equal(ev[1].value,'78%'); assert.equal(ev[1].sev,'ok');
 const low=statusBadges({spec:{evProfile:{}},bench:{coolant:60,thermal:{}},power:{soc:12},vehicle:{brakeFade:0}});
 assert.equal(low[1].statusKey,'badge.battery.low'); assert.equal(low[1].sev,'warn');
 const ice=statusBadges({spec:{coolingType:'liquid',fuel:'Gasoline'},bench:{coolant:90,thermal:{}},knock:0,power:{combustion:true},turbo:{boost:0},vehicle:{brakeFade:0},boostLimit:1});
 assert.deepEqual(ice.map(b=>b.id),['temp','knock','fuelCut','brakeFade','boost']);
});

test('v4.0.0 frame/memory optimization guards: no per-frame vector churn, static rotary bounds, shared FX budgets, context release',()=>{
 const sc=src('render/EngineScene.js');
 assert.ok(sc.includes('this._barA')&&sc.includes('this._barA2')&&sc.includes('states.length=0')&&sc.includes('this._states'));
 assert.ok(!sc.includes('new THREE.Vector3(0,st.pinY,st.pinZ)')&&!sc.includes('a.clone().add'));
 assert.ok(sc.includes('cam=camProfile(s.systemState?.tune?.camProfile)')&&sc.includes('HEAT_STOPS'));
 assert.ok(sc.includes('forceContextLoss?.()')&&sc.includes('this._states=null'));
 const rot=src('render/assemblies/rotaryScene.js');
 assert.ok(!rot.includes('epitrochoid(th)')&&!rot.includes('computeBoundingSphere();'));
 assert.ok(rot.includes('mesh.frustumCulled=false')&&rot.includes('geo.boundingSphere=new THREE.Sphere'));
 const b1=fxBudget('high'),b2=fxBudget('high');
 assert.equal(b1,b2,'shared budget object'); assert.ok(Object.isFrozen(b1)); assert.equal(fxBudget('unknown').smoke,180);
 assert.ok(!src('render/fx/effects.js').includes('const coolA=['));
 assert.ok(src('render/fx/combustionFx.js').includes('fx.palette||(fx.palette={})'));
});
