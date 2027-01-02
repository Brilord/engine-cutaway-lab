import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune} from '../src/core/sim/bench.js';
import {HYBRID_PRESETS} from '../src/core/drivetrain/hybridPresets.js';
import {vehicleSpec} from '../src/core/drivetrain/vehicle.js';
import {readSrc,readRoot} from './source-reader.js';

const src=p=>readSrc(p);
const E=id=>ENGINES.find(e=>e.id===id);
function launch(engine,{mode='auto',soc=65,seconds=20}={}){
 const spec=getSpec(engine);
 const c={engine,ignition:true,selector:'D',targetRPM:spec.maxRPM,throttle:1,brake:0,mode,load:1,turboType:'none',boostLimit:0,tune:defaultTune()};
 let s=initialSimulation(engine);s={...s,power:{...s.power,soc}};
 let t=0,t50=null,t100=null,maxWheel=0,maxMotor=0,maxGen=0,maxBattery=0,minBattery=0,peakAcc=0,v5=0;
 const steps=Math.round(seconds/.01);
 for(let i=0;i<steps;i++){
  s=stepSimulation(s,c,.01);t+=.01;const kmh=s.vehicle.speed*3.6;
  maxWheel=Math.max(maxWheel,s.vehicle.wheelKW);maxMotor=Math.max(maxMotor,s.power.motorKW);maxGen=Math.max(maxGen,s.power.generatorKW);
  maxBattery=Math.max(maxBattery,s.power.batteryKW);minBattery=Math.min(minBattery,s.power.batteryKW);peakAcc=Math.max(peakAcc,s.vehicle.acceleration);
  if(t>=4.99&&t<5.01)v5=kmh;
  if(t50===null&&kmh>=50)t50=t;if(t100===null&&kmh>=100)t100=t;
  if(t100!==null&&t>t100+.15)break;
 }
 return {t50,t100,v5,maxWheel,maxMotor,maxGen,maxBattery,minBattery,peakAcc,final:s};
}

// ===================== v3.17.0 Issue 3: hybrid powertrain power =====================
test('v3.17 hybrids: every preset carries a stronger electric drive and generator/battery supply',()=>{
 assert.equal(HYBRID_PRESETS.length,8);
 const mins={hybrid:80,hybrid_i3:60,hybrid_i4_25:120,hybrid_v6:200,hybrid_diesel:110,hybrid_v8:300,hybrid_truck:300,f1_v6t:300};
 for(const {engine,profile:p} of HYBRID_PRESETS.filter(x=>!x.profile.parallel)){
  assert.ok(p.motorKW>=mins[engine.id],engine.id+' motorKW '+p.motorKW);
  assert.ok((p.generatorKW+p.dischargeKW)*.9>=p.motorKW*.95,engine.id+' bus can feed the motor: gen '+p.generatorKW+' + dis '+p.dischargeKW+' vs motor '+p.motorKW);
  assert.ok(p.motorNm>=200&&p.motorNm>=vehicleSpec(getSpec(engine),true).motorNm,engine.id+' motor torque '+p.motorNm);
  assert.ok(p.chargeKW>0&&p.chargeTargetKW>0,'charge path intact');
 }
});

test('v3.17 hybrids: instant electric launch + combined ICE/generator and battery assist gives brisk acceleration',()=>{
 const expect={hybrid:10.4,hybrid_i3:10.4,hybrid_i4_25:8.6,hybrid_v6:7.2,hybrid_diesel:9.4,hybrid_v8:6.6};
 for(const [id,limit] of Object.entries(expect)){
  const r=launch(E(id));
  assert.ok(r.t50<4.2,id+' 0–50 km/h '+r.t50?.toFixed(2));
  assert.ok(r.t100!==null&&r.t100<limit,id+' 0–100 km/h '+r.t100?.toFixed(2)+' s (was weak before v3.17)');
  assert.ok(r.maxMotor>=minsFor(id),id+' peak motor kW '+r.maxMotor.toFixed(0));
  assert.ok(r.maxGen>0,id+' generator contributes under load');
  assert.ok(r.maxBattery>0,id+' battery assists during launch');
  assert.ok(r.peakAcc>=3.5,id+' launch acceleration '+r.peakAcc.toFixed(1)+' m/s²');
  // physical limits stay respected
  const p=getSpec(E(id)).hybridProfile;
  assert.ok(r.final.power.motorKW<=p.motorKW+1e-6&&r.final.power.generatorKW<=p.generatorKW+1e-6);
  assert.ok(r.final.power.batteryKW<=p.dischargeKW+1e-6&&r.final.power.batteryKW>=-p.chargeKW-1e-6);
  assert.ok(r.final.power.soc>=1&&r.final.power.soc<=100);
 }
 const truck=launch(E('hybrid_truck'),{seconds:8});
 assert.ok(truck.t50!==null&&truck.t50<5.5,'hybrid truck 0–50 km/h '+truck.t50?.toFixed(2));
 assert.ok(truck.v5>45,'hybrid truck speed at 5 s '+truck.v5.toFixed(1)+' km/h');
 assert.ok(truck.maxWheel>240,'hybrid truck wheel power '+truck.maxWheel.toFixed(0)+' kW');
 assert.ok(truck.peakAcc>=2.8,'hybrid truck launch '+truck.peakAcc.toFixed(1)+' m/s²');
});
function minsFor(id){return {hybrid:80,hybrid_i3:60,hybrid_i4_25:120,hybrid_v6:200,hybrid_diesel:110,hybrid_v8:300}[id];}

