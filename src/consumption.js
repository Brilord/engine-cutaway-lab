import {densityMultiplier} from './turbo.js';
// Representative educational configurations, not manufacturer specifications.
// Displacement is derived from bore, stroke and cylinder count.
export const PRESETS={
 single:['Gasoline',72,61.4,10,9000],i2:['Gasoline',80,68.6,11,8500],i3:['Gasoline',71,84,10.5,6500],
 i4:['Gasoline',86,86,10.5,7000],i5:['Gasoline',82.5,92.8,10,6500],i6:['Gasoline',84,90,11,7000],
 v6:['Gasoline',95.5,86,11,6800],v8c:['Gasoline',103.25,92,10.7,6500],v8f:['Gasoline',94,90,12,8500],
 hybrid:['Gasoline',80.5,97.6,13,6500],diesel4:['Diesel',84,90,16.5,4500],
 diesel6:['Diesel',100,127,17.5,3200],ethanol4:['Ethanol',86,86,12,7000],lpg4:['LPG',86,86,10.5,6500]
};
export const FUELS={
 Gasoline:{density:.745,oxygen:(12.5*32)/(8*12.011+18*1.008),ignition:'Spark',lhv:44},
 Diesel:{density:.835,oxygen:(18.5*32)/(12*12.011+26*1.008),ignition:'Compression',lhv:43},
 Ethanol:{density:.789,oxygen:(3*32)/(2*12.011+6*1.008+15.999),ignition:'Spark',lhv:26.8},
 LPG:{density:.51,oxygen:(5*32)/(3*12.011+8*1.008),ignition:'Spark',lhv:46.4}
};
export function getSpec(engine){const [fuel,bore,stroke,compression,maxRPM]=PRESETS[engine.id];const cylinders=engine.order.length,cc=Math.PI/4*bore*bore*stroke*cylinders/1000;return {fuel,bore,stroke,compression,maxRPM,cylinders,cc,liters:cc/1000,ignition:FUELS[fuel].ignition};}
export function engineTitle(engine){const s=getSpec(engine);return s.liters.toFixed(s.liters<1?2:1)+' L · '+engine.name;}
export function emptyMeter(){return {fuelL:0,fuelKg:0,oxygenKg:0,airKg:0,oilMl:0,seconds:0};}
// Sea-level, warmed engine; unboosted, simplified volumetric efficiency and mixture.
// Diesel uses lean mixtures; spark ignition uses approximate stoichiometry.
// Lubricant loss is a configurable demonstration ratio, not a prediction of wear.
export function consumption(engine,power,throttle,oilRatio=.001,boost=0){
 const spec=getSpec(engine),fuel=FUELS[spec.fuel],rpm=Math.max(0,power.rpm||0),t=Math.max(0,Math.min(1,throttle||0));
 if(!power.combustion||rpm===0)return {fuelLph:0,fuelKgph:0,oxygenKgph:0,airKgph:0,oilMlph:0,oxygenInKgph:0,lambda:0,thermalKW:0};
 const load=engine.hybrid?Math.max(t,Math.min(1,(power.engineKW||0)/45)):t;
 const diesel=spec.fuel==='Diesel',fill=diesel?.82+.08*load:.16+.74*load;
 const lambda=diesel?5-3.55*load:1.02-.02*load;
 const airKgph=spec.liters*.001*rpm/2*60*1.184*fill*densityMultiplier(boost);
 const fuelKgph=airKgph/(fuel.oxygen/.232*lambda);
 const fuelLph=fuelKgph/fuel.density,oxygenKgph=fuelKgph*fuel.oxygen;
 return {fuelLph,fuelKgph,oxygenKgph,airKgph,oilMlph:fuelLph*1000*Math.max(0,Math.min(.01,oilRatio)),oxygenInKgph:airKgph*.232,lambda,thermalKW:fuelKgph*fuel.lhv/3.6};
}
export function integrateMeter(m,r,dt){const h=Math.max(0,Math.min(.25,dt))/3600;return {fuelL:m.fuelL+r.fuelLph*h,fuelKg:m.fuelKg+r.fuelKgph*h,oxygenKg:m.oxygenKg+r.oxygenKgph*h,airKg:m.airKg+r.airKgph*h,oilMl:m.oilMl+r.oilMlph*h,seconds:m.seconds+h*3600};}
