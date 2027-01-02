import {operatingProfile} from '../data/engineOperatingProfiles.js';
import {clamp} from '../math/physicsMath.js';
import {HYBRID_PRESETS,hybridProfile} from '../drivetrain/hybridPresets.js';
import {evProfile} from '../drivetrain/ev.js';
import {airCharge} from '../engine/combustion.js';
import {stockTorque} from '../data/vehicleProfiles.js';
import {stockFuelLph} from '../data/stockFuel.js';
import {tuningTorqueFactor} from '../engine/tuning.js';
// Representative educational configurations, not manufacturer specifications.
// Displacement is derived from bore, stroke and cylinder count.
export const PRESETS={
 single:['Gasoline',72,61.4,10,9000],i2:['Gasoline',80,68.6,11,8500],i3:['Gasoline',71,84,10.5,6500],
 i4:['Gasoline',86,86,10.5,7000],i5:['Gasoline',82.5,92.8,10,6500],i6:['Gasoline',84,90,11,7000],
 v6:['Gasoline',95.5,86,11,6800],v8c:['Gasoline',103.25,92,10.7,6500],v8f:['Gasoline',94,90,12,8500],
 ...Object.fromEntries(HYBRID_PRESETS.map(p=>[p.engine.id,p.dimensions])),diesel4:['Diesel',84,90,16.5,4500],
 diesel6:['Diesel',100,127,17.5,3200],ethanol4:['Ethanol',86,86,12,7000],lpg4:['LPG',86,86,10.5,6500],boxer4:['Gasoline',86,86,12,7500],boxer6:['Gasoline',102,81.5,12,8500],v10:['Gasoline',84.5,92.8,12.5,8500],v12:['Gasoline',95,76.4,12,8500],w16:['Gasoline',86,86,9,6500],rotary:['Gasoline',0,0,10,9000],two250:['Gasoline',66.4,72,8,10500],truck13:['Diesel',130,163,17,2300],marine100:['Diesel',250,340,16,1000],radial9:['Gasoline',155.6,158.8,7,2700],hydrogen4:['Hydrogen',86,86,12,6500],
 flat6:['Gasoline',102,81.5,13.5,9000],diesel_i6_30:['Diesel',84,90,16.8,4800],
 v12_tt:['Gasoline',82,94,9,7200],v8_sc:['Gasoline',103.25,92.2,9.5,6500],i5_turbo:['Gasoline',82.5,92.8,10,7000],vr6_32:['Gasoline',84,95.9,10.85,6500],f1_v10:['Gasoline',96,41.4,13,19000],bike_i4:['Gasoline',76,55,12.5,14500],bike_vtwin:['Gasoline',106,67.9,12.7,10500],bike_i3:['Gasoline',78,62.1,11.5,11500]
};
export const FUELS={
 Gasoline:{density:.745,oxygen:(12.5*32)/(8*12.011+18*1.008),ignition:'Spark',lhv:44},
 Diesel:{density:.835,oxygen:(18.5*32)/(12*12.011+26*1.008),ignition:'Compression',lhv:43},
 Ethanol:{density:.789,oxygen:(3*32)/(2*12.011+6*1.008+15.999),ignition:'Spark',lhv:26.8},
 Hydrogen:{density:.0708,oxygen:8,ignition:'Spark',lhv:120},
 LPG:{density:.51,oxygen:(5*32)/(3*12.011+8*1.008),ignition:'Spark',lhv:46.4}
};
export function getSpec(engine){if(engine.ev){const prof=engine.vehicleProfile?.evProfile||evProfile(engine.id);return {id:engine.id,fuel:'Electric',bore:0,stroke:0,compression:0,maxRPM:prof.motorMaxRPM,cylinders:0,cc:0,liters:0,idleRPM:0,operating:null,coolingType:'liquid',ignition:'Electric',rotary:false,twoStroke:false,vehicleProfile:engine.vehicleProfile||null,hybridProfile:null,evProfile:prof};}const base=PRESETS[engine.id]||engine.basePreset||['Gasoline',86,86,10.5,7000],custom=engine.customSpec||{};const fuel=custom.fuel??base[0],bore=engine.rotary?0:(custom.bore??base[1]),stroke=engine.rotary?0:(custom.stroke??base[2]),compression=custom.compression??base[3],maxRPM=custom.maxRPM??base[4];const cylinders=engine.order.length,cc=engine.rotary?1308:Math.PI/4*bore*bore*stroke*cylinders/1000;return {id:engine.id,fuel,bore,stroke,compression,maxRPM,cylinders,cc,liters:cc/1000,idleRPM:engine.vehicleProfile?800:Math.min(maxRPM*.8,operatingProfile(engine.operatingId||engine.id).idle),operating:engine.vehicleProfile?null:operatingProfile(engine.operatingId||engine.id),coolingType:engine.radial?"air":engine.id==="marine100"?"marine":"liquid",ignition:FUELS[fuel].ignition,rotary:!!engine.rotary,twoStroke:!!engine.twoStroke,vehicleProfile:engine.vehicleProfile||null,hybridProfile:engine.hybrid?(engine.hybridProfileData||hybridProfile(engine.id)):null,customBuild:engine.customBuild||null,customTransmission:engine.customTransmission||null};}
export function customSpec(engine,values){if(engine.rotary||engine.ev)return null;const s=getSpec(engine),bound=(v,a,b,f)=>Number.isFinite(+v)?Math.max(a,Math.min(b,+v)):f;return {id:engine.id,bore:bound(values.bore,25,350,s.bore),stroke:bound(values.stroke,20,600,s.stroke),compression:bound(values.compression,6,25,s.compression),maxRPM:Math.round(bound(values.maxRPM,900,12000,s.maxRPM)/100)*100};}
export function engineTitle(engine){const s=getSpec(engine);if(s.evProfile)return s.evProfile.batteryKWh+' kWh · '+engine.name;return s.liters.toFixed(s.liters<1?2:1)+' L · '+engine.name;}
export function emptyMeter(){return {fuelL:0,fuelKg:0,oxygenKg:0,airKg:0,oilMl:0,seconds:0};}
// Sea-level, warmed engine; unboosted, simplified volumetric efficiency and mixture.
// Diesel uses lean mixtures; spark ignition uses approximate stoichiometry.
// Lubricant loss is a configurable demonstration ratio, not a prediction of wear.
export function consumption(engine,power,throttle,oilRatio=.001,boost=0,tune={}){
 const spec=getSpec(engine);
 // v3.18.0 pure EV: no combustion, no fuel, no oxygen — only battery electric energy.
 if(spec.fuel==='Electric')return {fuelLph:0,fuelKgph:0,oxygenKgph:0,airKgph:0,oilMlph:0,oxygenInKgph:0,lambda:0,thermalKW:0,co2Kgph:0,afr:0,ve:0,manifoldBar:1};
 const fuel=FUELS[spec.fuel],rpm=Math.max(0,power.rpm||0),t=Math.max(0,Math.min(1,throttle||0));
 const load=engine.hybrid&&!spec.hybridProfile?.parallel?Math.max(t,Math.min(1,(power.engineKW||0)/((spec.hybridProfile?.generatorKW||42)/.90))):t;
 const diesel=spec.fuel==='Diesel',charge=airCharge(spec,rpm,load,boost,tune);
 const {ve,manifoldBar,densityRatio}=charge;
 let airKgph=spec.liters*.001*rpm/(engine.twoStroke||engine.rotary?1:2)*60*1.184*ve*densityRatio;
 if(!power.combustion||power.fuelCut||rpm===0)return {fuelLph:0,fuelKgph:0,oxygenKgph:0,airKgph,oilMlph:0,oxygenInKgph:airKgph*.232,lambda:0,thermalKW:0,co2Kgph:0,afr:0,ve,manifoldBar};
 const lambda=spec.fuel==='Hydrogen'?2.4-.9*load:diesel?(5-3.55*load)/Math.min(1,(spec.operating?.ratedRPM||spec.maxRPM)/Math.max(1,rpm))*(1+.28*Math.max(0,(rpm-(spec.operating?.ratedRPM||spec.maxRPM))/Math.max(1,spec.maxRPM-(spec.operating?.ratedRPM||spec.maxRPM)))):Math.max(1,1.02-.02*load+(tune.mixture||0));
 let fuelKgph=airKgph/(fuel.oxygen/.232*lambda);
 if(spec.vehicleProfile?.calibration){
  // v3.16.0: workshop tuning scales the fuel/air demand estimate for stock profiles too (identity at Stock).
  const boostAllowed=!!spec.vehicleProfile.induction&&spec.vehicleProfile.induction!=='none';
  const kw=stockTorque(spec.vehicleProfile,rpm,t,manifoldBar)*rpm*Math.PI/30000*tuningTorqueFactor(tune,clamp(rpm/spec.maxRPM,0,1.1),0,boostAllowed);
  fuelKgph=stockFuelLph(spec.vehicleProfile,rpm,kw)*fuel.density;
  // Air/oxygen flows follow the estimated commanded mixture; manifold pressure
  // remains a separate reduced-order cylinder illustration.
  airKgph=fuelKgph*fuel.oxygen/.232*lambda;
 }
 const fuelLph=fuelKgph/fuel.density,oxygenKgph=fuelKgph*fuel.oxygen;
 return {ve,manifoldBar,fuelLph,fuelKgph,oxygenKgph,airKgph,oilMlph:fuelLph*1000*Math.max(0,Math.min(.03,oilRatio)),oxygenInKgph:airKgph*.232,lambda,thermalKW:fuelKgph*fuel.lhv/3.6,co2Kgph:fuelKgph*({Gasoline:3.08,Diesel:3.1,Ethanol:1.91,LPG:2.99,Hydrogen:0}[spec.fuel]),afr:airKgph/Math.max(.000001,fuelKgph)};
}
export function integrateMeter(m,r,dt){const h=Math.max(0,Math.min(.25,dt))/3600;return {fuelL:m.fuelL+r.fuelLph*h,fuelKg:m.fuelKg+r.fuelKgph*h,oxygenKg:m.oxygenKg+r.oxygenKgph*h,airKg:m.airKg+r.airKgph*h,oilMl:m.oilMl+r.oilMlph*h,seconds:m.seconds+h*3600};}
