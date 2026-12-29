import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ENGINES} from '../src/core/engine/engine.js';
import {getSpec} from '../src/core/sim/consumption.js';
import {initialSimulation,stepSimulation} from '../src/core/sim/simulation.js';
import {defaultTune} from '../src/core/sim/bench.js';
import {findVehicle,vehicleEngine} from '../src/core/data/vehicleProfiles.js';
import {hybridBands,HYBRID_SOC,HYBRID_ENGINE_HOLD,hybridWantsEngine,hybridHudModel,hybridHudInput,hybridStateKey,isHybridPowertrain} from '../src/core/drivetrain/hybrid.js';
import {PS_SOC,vehicleSpec} from '../src/core/drivetrain/vehicle.js';
import {formantBands,idleLope,softClip,exhaustBandEnergy,audioParams,audioActive,AUDIO_MIX} from '../src/audioModel.js';
const E=id=>ENGINES.find(e=>e.id===id);
const HE=E('hybrid'),hspec=getSpec(HE);
const hconfig=(overrides={})=>({engine:HE,ignition:true,selector:'D',targetRPM:hspec.maxRPM,throttle:0,brake:0,mode:'auto',load:0,turboType:'single',boostLimit:1,tune:defaultTune(),...overrides});
const runHybrid=(s,c,seconds,step=.01)=>{for(let i=0;i<Math.round(seconds/step);i++)s=stepSimulation(s,c,step);return s;};

// ===================== v3.10.0 hybrid auto-charge & charge-sustaining =====================
test('v3.10 hybrid SOC bands: defaults, profile overrides and band ordering',()=>{
 assert.deepEqual({...HYBRID_SOC},{low:35,target:60,hold:45,ceiling:85,manualCeiling:90,taper:8});
 const b=hybridBands(hspec.hybridProfile);
 assert.equal(b.low,35);assert.equal(b.target,60);assert.equal(b.ceiling,85);assert.equal(b.manualCeiling,90);
 assert.ok(b.low<b.hold&&b.hold<b.target&&b.target<b.ceiling&&b.ceiling<b.manualCeiling);
 const custom=hybridBands({socLow:40,socTarget:70,socCeiling:88,chargeCeiling:95});
 assert.equal(custom.low,40);assert.equal(custom.target,70);assert.equal(custom.ceiling,88);assert.equal(custom.manualCeiling,95);
 assert.equal(HYBRID_ENGINE_HOLD.minOn,1.5);assert.equal(HYBRID_ENGINE_HOLD.minOff,.6);
});

test('v3.10 low-SOC charge sustaining: the engine auto-starts at a stop (D+brake, P, N) and in low-speed driving, charges to the target band then stops',()=>{
 let s=initialSimulation(HE);s={...s,power:{...s.power,soc:28}};
 const c=hconfig({brake:1});
 let onAt=null,offAt=null,maxGen=0,maxChargeKW=0;
 for(let i=0;i<14000;i++){
  s=stepSimulation(s,c,.01);
  if(onAt===null&&s.power.combustion)onAt=i*.01;
  maxGen=Math.max(maxGen,s.power.generatorKW);maxChargeKW=Math.max(maxChargeKW,-s.power.batteryKW);
  if(onAt!==null&&offAt===null&&!s.power.combustion&&s.power.rpm<1)offAt=i*.01;
  if(offAt!==null&&i>offAt*100+500)break;
 }
 assert.ok(onAt!==null&&onAt<1.5,'engine starts automatically while stopped ('+onAt+' s)');
 assert.ok(maxGen>10&&maxChargeKW>10,'generator charges the battery at a stop: '+maxGen.toFixed(1)+' kW');
 assert.ok(offAt!==null,'engine switches off once the target band is reached');
 assert.ok(s.power.soc>=59.9&&s.power.soc<=60.3,'charge stops at the 60 % target: '+s.power.soc.toFixed(2));
 // While parked in P/N the same low-SOC trigger works.
 for(const selector of ['P','N']){
  let p=initialSimulation(HE);p={...p,power:{...p.power,soc:30}};
  p=runHybrid(p,hconfig({selector,brake:0}),3);
  assert.ok(p.power.combustion&&p.power.generatorKW>0&&p.power.soc>30,selector+' low-SOC auto charge ('+p.power.soc.toFixed(2)+')');
 }
 // Low-speed driving with low SOC also charges while pulling the car.
 let h=initialSimulation(HE);h={...h,power:{...h.power,soc:30}};
 h=runHybrid(h,hconfig({throttle:.12}),5);
 assert.ok(h.power.combustion&&h.vehicle.speed>0&&h.power.batteryKW<0,'low-speed charge: '+h.power.batteryKW.toFixed(1));
 // A healthy SOC at a stop keeps the engine off (still EV standby).
 let hi=initialSimulation(HE);hi=runHybrid(hi,hconfig({brake:1}),5);
 assert.equal(hi.power.phase,'standby');assert.equal(hi.power.rpm,0);assert.equal(hi.power.combustion,false);
});

