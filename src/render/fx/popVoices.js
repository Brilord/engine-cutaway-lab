// Module: render/fx/popVoices — afterfire burst spawning (flame tongue, embers, quick dark puff) and heat-glow colour.
import * as THREE from 'three';
import {FX_CAPACITY,fxHash,HEAT_GLOW_STOPS} from '../model/fxModel.js';
import {clamp,lerp,linear} from './textures.js';
const TAU=Math.PI*2;
export function haloColor(heat){
 const t=clamp(heat,0,1)*(HEAT_GLOW_STOPS.length-1);
 const i=Math.min(HEAT_GLOW_STOPS.length-2,Math.floor(t)),f=t-i;
 const a=HEAT_GLOW_STOPS[i],b=HEAT_GLOW_STOPS[i+1];
 const ar=(a>>16&255)/255,ag=(a>>8&255)/255,ab=(a&255)/255,br=(b>>16&255)/255,bg=(b>>8&255)/255,bb=(b&255)/255;
 return [lerp(ar,br,f)*.9,lerp(ag,bg,f)*.55,lerp(ab,bb,f)*.3];
}
export function spawnPop(fx,state,budget){
 const tip=fx.manifold.tipPos,dir=fx.manifold.tipDir,time=fx.time;
 const cap=Math.min(budget.bursts,FX_CAPACITY.bursts);
 const diesel=String(state.palette.id)==='diesel';
 const s=state.pop.strength;
 const push=(offset,size0,size1,lifeMul,c0,c1,speedMul,rotJitter)=>{
  const b=fx.burstPool[fx.burstCursor%cap];fx.burstCursor=(fx.burstCursor+1)%Math.max(1,cap);
  const h1=fxHash(time*101.3+fx.burstCursor*3.3),h2=fxHash(time*47.9+fx.burstCursor*8.1);
  b.on=true;b.age=0;b.life=(.11+.09*h1+.05*s)*lifeMul;
  b.x=tip.x+dir.x*offset;b.y=tip.y+dir.y*offset+(h2-.5)*.05;b.z=tip.z+dir.z*offset+(h1-.5)*.05;
  const sp=(1.2+3.2*s*(.6+.6*h2))*speedMul;
  b.vx=dir.x*sp+(h1-.5)*.6;b.vy=dir.y*sp+.18+(h2-.5)*.35;b.vz=dir.z*sp+(h1-.5)*.6;
  b.s0=size0*(.85+.3*s);b.s1=size1*(.8+.45*s);b.rot=rotJitter*.5;b.rotV=(h2-.5)*2.5;
  b.c0=c0;b.c1=c1;
 };
 // blue core → orange flame tongue trailing out of the tailpipe
 push(.06,.20,.42,.9,diesel?[1,.8,.45]:[.62,.82,1.0],diesel?[1,.45,.1]:[1,.52,.16],1.15,.25);
 push(.26,.26,.62,1.0,diesel?[1,.62,.25]:[1,.78,.42],diesel?[1,.32,.06]:[1,.36,.07],1.0,-.2);
 push(.52,.30,.86,1.15,[1,.55,.2],[.75,.16,.03],.85,.15);
 // embers (count live embers explicitly: the old counter was never initialised, so the budget cap never fired)
 let emberLive=0;for(const q of fx.emberPool)if(q.on)emberLive++;
 const n=Math.round((4+7*s)*(budget.embers/150));
 for(let k=0;k<n;k++){
  if(emberLive>=budget.embers)break;
  const e=fx.emberPool[fx.emberCursor++%FX_CAPACITY.embers];
  const a1=fxHash(time*211.1+k*3.7+fx.emberCursor),a2=fxHash(time*157.3+k*5.1+fx.emberCursor),a3=fxHash(time*113.9+k*7.3+fx.emberCursor);
  e.on=true;e.age=0;e.life=.28+a1*.45;emberLive++;
  e.x=tip.x+dir.x*.12;e.y=tip.y+dir.y*.12+(a2-.5)*.06;e.z=tip.z+dir.z*.12+(a3-.5)*.06;
  const v=2.4+a2*5.2*(.5+.5*s);
  e.vx=dir.x*v+(a1-.5)*2.2;e.vy=dir.y*v+.4+(a3-.5)*1.8;e.vz=dir.z*v+(a2-.5)*2.2;
  e.size=.05+.05*a1;e.r=1;e.g=.45+.35*a1;e.b=.1+.1*a3;
 }
 // quick dark puff
 const h3=fxHash(time*71.7+fx.emberCursor*2.9);
 const col=linear(fx,0x5b6470);
 if(fx.smokeAlive<budget.smoke){
  const p=fx.smokePool[fx.smokeCursor];fx.smokeCursor=(fx.smokeCursor+1)%fx.smokePool.length;
  Object.assign(p,{on:true,age:0,x:tip.x+dir.x*.15,y:tip.y+.02,z:tip.z,vx:dir.x*(.7+h3*.6),vy:.22+h3*.25,vz:(h3-.5)*.4,life:.5+h3*.4,s0:.14,s1:.85+.3*h3,rot:h3*TAU,rotV:(h3-.5)*1.8,r:col[0],g:col[1],b:col[2],op:.4,drag:1.9,rise:.6});
  fx.smokeAlive++;
 }
}
