import {clamp} from '../math/physicsMath.js';
import {ENGINES} from '../engine/engine.js';
// Physical brake-fuel model for the stock vehicle profiles (v3.2.0).
// Fuel power = (shaft work + mechanical friction + pumping loss) / indicated
// efficiency. Friction follows a speed-dependent FMEP, pumping loss follows the
// intake depression at part load, and the indicated efficiency is anchored so the
// rated full-load point reproduces the calibration's peak brake efficiency.
// It is still a reduced-order map, not a manufacturer BSFC table.
// v3.19.0: Wankel profiles use the rotary equivalent displacement (0.654 L per
// rotor), a rotor-tip speed proxy and one working stroke per eccentric-shaft
// revolution (600 divisor), mirroring engine/turbo.js.
export const FRICTION={constant:.55,perPistonSpeed:.045,perPistonSpeed2:.0015}; // bar, Sp in m/s
export const PUMPING={maxBar:.5}; // wide-open-throttle manifold depression at closed throttle
export const PART_LOAD_LOSS=.06; // indicated-efficiency loss at zero load for a 10:1 engine (heat loss, spark retard)
// v3.5: high-expansion (high compression ratio) engines depend on full expansion for their
// efficiency; when throttled they lose indicated efficiency faster than a low-CR boosted engine.
// The penalty scales with compression ratio relative to 10:1 (dimensionless physics trend, no per-car value).
export const PART_LOAD_LOSS_CR_EXPONENT=3;
export const ROTARY_FMEP=Object.freeze({perRotorSpeed:1.4,extraBar:.3,discPerRotor:654}); // m/s per 1000 rpm, bar, cc
export const partLoadLoss=(profile,load)=>{
 const cr=clamp(profile?.dimensions?.compression||10,6,16);
 const crScale=clamp(Math.pow(cr/10,PART_LOAD_LOSS_CR_EXPONENT),.6,4);
 return PART_LOAD_LOSS*crScale*(1-clamp(load,0,1));
};
const LHV=44, FUEL_DENSITY=.745; // MJ/kg and kg/L for the gasoline-class stock models
const stockEngine=profile=>ENGINES.find(x=>x.id===profile.engineId);
const displacementL=profile=>{
 const e=stockEngine(profile);
 if(e?.rotary)return ROTARY_FMEP.discPerRotor*e.order.length/1000; // cc → L (654 cc per rotor: 13B = 1.308 L)
 const cylinders=e?e.order.length:4,d=profile.dimensions;
 return Math.PI/4*d.bore*d.bore*d.stroke*cylinders/1e6;
};
// Rotor-tip speed proxy for a Wankel; 2·stroke·rpm/60 (mean piston speed) for a 4-stroke,
// 2-stroke and piston stock profile.
const pistonSpeed=(profile,rpm)=>stockEngine(profile)?.rotary?rpm/1000*ROTARY_FMEP.perRotorSpeed:2*profile.dimensions.stroke*.001*rpm/60;
const cycleDivisor=profile=>stockEngine(profile)?.rotary?600:1200;
const fmepBar=(sp,rotary=false)=>FRICTION.constant+FRICTION.perPistonSpeed*sp+FRICTION.perPistonSpeed2*sp*sp+(rotary?ROTARY_FMEP.extraBar:0);
// Indicated efficiency anchored at the rated peak: full-load friction is the
// only loss at that point, so the anchor reproduces the calibration value.
export function indicatedEfficiency(profile){
 const rotary=!!stockEngine(profile)?.rotary,Vd=displacementL(profile),spR=pistonSpeed(profile,profile.ratedRPM);
 const frictionKW=fmepBar(spR,rotary)*Vd*profile.ratedRPM/cycleDivisor(profile);
 return profile.calibration.fuel.efficiency*(1+frictionKW/profile.peakKW);
}
export function stockFuelLph(profile,rpm,shaftKW){
 if(rpm<=0)return 0;
 const rotary=!!stockEngine(profile)?.rotary,Vd=displacementL(profile),r=profile.dimensions.maxRPM>0?Math.max(1,rpm):800;
 const sp=pistonSpeed(profile,r),div=cycleDivisor(profile);
 const frictionKW=fmepBar(sp,rotary)*Vd*r/div;
 // Brake mean effective pressure relative to the rated BMEP sets the part-load
 // manifold depression (a throttled engine pumps against intake vacuum).
 const bmep=Math.max(0,shaftKW)*1200/(Vd*r),bmepRated=profile.peakKW*1200/(Vd*profile.ratedRPM);
 const load=clamp(bmep/Math.max(1e-6,bmepRated),0,1);
 const pumpingKW=PUMPING.maxBar*(1-load)*Vd*r/div;
 const etaInd=indicatedEfficiency(profile)*(1-partLoadLoss(profile,load));
 const fuelKW=(Math.max(0,shaftKW)+frictionKW+pumpingKW)/Math.max(.15,etaInd);
 // LHV in MJ/kg, density kg/L → L/h = kW * 3.6 / (LHV * density)
 return fuelKW*3.6/(LHV*FUEL_DENSITY);
}