test('v3.17 hybrids: EV mode still runs on the battery alone and low-SOC auto charging is unchanged',()=>{
 for(const e of ENGINES.filter(x=>x.hybrid&&!getSpec(x).hybridProfile?.parallel)){
  const ev=launch(e,{mode:'ev',seconds:5});
  assert.ok(ev.maxMotor>0&&ev.maxGen===0,'EV mode: battery only for '+e.id);
  assert.ok(ev.final.vehicle.speed>3,'EV mode drives '+e.id);
  // low SOC auto charge at standstill still switches the generator on
  const spec=getSpec(e);
  const c={engine:e,ignition:true,selector:'N',targetRPM:spec.maxRPM,throttle:0,brake:0,mode:'auto',load:0,turboType:'none',boostLimit:0,tune:defaultTune()};
  let s=initialSimulation(e);s={...s,power:{...s.power,soc:28}};
  let maxGen=0,maxChargeKW=0;
  for(let i=0;i<600;i++){s=stepSimulation(s,c,.01);maxGen=Math.max(maxGen,s.power.generatorKW);maxChargeKW=Math.max(maxChargeKW,-s.power.batteryKW);}
  assert.ok(s.power.combustion&&maxGen>5&&maxChargeKW>1&&s.power.soc>28.05,e.id+' auto-charge '+maxChargeKW.toFixed(1)+' kW, SOC '+s.power.soc.toFixed(2));
 }
});

// ===================== v3.17.0 Issue 4: thumb-friendly mobile pedals =====================
test('v3.17 pedals: tall thumb-zone pads with Brake left, Accel right, top-row live feedback',()=>{
 const css=src('styles/v317-mobile.css');
 assert.ok(css.includes('.cockpitDrive{grid-template-columns:auto minmax(0,1fr) minmax(0,1.14fr);gap:8px'),'gear + brake + accel columns');
 assert.ok(css.includes('min-height:80px;height:100%;padding:8px 11px 6px;border-radius:14px;border-width:2px'),'80 px phone pads');
 assert.ok(css.includes('min-height:64px;padding:5px 8px 4px')&&css.includes('min-height:56px;padding:4px 9px 3px'),'320×480 and landscape pads');
 assert.ok(css.includes('grid-template-areas:"label pct" "icon icon"'),'label + % on the top row above the icon');
 assert.ok(css.includes('.cockpitDrive .brakePedal{border-color:#b36b6e')&&css.includes('.cockpitDrive .accelerator.compact .acceleratorPedal{border-color:#5aa389'),'distinct brake (red) vs accelerator (green) colours');
 assert.ok(css.includes('.cockpitDrive .accelerator.compact .acceleratorPedal:disabled b{display:none}'),'disabled 0 % chip does not crowd the start hint');
 assert.ok(css.includes('.cockpitDrive .brakePedal.pressed{border-color:#ffa093')&&css.includes('.cockpitDrive .accelerator.compact .acceleratorPedal.pressed{border-color:#9af2c8'),'pressed glow stays visible around the thumb');
 // CSS only enlarges the existing cockpitDrive pads (brake before accelerator in DOM order)
 const wb=src('Workbench.jsx'),drive=src('DriveControls.jsx');
 assert.ok(drive.includes('className={\'brakePedal ')&&wb.indexOf('<BrakePedal')>=0&&wb.indexOf('<BrakePedal')<wb.indexOf('<Accelerator compact'));
});

test('v3.17 pedals: absolute thumb position controls level (lower = more), with dead-zone, pointer capture and cancel guards',()=>{
 const prog=src('ui/useProgressivePedal.js'),brake=src('useMomentaryPedal.js');
 assert.ok(prog.includes('Math.abs(e.clientY - a.y) < 8')&&prog.includes('(e.clientY - top) / h'),'accelerator absolute mapping + dead-zone');
 assert.ok(prog.includes('setPointerCapture')&&prog.includes('onLostPointerCapture')&&prog.includes("addEventListener('visibilitychange'"),'capture/cancel guards kept');
 assert.ok(brake.includes('Math.abs(e.clientY-a.y)<8')&&brake.includes('(e.clientY-top)/h'),'brake absolute mapping + dead-zone');
 assert.ok(brake.includes('changeRef.current(1)'),'brake still engages full on press');
 // v3.15 progressive ramp + haptics wiring untouched
 const lab=src('useEngineLab.js');
 for(const token of ['pressPedal(st)','dragPedal(pedalRef.current,target)','releasePedal(st)','hp.step()','hp.detent()','hapticsRef.current?.tap()'])assert.ok(lab.includes(token),'ramp/haptics token '+token);
});
