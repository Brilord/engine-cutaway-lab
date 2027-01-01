// Module: render/fx/effects — per-frame effect updaters: chamber flames/arcs, afterfire bursts, embers,
// intake air + injector mist, smoke/steam/unburned puffs and heat halos. All share the fx state object.
import {FX_CAPACITY,fxHash,flamePhase,misfireFlame} from '../model/fxModel.js';
import {clamp,lerp,linear} from './textures.js';
import {hideSlot,writeSlot,cylWorld} from './particleSystem.js';
import {haloColor,spawnPop} from './popVoices.js';
const COOL_A=Object.freeze([.16,.62,1.0]),COOL_B=Object.freeze([.55,.9,1.0]);
const TAU=Math.PI*2;

// ----- per-cylinder flame + ignition arc (with short combustion afterglow) -----
export function updateFlame(fx,c){
 const {rawDt,time,state,P,stage,flash,tmp,frame}=c;
 const flame=fx.flame;
 for(let i=0;i<fx.nCyl;i++){
  const base=i*4,st=stage[i];
  if(!st){for(let k=0;k<4;k++)hideSlot(flame,base+k);continue;}
  const cycle=frame.bench?.cycle;
  const ph=flamePhase(st.phase,cycle,!!frame.engine?.twoStroke);
  let burn=ph.burn*flash;
  if(burn>0)burn=misfireFlame(burn,{misfire:state.misfire,cycleIndex:fx.cycleIndex,cylinder:i,time});
  burn=clamp(burn,0,1.35);
  // the hot gas keeps glowing briefly after the burn front passes (visible at any RPM)
  const decayed=(fx.glowArr[i]||0)*Math.exp(-rawDt*22);
  const glow=Math.max(burn,decayed);
  fx.glowArr[i]=glow;
  if(glow<=.006){for(let k=0;k<4;k++)hideSlot(flame,base+k);continue;}
  const cc=fx.cyl[i].c;
  const top=2.28,bottom=st.y+.29,ch=Math.max(.06,top-bottom);
  const sizeBase=Math.min(.95,.30+ch*.5);
  const front=burn>.01?burn/(4*Math.max(.05,ph.f)*(1-ph.f)||1):0;
  let fy=top-ch*(.2+.55*ph.f);
  if(burn>.01)fx.lastY[i]=fy;else fy=fx.lastY[i];
  const flick=.85+.15*Math.sin(time*41+i*2.1);
  // core plasma ball
  cylWorld(cc,fy,.02*Math.sin(time*3.1+i),tmp);
  writeSlot(flame,base,Math.cos(time*4.3+i*.7)*.045,tmp[1],tmp[2],sizeBase*(.36+.55*glow)*flick,time*.6+i,Math.min(1,glow*1.15),P.core[0],P.core[1],P.core[2]);
  // flame body (rotating soft puff)
  cylWorld(cc,fy-.03,.02*Math.cos(time*2.6+i*1.3),tmp);
  writeSlot(flame,base+1,Math.sin(time*2.1+i*1.7)*.085,tmp[1],tmp[2],sizeBase*(.86+.46*glow),time*1.9+i,Math.min(.8,glow*.56),P.body[0],P.body[1],P.body[2]);
  // outer glowing envelope
  cylWorld(cc,fy+.02,.03*Math.sin(time*2.3+i*.9),tmp);
  writeSlot(flame,base+2,-Math.sin(time*1.7+i*.6)*.09,tmp[1],tmp[2],sizeBase*(1.2+.4*glow),-time*1.35+i*2,Math.min(.75,glow*.46),P.outer[0],P.outer[1],P.outer[2]);
  // ignition spark arc at the plug tip
  if(ph.spark>.02&&state.burning&&burn>.02){
   cylWorld(cc,2.255,-.01,tmp);
   const sArc=(.32+.1*Math.sin(time*54+i*2.3))*ph.spark;
   writeSlot(flame,base+3,.02*Math.sin(time*31+i),tmp[1],tmp[2],sArc,time*4.1+i,Math.min(1.2,ph.spark*1.25),P.spark[0],P.spark[1],P.spark[2]);
  }else hideSlot(flame,base+3);
 }
}

