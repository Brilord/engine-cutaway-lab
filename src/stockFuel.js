import {clamp} from './physicsMath.js';
// Approximate brake-power fuel map: nonzero spinning/idle overhead and
// an incremental load-dependent conversion efficiency. No measured BSFC map.
export function stockFuelLph(profile,rpm,shaftKW){
 if(rpm<=0)return 0;
 const f=profile.calibration.fuel,load=clamp(shaftKW/profile.peakKW,0,1),spin=clamp(rpm/profile.dimensions.maxRPM,0,1.1);
 const overhead=f.idleLph*Math.pow(Math.max(.5,rpm/800),.72);
 const efficiency=clamp(f.efficiency*(1-.09*load*load-.08*spin*spin),.22,.42);
 return overhead+Math.max(0,shaftKW)*3.6/(44*.745*efficiency);
}
