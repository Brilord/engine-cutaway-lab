// v3.13.0 — pure mechanical-detail model (no THREE, no DOM). Tests: tests/v3130-bugs-detail.test.js
// Layout data for the deep 3D engine detail: counterweights, journals, cooling ribs,
// intake/exhaust hardware, forced induction and accessories for each architecture.
import {cylinders} from '../../core/engine/engine.js';
import {TURBO_TYPES} from '../../core/engine/turbo.js';

const mod=(n,m)=>((n%m)+m)%m;
const round=(v,d=3)=>+v.toFixed(d);
const finite=(v,f=0)=>{const n=Number(v);return Number.isFinite(n)?n:f;};

// Main bearing journals sit between cylinder bores. V/W/boxer engines stagger their
// cylinder pairs by ±0.13 along the crank, so raw cylinder x values must be clustered
// first — otherwise a V8 draws ten clustered caps instead of five main journals.
export function journalPositions(cylinderXs=[],cluster=.30){
 const xs=[...new Set(cylinderXs.map(x=>Math.round(x*100)/100))].sort((a,b)=>a-b);
 if(!xs.length)return [];
 const centers=[];let sum=xs[0],n=1;
 for(let i=1;i<xs.length;i++){
  if(xs[i]-xs[i-1]<=cluster){sum+=xs[i];n++;}else{centers.push(sum/n);sum=xs[i];n=1;}
 }
 centers.push(sum/n);
 const out=[round(centers[0]-.51,2)];
 for(let i=0;i<centers.length-1;i++)out.push(round((centers[i]+centers[i+1])/2,2));
 out.push(round(centers[centers.length-1]+.51,2));
 return out;
}

// Crankshaft throw angle (deg, at crank 0) of every cylinder, grouped into shared pins.
// Crossplane vs flat-plane V8 differs in whether same-throw cylinders share a bank.
export function crankLayout(engine={}){
 const cs=cylinders(engine);
 const throwsDeg=cs.map(c=>round(mod(-(c.firing*180/Math.PI),360),1));
 const byDeg=new Map();
 cs.forEach((c,i)=>{
  const key=throwsDeg[i];if(!byDeg.has(key))byDeg.set(key,{deg:key,cylinders:[],banks:[]});
  const pin=byDeg.get(key);pin.cylinders.push(c.number);pin.banks.push(c.bank);
 });
 const pins=[...byDeg.values()].sort((a,b)=>a.deg-b.deg).map(p=>({...p,sameBank:p.banks.length>1&&p.banks.every(b=>b===p.banks[0])}));
 const banked=!!engine.bankAngle,n=cs.length;
 let counterweightScale=0;
 if(engine.rotary||engine.radial)counterweightScale=0;
 else if(/boxer/i.test(engine.id||'')||String(engine.layout||'').startsWith('Opposed'))counterweightScale=.6;
 else if(engine.w)counterweightScale=.8;
 else if(banked&&n===8)counterweightScale=pins.some(p=>p.sameBank)?.55:1.0;
 else if(banked)counterweightScale=n>=10?.72:n===6?.85:.9;
 else counterweightScale=n<=4?.95:n===6?.8:.85;
 const xs=cs.map(c=>c.x);
 const journals=journalPositions(xs);
 return {throwsDeg,pins,journals,mainCount:journals.length,counterweightScale,flatPlane:banked&&n===8?pins.some(p=>p.sameBank):null};
}

// Pistons: 2 compression rings (built by scene), oil control ring pack, coated skirt,
// valve reliefs and an oil cooling jet nozzle underneath each crown.
export function pistonDetailSpec(engine={}){
 const rotary=!!engine.rotary,twoStroke=!!engine.twoStroke,radial=!!engine.radial;
 return {compressionRings:2,oilRingRails:3,skirt:!rotary,reliefs:!rotary&&!twoStroke,oilJet:!rotary&&!radial&&!twoStroke,crownDish:!rotary};
}

// Valvetrain & timing drive detail availability.
export function valvetrainDetailSpec(engine={}){
 const rotary=!!engine.rotary,twoStroke=!!engine.twoStroke,radial=!!engine.radial,banked=!!engine.bankAngle;
 const dohc=!rotary&&!twoStroke&&!radial;
 return {dohc,collets:dohc,camTowers:dohc,timingDrive:dohc&&!banked,tensioner:dohc&&!banked,idler:dohc&&!banked,waterPump:dohc&&!banked};
}

// Intake hardware: curved plenum runners on inline engines; per-cylinder COP coil packs
// and injector bosses everywhere except rotary / radial.
export function intakeDetailSpec(engine={}){
 const rotary=!!engine.rotary,radial=!!engine.radial,banked=!!engine.bankAngle,twoStroke=!!engine.twoStroke;
 const inline=!rotary&&!radial&&!banked;
 return {runners:inline,fuelRail:inline,throttleFlange:inline,coils:!rotary&&!radial,coilPerCyl:!rotary&&!radial&&!twoStroke,injectorBoss:!rotary&&!radial};
}

