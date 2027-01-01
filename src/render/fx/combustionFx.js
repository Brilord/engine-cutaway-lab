// v3.9.0 — cinematic combustion, intake/exhaust gas, smoke and afterfire effects (v3.20.0 modular orchestrator).
// Three.js + procedural canvas textures only; all physics mapping lives in render/model/fxModel.js.
import * as THREE from 'three';
import {FX_CAPACITY,fxBudget,combustionFxState} from '../model/fxModel.js';
import {getTextures,linear,disposeTextures} from './textures.js';
import {pointsSystem,flush,disposeSystem} from './particleSystem.js';
import {buildExhaustManifold} from './manifold.js';
import {updateFlame,updateBursts,updateEmbers,updateIntake,updateSmoke,updateHalos} from './effects.js';

// ---------- build ----------
export function buildCombustionFx(root,engine,span,parts){
 const tex=getTextures();
 const group=new THREE.Group();group.name='combustionFx';root.add(group);
 const cylParts=parts||[],nCyl=cylParts.length;
 const flame=pointsSystem(nCyl*4+FX_CAPACITY.bursts,tex.flame,THREE.AdditiveBlending,6);
 const spark=pointsSystem(nCyl+FX_CAPACITY.embers,tex.spark,THREE.AdditiveBlending,7);
 const intake=pointsSystem(Math.max(9,nCyl*9),tex.glow,THREE.AdditiveBlending,5);
 const smoke=pointsSystem(FX_CAPACITY.smoke,tex.smoke,THREE.NormalBlending,4);
 const halo=pointsSystem(8,tex.glow,THREE.AdditiveBlending,8);
 for(const sys of [flame,spark,intake,smoke,halo])group.add(sys.points);
 const manifold=buildExhaustManifold(group,engine,span,parts||[]);
 const mk=()=>({on:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,age:0,life:1,s0:.2,s1:1,rot:0,rotV:0,r:1,g:1,b:1,op:1,drag:1.8,rise:0});
 return {
  group,engine,span,nCyl,cyl:cylParts.map(c=>({c})),
  flame,spark,intake,smoke,halo,manifold,
  colorCache:{},
  smokePool:Array.from({length:FX_CAPACITY.smoke},mk),smokeCursor:0,smokeAlive:0,smokeAcc:0,steamAcc:0,unburnedAcc:0,portAcc:0,
  emberPool:Array.from({length:FX_CAPACITY.embers},()=>({on:false,x:0,y:0,z:0,vx:0,vy:0,vz:0,age:0,life:1,size:.06,r:1,g:.6,b:.2})),emberCursor:0,
  burstPool:Array.from({length:FX_CAPACITY.bursts},()=>({on:false,age:0,life:.16,x:0,y:0,z:0,vx:0,vy:0,vz:0,s0:.2,s1:.8,rot:0,rotV:0,c0:[1,1,1],c1:[1,.5,.1]})),burstCursor:0,
  intakePhase:new Float32Array(Math.max(1,nCyl)),mistPhase:new Float32Array(Math.max(1,nCyl)),glowArr:new Float32Array(Math.max(1,nCyl)),lastY:new Float32Array(Math.max(1,nCyl)).fill(2),
  heat:0,popAcc:0,revCounter:0,cycleIndex:0,time:0,
  tmp:[0,0,0],
 };
}

// ---------- per-frame update ----------
export function updateCombustionFx(fx,frame){
 const rawDt=Math.max(0,Math.min(.05,frame.rawDt||0));
 const dt=Math.max(0,Math.min(.05,frame.dt||0));
 const time=frame.time||0;fx.time=time;
 const state=combustionFxState({spec:frame.spec,power:frame.power,turbo:frame.turbo,bench:frame.bench,rates:frame.rates,faults:frame.faults,exhaust:frame.exhaust,throttle:frame.throttle,boostLimit:frame.boostLimit});
 const enhanced=frame.effects!=='basic';
 fx.group.visible=enhanced;

 // Exhaust heat glow integrates even in basic mode (turbo housing uses it).
 const heatTarget=state.heat.target;
 const heatK=heatTarget>fx.heat?rawDt/4.5:rawDt/22;
 fx.heat=clamp01(fx.heat+(heatTarget-fx.heat)*Math.min(1,heatK));
 fx.turboGlow=frame.turboType&&frame.turboType!=='none'?clamp01(fx.heat*1.1):0;
 fx.turboHeat=fx.turboGlow;
 if(!enhanced)return;

 const uScale=frame.uScale||700;
 for(const sys of [fx.flame,fx.spark,fx.intake,fx.smoke,fx.halo])sys.material.uniforms.uScale.value=uScale;
 const budget=fxBudget(frame.quality||'adaptive');
 fx.revCounter+=rawDt*Math.max(0,(frame.power?.rpm||0))/60;
 fx.cycleIndex=Math.floor(fx.revCounter/2);

 const pal=state.palette;
 const P=fx.palette||(fx.palette={});P.core=linear(fx,pal.core);P.body=linear(fx,pal.body);P.outer=linear(fx,pal.outer);P.spark=linear(fx,pal.spark);
 const stage=frame.states||[];
 const flash=state.flameIntensity;
 const ctx={rawDt,dt,time,state,P,stage,flash,budget,tmp:fx.tmp,frame};

 updateFlame(fx,ctx);
 updateBursts(fx,ctx);
 updateEmbers(fx,ctx);
 updateIntake(fx,ctx);
 updateSmoke(fx,ctx);
 updateHalos(fx,ctx);

 flush(fx.flame);flush(fx.spark);flush(fx.intake);flush(fx.smoke);flush(fx.halo);

 // manifold + tip heat emissive & turbo housing heat hand-off
 const heat=fx.heat;
 const hr=clamp01((heat-.12)/.88);
 fx.manifold.manifoldMat.emissive.setRGB(hr*hr*.85,hr*hr*hr*.26,hr*hr*hr*hr*.04);
 fx.manifold.manifoldMat.emissiveIntensity=1.05*hr;
 fx.manifold.tipMat.emissive.setRGB(hr*hr*.85,hr*hr*hr*.28,hr*hr*hr*hr*.05);
 fx.manifold.tipMat.emissiveIntensity=1.05*hr;
 fx.turboHeat=fx.turboGlow||0;
}
const clamp01=n=>Math.max(0,Math.min(1,n));

// v3.20.0: free GPU buffers when an engine rebuild replaces the FX layer (prevents context/memory drift on long sessions).
export function disposeCombustionFx(fx){
 if(!fx)return;
 for(const sys of [fx.flame,fx.spark,fx.intake,fx.smoke,fx.halo])disposeSystem(sys);
 try{for(const m of [fx.manifold?.manifoldMat,fx.manifold?.tipMat])m?.dispose?.();}catch{}
 fx.group?.traverse?.(o=>{if(o.geometry)try{o.geometry.dispose();}catch{};if(o.material&&o.material!==fx.manifold?.manifoldMat&&o.material!==fx.manifold?.tipMat)try{o.material.dispose();}catch{};});
}
export {disposeTextures};
