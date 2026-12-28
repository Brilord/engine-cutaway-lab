// v3.9.0 — cinematic combustion, intake/exhaust gas, smoke and afterfire effects.
// Three.js + procedural canvas textures only; all physics mapping lives in fxModel.js.
import * as THREE from 'three';
import {FX_CAPACITY,fxBudget,fxHash,combustionFxState,flamePhase,misfireFlame,HEAT_GLOW_STOPS} from './fxModel.js';

const TAU=Math.PI*2;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const lerp=(a,b,t)=>a+(b-a)*t;

// ---------- procedural textures (generated once, cached) ----------
function hash2(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);}
function vnoise(x,y){
 const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
 const a=hash2(xi,yi),b=hash2(xi+1,yi),c=hash2(xi,yi+1),d=hash2(xi+1,yi+1);
 return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
function fbm(x,y,oct=3){let s=0,a=.5,f=1,n=0;for(let i=0;i<oct;i++){s+=a*vnoise(x*f,y*f);n+=a;f*=2.08;a*=.5;}return s/n;}

function pixelTexture(size,fn){
 const c=document.createElement('canvas');c.width=c.height=size;
 const ctx=c.getContext('2d');const img=ctx.createImageData(size,size);const d=img.data;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size*2-1,v=(y+.5)/size*2-1,[r,g,b,a]=fn(u,v);
  const i=(y*size+x)*4;
  d[i]=Math.round(clamp(r,0,1)*255);d[i+1]=Math.round(clamp(g,0,1)*255);d[i+2]=Math.round(clamp(b,0,1)*255);d[i+3]=Math.round(clamp(a,0,1)*255);
 }
 ctx.putImageData(img,0,0);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.NoColorSpace;t.minFilter=THREE.LinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=false;
 return t;
}
let TEX=null;
function getTextures(){
 if(TEX)return TEX;
 const glow=pixelTexture(128,(u,v)=>{const r=Math.hypot(u,v);return [1,1,1,Math.pow(clamp(1-r,0,1),2.4)];});
 const flame=pixelTexture(128,(u,v)=>{const r=Math.hypot(u,v),n=fbm(u*2.3+3.1,v*2.3+7.7,3);const core=clamp(1-r*1.02,0,1);return [1,1,1,clamp(Math.pow(core,1.25)*(.6+.65*n),0,1)];});
 const smoke=pixelTexture(256,(u,v)=>{
  const r=Math.hypot(u,v),n=fbm(u*2.1+11.3,v*2.1+4.6,4),edge=clamp((1-r)*2.3,0,1);
  const a=clamp(edge*edge*(.45+.7*n),0,1);
  const lum=clamp(.6+.55*(n-.5)+.18*(1-v)*.5,.35,1);
  return [lum,lum,lum,a];
 });
 const spark=pixelTexture(64,(u,v)=>{
  const r=Math.hypot(u,v);const dot=Math.pow(clamp(1-r,0,1),4);
  const streak=.95*Math.exp(-Math.abs(u)*30)*Math.pow(clamp(1-Math.abs(v),0,1),2)+.95*Math.exp(-Math.abs(v)*30)*Math.pow(clamp(1-Math.abs(u),0,1),2);
  return [1,1,1,clamp(dot+streak,0,1)];
 });
 TEX={glow,flame,smoke,spark};
 return TEX;
}