test('v3.10 engine start/stop hysteresis prevents chatter and EV mode keeps the engine off even at low SOC',()=>{
 let s=initialSimulation(HE);s=runHybrid(s,hconfig({throttle:1}),4);
 let switches=0,prev=s.power.wantsEngine,onSpan=0,offSpan=0,lastSwitch=0,onDurations=[],offDurations=[];
 for(let i=0;i<2000;i++){
  const thr=(i%20<10)?.63:.20; // harsh 5 Hz load toggling across the auto-start threshold
  s=stepSimulation(s,hconfig({throttle:thr}),.01);
  if(s.power.wantsEngine!==prev){const t=i*.01;(prev?onDurations:offDurations).push(+(t-lastSwitch).toFixed(2));lastSwitch=t;switches++;prev=s.power.wantsEngine;}
 }
 // 5 Hz load toggling across the threshold still cannot chatter: every on/off phase is held (2.1 s minimum cycle).
 assert.ok(switches>0&&switches<=22,'chatter guard limits switching: '+switches+' switches in 20 s (≤11 cycles)');
 for(const d of onDurations.slice(1))assert.ok(d>=HYBRID_ENGINE_HOLD.minOn-0.011,'minimum engine-on time '+d);
 for(const d of offDurations.slice(1))assert.ok(d>=HYBRID_ENGINE_HOLD.minOff-0.011,'minimum engine-off time '+d);
 // EV mode: no engine command even below the low band; reserve floor still protects the battery.
 let ev=initialSimulation(HE);ev={...ev,power:{...ev.power,soc:25}};
 const base={ignition:true,mode:'ev',hybridProfile:hspec.hybridProfile};
 assert.equal(hybridWantsEngine(ev.power,base,.9),false);
 ev=runHybrid(ev,hconfig({mode:'ev',throttle:.5}),3);
 assert.equal(ev.power.rpm,0);assert.equal(ev.power.generatorKW,0);assert.ok(ev.power.soc<25&&ev.vehicle.speed>0);
 // Manual charge mode stops at its own 90 % ceiling.
 let ch={...initialSimulation(HE),power:{...initialSimulation(HE).power,soc:88}};
 ch=runHybrid(ch,hconfig({mode:'charge',selector:'N',load:0}),40);
 assert.ok(ch.power.soc<=90.0001,'manual charge ceiling: '+ch.power.soc.toFixed(2));
 assert.ok(ch.power.soc>89.5,'manual charge fills to the ceiling: '+ch.power.soc.toFixed(2));
});

test('v3.10 cruising surplus charging and coasting regen fill the battery naturally',()=>{
 // High demand starts the engine; easing to part load keeps it running (load hysteresis) and its surplus charges.
 // v3.17.0: the base hybrid carries a stronger 88 kW motor, so part load is 30 % (at 50 % the motor draws more
 // than the generator makes and the battery correctly assists instead of charging).
 let s=runHybrid(initialSimulation(HE),hconfig({throttle:1}),3);
 const before=s.power.soc;
 s=runHybrid(s,hconfig({throttle:.3}),5);
 assert.equal(s.power.combustion,true,'engine stays on under part load');
 assert.ok(s.power.batteryKW<-1,'surplus generator output charges the battery: '+s.power.batteryKW.toFixed(2)+' kW');
 assert.ok(s.power.soc>before,'SOC rises while cruising: '+before.toFixed(2)+'→'+s.power.soc.toFixed(2));
 // Lift-off / coast regen: throttle closed, brake 0, rolling above walking pace.
 let c=runHybrid(initialSimulation(HE),hconfig({throttle:1}),5);
 const speedBefore=c.vehicle.speed;
 let maxCoastRegen=0;
 for(let i=0;i<200;i++){c=stepSimulation(c,hconfig({throttle:0}),.01);maxCoastRegen=Math.max(maxCoastRegen,c.power.regenKW);}
 assert.ok(maxCoastRegen>1,'coast regen active: '+maxCoastRegen.toFixed(2)+' kW');
 assert.ok(c.vehicle.regenForce>0||c.vehicle.speed<speedBefore);
 assert.ok(c.vehicle.speed<speedBefore,'coasting slows the car');
 // Below the low-speed cutoff there is no regen; regen is disabled by tune.regen too.
 let slow=runHybrid(initialSimulation(HE),hconfig({throttle:1}),2);
 const noRegen=stepSimulation(slow,hconfig({throttle:0,tune:{...defaultTune(),regen:false}}),.01);
 assert.equal(noRegen.power.regenKW,0);
});

