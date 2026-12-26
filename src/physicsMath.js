export const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
export const rpmToOmega=rpm=>rpm*Math.PI/30;
export const omegaToRPM=omega=>omega*30/Math.PI;
export const GRAVITY=9.81;
export const AIR_DENSITY=1.184; // kg/m³ at the 25 °C reference atmosphere
export const AIR_REFERENCE_C=25;
// Ideal-gas density ratio relative to the 25 °C reference used by every calibrated
// road-load and volumetric-efficiency coefficient (1.000 at 25 °C).
export const airDensityRatio=(ambientC=AIR_REFERENCE_C)=>{const c=clamp(Number.isFinite(ambientC)?ambientC:AIR_REFERENCE_C,-40,60);return (273.15+AIR_REFERENCE_C)/(273.15+c);};
