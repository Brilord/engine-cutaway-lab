export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const rpmToOmega=rpm=>rpm*Math.PI/30;
export const omegaToRPM=omega=>omega*30/Math.PI;
export const GRAVITY=9.81;
export const AIR_DENSITY=1.184;
