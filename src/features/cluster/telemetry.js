// Module: features/cluster/telemetry — one shared reading of all live telemetry, so every cluster style shows identical numbers.
import {vehicleSpec} from '../../core/drivetrain/vehicle.js';
import {boostGauge,clamp01,displaySpeed,formatRpm,formatSpeed,gearTexts,oilGauge,pedalLoad,rpmRatio,temperatureGauge} from './clusterMath.js';
export const START=-135,SWEEP=270;
export const fmt0=n=>Number(n||0).toFixed(0);
export const fmt1=n=>(Number.isFinite(Number(n))?Number(n):0).toFixed(1);
export const dialAngle=frac=>START+SWEEP*clamp01(frac);

// One shared reading of all live telemetry, so every style shows identical numbers.
export function makeTelemetry(lab){
 const {engine={},spec={},power={},turbo={},bench={},vehicle={},output={},meter={},throttle=0,brake=0,selector='D',paused=false}=lab||{};
 const maxRPM=Number(spec.maxRPM)||8000;
 const rpm=Math.max(0,Number(power.rpm)||0);
 const kmh=displaySpeed(vehicle);
 const hybrid=!!engine.hybrid||!!spec.vehicleProfile?.powerSplit;
 const stationary=!!vehicleSpec(spec,!!engine.hybrid).transmission.bench;
 const air=spec.coolingType==='air';
 const temp=air?(bench.thermal?.blockTemp??bench.coolant??25):(bench.coolant??25);
 const warningTemperature=air?180:110;
 const gear=gearTexts({selector,gear:vehicle.gear,hybrid,stationary,shiftTime:vehicle.shiftTime||0});
 return {
  engine,spec,power,turbo,bench,vehicle,output,meter,
  rpm,maxRPM,n:Math.round(rpm),rpmText:formatRpm(rpm),rpmPct:rpmRatio(rpm,maxRPM),
  kmh,speedText:formatSpeed(kmh),
  hp:Number(output.hp)||0,torque:Number(output.torque)||0,
  boost:boostGauge(turbo.boost,lab?.boostLimit),oil:oilGauge(bench.oilPressure),
  temp:temperatureGauge(temp,warningTemperature),tempLabelKey:air?'stage.meter.metal':'stage.meter.coolant',air,
  gear,hybrid,stationary,selector,paused:!!paused,running:!!power.combustion,
  shiftTime:Number(vehicle.shiftTime)||0,
  pedals:pedalLoad(throttle,brake),
  tripKm:(Number(vehicle.distance)||0)/1000,fuelL:Number(meter.fuelL)||0,
  zeroTo100:Number.isFinite(vehicle.zeroTo100)?vehicle.zeroTo100:null,
  boostLimit:Math.max(.1,Number(lab?.boostLimit)||1),
 };
}