// ----- afterfire bursts (pop & bang / misfire backfires) -----
export function updateBursts(fx,c){
 const {dt,state,budget}=c;
 const rawDt=c.rawDt;
 if(state.pop.rate>0){
  fx.popAcc+=state.pop.rate*rawDt;
  let guard=6;
  while(fx.popAcc>=1&&guard-->0){fx.popAcc-=1;spawnPop(fx,state,budget);}
  if(fx.popAcc>3)fx.popAcc=0;
 }else fx.popAcc=Math.min(fx.popAcc,.4);
 const burstsCap=Math.min(budget.bursts,FX_CAPACITY.bursts);
 const burstBase=fx.nCyl*4;
 const flame=fx.flame;
 for(let k=0;k<FX_CAPACITY.bursts;k++){
  const b=fx.burstPool[k],slot=burstBase+k;
  if(!b.on||k>=burstsCap){hideSlot(flame,slot);continue;}
  b.age+=dt;
  const u=b.age/b.life;
  if(u>=1){b.on=false;hideSlot(flame,slot);continue;}
  b.x+=b.vx*dt;b.y+=b.vy*dt;b.z+=b.vz*dt;b.vx*=Math.exp(-3.2*dt);b.vy*=Math.exp(-3.2*dt);b.vz*=Math.exp(-3.2*dt);b.vy+=.35*dt;
  b.rot+=b.rotV*dt;
  const size=b.s0+(b.s1-b.s0)*(1-Math.pow(1-u,2.2));
  const alpha=Math.min(1,u*14)*Math.pow(1-u,1.15);
  const r=lerp(b.c0[0],b.c1[0],u),g=lerp(b.c0[1],b.c1[1],u),bl=lerp(b.c0[2],b.c1[2],u);
  writeSlot(flame,slot,b.x,b.y,b.z,size,b.rot,alpha,r,g,bl);
 }
}

// ----- ignition arcs use spark slots [0..nCyl); ember pool after that -----
export function updateEmbers(fx,c){
 const {dt,budget}=c;
 const sparkSys=fx.spark;
 for(let i=0;i<fx.nCyl;i++)hideSlot(sparkSys,i); // arcs already rendered by flame slots
 const emberBase=fx.nCyl;
 const emberCap=Math.min(budget.embers,FX_CAPACITY.embers);
 for(let k=0;k<FX_CAPACITY.embers;k++){
  const e=fx.emberPool[k],slot=emberBase+k;
  if(!e.on||k>=emberCap){hideSlot(sparkSys,slot);continue;}
  e.age+=dt;
  const u=e.age/e.life;
  if(u>=1){e.on=false;hideSlot(sparkSys,slot);continue;}
  e.vy-=4.8*dt;const drag=Math.exp(-1.25*dt);e.vx*=drag;e.vy*=drag;e.vz*=drag;
  e.x+=e.vx*dt;e.y+=e.vy*dt;e.z+=e.vz*dt;
  const alpha=Math.min(1,e.age/.02)*Math.pow(1-u,1.25);
  writeSlot(sparkSys,slot,e.x,e.y,e.z,e.size*(1-.45*u),u*4,e.r,e.g,e.b);
 }
}

