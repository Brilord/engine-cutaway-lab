import {clamp} from '../math/physicsMath.js';
import {ENGINES} from '../engine/engine.js';
// Physical brake-fuel model for the stock vehicle profiles (v3.2.0).
// Fuel power = (shaft work + mechanical friction + pumping loss) / indicated
// efficiency. Friction follows a speed-dependent FMEP, pumping loss follows the
// intake depression at part load, and the indicated efficiency is anchored so the
// rated full-load point reproduces the calibration's peak brake efficiency.
// It is still a reduced-order map, not a manufacturer BSFC table.
export const FRICTION={constant:.55,perPistonSpeed:.045,perPistonSpeed2:.0015}; // bar, Sp in m/s
export const PUMPING={maxBar:.5}; // wide-open-throttle manifold depression at closed throttle
export const PART_LOAD_LOSS=.06; // indicated-efficiency loss at zero load for a 10:1 engine (heat loss, spark retard)
// v3.5: high-expansion (high compression ratio) engines depend on full expansion for their
// efficiency; when throttled they lose indicated efficiency faster than a low-CR boosted engine.
// The penalty scales with compression ratio relative to 10:1 (dimensionless physics trend, no per-car value).
export const PART_LOAD_LOSS_CR_EXPONENT=3;
export const partLoadLoss=(profile,load)=>{
 const cr=clamp(profile?.dimensions?.compression||10,6,16);
 const crScale=clamp(Math.pow(cr/10,PART_LOAD_LOSS_CR_EXPONENT),.6,4);
 return PART_LOAD_LOSS*crScale*(1-clamp(load,0,1));
};
const LHV=44, FUEL_DENSITY=.745; // MJ/kg and kg/L for the gasoline-class stock models
const displacementL=profile=>{
 const e=ENGINES.find(x=>x.id===profile.engineId);
 const cylinders=e?e.order.length:4,d=profile.dimensions;
 return Math.PI/4*d.bore*d.bore*d.stroke*cylinders/1e6;
};
const fmepBar=sp=>FRICTION.constant+FRICTION.perPistonSpeed*sp+FRICTION.perPistonSpeed2*sp*sp;
// Indicated efficiency anchored at the rated peak: full-load friction is the
// only loss at that point, so the anchor reproduces the calibration value.
export function indicatedEfficiency(profile){
 const Vd=displacementL(profile),spR=2*profile.dimensions.stroke*.001*profile.ratedRPM/60;
 const frictionKW=fmepBar(spR)*Vd*profile.ratedRPM/1200;
 return profile.calibration.fuel.efficiency*(1+frictionKW/profile.peakKW);
}
export function stockFuelLph(profile,rpm,shaftKW){
 if(rpm<=0)return 0;
 const Vd=displacementL(profile),r=profile.dimensions.maxRPM>0?Math.max(1,rpm):800;
 const sp=2*profile.dimensions.stroke*.001*r/60;
 const frictionKW=fmepBar(sp)*Vd*r/1200;
 // Brake mean effective pressure relative to the rated BMEP sets the part-load
 // manifold depression (a throttled engine pumps against intake vacuum).
 const bmep=Math.max(0,shaftKW)*1200/(Vd*r),bmepRated=profile.peakKW*1200/(Vd*profile.ratedRPM);
 const load=clamp(bmep/Math.max(1e-6,bmepRated),0,1);
 const pumpingKW=PUMPING.maxBar*(1-load)*Vd*r/1200;
 const etaInd=indicatedEfficiency(profile)*(1-partLoadLoss(profile,load));
 const fuelKW=(Math.max(0,shaftKW)+frictionKW+pumpingKW)/Math.max(.15,etaInd);
 // LHV in MJ/kg, density kg/L → L/h = kW * 3.6 / (LHV * density)
 return fuelKW*3.6/(LHV*FUEL_DENSITY);
}
