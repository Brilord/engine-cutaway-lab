// v4.3.0 diesel compression-ignition helpers (pure): glow-plug preheat / cold-start
// warm-up state and the compression-ignition combustion tint. Used by simulation and HUD.
import {clamp} from '../math/physicsMath.js';

export const DIESEL_GLOW=Object.freeze({preheatC:1050,maxC:1080,coolTau:55,heatTau:1.5,readyC:880,coldTempC:40,coldIdlePenalty:.18});
export const initialGlow=(engine,ambientC=25)=>({
 diesel:isDieselEngine(engine),tempC:ambientC,ready:false,preheating:false,
 cold:clamp((DIESEL_GLOW.coldTempC-(ambientC??25))/35,0,1),penalty:1,
});
export function isDieselEngine(engine){return !!engine&&(engine.fuel==='Diesel'||engine.diesel||/diesel|truck13|marine100/i.test(engine.id||''));}

// Advance the glow-plug / warm-up state. Ignition ON with the engine stopped or cranking
// heats the plugs toward ~1,050 °C; once running the coolant warms them (cold idle penalty
// fades as the block warms). A warm engine needs no preheat.
export function advanceGlow(state,{ignition=false,running=false,coolantC=25,ambientC,dt=0}={}){
 const s=state||{};if(!s.diesel)return s;
 const h=clamp(Number(dt)||0,0,.25),amb=Number.isFinite(ambientC)?ambientC:25;
 const initial=Number.isFinite(s.tempC)?s.tempC:amb;
 let temp=initial,preheating=false;
 if(ignition){
  if(running){temp=Math.min(DIESEL_GLOW.maxC,1050+coolantC*.25*(1-Math.exp(-h/4)));}
  else{
   preheating=temp<DIESEL_GLOW.preheatC-20;
   const tau=Math.max(.25,DIESEL_GLOW.heatTau*(1+.7*s.cold));
   const target=DIESEL_GLOW.preheatC;
   temp+=Math.max(0,target-temp)*(1-Math.exp(-h/tau));
  }
 }else temp+=(amb-temp)*(1-Math.exp(-h/DIESEL_GLOW.coolTau));
 const ready=temp>=DIESEL_GLOW.readyC||coolantC>60;
 // Cold-start idle roughness / derate only while the engine is cold and not fully warmed.
 const coldFactor=clamp((DIESEL_GLOW.coldTempC-coolantC)/35,0,1);
 const penalty=clamp(1-DIESEL_GLOW.coldIdlePenalty*coldFactor*(ready?1:1.6)+.02, .7,1);
 return {diesel:true,tempC:+temp.toFixed(1),ready,preheating,cold:+coldFactor.toFixed(3),penalty:+penalty.toFixed(3)};
}
// Compression-ignition flame colour tint (reddish warm amber) applied on top of the
// stock combustion palette for diesel engines. Returns a CSS/hex colour for the 3D FX.
export const DIESEL_TINT=Object.freeze({core:'#ffb46a',body:'#c9682a',outer:'#7a3414'});
export function combustionTint(fuel,base){return fuel==='Diesel'?DIESEL_TINT:base;}