test('v3.10 regen has a low-speed cutoff and a SOC top guard (85 % auto, 90 % manual charge)',()=>{
 let s=runHybrid(initialSimulation(HE),hconfig({throttle:.8}),6);
 assert.ok(s.vehicle.speed>5);
 let maxRegen=0,lastRegenWhileStopping=0;
 for(let i=0;i<300;i++){
  const old=s;s=stepSimulation(s,hconfig({brake:.8}),.01);
  maxRegen=Math.max(maxRegen,s.power.regenKW);
  if(old.vehicle.speed>.5&&s.vehicle.speed<=.5)lastRegenWhileStopping=s.power.regenKW;
  assert.ok(s.power.batteryKW>=-hspec.hybridProfile.chargeKW-1e-7);
 }
 assert.ok(maxRegen>5,'brake regen: '+maxRegen.toFixed(1)+' kW');
 assert.ok(s.vehicle.speed<.05,'car stops');
 assert.equal(s.power.regenKW,0,'regen ends at rest');
 assert.ok(lastRegenWhileStopping<maxRegen*.5,'low-speed cutoff tapers regen: '+lastRegenWhileStopping.toFixed(2)+' kW');
 // Top guard: charging stops at 85 % in auto and never exceeds it during braking.
 let nearFull={...initialSimulation(HE),power:{...initialSimulation(HE).power,soc:84.7}};
 nearFull=runHybrid(nearFull,hconfig({throttle:1}),2);
 assert.ok(nearFull.power.soc<=85.0001,'auto ceiling guard: '+nearFull.power.soc.toFixed(2));
 let brakeAtCap=runHybrid(initialSimulation(HE),hconfig({throttle:.6}),5);
 brakeAtCap={...brakeAtCap,power:{...brakeAtCap.power,soc:84.95}};
 for(let i=0;i<400;i++){brakeAtCap=stepSimulation(brakeAtCap,hconfig({brake:.9}),.01);assert.ok(brakeAtCap.power.soc<=85.0001,'SOC never passes the 85 % guard: '+brakeAtCap.power.soc.toFixed(3));}
 assert.equal(brakeAtCap.power.regenKW,0,'no regen once the guard is reached');
});

