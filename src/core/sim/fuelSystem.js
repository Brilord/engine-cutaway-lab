// v4.1.0 fuel tank + fuel-usage accounting (pure). The instantaneous flow comes from the
// physics-based consumption() map (RPM, load, displacement, BSFC/AFR, fuel cut, idle flow);
// this module integrates it into a tank level, cumulative fuel used and trip economy.
// Pure EVs have a 0 L tank: hasLiquidFuel() is false and no gauge is shown.
import {clamp} from '../math/physicsMath.js';
import {tankLiters} from '../data/fuelTanks.js';
export const FUEL_LOW_PCT=15; // low-fuel warning threshold (% of tank)
export function initialFuel(engine){
 const capacityL=Math.max(0,Number(tankLiters(engine))||0);
 return {capacityL,levelL:capacityL,usedL:0,distanceM:0};
}
export const hasLiquidFuel=fuel=>(Number(fuel?.capacityL)||0)>0;
export function fuelPercent(fuel){
 const cap=Number(fuel?.capacityL)||0;
 return cap>0?clamp((Number(fuel.levelL)||0)/cap*100,0,100):0;
}
// Integrate one solver step. `fuelLph` is the live consumption() rate (already 0 during fuel cut,
// hybrid ICE-off and for pure EVs). Burn is capped at the fuel actually left in the tank.
// `speed` (m/s) accumulates trip distance for the km/L and L/100 km economy readouts.
export function stepFuel(fuel,fuelLph,dt,speed=0){
 if(!fuel||!hasLiquidFuel(fuel))return fuel;
 const h=clamp(Number(dt)||0,0,.25)/3600;
 const want=Math.max(0,Number(fuelLph)||0)*h;
 const burn=Math.min(want,Math.max(0,fuel.levelL));
 return {capacityL:fuel.capacityL,levelL:fuel.levelL-burn,usedL:fuel.usedL+burn,distanceM:fuel.distanceM+Math.abs(Number(speed)||0)*clamp(Number(dt)||0,0,.25)};
}
// 'none' (pure EV / no liquid fuel) | 'empty' (tank dry — engine starved) | 'low' | 'ok'
export function fuelStatus(fuel){
 if(!hasLiquidFuel(fuel))return 'none';
 if((Number(fuel.levelL)||0)<=1e-9)return 'empty';
 return fuelPercent(fuel)<=FUEL_LOW_PCT?'low':'ok';
}
export const fuelStarved=fuel=>hasLiquidFuel(fuel)&&(Number(fuel.levelL)||0)<=1e-9;
// Trip economy from fuel used and distance travelled since the last refuel / reset.
export function fuelEconomy(fuel){
 const used=Number(fuel?.usedL)||0,km=(Number(fuel?.distanceM)||0)/1000;
 if(!(used>0)||!(km>0))return {kmPerL:null,lPer100km:null,rangeKm:null};
 const kmPerL=km/used,lPer100km=used/km*100;
 return {kmPerL,lPer100km,rangeKm:(Number(fuel.levelL)||0)/used*km};
}
// Instantaneous economy while moving (L/100 km) from the live flow and road speed.
export function instantEconomy(fuelLph,speed){
 const kmh=Math.abs(Number(speed)||0)*3.6;
 if(!(kmh>.5)||!(fuelLph>=0))return null;
 return fuelLph/kmh*100;
}
// Top the tank back up and clear the fuel-used / trip-economy statistics.
export function refuelFuel(fuel){return {capacityL:Number(fuel?.capacityL)||0,levelL:Number(fuel?.capacityL)||0,usedL:0,distanceM:0};}
// Remaining running time at the current flow rate (hours), null if the engine is not burning fuel.
export function hoursToEmpty(fuel,fuelLph){
 const flow=Number(fuelLph)||0;if(!(flow>0)||!hasLiquidFuel(fuel))return null;
 return Math.max(0,Number(fuel.levelL)||0)/flow;
}