// ----- intake air stream + fuel injector mist (per-cylinder, stroke-synced) -----
export function updateIntake(fx,c){
 const {dt,state,P,stage,tmp,frame}=c;
 const intakeSys=fx.intake;
 const inLevel=state.intake.level,boostTint=state.boostRatio;
 const inR=lerp(COOL_A[0],COOL_B[0],boostTint),inG=lerp(COOL_A[1],COOL_B[1],boostTint),inB=lerp(COOL_A[2],COOL_B[2],boostTint);
 const diesel=String(P.id)==='diesel'||String(state.palette.id)==='diesel';
 // fuel mist colour: pale warm for port injection, cool white-blue for direct injection
 const mistR=diesel?.78:.98,mistG=diesel?.88:.86,mistB=diesel?1:.7;
 let ii=0;
 for(let i=0;i<fx.nCyl;i++){
  const st=stage[i],cc=fx.cyl[i].c;
  if(!st){for(let j=0;j<9;j++)hideSlot(intakeSys,ii++);continue;}
  const lift=clamp(st.intake||0,0,1.2);
  fx.intakePhase[i]=(fx.intakePhase[i]+dt*(.5+1.5*inLevel)*(lift>.02?1:.25))%1;
  for(let j=0;j<6;j++){
   const u=(fx.intakePhase[i]+j/6)%1;
   const theta=u*TAU*2+i*1.3+j*.9;
   const rad=.07+.17*u;
   const yy=3.12-u*(3.12-(st.y+.44));
   const zz=.30-.27*u+Math.sin(theta)*rad*.75;
   const xx=Math.cos(theta)*rad;
   cylWorld(cc,yy,zz,tmp);tmp[0]=cc.x+xx;
   const wind=Math.pow(Math.sin(Math.PI*Math.min(1,u)),.65);
   const alpha=clamp(inLevel*lift*wind*.95,0,1);
   if(alpha<=.003){hideSlot(intakeSys,ii++);continue;}
   writeSlot(intakeSys,ii++,tmp[0],tmp[1],tmp[2],.065+.075*u,theta,alpha*.9,inR,inG,inB);
  }
  // fuel mist: port injection while the intake valve is open, direct injection near TDC
  const cycle=frame.bench?.cycle;
  let injecting=false;
  if(state.burning||state.spinning){
   if(diesel){const ph=flamePhase(st.phase,cycle,!!frame.engine?.twoStroke);injecting=ph.f>0&&ph.f<.32;}
   else injecting=lift>.03&&!!state.spinning;
  }
  const mistOn=injecting&&!state.fuelCut?1:0;
  fx.mistPhase[i]=(fx.mistPhase[i]+dt*(mistOn?2.4:0))%1;
  for(let j=0;j<3;j++){
   const u=(fx.mistPhase[i]+j/3)%1;
   const spread=.05+.16*u;
   const ang=u*TAU*2+i+j*2.1;
   const yy=2.40-u*(2.40-(st.y+.55));
   const xx=Math.cos(ang)*spread,zz=.30-.24*Math.min(1,u*.7)-Math.sin(ang)*spread;
   cylWorld(cc,yy,zz,tmp);tmp[0]=cc.x+xx;
   const alpha=mistOn?clamp(Math.sin(Math.PI*u)*.95,0,1):0;
   if(alpha<=.004){hideSlot(intakeSys,ii++);continue;}
   writeSlot(intakeSys,ii++,tmp[0],tmp[1],tmp[2],.05+.07*u,ang,alpha,mistR,mistG,mistB);
  }
 }
 for(;ii<intakeSys.count;ii++)hideSlot(intakeSys,ii);
}