test('v3.10 hybrid HUD model & input adapter: EV / HYBRID / CHG / REGEN states, SOC and flow for series and power-split',()=>{
 const bands=hybridBands(hspec.hybridProfile);
 const ev=hybridHudModel({kind:'series',ignition:true,soc:50,engineOn:false,motorKW:14,batteryKW:15.6,regenKW:0,moving:true,bands});
 assert.equal(ev.state,'ev');assert.ok(ev.discharging&&!ev.charging);assert.ok(Math.abs(ev.flowKW+15.6)<1e-9);
 const assist=hybridHudModel({kind:'series',ignition:true,soc:50,engineOn:true,motorKW:30,batteryKW:8,regenKW:0,moving:true,bands});
 assert.equal(assist.state,'hybrid');assert.ok(assist.discharging);
 const cruise=hybridHudModel({kind:'series',ignition:true,soc:45,engineOn:true,motorKW:20,batteryKW:-6,regenKW:0,moving:true,bands});
 assert.equal(cruise.state,'hybrid');assert.ok(cruise.charging&&Math.abs(cruise.flowKW-6)<1e-9);
 const chg=hybridHudModel({kind:'series',ignition:true,soc:28,engineOn:true,motorKW:0,batteryKW:-11,regenKW:0,moving:false,bands});
 assert.equal(chg.state,'charge');assert.ok(chg.low&&chg.charging);
 const regen=hybridHudModel({kind:'series',ignition:true,soc:60,engineOn:false,motorKW:0,batteryKW:-8.7,regenKW:8.7,moving:true,bands});
 assert.equal(regen.state,'regen');assert.ok(regen.charging);
 const standby=hybridHudModel({kind:'series',ignition:true,soc:65,engineOn:false,motorKW:0,batteryKW:0,regenKW:0,moving:false,bands});
 assert.equal(standby.state,'standby');assert.equal(standby.charging,false);assert.equal(standby.discharging,false);
 const off=hybridHudModel({kind:'series',ignition:false,soc:65,bands});assert.equal(off.state,'off');
 const full=hybridHudModel({kind:'series',ignition:true,soc:89,engineOn:false,motorKW:5,batteryKW:5,moving:true,bands});assert.ok(full.nearFull&&!full.low);
 // State keys exist for every state.
 for(const st of ['off','standby','ev','hybrid','charge','regen'])assert.ok(hybridStateKey(st).startsWith('hybrid.state.'));
 // Adapters: series engine uses power fields; the Prius power-split vehicle uses vehicle fields.
 assert.ok(isHybridPowertrain(HE,hspec));assert.ok(isHybridPowertrain(E('i4'),vehicleSpec(getSpec(E('i4'))))===false);
 const prius=findVehicle('prius-le'),pe=vehicleEngine(prius),pspec=getSpec(pe);
 assert.ok(isHybridPowertrain(pe,pspec));
 const inSeries=hybridHudInput({engine:HE,spec:hspec,power:{soc:40,combustion:true,motorKW:5,batteryKW:-4,regenKW:0,rpm:2400,phase:'running'},vehicle:{speed:3},ignition:true});
 assert.equal(hybridHudModel(inSeries).state,'hybrid');
 const inPs=hybridHudInput({engine:pe,spec:pspec,power:{combustion:true,rpm:1500},vehicle:{batterySOC:55,motorAssistKW:0,engineChargeKW:5,regenKW:0,speed:0,powerSplit:pspec.vehicleProfile.powerSplit},ignition:true});
 const psHud=hybridHudModel(inPs);assert.equal(psHud.state,'charge');assert.ok(psHud.charging&&Math.abs(psHud.flowKW-5)<1e-9);assert.equal(psHud.ceiling,80);
 assert.equal(hybridHudInput({engine:E('i4'),spec:getSpec(E('i4')),power:{soc:65},vehicle:{},ignition:true}),null);
});

test('v3.10 power-split Prius: low-SOC latch auto-charges at a stop, surplus cruise charges and stays inside 30–80 %',()=>{
 const prius=findVehicle('prius-le'),pe=vehicleEngine(prius),spec=getSpec(pe),ps=spec.vehicleProfile.powerSplit;
 const c=(overrides={})=>({engine:pe,ignition:true,selector:'D',targetRPM:spec.maxRPM,throttle:0,brake:1,mode:'auto',load:0,turboType:'none',boostLimit:0,tune:{...defaultTune(),payloadKg:75},...overrides});
 assert.equal(PS_SOC.floor,30);assert.equal(PS_SOC.target,65);assert.equal(PS_SOC.ceiling,80);
 let s=initialSimulation(pe);s={...s,vehicle:{...s.vehicle,batterySOC:55,psCharging:true}};
 s=runHybrid(s,c({brake:1}),10);
 assert.ok(s.vehicle.engineChargeKW>2,'standstill auto charge: '+s.vehicle.engineChargeKW.toFixed(2)+' kW');
 assert.ok(s.vehicle.batterySOC>55.3,'SOC climbs while charging: '+s.vehicle.batterySOC.toFixed(2));
 assert.ok(s.vehicle.engineChargeKW+s.vehicle.regenKW<=ps.chargeKW+1e-6);
 assert.ok(s.power.rpm>1100,'charging raises engine speed: '+s.power.rpm.toFixed(0));
 // Continue to the 68 % stop latch and make sure charging stops there.
 s=runHybrid(s,c({brake:1}),150);
 assert.ok(s.vehicle.batterySOC>=67.5&&s.vehicle.batterySOC<=68.6,'latch stops at 68 %: '+s.vehicle.batterySOC.toFixed(2));
 assert.ok(s.vehicle.engineChargeKW<1,'charging stops after the band: '+s.vehicle.engineChargeKW.toFixed(2));
 // Ceiling protection and range bounds during braking/charging.
 let full={...initialSimulation(pe),vehicle:{...initialSimulation(pe).vehicle,batterySOC:79.9}};
 full=runHybrid(full,c({brake:0,throttle:.5}),5);
 assert.ok(full.vehicle.batterySOC<=80.0001);
 // Coast regen works on the power-split vehicle too.
 let roll=runHybrid(initialSimulation(pe),c({brake:0,throttle:1}),3);
 let maxCoast=0;for(let i=0;i<150;i++){roll=stepSimulation(roll,c({brake:0,throttle:0}),.01);maxCoast=Math.max(maxCoast,roll.vehicle.regenKW);}
 assert.ok(maxCoast>1,'power-split coast regen: '+maxCoast.toFixed(2)+' kW');
});

