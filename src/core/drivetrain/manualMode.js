// v4.2.0 manual gearbox kind resolver: H-pattern gate + clutch pedal for road cars, sequential
// paddles for F1, motorcycles and paddle-shift dual-clutch cars. Pure.
import {vehicleSpec} from './vehicle.js';
import {gearCount} from './transmission.js';
export function manualShiftKind(engine,spec){
 const v=vehicleSpec(spec,!!engine?.hybrid);
 const label=String(v.transmission?.label||'').toLowerCase(),id=String(engine?.id||'');
 if(engine?.ev||engine?.hybrid||v.transmission?.bench)return 'none';
 if(/^f1_/.test(id)||/^bike_/.test(id)||/sequential|dual-clutch|dct|pdk/.test(label))return 'sequential';
 return 'hpattern';
}
export function manualGearCount(engine,spec){return gearCount(vehicleSpec(spec,!!engine?.hybrid));}
export function isManualSelector(selector){return selector==='M';}
