// Module: app/controller/sceneUpdate — maps a SimulationState snapshot + config to the EngineScene.update payload.
import {sanitizeFaults,misfireEffect} from '../../core/engine/faults.js';
import {getSpec} from '../../core/sim/consumption.js';
import {boostTarget as tuningBoostTarget} from '../../core/engine/tuning.js';

export function applySceneUpdate(scene,s,c){
 const f=sanitizeFaults(c.faults);
 const vibration=s.power.combustion&&f.misfire>0?misfireEffect(f.misfire,s.meter.seconds,true).vibration:0;
 scene?.update({rpm:s.power.rpm,combustion:s.power.combustion,power:s.power,turbo:s.turbo,vibration,throttle:c.throttle,boostLimit:tuningBoostTarget(c.boostLimit,c.tune?.boostPct),exhaust:{preset:c.exhaustPreset,popIntensity:c.popIntensity,balance:c.balance,timing:c.tune?.timing||0,camProfile:c.tune?.camProfile||'stock',boostPct:c.tune?.boostPct||0},faults:f,rates:s.rates,effects:c.fxMode,systemState:{tune:c.tune,bench:s.bench,rpm:s.power.rpm,spec:getSpec(c.engine),throttle:c.throttle}});
}
