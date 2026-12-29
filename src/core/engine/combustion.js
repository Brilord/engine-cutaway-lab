// Reduced-order cylinder thermodynamics. Absolute pressure in bar, volume in cm³.
// Not a CFD model: the burn curve is prescribed, not solved from chemistry.
import {clamp,airDensityRatio} from '../math/physicsMath.js';
import {camVeFactor,exhaustFlowFactor,camProfile} from './tuning.js';
export function airCharge(spec,rpm,load,boost=0,tune={}){
 const speed=clamp(rpm/spec.maxRPM,0,1.1),t=clamp(load,0,1),diesel=spec.fuel==='Diesel';
 const op=spec.operating;
 const baseVe=op?clamp((.76+.25*Math.exp(-Math.pow((speed-op.peak)/.36,2))-.045*speed**4)*op.ve+(tune.valveTiming||0)/180,.50,1.17):clamp(.80+.13*Math.exp(-Math.pow((speed-.58)/.35,2))-.12*speed**4+(tune.valveTiming||0)/180,.58,1.08);
 // v3.16.0 Tuning Workshop: cam profile and free-flow exhaust shift breathing across the rpm band.
 // Both factors are exactly 1 at Stock values, so every baseline calibration is unchanged.
 const ve=clamp(baseVe*camVeFactor(tune.camProfile,speed)*exhaustFlowFactor(tune.exhaustPreset,speed),.40,1.45);
 const manifoldBar=1.01325*(diesel?.94+.02*t:.19+.81*t)+Math.max(0,boost);
 // Intake density tracks ambient temperature through the ideal-gas law; the
 // 25 °C reference reproduces the original coefficients exactly.
 const ambientRatio=airDensityRatio(tune?.ambientC);
 const densityRatio=(manifoldBar/1.01325)/(1+.09*Math.max(0,boost))*ambientRatio;
 return {ve,manifoldBar,densityRatio,ambientRatio};
}
export function knockRisk(spec,charge,tune={},coolant=90){
 if(spec.fuel==='Diesel'||spec.rotary)return 0;
 // Fuel anti-knock margin: ethanol blends and propane (RON ~105) resist knock
 // better than gasoline; hydrogen's low ignition energy keeps its margin modest.
 const fuelMargin=spec.fuel==='Ethanol'?.55:spec.fuel==='Hydrogen'?.16:spec.fuel==='LPG'?.14:0;
 // A cooling fault adds a hot-spot knock margin bonus that only appears once the engine is hot; 0 when healthy.
 const faultKnock=(tune.coolingFault||0)*clamp((coolant-95)/40,0,1)*.35;
 const camKnock=camProfile(tune.camProfile).knock;
 return clamp((spec.compression-10)*.055+(charge.manifoldBar-1.4)*.42+(tune.timing||0)*.025+(coolant-95)*.006-fuelMargin+faultKnock+camKnock,0,1);
}
export function cylinderVolume(spec,phase){
 // Phase 0 denotes firing TDC; a two-stroke uses one revolution per cycle.
 const theta=phase* (spec.twoStroke? .5:1),ratio=3.4;
 const travel=(1-Math.cos(theta)+ratio-Math.sqrt(ratio**2-Math.sin(theta)**2))/2;
 return spec.cc/spec.cylinders*(1/(spec.compression-1)+travel);
}
function smooth(x){x=clamp(x,0,1);return x*x*(3-2*x);}
export function cycleParameters(spec,power,rates,tune={},coolant=90){
 const map=Math.max(.12,rates.manifoldBar||.2),combusting=!!power.combustion;
 const diesel=spec.fuel==='Diesel',spin=clamp(power.rpm/spec.maxRPM,0,1);
 const lambda=rates.lambda||1;
 const trapped=spec.twoStroke?.73:1;
 const tdc=map*(1+(spec.compression-1)*trapped)**1.30;
 const risk=combusting?knockRisk(spec,{manifoldBar:map},tune,coolant):0;
 const heatRise=combusting?tdc*(diesel?1.6:2.45)*clamp(1/lambda,.42,1)*(1-.25*risk):0;
 const advance=(diesel?7:15+12*spin)+(tune.timing||0);
 return {map,tdc,heatRise,advance,duration:diesel?65:48+20*spin,knock:risk,spinning:power.rpm>0};
}
export function cylinderPressure(spec,phase,params){
 if(spec.rotary||!params?.spinning)return 0;
 const d=((phase*180/Math.PI)%720+720)%720,physical=d*(spec.twoStroke?.5:1);
 const volume=cylinderVolume(spec,phase),clearance=spec.cc/spec.cylinders/(spec.compression-1);
 const vr=volume/clearance,exhaust=1.08;
 if(spec.twoStroke&&physical>=125&&physical<=235)return exhaust;
 if(!spec.twoStroke&&d>=180&&d<360)return exhaust;
 if(!spec.twoStroke&&d>=360&&d<540)return params.map;
 const before=spec.twoStroke?physical>180:d>=540,angle=before?physical-(spec.twoStroke?360:720):physical;
 const burn=smooth((angle+params.advance)/params.duration);
 const motored=Math.max(.08,params.tdc/vr**1.30);
 const combustion=params.heatRise*burn/vr**1.24;
 // Blowdown through the exhaust valve/port and pressure continuity into compression.
 const blend=before?smooth((angle+(spec.twoStroke?125:180))/30):1-smooth((angle-(spec.twoStroke?105:155))/20);
 return Math.max(.08, before?(params.map+(motored+combustion-params.map)*blend):exhaust+(motored+combustion-exhaust)*blend);
}
export function cycleTrace(spec,params){
 if(spec.rotary)return [];
 return Array.from({length:145},(_,i)=>{const angle=i*5,phase=angle*Math.PI/180;return {angle:spec.twoStroke?angle/2:angle,volume:cylinderVolume(spec,phase),pressure:cylinderPressure(spec,phase,params)};});
}
export function peakPressure(spec,params){
 if(spec.rotary||!params.spinning)return 0;
 let max=0;for(let i=-30;i<=70;i+=5)max=Math.max(max,cylinderPressure(spec,i*Math.PI/180*(spec.twoStroke?2:1),params));return max;
}

// A normalized visual burn-rate envelope, driven by the same ignition timing as pressure.
export function burnActivity(spec,phase,params){
 if(!params?.heatRise||spec.rotary)return 0;
 const d=((phase*180/Math.PI)%720+720)%720,physical=d*(spec.twoStroke?.5:1),period=spec.twoStroke?360:720;
 const angle=physical>period-90?physical-period:physical;
 const f=clamp((angle+params.advance)/params.duration,0,1);
 return 4*f*(1-f);
}