// Exhaust hardware added to the existing manifold: catalyst canister, O2 bung, flange.
export function exhaustDetailSpec(engine={},turboType='none'){
 const ok=!engine.rotary&&!engine.radial;
 const t=TURBO_TYPES[turboType]||TURBO_TYPES.none;
 return {catalyst:ok,o2Bung:ok,heatTint:ok,downpipeFlange:ok&&t.max>0};
}

// Forced induction extras (turbo / supercharger units).
export function turboDetailSpec(turboType='none'){
 const t=TURBO_TYPES[turboType]||TURBO_TYPES.none;
 if(!(t.max>0))return null;
 const supercharged=['roots','screw','centrifugal'].includes(turboType);
 const units=turboType==='quad'?4:['twin','sequential','roots','screw'].includes(turboType)?2:1;
 return {turboType,supercharged,units,maxBoost:t.max,intercooler:!supercharged,wastegate:!supercharged,downpipeFlange:!supercharged};
}

// Cooling / lubrication details: block stiffening ribs, water pump on the timing drive,
// oil filter canister and oil cooler fin pack, cam bearing towers along the head.
export function blockRibXs(span){
 const half=Math.max(.5,(Math.max(0,finite(span))+.55)/2),inner=Math.max(.16,half-.18),spanX=inner*2;
 const n=Math.max(2,Math.round(spanX/.34)+1),xs=[];
 for(let i=0;i<n;i++)xs.push(round(-inner+spanX*i/(n-1),3));
 return xs;
}
export function accessorySpec(engine={},partXs=[]){
 if(!partXs.length)return null;
 const vt=valvetrainDetailSpec(engine);
 const minX=Math.min(...partXs),maxX=Math.max(...partXs),tx=minX-.48;
 // Horizontally opposed (boxer) banks lie along ±Z: keep the oil hardware beside the case bottom, never above the banks.
 const horizontal=Math.abs(Number(engine.bankAngle)||0)>60;
 return {
  waterPump:vt.waterPump?{x:tx,y:.02,z:-.365,r:.085,beltLength:1.42,repeats:14}:null,
  oilFilter:{x:round(minX-.12,3),y:horizontal?-.44:-.50,z:horizontal?.70:.46,r:.085,length:.26},
  oilCooler:{x:round(minX+.26,3),y:horizontal?-.36:.42,z:horizontal?.70:.66,width:.30,height:.16,depth:.42},
  ribs:blockRibXs(maxX-minX),
  camTowers:vt.camTowers?journalPositions(partXs):[],
  coilXs:partXs,
 };
}

// Exhaust heat discolouration (stainless → straw → purple → blue) used to tint the
// catalyst / downpipe as the manifold heats up (0..1 heat).
export const HEAT_TINT_STOPS=[[0,0x8a939d],[.35,0xb08a5a],[.6,0x8c5a8a],[.85,0x4c6db0],[1,0x627ea8]];
export function exhaustHeatTint(heat){
 const h=Math.max(0,Math.min(1,finite(heat)));
 const s=HEAT_TINT_STOPS;
 for(let i=1;i<s.length;i++){
  if(h<=s[i][0]){
   const t=(h-s[i-1][0])/(s[i][0]-s[i-1][0]);
   const a=s[i-1][1],b=s[i][1];
   const r=Math.round((a>>16&255)+((b>>16&255)-(a>>16&255))*t);
   const g=Math.round((a>>8&255)+((b>>8&255)-(a>>8&255))*t);
   const bl=Math.round((a&255)+((b&255)-(a&255))*t);
   return (r<<16)|(g<<8)|bl;
  }
 }
 return s[s.length-1][1];
}

// Scroll speed of a belt texture (UV tiles per radian) so the rubber teeth travel at
// the true belt speed: arc length = crank radius × angle; one tile = length / repeats.
export function beltScrollPerRadian(crankRadius,repeats,beltLength){
 const r=Math.max(.01,finite(crankRadius,.115)),n=Math.max(1,finite(repeats,40)),L=Math.max(.1,finite(beltLength,4.8));
 return -r*n/L;
}
// Water pump / cam / accessory rotational ratios relative to crank.
export const DRIVE_RATIOS=Object.freeze({cam:.5,crankGear:1,waterPump:2.2,alternator:2.6,tensioner:.9,idler:1.8});
// Counterweight wedge geometry parameters (degrees / radius) for the rotating crank web.
export const COUNTERWEIGHT={radius:.335,thickness:.085,halfAngleDeg:72,yOffset:-.075};