// ---------- additive / soft point-sprite system ----------
const PT_VERT=`attribute float aSize;attribute float aRot;attribute float aAlpha;attribute vec3 aColor;uniform float uScale;varying float vRot;varying float vAlpha;varying vec3 vColor;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;float d=max(0.25,-mv.z);gl_PointSize=clamp(aSize*uScale/d,0.0,900.0);vRot=aRot;vAlpha=aAlpha;vColor=aColor;if(aAlpha<=0.0||aSize<=0.0)gl_Position=vec4(2.0,2.0,2.0,1.0);}`;
const PT_FRAG=`uniform sampler2D uMap;varying float vRot;varying float vAlpha;varying vec3 vColor;void main(){vec2 p=gl_PointCoord-0.5;float c=cos(vRot),s=sin(vRot);vec2 uv=vec2(p.x*c-p.y*s,p.x*s+p.y*c)+0.5;if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0)discard;vec4 t=texture2D(uMap,uv);float a=t.a*vAlpha;if(a<0.004)discard;gl_FragColor=vec4(vColor*t.rgb,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
function pointsSystem(count,texture,blending,renderOrder){
 const geo=new THREE.BufferGeometry();
 const position=new Float32Array(count*3),aSize=new Float32Array(count),aRot=new Float32Array(count),aAlpha=new Float32Array(count),aColor=new Float32Array(count*3);
 geo.setAttribute('position',new THREE.BufferAttribute(position,3).setUsage(THREE.DynamicDrawUsage));
 geo.setAttribute('aSize',new THREE.BufferAttribute(aSize,1).setUsage(THREE.DynamicDrawUsage));
 geo.setAttribute('aRot',new THREE.BufferAttribute(aRot,1).setUsage(THREE.DynamicDrawUsage));
 geo.setAttribute('aAlpha',new THREE.BufferAttribute(aAlpha,1).setUsage(THREE.DynamicDrawUsage));
 geo.setAttribute('aColor',new THREE.BufferAttribute(aColor,3).setUsage(THREE.DynamicDrawUsage));
 const material=new THREE.ShaderMaterial({uniforms:{uMap:{value:texture},uScale:{value:700}},vertexShader:PT_VERT,fragmentShader:PT_FRAG,transparent:true,depthWrite:false,depthTest:true,blending});
 const points=new THREE.Points(geo,material);points.frustumCulled=false;points.renderOrder=renderOrder;
 return {geo,position,aSize,aRot,aAlpha,aColor,material,points,count};
}
function flush(sys){
 sys.geo.attributes.position.needsUpdate=true;sys.geo.attributes.aSize.needsUpdate=true;sys.geo.attributes.aRot.needsUpdate=true;sys.geo.attributes.aAlpha.needsUpdate=true;sys.geo.attributes.aColor.needsUpdate=true;
}
function hideSlot(sys,i){
 sys.aSize[i]=0;sys.aAlpha[i]=0;
}
function writeSlot(sys,i,x,y,z,size,rot,alpha,r,g,b){
 const p=i*3;
 sys.position[p]=x;sys.position[p+1]=y;sys.position[p+2]=z;
 sys.aSize[i]=size;sys.aRot[i]=rot;sys.aAlpha[i]=alpha;
 sys.aColor[p]=r;sys.aColor[p+1]=g;sys.aColor[p+2]=b;
}

// ---------- cylinder-local → engine-root coordinates ----------
function cylWorld(c,y,z,out){
 const a=c.angle||0,ca=Math.cos(a),sa=Math.sin(a);
 out[0]=c.x;out[1]=y*ca-z*sa;out[2]=y*sa+z*ca;return out;
}

// ---------- exhaust header / tailpipe with heat glow ----------
// The header sits behind the block (exhaust valves face -Z) so the cutaway
// chamber, piston rings and valvetrain stay visible from the front.
function buildExhaustManifold(group,engine,span,parts){
 const manifoldMat=new THREE.MeshStandardMaterial({color:0x6a7482,metalness:.82,roughness:.33,emissive:0x000000,emissiveIntensity:0});
 const tipMat=new THREE.MeshStandardMaterial({color:0x3b434d,metalness:.86,roughness:.28,emissive:0x000000,emissiveIntensity:0});
 const xs=parts.map(p=>p.c.x);
 const minX=xs.length?Math.min(...xs):-span/2,maxX=xs.length?Math.max(...xs):span/2;
 const ports=parts.map(p=>({c:p.c,p:cylWorld(p.c,2.34,-.30,[0,0,0])})).filter(o=>o.p[2]<-.15);
 const backZ=ports.length?Math.max(...ports.map(o=>-o.p[2])):.3;
 const backY=ports.length?Math.min(...ports.map(o=>o.p[1])):2.34;
 const zc=-Math.max(.86,Math.min(2.15,backZ*.86+.12));
 const yc=Math.max(.78,Math.min(1.62,backY-.55));
 const baseX=maxX+clamp(.35+.14*span,.5,.8);
 const tipX=baseX+.62,tipY=yc+.02,tipZ=zc+.16;
 const curve=new THREE.CatmullRomCurve3([
  new THREE.Vector3(minX-.42,yc+.08,zc),new THREE.Vector3(minX*.5,yc-.02,zc),new THREE.Vector3(0,yc-.04,zc),
  new THREE.Vector3(baseX*.6,yc+.02,zc),new THREE.Vector3(baseX,yc+.03,zc),
  new THREE.Vector3(baseX+.36,yc+.03,zc+.05),new THREE.Vector3(tipX,tipY,tipZ),
 ]);
 const collector=new THREE.Mesh(new THREE.TubeGeometry(curve,56,.07,10,false),manifoldMat);
 collector.userData.component={part:'exhaust'};group.add(collector);
 const tip=new THREE.Mesh(new THREE.CylinderGeometry(.082,.118,.28,20,1,true),tipMat);
 tip.rotation.z=-Math.PI/2;tip.rotation.y=-.16;tip.position.set(tipX+.1,tipY,tipZ);tip.userData.component={part:'exhaust'};group.add(tip);
 if(!engine.radial){
  for(const o of ports){
   const target=new THREE.Vector3(o.p[0],yc+.06,zc);
   const mid=new THREE.Vector3(o.p[0],(o.p[1]+yc)/2+.08,(o.p[2]+zc)/2-.14);
   const runnerCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(o.p[0],o.p[1],o.p[2]),mid,target]);
   const runner=new THREE.Mesh(new THREE.TubeGeometry(runnerCurve,16,.048,8,false),manifoldMat);
   runner.userData.component={part:'exhaust'};group.add(runner);
  }
 }
 return {manifoldMat,tipMat,tipPos:new THREE.Vector3(tipX+.16,tipY,tipZ+.04),tipDir:new THREE.Vector3(1,.1,.18).normalize(),manifoldCenter:new THREE.Vector3(baseX*.55,yc,zc)};
}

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

function linear(fx,hex){
 let c=fx.colorCache[hex];
 if(!c){const col=new THREE.Color(hex);c=[col.r,col.g,col.b];fx.colorCache[hex]=c;}
 return c;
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
 fx.heat=clamp(fx.heat+(heatTarget-fx.heat)*Math.min(1,heatK),0,1);
 fx.turboGlow=frame.turboType&&frame.turboType!=='none'?clamp(fx.heat*1.1,0,1):0;
 fx.turboHeat=fx.turboGlow;
 if(!enhanced)return;

 const uScale=frame.uScale||700;
 for(const sys of [fx.flame,fx.spark,fx.intake,fx.smoke,fx.halo])sys.material.uniforms.uScale.value=uScale;
 const budget=fxBudget(frame.quality||'adaptive');
 fx.revCounter+=rawDt*Math.max(0,(frame.power?.rpm||0))/60;
 fx.cycleIndex=Math.floor(fx.revCounter/2);

 const pal=state.palette;
 const P={core:linear(fx,pal.core),body:linear(fx,pal.body),outer:linear(fx,pal.outer),spark:linear(fx,pal.spark)};
 const stage=frame.states||[];
 const flash=state.flameIntensity;

 // ----- per-cylinder flame + ignition arc (with short combustion afterglow) -----
 const flame=fx.flame,tmp=fx.tmp;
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
  const c=fx.cyl[i].c;
  const top=2.28,bottom=st.y+.29,ch=Math.max(.06,top-bottom);
  const sizeBase=Math.min(.95,.30+ch*.5);
  const front=burn>.01?burn/(4*Math.max(.05,ph.f)*(1-ph.f)||1):0;
  let fy=top-ch*(.2+.55*ph.f);
  if(burn>.01)fx.lastY[i]=fy;else fy=fx.lastY[i];
  const flick=.85+.15*Math.sin(time*41+i*2.1);
  // core plasma ball
  cylWorld(c,fy,.02*Math.sin(time*3.1+i),tmp);
  writeSlot(flame,base,Math.cos(time*4.3+i*.7)*.045,tmp[1],tmp[2],sizeBase*(.36+.55*glow)*flick,time*.6+i,Math.min(1,glow*1.15),P.core[0],P.core[1],P.core[2]);
  // flame body (rotating soft puff)
  cylWorld(c,fy-.03,.02*Math.cos(time*2.6+i*1.3),tmp);
  writeSlot(flame,base+1,Math.sin(time*2.1+i*1.7)*.085,tmp[1],tmp[2],sizeBase*(.86+.46*glow),time*1.9+i,Math.min(.8,glow*.56),P.body[0],P.body[1],P.body[2]);
  // outer glowing envelope
  cylWorld(c,fy+.02,.03*Math.sin(time*2.3+i*.9),tmp);
  writeSlot(flame,base+2,-Math.sin(time*1.7+i*.6)*.09,tmp[1],tmp[2],sizeBase*(1.2+.4*glow),-time*1.35+i*2,Math.min(.75,glow*.46),P.outer[0],P.outer[1],P.outer[2]);
  // ignition spark arc at the plug tip
  if(ph.spark>.02&&state.burning&&burn>.02){
   cylWorld(c,2.255,-.01,tmp);
   const sArc=(.32+.1*Math.sin(time*54+i*2.3))*ph.spark;
   writeSlot(flame,base+3,.02*Math.sin(time*31+i),tmp[1],tmp[2],sArc,time*4.1+i,Math.min(1.2,ph.spark*1.25),P.spark[0],P.spark[1],P.spark[2]);
  }else hideSlot(flame,base+3);
 }

 // ----- afterfire bursts (pop & bang / misfire backfires) -----
 if(state.pop.rate>0){
  fx.popAcc+=state.pop.rate*rawDt;
  let guard=6;
  while(fx.popAcc>=1&&guard-->0){fx.popAcc-=1;spawnPop(fx,state,budget);}
  if(fx.popAcc>3)fx.popAcc=0;
 }else fx.popAcc=Math.min(fx.popAcc,.4);
 const burstsCap=Math.min(budget.bursts,FX_CAPACITY.bursts);
 const burstBase=fx.nCyl*4;
 const tip=fx.manifold.tipPos,dir=fx.manifold.tipDir;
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

 // ----- ignition arcs use spark slots [0..nCyl); ember pool after that -----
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

 // ----- intake air stream + fuel injector mist (per-cylinder, stroke-synced) -----
 const intakeSys=fx.intake;
 const inLevel=state.intake.level,boostTint=state.boostRatio;
 const coolA=[.16,.62,1.0],coolB=[.55,.9,1.0];
 const inR=lerp(coolA[0],coolB[0],boostTint),inG=lerp(coolA[1],coolB[1],boostTint),inB=lerp(coolA[2],coolB[2],boostTint);
 const diesel=String(pal.id)==='diesel';
 // fuel mist colour: pale warm for port injection, cool white-blue for direct injection
 const mistR=diesel?.78:.98,mistG=diesel?.88:.86,mistB=diesel?1:.7;
 let ii=0;
 for(let i=0;i<fx.nCyl;i++){
  const st=stage[i],c=fx.cyl[i].c;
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
   cylWorld(c,yy,zz,tmp);tmp[0]=c.x+xx;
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
   cylWorld(c,yy,zz,tmp);tmp[0]=c.x+xx;
   const alpha=mistOn?clamp(Math.sin(Math.PI*u)*.95,0,1):0;
   if(alpha<=.004){hideSlot(intakeSys,ii++);continue;}
   writeSlot(intakeSys,ii++,tmp[0],tmp[1],tmp[2],.05+.07*u,ang,alpha,mistR,mistG,mistB);
  }
 }
 for(;ii<intakeSys.count;ii++)hideSlot(intakeSys,ii);

 // ----- smoke / steam / unburned puffs / exhaust-port wisps -----
 const smokeSys=fx.smoke,pool=fx.smokePool;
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
 if(fx.nCyl&&state.exhaust.flow>0){
  let activeIdx=-1,best=.12;
  for(let i=0;i<fx.nCyl;i++){const st=stage[i];if(st&&st.exhaust>best){best=st.exhaust;activeIdx=i;}}
  fx.portAcc+=(activeIdx>=0?state.exhaust.flow*Math.min(1.4,best)*fx.nCyl*2.6:0)*dt;
  let guard=4;
  while(fx.portAcc>=1&&guard-->0){
   fx.portAcc-=1;
   const i=activeIdx>=0?activeIdx:Math.floor(fxHash(time*17.1+fx.portAcc)*fx.nCyl)%fx.nCyl,c=fx.cyl[i].c,h1=fxHash(time*53.7+fx.portAcc*7.1),h2=fxHash(time*31.3+fx.portAcc*3.9);
   cylWorld(c,2.40,-.32,tmp);
   const a=c.angle||0,dirZ=-Math.cos(a),dirY=Math.sin(a);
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

 // ----- halos: tip heat glow, manifold glow, turbo glow, chamber bloom -----
 const halo=fx.halo,hc=fx.manifold.manifoldCenter;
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

 flush(flame);flush(sparkSys);flush(intakeSys);flush(smokeSys);flush(halo);

 // manifold + tip heat emissive & turbo housing heat hand-off
 const e=heat*heat;
 const hr=clamp((heat-.12)/.88,0,1);
 fx.manifold.manifoldMat.emissive.setRGB(hr*hr*.85,hr*hr*hr*.26,hr*hr*hr*hr*.04);
 fx.manifold.manifoldMat.emissiveIntensity=1.05*hr;
 fx.manifold.tipMat.emissive.setRGB(hr*hr*.85,hr*hr*hr*.28,hr*hr*hr*hr*.05);
 fx.manifold.tipMat.emissiveIntensity=1.05*hr;
 fx.turboHeat=fx.turboGlow||0;
}
function haloColor(heat){
 const t=clamp(heat,0,1)*(HEAT_GLOW_STOPS.length-1);
 const i=Math.min(HEAT_GLOW_STOPS.length-2,Math.floor(t)),f=t-i;
 const a=HEAT_GLOW_STOPS[i],b=HEAT_GLOW_STOPS[i+1];
 const ar=(a>>16&255)/255,ag=(a>>8&255)/255,ab=(a&255)/255,br=(b>>16&255)/255,bg=(b>>8&255)/255,bb=(b&255)/255;
 return [lerp(ar,br,f)*.9,lerp(ag,bg,f)*.55,lerp(ab,bb,f)*.3];
}
function spawnPop(fx,state,budget){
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