// ===================== v3.10.0 natural engine sound model =====================
test('v3.10 audio formant bands stay phone-friendly and track architecture, rpm and load',()=>{
 const i4=E('i4'),d=E('diesel6'),v8=E('v8c');
 const idle=formantBands(i4,{rpm:800,load:0}),high=formantBands(i4,{rpm:6000,load:1});
 for(const b of [idle,high,formantBands(d,{rpm:2000,load:.5}),formantBands(v8,{rpm:4000,load:.8})]){
  assert.ok(b.midBassHz>=AUDIO_MIX.midBassLow&&b.midBassHz<=AUDIO_MIX.midBassHigh,'mid-bass 90–350 Hz: '+b.midBassHz);
  assert.ok(b.growlHz>=420&&b.growlHz<=AUDIO_MIX.growlHigh,'growl 500–1800 Hz: '+b.growlHz);
  assert.ok(b.intakeHz>=160&&b.intakeHz<=1500,'intake 160–1500 Hz: '+b.intakeHz);
  assert.ok(Number.isFinite(b.midBassHz+b.growlHz+b.intakeHz+b.midBassQ+b.growlQ));
 }
 assert.ok(high.midBassHz>idle.midBassHz&&high.growlHz>idle.growlHz&&high.intakeHz>idle.intakeHz,'formants rise with rpm/load');
 const gas=formantBands(E('i6'),{rpm:2500,load:.5}),diesel=formantBands(d,{rpm:2500,load:.5});
 assert.ok(diesel.midBassHz>gas.midBassHz&&diesel.growlHz<gas.growlHz,'diesel sits lower in the growl and higher in the mid-bass');
 assert.equal(formantBands(i4,{rpm:NaN,load:NaN}).midBassHz,formantBands(i4,{rpm:0,load:0}).midBassHz);
});

test('v3.10 idle lope adds subtle cyclic life at idle and fades out with revs/load',()=>{
 const i4=E('i4');
 const a=idleLope(i4,{rpm:800,load:0,time:0}),b=idleLope(i4,{rpm:800,load:0,time:.9}),c=idleLope(i4,{rpm:800,load:0,time:1.7});
 assert.ok(a.depth>.05&&a.depth<=.12,'idle depth '+a.depth);
 assert.ok(Math.abs(a.gainMod-1)<=.13&&Math.abs(b.gainMod-1)<=.13&&Math.abs(c.pitchMod-1)<=.03);
 assert.ok(a.gainMod!==b.gainMod||b.gainMod!==c.gainMod,'idle is not a steady drone');
 assert.equal(idleLope(i4,{rpm:800,load:0,time:.9}).gainMod,b.gainMod,'deterministic (no RNG state)');
 const fast=idleLope(i4,{rpm:4500,load:1,time:.9}),mid=idleLope(i4,{rpm:2500,load:.6,time:.9});
 assert.equal(fast.depth,0);assert.equal(fast.gainMod,1);
 assert.ok(mid.depth<a.depth);
 const p=audioParams({engine:i4,rpm:800,throttle:0}),q=audioParams({engine:i4,rpm:5000,throttle:1});
 assert.ok(p.lopeDepth>0&&q.lopeDepth===0,'lope only at idle');
 assert.ok(p.lopeRateHz>0&&p.lopeRateHz<3);
});