// ----- smoke / steam / unburned puffs / exhaust-port wisps -----
export function updateSmoke(fx,c){
 const {dt,time,state,budget}=c;
 const smokeSys=fx.smoke,pool=fx.smokePool;
 const tip=fx.manifold.tipPos,dir=fx.manifold.tipDir;
 const spawn=(o)=>{
  if(fx.smokeAlive>=budget.smoke)return null;
  let p=null;
  for(let n=0;n<pool.length;n++){const q=pool[(fx.smokeCursor+n)%pool.length];if(!q.on){p=q;fx.smokeCursor=(fx.smokeCursor+n+1)%pool.length;break;}}
  if(!p){p=pool[fx.smokeCursor];fx.smokeCursor=(fx.smokeCursor+1)%pool.length;}
  Object.assign(p,o);p.on=true;p.age=0;fx.smokeAlive++;return p;
 };
 const spanX=fx.span||0;
 if(state.smoke.rate>0){
  fx.smokeAcc+=state.smoke.rate*dt;
  let guard=10;
  while(fx.smokeAcc>=1&&guard-->0){
   fx.smokeAcc-=1;
   const r=state.smoke,h1=fxHash(time*91.7+fx.smokeCursor*3.1),h2=fxHash(time*57.3+fx.smokeCursor*5.7),h3=fxHash(time*33.1+fx.smokeCursor*7.9);
   const sp=r.speed*(.7+.6*h1);
   const col=linear(fx,r.color),tone=.8+.4*h2;
   spawn({x:tip.x+dir.x*.05+(h1-.5)*.06,y:tip.y+(h2-.5)*.06+dir.y*.05,z:tip.z+(h3-.5)*.06+dir.z*.05,
    vx:dir.x*sp+(h2-.5)*.42,vy:dir.y*sp+.1+(h3-.5)*.26,vz:dir.z*sp+(h1-.5)*.42,
    life:1.15+h3*1.0+(r.kind==='diesel'?.4:0),s0:r.size0*(.55+.4*h2),s1:r.size1*(.72+.6*h1),
    rot:h1*TAU,rotV:(h2-.5)*1.7,r:col[0]*tone,g:col[1]*tone,b:col[2]*tone,op:r.opacity*(.7+.55*h3),
    drag:r.kind==='diesel'?1.15:1.5,rise:r.rise*.8});
  }
  if(fx.smokeAcc>5)fx.smokeAcc=0;
 }else fx.smokeAcc=0;
 if(state.unburned.amount>0&&state.spinning){
  const pulse=.5+.5*Math.sin(time*17+Math.sin(time*5.3)*2);
  fx.unburnedAcc+=state.unburned.amount*11*(pulse>.45?pulse:0)*dt;
  let guard=4;
  while(fx.unburnedAcc>=1&&guard-->0){
   fx.unburnedAcc-=1;
   const h1=fxHash(time*73.1+fx.unburnedAcc*11.3),h2=fxHash(time*29.7+fx.unburnedAcc*5.9),col=linear(fx,state.unburned.color);
   spawn({x:tip.x+(h1-.5)*.1,y:tip.y+(h2-.5)*.1,z:tip.z+(h1-.5)*.1,vx:dir.x*(.5+h2*.7),vy:.22+h1*.25,vz:(h1-.5)*.5,
    life:.65+h2*.6,s0:.19,s1:1.25+.3*h1,rot:h1*TAU,rotV:(h2-.5)*1.4,r:col[0],g:col[1],b:col[2],op:.55*(.7+.4*h2),drag:1.6,rise:.5});
  }
  if(fx.unburnedAcc>2)fx.unburnedAcc=0;
 }
 if(state.steam.amount>0){
  fx.steamAcc+=state.steam.rate*dt;
  let guard=5;
  while(fx.steamAcc>=1&&guard-->0){
   fx.steamAcc-=1;
   const h1=fxHash(time*67.3+fx.steamAcc*9.1),h2=fxHash(time*41.9+fx.steamAcc*3.7),h3=fxHash(time*23.3+fx.steamAcc*6.3);
   const ex=(h1-.5)*(spanX+ .8);
   const col=linear(fx,state.steam.color),tone=.9+.25*h2;
   spawn({x:ex,y:2.52+h2*.55,z:(h3-.5)*.90,vx:(h2-.5)*.45,vy:.55+h3*.75,vz:(h1-.5)*.4,
    life:1.9+h2*1.5,s0:state.steam.size0*(.8+.4*h1),s1:state.steam.size1*(.7+.6*h3),
    rot:h1*TAU,rotV:(h3-.5)*1.1,r:col[0]*tone,g:col[1]*tone,b:col[2]*tone,op:state.steam.opacity*(.7+.5*h2),drag:.95,rise:1.05});
  }
  if(fx.steamAcc>3)fx.steamAcc=0;
 }else fx.steamAcc=0;
 // hot exhaust gas puffs leaving each exhaust valve while it is open
 const tmp=c.tmp,stage=c.stage;
 if(fx.nCyl&&state.exhaust.flow>0){
  let activeIdx=-1,best=.12;
  for(let i=0;i<fx.nCyl;i++){const st=stage[i];if(st&&st.exhaust>best){best=st.exhaust;activeIdx=i;}}
  fx.portAcc+=(activeIdx>=0?state.exhaust.flow*Math.min(1.4,best)*fx.nCyl*2.6:0)*dt;
  let guard=4;
  while(fx.portAcc>=1&&guard-->0){
   fx.portAcc-=1;
   const i=activeIdx>=0?activeIdx:Math.floor(fxHash(time*17.1+fx.portAcc)*fx.nCyl)%fx.nCyl,cc=fx.cyl[i].c,h1=fxHash(time*53.7+fx.portAcc*7.1),h2=fxHash(time*31.3+fx.portAcc*3.9);
   cylWorld(cc,2.40,-.32,tmp);
   const a=cc.angle||0,dirZ=-Math.cos(a),dirY=Math.sin(a);
   spawn({x:tmp[0]+(h1-.5)*.08,y:tmp[1]+(h2-.5)*.06,z:tmp[2]+(h1-.5)*.08,
    vx:(h2-.5)*.4,vy:.18+dirY*.7+h1*.2,vz:dirZ*(.6+.5*h1),life:.32+h2*.28,s0:.11,s1:.5+.25*h1,
    rot:h1*TAU,rotV:(h2-.5)*2.4,r:.62,g:.52,b:.46,op:.22*(.7+.5*h2),drag:2.6,rise:.55});
  }
  if(fx.portAcc>3)fx.portAcc=0;
 }
 // write smoke pool
 fx.smokeAlive=0;
 for(let k=0;k<FX_CAPACITY.smoke;k++){
  const p=pool[k];
  if(!p.on){hideSlot(smokeSys,k);continue;}
  p.age+=dt;
  const u=p.age/p.life;
  if(u>=1){p.on=false;hideSlot(smokeSys,k);continue;}
  const drag=Math.exp(-p.drag*dt);p.vx*=drag;p.vy*=drag;p.vz*=drag;p.vy+=p.rise*dt;
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;p.rot+=p.rotV*dt;
  const grow=1-Math.pow(1-u,2.1);
  const size=p.s0+(p.s1-p.s0)*grow;
  const alpha=p.op*Math.min(1,p.age/.07)*Math.pow(1-u,1.35);
  writeSlot(smokeSys,k,p.x,p.y,p.z,size,p.rot,alpha,p.r,p.g,p.b);
  fx.smokeAlive++;
 }
}

