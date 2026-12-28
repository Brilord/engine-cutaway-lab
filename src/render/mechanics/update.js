// v3.13.0 — per-frame animation for the deep mechanical detail.
// Spins water pump / tensioner / idler pulleys, scrolls belt teeth at true belt speed,
// pulses piston oil-jet spray with oil pressure and heat-tints the exhaust hardware.
import {beltScrollPerRadian,DRIVE_RATIOS,exhaustHeatTint} from './model.js';

const mod1=v=>((v%1)+1)%1;

export function updateRenderMechanics(md,ctx={}){
 if(!md)return;
 const {angle=0,bench={},time=0,heat=null}=ctx;
 for(const p of md.pulleys)p.g.rotation.x=angle*p.ratio;
 for(const b of md.belts)b.tex.offset.x=mod1(angle*beltScrollPerRadian(b.radius,b.repeats,b.length));
 if(md.camBolts){const a=angle*(md.twoStroke?1:.5);for(const g of md.camBolts)g.rotation.x=a;}
 if(md.sprayMat){
  const op=Number.isFinite(bench?.oilPressure)?Math.max(0,Math.min(7,bench.oilPressure)):0;
  const pulse=.75+.25*Math.sin(time*17.3);
  md.sprayMat.opacity=Math.min(.34,op/7*.30)*pulse;
 }
 if(md.exhaust&&Number.isFinite(heat)){
  const h=Math.max(0,Math.min(1,heat));
  if(Math.abs(h-md.exhaust.heat)>.02){
   md.exhaust.heat=h;
   md.exhaust.mat.color.setHex(exhaustHeatTint(h));
   md.exhaust.mat.emissive.setRGB(h*h*.55,h*h*.12,h*h*.02);
   md.exhaust.mat.emissiveIntensity=h>.08?1.2*h:0;
  }
 }
}
export {DRIVE_RATIOS};
