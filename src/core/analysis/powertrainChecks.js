import {baselineInduction,DYNO_ENVELOPES} from '../data/engineOperatingProfiles.js';
// Deterministic system checks on the live solver; no real-world targets for generic configurations.
import {ENGINES} from '../engine/engine.js';
import {VEHICLE_PROFILES,vehicleEngine} from '../data/vehicleProfiles.js';
import {getSpec} from '../sim/consumption.js';
import {initialSimulation,stepSimulation} from '../sim/simulation.js';
import {defaultTune,dynoSweep,initialBench} from '../sim/bench.js';
import {vehicleSpec} from '../drivetrain/vehicle.js';
import {gearCount} from '../drivetrain/transmission.js';
import {runVehicleSuite} from './vehicleBenchmark.js';
const DT=.01;
export const TEST_MODELS=[...ENGINES,...VEHICLE_PROFILES.map(vehicleEngine)];
export const checkId=e=>e.vehicleProfile?.id||e.id;
export const checkName=e=>e.vehicleProfile?.name||e.name;
const finiteTree=x=>Object.values(x).every(v=>typeof v==='number'?Number.isFinite(v):v&&typeof v==='object'?finiteTree(v):true);
export function runEngineDynoAudit(engine){
 const spec=getSpec(engine),base=baselineInduction(engine),points=dynoSweep(engine,base.type,base.boost,defaultTune(),initialBench(90));
 const peak=points.reduce((a,b)=>a.kw>b.kw?a:b),torque=points.reduce((a,b)=>a.torque>b.torque?a:b);
 const envelope=DYNO_ENVELOPES[engine.id],bmep=torque.torque*(spec.twoStroke||spec.rotary?2:4)*Math.PI/(spec.liters*100);
 const efficiency=peak.kw/peak.thermalKW;
 const pass=!!envelope&&peak.kw>=envelope[0]&&peak.kw<=envelope[1]&&torque.torque>=envelope[2]&&torque.torque<=envelope[3];
 return {peakKW:peak.kw,peakNm:torque.torque,powerRPM:peak.rpm,torqueRPM:torque.rpm,bmep,efficiency,bsfc:peak.bsfc,aspiration:base.type,boost:base.boost,envelope,pass,identities:points.every(x=>Math.abs(x.kw-x.torque*x.rpm*Math.PI/30000)<1e-7&&x.kw<=x.thermalKW&&x.kw>=0)&&efficiency>0&&efficiency<.50};
}
export function runPowertrainChecks(engine){
 const spec=getSpec(engine),p=engine.vehicleProfile,v=vehicleSpec(spec,engine.hybrid,p?75:0),benchOnly=v.transmission.bench;
 const c={engine,ignition:true,selector:'N',targetRPM:spec.maxRPM,throttle:0,brake:0,mode:'auto',load:0,turboType:baselineInduction(engine).type,boostLimit:baselineInduction(engine).boost,tune:{...defaultTune(),payloadKg:p?75:0}};
 let s=initialSimulation(engine),finite=true,bounds=true,thermal=true,energy=true,oxygen=true,gears=true,battery=true,peakRPM=0,peakSpeed=0,peakKW=0,peakCoolant=25,maximumGear=1,regen=0,started=false;
 const advance=(config,seconds)=>{
  for(let i=0;i<Math.round(seconds/DT);i++){
   const prev=s;s=stepSimulation(s,config,DT);const x=s.vehicle;
   finite&&=finiteTree(s);bounds&&=s.power.rpm>=0&&s.power.rpm<=spec.maxRPM+1e-5&&x.speed>=0&&x.distance>=prev.vehicle.distance-1e-7&&s.bench.health>=0&&s.bench.health<=100;
   gears&&=Number.isInteger(x.gear)&&x.gear>=1&&x.gear<=gearCount(v);
   thermal&&=Math.abs(s.bench.thermal.energyResidualKJ)<1e-6&&s.bench.thermal.rejectedKW>=0;
   const available=engine.ev?s.power.motorAvailableKW:engine.hybrid?s.power.motorAvailableKW:p?.powerSplit?p.powerSplit.systemKW:s.output.kw;
   energy&&=engine.ev?(x.wheelKW<=s.power.motorAvailableKW*v.efficiency+1e-4&&x.wheelKW>=0&&s.output.kw>=0&&s.output.kw<=s.power.motorAvailableKW+1e-4):(x.wheelKW<=available*v.efficiency+1e-4&&x.wheelKW>=0&&s.output.kw>=0&&s.output.kw<=s.rates.thermalKW+1e-4);
   oxygen&&=s.rates.oxygenKgph<=s.rates.oxygenInKgph+1e-6&&s.rates.fuelKgph>=0&&s.meter.fuelKg>=prev.meter.fuelKg-1e-9;
   battery&&=engine.ev?(s.power.soc>=1&&s.power.soc<=100):(s.power.soc>=0&&s.power.soc<=100&&x.batterySOC>=30&&x.batterySOC<=80);
   peakRPM=Math.max(peakRPM,s.power.rpm);peakSpeed=Math.max(peakSpeed,x.speed*3.6);peakKW=Math.max(peakKW,s.output.kw);peakCoolant=Math.max(peakCoolant,spec.coolingType==='air'?s.bench.thermal.blockTemp:s.bench.coolant);maximumGear=Math.max(maximumGear,x.gear);regen+=x.regenKW*DT/3600;
   started||=s.power.combustion||(engine.ev&&(s.power.phase==='ev'||s.power.motorKW>0));
  }
 };
 advance({...c,mode:engine.hybrid?'charge':'auto',load:engine.hybrid?.7:0},4);
 const idleRPM=s.power.rpm;
 advance({...c,selector:benchOnly?'N':'D',throttle:1,load:1,tune:{...c.tune,brake:benchOnly?.25:0}},45);
 const before=s.vehicle.speed;
 advance({...c,selector:benchOnly?'N':'D',throttle:0},3);
 const coast=s.vehicle.speed;
 const beforeBrake=s.vehicle.speed;
 advance({...c,selector:benchOnly?'N':'D',brake:1},40);
 const stopped=s.vehicle.speed<.05;
 advance({...c,ignition:false,selector:'P',brake:1},5);
 const dyno=p?null:runEngineDynoAudit(engine);
 const checks=[
  ['Cold start / combustion',engine.ev?started:started&&idleRPM>100],
  ['Finite solver state',finite],
  ['RPM, distance & condition bounds',bounds],
  ['Gear range',gears],
  ['Fuel / oxygen conservation',oxygen],
  ['Shaft energy bound',energy],
  ['Cooling energy balance',thermal],
  ['Battery range',battery],
  [benchOnly?'Bench output':'Acceleration response',peakKW>0&&(benchOnly||peakSpeed>5)],
  ...(!benchOnly?[['Coasting resistance',coast<before+1e-4],['Service brake / stop',beforeBrake>0&&stopped],...(engine.hybrid||p?.powerSplit?[['Regenerative braking',regen>0]]:[])]:[]),
  ['Ignition-off fuel cut',s.rates.fuelKgph===0],
  ...(dyno?[['Warm dyno output envelope',dyno.pass],['Dyno energy / torque identity',dyno.identities]]:[]),
  ...(benchOnly?[['Stationary shaft bench',peakSpeed===0]]:[])
 ].map(([label,pass])=>({label,pass:!!pass}));
 return {dyno,coolingType:spec.coolingType,id:checkId(engine),name:checkName(engine),benchOnly,checks,passed:checks.filter(x=>x.pass).length,total:checks.length,peakRPM,peakSpeed,peakKW,peakCoolant,maximumGear,regenWh:regen*1000,health:s.bench.health};
}
export function runModelReport(engine){
 const result=runPowertrainChecks(engine),p=engine.vehicleProfile;
 if(!p)return result;
 const suite=runVehicleSuite(p);
 const comparisons=[
  {label:p.benchmark.label,actual:suite.seconds,target:p.benchmark.seconds,unit:'s',kind:'fit',url:p.benchmark.url},
  ...suite.checkpoints.flatMap(c=>[{label:c.label,actual:c.simulated,target:c.seconds,unit:'s',kind:c.fit?'fit':c.proxy?'related trim':'comparison',url:c.url},...(c.trapKmh?[{label:'¼ mile trap',actual:c.simulatedTrapKmh,target:c.trapKmh,unit:'km/h',kind:c.proxy?'related trim':'comparison',url:c.url}]:[])]),
  {label:'Speed limit',actual:suite.topSpeed.finalSpeed,target:suite.topSpeed.target,unit:'km/h',kind:p.topSpeedProxy?'related trim':'governed',url:p.topSpeedUrl},
  {label:'Braking',actual:suite.braking.distance,target:p.calibration.brake.meters,unit:'m',kind:p.calibration.brake.proxy?'related trim / fit':'fit',url:p.calibration.brake.url},
  ...suite.brakeChecks.map(b=>({label:b.speed.toFixed(1)+'–0 km/h',actual:b.distance,target:b.meters,unit:'m',kind:b.fit?'fit':b.proxy?'related trim':'comparison',url:b.url})),
  ...(p.calibration.cruise?[{label:'75 mph economy',actual:suite.cruise.mpg,target:p.calibration.cruise.mpg,unit:'mpg US',kind:'related trim',url:p.calibration.cruise.url}]:[]),
  {label:'Crank power',actual:suite.dyno.peakKW,target:p.peakKW,unit:'kW',kind:'rated anchor'},
  {label:'Crank torque',actual:suite.dyno.peakNm,target:p.peakNm,unit:'Nm',kind:'rated anchor'}
 ].map(x=>({...x,error:x.actual==null||!x.target?null:100*(x.actual/x.target-1)}));
 return {...result,comparisons,topSpeed:suite.topSpeed.finalSpeed};
}