// ----- halos: tip heat glow, manifold glow, turbo glow, chamber bloom -----
export function updateHalos(fx,c){
 const {P,stage,flash,frame}=c;
 const halo=fx.halo,hc=fx.manifold.manifoldCenter;
 const tip=fx.manifold.tipPos,dir=fx.manifold.tipDir;
 const heat=fx.heat;
 const glow=haloColor(heat);
 writeSlot(halo,0,tip.x+dir.x*.12,tip.y+.08,tip.z, .5+1.5*heat, 0, clamp(heat*.6,0,.55), glow[0],glow[1],glow[2]);
 writeSlot(halo,1,hc.x,hc.y+.05,hc.z, 1.0+2.2*heat, 0, clamp(heat*.24,0,.4), glow[0],glow[1],glow[2]);
 if(fx.turboGlow>0){
  const tc=glow;
  writeSlot(halo,2,0,.45,1.3, 1.1+1.5*fx.turboGlow, 0, clamp(fx.turboGlow*.42,0,.5), tc[0],tc[1],tc[2]);
 }else hideSlot(halo,2);
 let chamber=0;
 for(let i=0;i<fx.nCyl;i++){const st=stage[i];if(!st)continue;const ph=flamePhase(st.phase,frame.bench?.cycle,!!frame.engine?.twoStroke);chamber+=ph.burn*flash;}
 chamber=fx.nCyl?chamber/fx.nCyl:0;
 if(chamber>.01)writeSlot(halo,3,0,1.9,0, 1.9+.8*chamber, 0, clamp(chamber*.16,0,.3), P.body[0],P.body[1],P.body[2]);
 else hideSlot(halo,3);
 for(let k=4;k<halo.count;k++)hideSlot(halo,k);
}
