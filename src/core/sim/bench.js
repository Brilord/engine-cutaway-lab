import {consumption,getSpec} from './consumption.js';
import {engineOutput,advanceTurbo,initialTurbo} from '../engine/turbo.js';
import {cycleParameters,peakPressure,knockRisk} from '../engine/combustion.js';
import {stockTorque} from '../data/vehicleProfiles.js';
import {initialCooling,stepCooling,thermalDerate} from '../engine/cooling.js';
import {tuningTorqueFactor,timingTorqueTrim,tuningHeatOffset,boostTarget,boostSpoolScale} from '../engine/tuning.js';
import {evMotorCurve} from '../drivetrain/ev.js';
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const defaultTune=()=>({brake:0,cooling:1,fanMode:"auto",ambientC:25,pumpEfficiency:1,thermostatMode:"auto",oilLevel:100,timing:0,valveTiming:0,mixture:0,intercooler:true,labels:true,systems:true,roadSurface:"dry",roadGrade:0,driveLayout:"auto",tractionControl:true,abs:true,regen:true,payloadKg:0,aeroMode:"top",track:"flat"});
export const initialBench=(ambient=25)=>({coolant:ambient,thermal:initialCooling(ambient),oilTemp:ambient,exhaust:ambient,oilPressure:0,health:100,co2:0,peakHP:0,peakTorque:0,efficiency:0,pressure:0,fuelPressure:0,loadKW:0,cycle:null,bsfc:0,bmep:0,knock:0});
export function tunedOutput(engine,power,rates,throttle,spec,tune,bench,type){
 const tcfg=tune||{};
 // v3.18.0 pure EV: no combustion engine — output is the electric motor itself.
 if(spec.evProfile){const kw=Math.max(0,power.motorKW||0),rpm=Math.max(0,power.rpm||0),tr=clamp(throttle,0,1),torque=Math.min(spec.evProfile.motorNm*tr,kw*1000/Math.max(45,rpm*Math.PI/30));return {kw,hp:kw/.745699872,torque,availableKW:Math.max(kw,power.motorAvailableKW||0)};}
 const o=engineOutput(engine,power,rates,throttle,spec);
 if(spec.vehicleProfile&&power.combustion&&power.rpm>0){
  const p=spec.vehicleProfile,omega=power.rpm*Math.PI/30;
  // Estimated stock torque curve constrained by published peaks. Boost buildup
  // and actual air/fuel energy can reduce torque, never create extra power.
  // v3.16.0: workshop tuning adds headroom (boost/cam/exhaust/timing) on top of the
  // calibrated stock curve; tuningTorqueFactor is exactly 1 at Stock defaults.
  const derate=clamp(bench.health/100,.15,1)*thermalDerate(bench.coolant,bench.thermal?.blockTemp,spec.coolingType);
  const risk=knockRisk(spec,{manifoldBar:rates.manifoldBar||.2},tcfg,bench.coolant);
  const boostAllowed=type?type!=='none':!!spec.vehicleProfile?.induction&&spec.vehicleProfile.induction!=='none';
  const tf=tuningTorqueFactor(tcfg,clamp(power.rpm/spec.maxRPM,0,1.2),risk,boostAllowed);
  const torque=stockTorque(p,power.rpm,throttle,rates.manifoldBar)*derate*tf;
  const kw=Math.min(p.peakKW*Math.max(1,tf),torque*omega/1000,rates.thermalKW*.43);
  return {kw,hp:kw/.745699872,torque:kw*1000/omega,availableKW:kw};
 }

 const risk=power.combustion?knockRisk(spec,{manifoldBar:rates.manifoldBar||.2},tcfg,bench.coolant):0;
 const factor=(1-.20*risk)*clamp(1-Math.abs((tcfg.timing||0)-2)*.003,.8,1)*clamp(bench.health/100,.15,1)*thermalDerate(bench.coolant,bench.thermal?.blockTemp,spec.coolingType)*( ['roots','screw','centrifugal'].includes(type)?.89:1)*timingTorqueTrim(tcfg.timing,risk);
 // v4.3.0: high-compression diesel keeps its efficiency advantage but a gentler slope so diesel cycles stay below 50 % brake thermal efficiency.
 const compressionFactor=clamp(1+(spec.compression-10)*(spec.fuel==='Diesel'?.0035:.012),.85,1.12);const availableKW=o.availableKW*factor*compressionFactor;
 // The crank/generator capability is computed once; a series hybrid's shaft
 // load (generator demand) is applied separately with shaftLimitedOutput().
 const capability={...o,availableKW};
 const torqueAt=kw=>power.rpm>0?kw*1000/(power.rpm*Math.PI/30):0;
 // v4.2.0 F1 parallel hybrid: the turbo V6 ICE is capped at its rated crank power (the MGU-K adds separately).
 const iceCap=spec.hybridProfile?.parallel?spec.hybridProfile.iceKW:null;
 if(iceCap&&availableKW>iceCap)return {...o,availableKW:iceCap,kw:iceCap,hp:iceCap/.745699872,torque:torqueAt(iceCap)};
 return engine.hybrid&&!spec.hybridProfile?.parallel?shaftLimitedOutput(capability,power):{...o,availableKW,kw:availableKW,hp:availableKW/.745699872,torque:torqueAt(availableKW)};
}
// Apply the series-hybrid generator shaft load to a precomputed engine capability.
export function shaftLimitedOutput(output,power){const kw=Math.min(output.availableKW,Math.max(0,power.engineKW||0));return {...output,kw,hp:kw/.745699872,torque:power.rpm>0?kw*1000/(power.rpm*Math.PI/30):0};}
export function dynamics(spec,output,bench,tune){return {torque:Math.max(0,output.torque)+spec.liters*(2+bench.oilTemp*.008),friction:spec.liters*(2+bench.oilTemp*.008),brake:spec.liters*160*tune.brake,inertia:.045+spec.liters*.09};}
export function advanceBench(s,p,r,o,spec,t,dt){
 dt=clamp(dt,0,.25);const running=p.combustion,spin=clamp(p.rpm/spec.maxRPM,0,1);
 // v3.18.0 pure EV: no cylinder cycle, no knock, no exhaust; only battery/motor thermal margin.
 if(spec.evProfile){
  const ambient=clamp(Number.isFinite(t.ambientC)?t.ambientC:25,-15,45);
  const thermal=stepCooling(s.thermal,s.coolant,{...p,rpm:0,combustion:false},r,o,spec,{...t,roadSpeed:t.roadSpeed||0},dt);
  return {...s,thermal,cycle:{map:0,tdc:0,heatRise:0,advance:0,duration:0,knock:0,spinning:false},knock:0,bsfc:0,bmep:0,coolant:thermal.coolant,oilTemp:thermal.coolant,exhaust:ambient,oilPressure:0,health:s.health,co2:0,peakHP:Math.max(s.peakHP,o.hp||0),peakTorque:Math.max(s.peakTorque,o.torque||0),efficiency:0,pressure:0,fuelPressure:0,loadKW:0};
 }
 const thermal=stepCooling(s.thermal,s.coolant,p,r,o,spec,t,dt),coolant=thermal.coolant;
 const oilTemp=spec.coolingType==="air"?coolant:s.oilTemp+((coolant+(thermal.blockTemp-coolant)*.25+10*spin)-s.oilTemp)*(1-Math.exp(-dt/28));
 const oilPressure=p.rpm>0?clamp((1+spin*5)*clamp(1.4-oilTemp/170,.25,1.3)*clamp(t.oilLevel/35,0,1),0,7):0;
 const exhaustTarget=running?180+spin*450+Math.min(250,r.thermalKW/spec.liters)+tuningHeatOffset(t):thermal.ambient;
 const exhaust=s.exhaust+(exhaustTarget-s.exhaust)*(1-Math.exp(-dt/3));
 const cycle=cycleParameters(spec,p,r,t,s.coolant);
 const damage=running?((spec.coolingType==="air"?Math.max(0,coolant-130,thermal.blockTemp-190):Math.max(0,Math.max(coolant,thermal.blockTemp-35)-112))*.018+(oilPressure<.7?( .7-oilPressure)*.9:0)):0;
 // Stock ECU knock control is implicit in the rated torque map. Ordinary
 // knock-risk estimates do not imply accumulating stock-engine damage.
 const damagingKnock=spec.vehicleProfile?Math.max(0,cycle.knock-.65):cycle.knock;
 return {thermal,cycle,knock:cycle.knock,bsfc:o.kw>.5?r.fuelKgph*1000/o.kw:0,bmep:o.torque*(spec.twoStroke||spec.rotary?2:4)*Math.PI/(spec.liters*100),coolant,oilTemp,exhaust,oilPressure,health:clamp(s.health-(damage+(running?damagingKnock*damagingKnock*.055:0))*dt,0,100),co2:s.co2+r.co2Kgph*dt/3600,peakHP:Math.max(s.peakHP,o.hp),peakTorque:Math.max(s.peakTorque,o.torque),efficiency:r.thermalKW>0?100*o.kw/r.thermalKW:0,pressure:peakPressure(spec,cycle),fuelPressure:running?(spec.fuel==='Diesel'?350+spin*1450:spec.fuel==='Hydrogen'?12:4+spin*196):0,loadKW:Math.min(o.kw,spec.liters*160*t.brake*p.rpm/9550)};
}
export function dynoSweep(engine,type,limit,tune,bench){
 const spec=getSpec(engine),points=[],rpms=new Set([spec.maxRPM]);
 // v3.18.0 pure EV: constant-torque then constant-power motor curve.
 if(spec.evProfile)return evMotorCurve(spec.evProfile).map(p=>({rpm:p.rpm,hp:p.hp,kw:p.kw,torque:p.torque,boost:0,thermalKW:0,bsfc:0}));
 for(let rpm=spec.idleRPM;rpm<=spec.maxRPM;rpm+=Math.max(25,Math.floor((spec.maxRPM-spec.idleRPM)/24/25)*25))rpms.add(rpm);
 if(spec.vehicleProfile){rpms.add(spec.vehicleProfile.ratedRPM);for(const [rpm] of spec.vehicleProfile.curve)rpms.add(rpm);}
 const boostAllowed=!!type&&type!=='none'&&limit>0;
 const tcfg={...(tune||{}),boostPct:boostAllowed?(tune?.boostPct||0):0},boostLimit=boostTarget(limit,tcfg.boostPct),spool=boostSpoolScale(tcfg.boostPct);
 for(const rpm of [...rpms].sort((a,b)=>a-b)){
 const p={rpm,combustion:true,engineKW:spec.hybridProfile?spec.hybridProfile.generatorKW/.90:42};let turbo=initialTurbo();for(let i=0;i<30;i++)turbo=advanceTurbo(turbo,p,1,spec,type,boostLimit,.25,1,spool);
 const r=consumption(engine,p,1,engine.twoStroke ? .02 : .001,turbo.boost*(tcfg.intercooler?1:.88),tcfg);const o=tunedOutput(engine,p,r,1,spec,tcfg,bench,type);points.push({rpm,hp:o.hp,kw:o.kw,torque:o.torque,boost:turbo.boost,thermalKW:r.thermalKW,bsfc:o.kw>.5?r.fuelKgph*1000/o.kw:0});}return points;
}