test('v3.10 warm soft clipper is bounded, monotonic and safe for bad input',()=>{
 let prev=-Infinity;
 for(let i=0;i<=200;i++){const x=i/100-1;const y=softClip(x,1.35);assert.ok(Number.isFinite(y)&&Math.abs(y)<=1+1e-12);assert.ok(y>=prev-1e-12);prev=y;}
 assert.ok(Math.abs(softClip(1)-1)<1e-12&&Math.abs(softClip(-1)+1)<1e-12&&Math.abs(softClip(0))<1e-12);
 for(const d of [.2,.8,1.35,2.5,4])for(const x of [-9,-1,-.3,0,.3,1,9,NaN,Infinity]){const y=softClip(x,d);assert.ok(Number.isFinite(y)&&Math.abs(y)<=1);}
 assert.ok(softClip(.5,2.5)>=softClip(.5,1.0),'higher drive saturates more');
});

test('v3.10 exhaust band energy keeps phone-audible mid-bass and mid-growl dominant over sub-bass and separates layouts',()=>{
 const i4=exhaustBandEnergy(E('i4'),{rpm:2500,load:.5});
 assert.ok(i4.midBassShare+i4.growlShare>i4.subShare*1.5,'phone-facing bands dominate sub-bass: '+JSON.stringify(i4));
 assert.ok(i4.midBassShare>.05&&i4.growlShare>.05);
 const sum=i4.midBassShare+i4.growlShare+i4.subShare+i4.highShare;
 assert.ok(Math.abs(sum-1)<.02);
 const c=exhaustBandEnergy(E('v8c'),{bank:1,rpm:2500,load:.7}),f=exhaustBandEnergy(E('v8f'),{bank:1,rpm:2500,load:.7});
 assert.ok(Math.abs(c.midBassShare-f.midBassShare)>.02||Math.abs(c.growlShare-f.growlShare)>.02,'crossplane vs flat-plane bank energy differs');
 const low=exhaustBandEnergy(E('i4'),{rpm:1200,load:.1}),high=exhaustBandEnergy(E('i4'),{rpm:5500,load:1});
 assert.ok(high.highShare>low.highShare||high.growlShare>low.growlShare,'high rpm/load opens the growl/top end');
 for(const e of ENGINES){const b=exhaustBandEnergy(e,{rpm:3000,load:.5});for(const k of ['midBassShare','growlShare','subShare','highShare'])assert.ok(Number.isFinite(b[k])&&b[k]>=0&&b[k]<=1,e.id+' '+k);}
});

test('v3.10 audioParams loads the new formant/punch/growl/intake/lope layers and silences ICE layers in EV mode',()=>{
 const i4=E('i4');
 const idle=audioParams({engine:i4,rpm:800,throttle:0}),full=audioParams({engine:i4,rpm:6000,throttle:1});
 for(const k of ['punchGain','growlGain','intakeGain','mechTickGain'])assert.ok(full[k]>idle[k],k+' opens with load/rpm: '+idle[k]+'→'+full[k]);
 assert.ok(idle.lopeDepth>0&&full.lopeDepth===0);
 assert.equal(idle.intakeGain,0,'idle has no induction roar');
 assert.ok(full.punchGain<=.95&&full.growlGain<=.7&&full.intakeGain<=.5&&full.mechTickGain<=.08);
 assert.equal(idle.midBassHz,formantBands(i4,{rpm:800,load:0}).midBassHz);
 assert.equal(full.growlHz,formantBands(i4,{rpm:6000,load:1}).growlHz);
 assert.equal(full.subCutHz,AUDIO_MIX.subCutHz);assert.ok(full.softClipDrive>=1.2&&full.softClipDrive<=2.2);
 // Diesel & two-stroke layers stay architecture specific.
 const d=audioParams({engine:E('diesel6'),rpm:2500,throttle:.6}),g=audioParams({engine:E('i6'),rpm:2500,throttle:.6});
 assert.ok(d.midBassHz>g.midBassHz&&d.dieselClatterGain>0);
 // EV mode: combustion off → every ICE layer is silent, motor inverter whine stays alive.
 const h=E('hybrid');
 const ev=audioParams({engine:h,rpm:0,throttle:.5,combustion:false,motorKW:40,motorRPM:8000});
 assert.equal(ev.exhaustGain,0);assert.equal(ev.punchGain,0);assert.equal(ev.growlGain,0);assert.equal(ev.intakeGain,0);assert.equal(ev.noiseGain,0);assert.equal(ev.lopeDepth,0);assert.equal(ev.mechTickGain,0);assert.equal(ev.rumbleGain,0);
 assert.ok(ev.motorWhineGain>0);
 // Engine restart in CHG/auto charge: ICE layers come back and are finite.
 const restart=audioParams({engine:h,rpm:2400,throttle:.35,combustion:true,load:.35,motorKW:0});
 assert.equal(restart.engineFade,1);assert.ok(restart.exhaustGain>0&&restart.punchGain>0&&restart.intakeGain>0);
 // Fuel cut still mutes the steady exhaust tone.
 const cut=audioParams({engine:i4,rpm:6800,throttle:1,fuelCut:true,combustion:true});
 assert.equal(cut.punchGain,0);assert.equal(cut.growlGain,0);assert.equal(cut.intakeGain,0);
 // Sanitisation & bounds across every engine and wild inputs.
 for(const e of ENGINES)for(const inp of [{rpm:5000,throttle:1},{rpm:800,throttle:0},{rpm:NaN,throttle:NaN,combustion:false}]){
  const p=audioParams({engine:e,...inp});
  assert.ok(Object.values(p).every(v=>typeof v!=='number'||Number.isFinite(v)),e.id);
  assert.ok(p.punchGain<=.95&&p.growlGain<=.7&&p.intakeGain<=.5&&p.mechTickGain<=.08&&p.lopeDepth<=.12&&p.softClipDrive<=2.2);
 }
});

