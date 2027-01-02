// v3.18.0 pure-electric (BEV) powertrains: dual-motor Model 3 Performance-style
// and tri-motor Model S Plaid-style. Pure math, no DOM; battery/motor ratings are
// representative model assumptions, not OEM controller maps.
import {clamp} from '../math/physicsMath.js';

export const EV_SOC=Object.freeze({low:10,target:55,hold:35,ceiling:95,manualCeiling:100,taper:6});
export const EV_RESERVE_SOC=2;
const MOTOR_EFF=.90;

// Electrical/vehicle-assist profiles keyed by engine id. Units: kW, Nm, kWh, rpm.
export const EV_PROFILES=Object.freeze({
 ev_m3:Object.freeze({id:'ev_m3',label:'Dual-motor · 75 kWh',batteryKWh:75,motorKW:380,motorNm:730,generatorKW:0,starterKW:0,dischargeKW:430,chargeKW:160,fastChargeKW:170,motorRatio:9.0,motorMaxRPM:20000,socLow:10,socTarget:55,socHold:35,socCeiling:95,chargeCeiling:100}),
 ev_plaid:Object.freeze({id:'ev_plaid',label:'Tri-motor · 100 kWh',batteryKWh:100,motorKW:760,motorNm:1420,generatorKW:0,starterKW:0,dischargeKW:850,chargeKW:220,fastChargeKW:250,motorRatio:8.3,motorMaxRPM:20000,socLow:10,socTarget:55,socHold:35,socCeiling:95,chargeCeiling:100})
});
export const DEFAULT_EV=EV_PROFILES.ev_m3;
export const evProfile=id=>EV_PROFILES[id]||DEFAULT_EV;

// Pure-electric base "engine" entries (no cylinders, no combustion). They are not
// added to the generic ENGINES catalog; stock EV vehicle profiles reference them.
export const EV_ENGINES=Object.freeze([
 Object.freeze({id:'ev_m3',ev:true,name:'Model 3 Performance dual-motor',layout:'Dual motor · AWD',order:[],description:'Pure electric dual-motor drive: no combustion engine, no fuel. A single-speed reduction feeds both axles from a 75 kWh battery.'}),
 Object.freeze({id:'ev_plaid',ev:true,name:'Model S Plaid tri-motor',layout:'Tri motor · AWD',order:[],description:'Pure electric tri-motor drivetrain with a 100 kWh battery and single-speed reduction. No fuel, no exhaust.'})
]);
export const evEngine=id=>EV_ENGINES.find(e=>e.id===id)||EV_ENGINES[0];

export function evBands(profile={}){
 return {
  low:Number.isFinite(profile?.socLow)?profile.socLow:EV_SOC.low,
  target:Number.isFinite(profile?.socTarget)?profile.socTarget:EV_SOC.target,
  hold:Number.isFinite(profile?.socHold)?profile.socHold:EV_SOC.hold,
  ceiling:Number.isFinite(profile?.socCeiling)?profile.socCeiling:EV_SOC.ceiling,
  manualCeiling:Number.isFinite(profile?.chargeCeiling)?profile.chargeCeiling:EV_SOC.manualCeiling
 };
}

// Motor capability available to the traction model before the wheel step.
export function evMotorAvailableKW(s,c,dt){
 const p=c.evProfile||DEFAULT_EV,demand=c.ignition?clamp(c.motorDemand??0,0,p.motorKW):0;
 const soc=Number.isFinite(s.soc)?s.soc:65;
 const discharge=dt>0?Math.min(p.dischargeKW,Math.max(0,soc-EV_RESERVE_SOC)*p.batteryKWh*.01*3600/dt):0;
 return Math.min(demand,discharge*MOTOR_EFF);
}

// Authoritative battery accounting for the pure EV: traction draws motorKW/0.90
// from the pack, regen (already × REGEN_EFF in the wheel model) charges it back,
// and the SOC guard keeps the pack inside [EV_RESERVE_SOC, 100].
export function evPower(s,c,dt){
 const p=c.evProfile||DEFAULT_EV,soc=Number.isFinite(s.soc)?s.soc:65;
 const demand=c.ignition?clamp(c.motorDemand??0,0,p.motorKW):0;
 const discharge=dt>0?Math.min(p.dischargeKW,Math.max(0,soc-EV_RESERVE_SOC)*p.batteryKWh*.01*3600/dt):0;
 const ceiling=evBands(p).ceiling;
 const chargeHeadroom=dt>0?Math.min(p.chargeKW,Math.max(0,ceiling-soc)*p.batteryKWh*.01*3600/dt):0;
 const regenKW=clamp(c.regenKW||0,0,chargeHeadroom);
 const motorAvailableKW=Math.min(demand,discharge*MOTOR_EFF);
 const motorKW=Math.min(motorAvailableKW,Math.max(0,c.actualMotorKW??motorAvailableKW));
 const batteryKW=motorKW/MOTOR_EFF-regenKW;
 const nextSoc=clamp(soc-batteryKW*dt/(3600*p.batteryKWh)*100,EV_RESERVE_SOC,100);
 const target=c.motorShaftRPM??(c.ignition&&motorKW>.01?Math.min(p.motorMaxRPM,800+demand/Math.max(1,p.motorKW)*(p.motorMaxRPM-800)):0);
 const motorRPM=c.motorShaftRPM!=null?Math.max(0,target):s.motorRPM+clamp(target-s.motorRPM,-3000*dt,4000*dt);
 return {soc:nextSoc,motorRPM,regenKW,engineKW:0,generatorKW:0,motorKW,motorAvailableKW,batteryKW,starterKW:0,wantsEngine:false};
}

// Constant-torque then constant-power motor curve for compare / dyno views.
export function evMotorCurve(profile){
 const p=profile||DEFAULT_EV,maxRpm=p.motorMaxRPM,omegaMax=p.motorMaxRPM*Math.PI/30;
 // Base speed: rpm where peak power equals peak torque × omega.
 const baseOmega=Math.max(1,p.motorKW*1000/p.motorNm),baseRpm=clamp(baseOmega*30/Math.PI,1,maxRpm);
 const points=[];
 for(let i=0;i<=24;i++){
  const rpm=Math.round(Math.max(1,maxRpm*i/24));
  const omega=Math.min(omegaMax,rpm*Math.PI/30);
  const torque=Math.min(p.motorNm,p.motorKW*1000/Math.max(1,omega));
  const kw=Math.min(p.motorKW,torque*omega/1000);
  points.push({rpm,kw,hp:kw/.745699872,torque:rpm<=baseRpm?p.motorNm:torque});
 }
 return points;
}
