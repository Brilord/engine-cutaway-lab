// v4.2.0 cooling / thermal cutaway view model (pure). Maps the live cooling solver state
// (block, coolant, radiator outlet, exhaust gas, pump, fan, thermostat, heat rejected)
// into normalised tints, flow speeds, glow intensities and an overheat cue for the 3D overlay.
import {clamp} from '../math/physicsMath.js';

export const THERMAL_STOPS=Object.freeze([
 {t:25,c:[0x2f,0x8f,0xd8]},   // cold blue
 {t:60,c:[0x38,0xc9,0xc1]},   // warming teal
 {t:95,c:[0xf2,0xbd,0x4b]},   // operating amber
 {t:120,c:[0xff,0x5a,0x3c]},  // hot red
 {t:180,c:[0xff,0xe9,0xd0]},  // overheated white-hot
]);
// Interpolated RGB colour [r,g,b] (0..255) for a temperature in °C.
export function tempRgb(temp){
 const t=Number.isFinite(+temp)?+temp:25;
 const stops=THERMAL_STOPS;
 if(t<=stops[0].t)return [...stops[0].c];
 for(let i=1;i<stops.length;i++){
  if(t<=stops[i].t){
   const a=stops[i-1],b=stops[i],k=(t-a.t)/(b.t-a.t);
   return a.c.map((v,j)=>Math.round(v+(b.c[j]-v)*k));
  }
 }
 return [...stops.at(-1).c];
}
export function rgbHex(rgb){return '#'+rgb.map(v=>clamp(Math.round(v),0,255).toString(16).padStart(2,'0')).join('');}
export function tempHex(temp){return rgbHex(tempRgb(temp));}
// 0..1 heat-map value for engine parts / jacket.
export function tempFraction(temp,danger=120){return clamp(((Number(temp)||25)-25)/Math.max(1,danger-25),0,1);}

export function thermalViewModel({bench={},spec={},power={},ignition=false}={}){
 const t=bench?.thermal||{};
 const air=spec?.coolingType==='air';
 const coolant=clamp(Number(t.coolant??bench.coolant??25),-20,260);
 const block=clamp(Number(t.blockTemp??coolant),-20,260);
 const radiatorOutlet=clamp(Number(t.radiatorOutlet??coolant),-20,260);
 const exhaust=clamp(Number(bench.exhaust??coolant),0,1100);
 const warn=air?150:105,danger=air?185:118;
 const status=(air?block:coolant)>=danger||block>=(air?230:195)?'overheat':(air?block:coolant)>=warn?'hot':(air?block:coolant)>=78?'normal':'warm';
 const pumpLpm=Math.max(0,Number(t.pumpLpm)||0);
 const liters=Math.max(.2,Number(spec?.liters)||1);
 const flow=clamp(pumpLpm/Math.max(6,liters*36),0,1.4);
 const fan=clamp(Number(t.fan)||0,0,1);
 const thermostat=clamp(Number(t.thermostat)||0,0,1);
 const heatKW=Math.max(0,Number(t.heatKW)||0);
 const rejectedKW=Math.max(0,Number(t.rejectedKW)||0);
 const running=!!(power?.combustion||(power?.rpm||0)>100);
 const jacketHeat=tempFraction(block,danger);
 const coolantHeat=tempFraction(coolant,danger);
 const exhaustHeat=clamp((exhaust-160)/650,0,1);
 return {air,coolant,block,radiatorOutlet,exhaust,warn,danger,status,running,ignition:!!ignition,
  pumpLpm,flow,fan,thermostat,heatKW,rejectedKW,
  coolantHex:tempHex(coolant),blockHex:tempHex(block),radiatorOutletHex:tempHex(radiatorOutlet),exhaustHex:tempHex(exhaust),
  jacketHeat,coolantHeat,exhaustHeat,
  // loop pulse speed (rad/s) and particle speed (0..1), driven by the coolant pump and heat rejection
  flowSpeed:clamp(flow+ (running?.15:0),0,1.5),fanSpeed:fan*running||fan,
  rejecting:rejectedKW>heatKW*.5&&coolant>85,
  shutdown:!!t.shutdown,
  labelKey:status==='overheat'?'thermal.state.overheat':status==='hot'?'thermal.state.hot':status==='normal'?'thermal.state.normal':'thermal.state.warm'};
}
