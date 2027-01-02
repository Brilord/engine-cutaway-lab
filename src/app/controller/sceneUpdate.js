// Module: app/controller/sceneUpdate — maps a SimulationState snapshot + config to the EngineScene.update payload.
import {sanitizeFaults,misfireEffect} from '../../core/engine/faults.js';
import {getSpec} from '../../core/sim/consumption.js';
import {boostTarget as tuningBoostTarget} from '../../core/engine/tuning.js';
import {transmissionViewModel} from '../../core/drivetrain/transmissionView.js';
import {awdViewModel} from '../../core/drivetrain/awdView.js';

export function applySceneUpdate(scene,s,c){
 const f=sanitizeFaults(c.faults),spec=getSpec(c.engine);
 const transmission=transmissionViewModel({spec,engine:c.engine,vehicle:s.vehicle,power:s.power,selector:c.selector,ignition:c.ignition,throttle:c.throttle,brake:c.brake,clutchPedal:c.clutch||0,hPattern:c.hPattern!==false,assist:!!c.clutchAssist});
 const vibration=s.power.combustion&&f.misfire>0?misfireEffect(f.misfire,s.meter.seconds,true).vibration:0;
 const awdView=awdViewModel({spec,vehicle:s.vehicle,power:s.power,engine:c.engine,throttle:c.throttle,brake:c.brake,selector:c.selector});
 scene?.update({rpm:s.power.rpm,combustion:s.power.combustion,power:s.power,turbo:s.turbo,vibration,throttle:c.throttle,boostLimit:tuningBoostTarget(c.boostLimit,c.tune?.boostPct),exhaust:{preset:c.exhaustPreset,popIntensity:c.popIntensity,balance:c.balance,timing:c.tune?.timing||0,camProfile:c.tune?.camProfile||'stock',boostPct:c.tune?.boostPct||0},faults:f,rates:s.rates,effects:c.fxMode,systemState:{tune:c.tune,bench:s.bench,rpm:s.power.rpm,spec,throttle:c.throttle},transmission,thermal:!!c.thermalView,awd:!!c.awdView,awdView,ignition:!!c.ignition,battery:s.battery||null,batteryView:!!c.batteryView,graphicsMode:c.graphicsMode||'high'});
}