test('v3.10 audioActive keeps hybrid EV / regen whine audible and mutes a stopped powertrain',()=>{
 assert.equal(audioActive({ignition:true,engine:HE,power:{combustion:true,phase:'running'}}),true);
 assert.equal(audioActive({ignition:true,engine:HE,power:{combustion:false,phase:'standby',motorKW:20,regenKW:0}}),true);
 assert.equal(audioActive({ignition:true,engine:HE,power:{combustion:false,phase:'standby',motorKW:0,regenKW:6}}),true);
 assert.equal(audioActive({ignition:true,engine:HE,power:{combustion:false,phase:'standby',motorKW:0,regenKW:0}}),true,'v3.17.0 hybrid EV standby keeps the inverter ready hum audible');
 assert.equal(audioActive({ignition:false,engine:HE,power:{combustion:false,phase:'off',motorKW:0,regenKW:0}}),false,'ignition off still mutes the hybrid');
 assert.equal(audioActive({ignition:true,engine:E('i4'),power:{combustion:false,phase:'off'}}),false);
 assert.equal(audioActive({ignition:false,engine:E('i4'),power:{combustion:false,phase:'off',fuelCut:false,motorKW:0,regenKW:0}}),false);
 assert.equal(audioActive({ignition:true,engine:E('i4'),power:{combustion:false,phase:'running'}}),true,'power-split ICE idle stays audible');
 assert.equal(audioActive({ignition:true,engine:HE,power:{combustion:false,phase:'standby'},vehicle:{regenKW:5}}),true);
});

test('v3.10 audio player graph wires formants, intake, lope, sub-sonic high-pass, soft clip and smooth ramps',()=>{
 const src=readFileSync(new URL('../src/audio.js',import.meta.url),'utf8');
 for(const token of ['punchFilter','growlFilter','intakeFilter','lope','subHP','highpass','makeDriveCurve','oversample=\'4x\'','limiter','setTargetAtTime','mechTick','audioParams'])assert.ok(src.includes(token),'audio.js missing '+token);
 assert.ok(src.includes('smooth(this.punchGain.gain,p.punchGain'),'formant gains are smoothed');
 assert.ok(src.includes('smooth(this.motorGain.gain,p.motorWhineGain'),'motor whine smoothed');
 assert.ok(!/osc\.frequency\.value=p\./.test(src),'no instant parameter jumps');
 const hook=readFileSync(new URL('../src/useEngineLab.js',import.meta.url),'utf8');
 assert.ok(hook.includes('audioActive('),'volume gate uses audioActive for EV whine');
 assert.ok(hook.includes('audioTelemetryInput(s,c,curSpec)')&&hook.includes('getSpec(c.engine)'),'power-split motor telemetry feeds the whine with the current engine spec');
});
