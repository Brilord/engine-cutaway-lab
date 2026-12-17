import {initialPower,advancePower} from './power.js';
import {getSpec,emptyMeter,consumption,integrateMeter} from './consumption.js';
import {initialTurbo,advanceTurbo} from './turbo.js';
import {initialBench,tunedOutput,dynamics,advanceBench} from './bench.js';
import {initialVehicle,vehicleSpec,coupledRPM,advanceVehicle} from './vehicle.js';
export const zeroOutput=()=>({kw:0,hp:0,torque:0});
export function initialSimulation(engine){const power=initialPower();return {power,turbo:initialTurbo(),bench:initialBench(),output:zeroOutput(),meter:emptyMeter(),rates:consumption(engine,power,0),vehicle:initialVehicle()};}
// Pure step: no React, audio, rendering or timers.
export function stepSimulation(s,c,dt){
 const spec=getSpec(c.engine),throttle=c.brake>.02?0:c.throttle;
 const driveRPM=coupledRPM(s.vehicle,vehicleSpec(spec,c.engine.hybrid),spec,throttle,c.selector);
 const power=advancePower(s.power,{ignition:c.ignition,hybrid:c.engine.hybrid,targetRPM:c.targetRPM,maxRPM:spec.maxRPM,mode:c.mode,load:c.load,throttle,driveRPM,dynamics:dynamics(spec,s.output,s.bench,c.tune)},dt);
 const turbo=advanceTurbo(s.turbo,power,throttle,spec,c.turboType,c.boostLimit,dt);
 const rates=consumption(c.engine,power,throttle,c.engine.twoStroke?.02:.001,turbo.boost*(c.tune.intercooler?1:.88),c.tune);
 const output=tunedOutput(c.engine,power,rates,throttle,spec,c.tune,s.bench,c.turboType);
 const bench=advanceBench(s.bench,power,rates,output,spec,c.tune,dt);
 const vehicle=advanceVehicle(s.vehicle,{spec,power,output,selector:c.selector,ignition:c.ignition,hybrid:c.engine.hybrid,throttle,brake:c.brake},dt);
 return {power,turbo,rates,output,bench,vehicle,meter:integrateMeter(s.meter,rates,dt)};
}
