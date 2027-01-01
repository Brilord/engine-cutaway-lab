import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {GRAPHICS_PRESETS,normalizeQuality,qualityPreset,computePixelRatio,nextAdaptiveRatio,frameIntervalFor,graphicsSnapshot,GRAPHICS_FALLBACK} from './graphicsModel.js';
import {cylinders,cylinderState,STROKES,R,L,TAU,CYCLE,mod} from './core/engine/engine.js';
import {burnActivity} from './core/engine/combustion.js';
import {getSpec} from './core/sim/consumption.js';
import {camProfile} from './core/engine/tuning.js';
import {buildCombustionFx,updateCombustionFx} from './combustionFx.js';
import {buildMechanicalDetail,updateMechanicalDetail} from './mechanicalDetail.js';
import {buildRenderMechanics,buildExhaustHardware,updateRenderMechanics} from './render/mechanics/index.js';
import {buildHybrid,updateHybrid,buildEv,updateEv} from './hybridScene.js';
import {buildTurbo,updateTurbo} from './turboScene.js';
import {buildSystems,updateSystems} from './systemsScene.js';
import {buildRotaryStage,updateRotaryStage} from './rotaryScene.js';
const Y=new THREE.Vector3(0,1,0), X=new THREE.Vector3(1,0,0);
function mesh(g,m,parent,x=0,y=0,z=0){const obj=new THREE.Mesh(g,m);obj.position.set(x,y,z);parent.add(obj);return obj;}
function axial(parent,r,length,mat,x,y,z){const o=mesh(new THREE.CylinderGeometry(r,r,length,40),mat,parent,x,y,z);o.quaternion.setFromUnitVectors(Y,X);return o;}
function bar(parent,a,b,r,mat){const o=mesh(new THREE.CylinderGeometry(r,r,1,16),mat,parent);positionBar(o,a,b);return o;}
function positionBar(o,a,b){const d=new THREE.Vector3().subVectors(b,a);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(Y,d.clone().normalize());o.scale.y=d.length();}
function disposeTree(root){const geos=new Set(),mats=new Set(),tex=new Set();root.traverse(o=>{if(o.geometry)geos.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{mats.add(m);for(const k of ['map','emissiveMap','alphaMap','normalMap','roughnessMap']){if(m&&m[k]&&m[k].isTexture)tex.add(m[k]);}});});geos.forEach(g=>g.dispose());tex.forEach(t=>t.dispose());mats.forEach(m=>m.dispose());}
export class EngineScene {
 constructor(host,onFrame,onError,onInspect=()=>{}){
  this.host=host;this.onFrame=onFrame;this.onInspect=onInspect;this.ray=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.down=null;this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#101319');this.scene.fog=new THREE.FogExp2('#101319',.034);
  this.camera=new THREE.PerspectiveCamera(39,1,.1,100);this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setClearColor('#101319');this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=GRAPHICS_PRESETS.high.exposure;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.quality=normalizeQuality(GRAPHICS_PRESETS.high.id);this.appliedQuality=null;this.adaptiveDpr=1.25;this.userAdjusted=false;this.pixelRatio=computePixelRatio(this.quality,devicePixelRatio,host.clientWidth||1,host.clientHeight||1,this.adaptiveDpr);this.renderer.setPixelRatio(this.pixelRatio);host.appendChild(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','Interactive 3D engine cutaway');
  this.publishGraphics();
  this.renderer.domElement.addEventListener('webglcontextlost',this.lost=e=>{e.preventDefault();onError('WebGL context lost. Reload to restore the 3D view.');});
  this.renderer.domElement.addEventListener('webglcontextrestored',this.restored=()=>{try{this.buildEnvironment();this.applyQuality(this.quality);this.rebuildFx();onError('');}catch{}});
  this.controls=new OrbitControls(this.camera,this.renderer.domElement);this.controls.enableDamping=true;this.controls.target.set(0,1,0);this.controls.minDistance=2.6;this.controls.maxDistance=45;this.controls.maxPolarAngle=Math.PI*.88;this.controls.addEventListener('start',()=>{this.userAdjusted=true;});
  this.pointerDown=e=>{if(e.isPrimary)this.down={x:e.clientX,y:e.clientY};};this.pointerUp=e=>{if(this.down&&e.isPrimary&&Math.hypot(e.clientX-this.down.x,e.clientY-this.down.y)<7)this.pick(e);this.down=null;};this.pointerCancel=()=>{this.down=null;};this.renderer.domElement.addEventListener('pointerdown',this.pointerDown);this.renderer.domElement.addEventListener('pointerup',this.pointerUp);this.renderer.domElement.addEventListener('pointercancel',this.pointerCancel);
  this.scene.add(new THREE.HemisphereLight(0xdce9ff,0x363039,2.2));
  for(const [x,y,z,c,i] of [[4,7,5,0xffffff,3],[-5,3,-3,0x8abfff,2.7],[0,4,-6,0xffb574,1.4]]){const light=new THREE.DirectionalLight(c,i);light.position.set(x,y,z);this.scene.add(light);if(x===4&&y===7){light.castShadow=true;light.shadow.mapSize.set(1024,1024);light.shadow.camera.left=-9;light.shadow.camera.right=9;light.shadow.camera.top=9;light.shadow.camera.bottom=-5;light.shadow.camera.near=1;light.shadow.camera.far=40;light.shadow.bias=-.0004;light.shadow.normalBias=.03;light.shadow.radius=2.5;this.keyLight=light;}}
  // v3.10: image-based lighting from a procedural studio room so the metal parts get real reflections.
  // v3.13.0: rebuilt after a WebGL context restore — a GPU-only PMREM render target comes back black otherwise.
  this.buildEnvironment();
  const floor=mesh(new THREE.PlaneGeometry(100,100),new THREE.MeshStandardMaterial({color:0x11141b,roughness:.86,metalness:.05}),this.scene,0,-.81,0);floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;this.floor=floor;
  this.settings={rpm:0,running:true,speed:1,opacity:.19,exploded:false,autoRotate:false,combustion:false,power:null,quality:normalizeQuality(GRAPHICS_PRESETS.high.id),heatMap:false,effects:'enhanced',throttle:0,rates:null,faults:null,exhaust:null,boostLimit:0};this.lastRender=0;this.frameAvg=16.7;this.lastQualityCheck=0;this.lastHeat=-999;this.thermalTargets=[];this.angle=0;this.last=performance.now();this.lastUI=0;this.root=null;this.parts=[];
  this.resize=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.refreshScale();if(!this.userAdjusted&&this.root)this.resetCamera();});this.resize.observe(host);this.renderer.setAnimationLoop(t=>this.frame(t));
  this.applyQuality(this.quality);
 }
 // v3.13.0: a GPU-process context restore can leave the custom point-sprite buffers empty; rebuild the FX layer.
 rebuildFx(){if(!this.root||!this.engine)return;if(this.fx){this.root.remove(this.fx.group);}this.fx=buildCombustionFx(this.root,this.engine,this.engine.rotary?2.5:this.fxSpan,this.engine.rotary?[]:this.parts);}
 buildEnvironment(){
  try{this.envMap?.dispose?.();const room=new RoomEnvironment();const pmrem=new THREE.PMREMGenerator(this.renderer);this.envMap=pmrem.fromScene(room,.04).texture;room.dispose?.();pmrem.dispose();this.scene.environment=this.envMap;this.scene.environmentIntensity=GRAPHICS_PRESETS.high.environmentIntensity;}catch(e){console.warn('Environment map unavailable',e);this.envMap=null;this.scene.environment=null;}
 }
 setEngine(engine){
  if(this.root){this.scene.remove(this.root);disposeTree(this.root);}this.root=new THREE.Group();this.scene.add(this.root);this.parts=[];this.angle=0;this.engine=engine;this.floor.visible=!engine.radial;this.hybrid=null;this.ev=null;this.turbo=null;this.turboType='none';this.systems=null;this.rotary=null;this.thermalTargets=[];this.lastHeat=-999;this.lastHeatMap=null;this.fx=null;this.mechanics=null;this.renderMechanics=null;
  // v3.18.0 pure EV: motor + inverter + battery stage only — no cylinders, no combustion FX.
  if(engine.ev){this.fly=null;this.ev=buildEv(this.root,getSpec(engine).evProfile||engine.vehicleProfile?.evProfile);this.span=2.6;this.updateMeshShadows();this.resetCamera();return;}
  const cs=cylinders(engine), span=Math.max(...cs.map(c=>c.x))-Math.min(...cs.map(c=>c.x));this.span=span;this.fxSpan=span;
  // v3.19.0 rotary: dedicated Wankel stage (epitrochoid housings, Reuleaux rotors, 3 coloured chambers per rotor).
  if(engine.rotary){this.fly=null;this.rotary=buildRotaryStage(this.root,engine);this.rotary.rotors.forEach((r,i)=>{r.userData.component={part:'rotor',cylinder:i+1};r.traverse(o=>{if(o.isMesh)this.trackThermal(o.material,'block');});});this.rotary.chambers.forEach(c=>{c.mesh.userData.component={part:'chamber',cylinder:c.rotor+1};});this.rotary.lobes.forEach(l=>{if(l.material?.color)this.trackThermal(l.material,'oil');});this.systems=buildSystems(this.root,1.35,engine);this.systems.group.userData.component={part:'cooling'};this.span=2.5;this.fx=buildCombustionFx(this.root,engine,2.5,[]);this.updateMeshShadows();this.resetCamera();return;}
  const steel=new THREE.MeshStandardMaterial({color:0xb7c5d4,metalness:.42,roughness:.24});const dark=new THREE.MeshStandardMaterial({color:0x414c5c,metalness:.78,roughness:.32});const bright=new THREE.MeshStandardMaterial({color:0xe0e7ef,metalness:.38,roughness:.22});const brass=new THREE.MeshStandardMaterial({color:0xcaa76b,metalness:.65,roughness:.3});
  this.glass=new THREE.MeshStandardMaterial({color:0x9fc7e0,metalness:.08,roughness:.23,transparent:true,opacity:this.settings.opacity,depthWrite:false,side:THREE.DoubleSide});
  this.trackThermal(steel,'block');this.trackThermal(dark,'oil');this.trackThermal(bright,'block');this.trackThermal(this.glass,'block');
  const caseMesh=mesh(new THREE.BoxGeometry(span+1.10,1.22,1.26),this.glass,this.root,0,0,0);caseMesh.renderOrder=2;caseMesh.userData.component={part:'housing'};
  axial(this.root,.115,span+1.8,dark,0,0,0);const fly=new THREE.Group();fly.position.x=span/2+.80;this.root.add(fly);this.fly=fly;fly.userData.component={part:'flywheel'};
  axial(fly,.65,.22,dark,0,0,0);axial(fly,.58,.25,steel,0,0,0);axial(fly,.39,.28,dark,0,0,0);axial(fly,.15,.4,bright,0,0,0);
  for(let j=0;j<8;j++){const a=j*TAU/8;axial(fly,.055,.28,brass,.015,.47*Math.cos(a),.47*Math.sin(a));}
  // v3.14.0 fix: recognise every diesel by its fuel (truck13, marine100 and hybrid_diesel were built with a petrol spark plug).
  const dieselFuel=getSpec(engine).fuel==='Diesel';
  for(const c of cs){
   const group=new THREE.Group();group.position.x=c.x;group.rotation.x=c.angle;this.root.add(group);
   const housing=new THREE.Group();group.add(housing);const sleeve=mesh(new THREE.CylinderGeometry(.43,.43,1.64,48,1,true),this.glass,housing,0,1.55,0);sleeve.renderOrder=3;
   mesh(new THREE.BoxGeometry(.89,.16,.93),this.glass,housing,0,2.43,0).renderOrder=3;
   for(const y of [.73,2.35]){const rim=mesh(new THREE.TorusGeometry(.43,.037,10,48),dark,housing,0,y,0);rim.rotation.x=Math.PI/2;}
   for(const x of [-.42,.42])for(const z of [-.42,.42]){mesh(new THREE.CylinderGeometry(.022,.022,1.62,10),steel,housing,x,1.56,z);mesh(new THREE.CylinderGeometry(.055,.055,.055,12),dark,housing,x,2.53,z);}
   const piston=new THREE.Group();group.add(piston);mesh(new THREE.CylinderGeometry(.385,.385,.34,48),bright,piston,0,.12,0);for(const y of [.17,.23,.29])mesh(new THREE.CylinderGeometry(.39,.39,.025,48),dark,piston,0,y,0);axial(piston,.085,.72,steel,0,0,0);
   const rod=bar(group,new THREE.Vector3(),new THREE.Vector3(0,1,0),.085,steel);const rodCore=bar(group,new THREE.Vector3(),new THREE.Vector3(0,1,0),.042,dark);const smallEnd=axial(group,.125,.2,dark,0,1,0);
   const crank=new THREE.Group();group.add(crank);for(const x of [-.20,.20]){axial(crank,.33,.105,dark,x,-.08,0);mesh(new THREE.BoxGeometry(.12,.45,.22),steel,crank,x,.13,0);}axial(crank,.12,.44,bright,0,R,0);const bigEnd=axial(crank,.19,.22,dark,0,R,0);
   const chamberMat=new THREE.MeshBasicMaterial({color:0xff8b35,transparent:true,opacity:.16,depthWrite:false,side:THREE.DoubleSide});const chamber=mesh(new THREE.CylinderGeometry(.369,.369,1,40),chamberMat,group,0,2,0);chamber.renderOrder=1;
   const diesel=dieselFuel;const spark=mesh(diesel?new THREE.ConeGeometry(.19,.29,18):new THREE.SphereGeometry(.095,16,12),new THREE.MeshBasicMaterial({color:diesel?0xffba66:0xffd07a,transparent:true,opacity:0,depthWrite:false}),group,0,diesel?2.15:2.29,0);if(diesel)mesh(new THREE.CylinderGeometry(.045,.075,.30,16),brass,group,0,2.48,0);
   const valves=[.22,-.22].map((z,i)=>{const valve=new THREE.Group();valve.position.set(0,2.32,z);group.add(valve);mesh(new THREE.CylinderGeometry(.035,.035,.48,16),steel,valve,0,.22,0);mesh(new THREE.CylinderGeometry(.105,.105,.045,24),i===0?bright:brass,valve,0,0,0);return valve;});
   if(engine.twoStroke){valves.forEach(v=>v.visible=false);for(const z of [-.45,.45])mesh(new THREE.BoxGeometry(.30,.24,.05),z<0?brass:dark,group,0,.96,z);}
   for(const [obj,part] of [[housing,'housing'],[piston,'piston'],[rod,'rod'],[rodCore,'rod'],[smallEnd,'rod'],[crank,'crank'],[chamber,'chamber'],...valves.map(v=>[v,'valve'])])obj.userData.component={part,cylinder:c.number};
   this.parts.push({c,group,housing,piston,rod,rodCore,smallEnd,crank,chamber,spark,valves});
  }
  this.systems=buildSystems(this.root,span,engine);this.systems.group.userData.component={part:'cooling'};
  if(engine.hybrid){this.hybrid=buildHybrid(this.root,span,engine.id);this.span=span+3.2;}
  this.mechanics=buildMechanicalDetail(this.root,this.parts,engine,span,this.fly,{steel,dark,bright,brass},getSpec(engine).fuel);
  this.fx=buildCombustionFx(this.root,engine,span,this.parts);
  // v3.13.0 deep mechanical detail builder (separate module): counterweights, journals, intake/exhaust hardware, cooling ribs.
  this.renderMechanics=buildRenderMechanics(this.root,{parts:this.parts,engine,span,fly:this.fly,mats:{steel,dark,bright,brass},fuel:getSpec(engine).fuel});
  this.renderMechanics.twoStroke=!!engine.twoStroke;
  buildExhaustHardware(this.renderMechanics,this.fx,engine);
  this.updateMeshShadows();
  this.resetCamera();
 }
 // v3.10: opaque mechanical meshes cast and receive the soft key-light shadow; glass, flames and smoke never do.
 updateMeshShadows(){if(!this.root)return;this.root.traverse(o=>{if(!o.isMesh||!o.material)return;const glass=o.material.transparent===true||o.material.isShaderMaterial===true;o.castShadow=!glass;o.receiveShadow=!glass;});}
 setTurbo(type){if(this.turboType===type)return;if(this.turbo){this.root.remove(this.turbo.group);disposeTree(this.turbo.group);this.turbo=null;}this.turboType=type;if(type!=='none'&&this.root){this.turbo=buildTurbo(this.root,type,this.span);this.turbo.group.userData.component={part:'turbo'};this.updateMeshShadows();}}

 pick(event){if(!this.root)return;const rect=this.renderer.domElement.getBoundingClientRect();if(!rect.width||!rect.height)return;this.pointer.set((event.clientX-rect.left)/rect.width*2-1,-(event.clientY-rect.top)/rect.height*2+1);this.ray.setFromCamera(this.pointer,this.camera);
  const hits=this.ray.intersectObject(this.root,true),parts=[];
  for(const hit of hits){let object=hit.object,part=null,visible=true;while(object&&object!==this.root){if(!object.visible)visible=false;if(!part&&object.userData.component)part=object.userData.component;object=object.parent;}if(part&&visible)parts.push({part,transparent:hit.object.material?.transparent===true});}
  const selected=parts.find(x=>!x.transparent)||parts[0];if(selected)this.onInspect(selected.part);
 }
 focusComponent(part){const obj=part==='turbo'?this.turbo?.group:part==='cooling'?this.systems?.group:part==='flywheel'?this.fly:null;if(!obj)return;this.userAdjusted=true;const center=new THREE.Box3().setFromObject(obj).getCenter(new THREE.Vector3());this.controls.target.copy(center);this.camera.position.copy(center).add(new THREE.Vector3(3.2,2,4.3));this.controls.update();}
 trackThermal(material,node){if(material?.color&&!this.thermalTargets.some(t=>t.material===material))this.thermalTargets.push({material,node,original:material.color.clone()});}
 updateHeat(settings){const b=settings.systemState?.bench;if(!b)return;const heat=!!settings.heatMap,flag=heat!==this.lastHeatMap,block=b.thermal?.blockTemp??b.coolant,oil=b.oilTemp??block;if(!flag&&(!heat||Math.abs(block-this.lastHeat)<.4&&Math.abs(oil-(this.lastOil??0))<.4))return;this.lastHeatMap=heat;this.lastHeat=block;this.lastOil=oil;
  const stops=[new THREE.Color(0x458bea),new THREE.Color(0x53d4ad),new THREE.Color(0xf3bc54),new THREE.Color(0xff584e)];
  for(const t of this.thermalTargets){if(!heat){t.material.color.copy(t.original);continue;}const temp=t.node==='oil'?oil:block,v=Math.min(3,Math.max(0,(temp-25)/175*3)),i=Math.min(2,Math.floor(v));t.material.color.copy(stops[i]).lerp(stops[i+1],v-i);}
 }
 // v3.10: one place that applies a quality preset (pixel ratio, exposure, shadows, reflections) with safe caps.
 applyQuality(quality){
  const q=normalizeQuality(quality),p=qualityPreset(q);this.quality=q;
  const w=this.host.clientWidth||1,h=this.host.clientHeight||1;
  this.pixelRatio=computePixelRatio(q,devicePixelRatio,w,h,this.adaptiveDpr);
  this.renderer.setPixelRatio(this.pixelRatio);
  if(this.host.clientWidth&&this.host.clientHeight)this.renderer.setSize(this.host.clientWidth,this.host.clientHeight,false);
  this.renderer.toneMappingExposure=p.exposure;
  this.scene.environment=p.environment&&this.envMap?this.envMap:null;
  if(this.envMap)this.scene.environmentIntensity=p.environmentIntensity;
  if(this.keyLight){const on=p.shadows!=='off';if(this.keyLight.castShadow!==on)this.keyLight.castShadow=on;if(on&&this.keyLight.shadow.mapSize.x!==p.shadowMapSize){this.keyLight.shadow.mapSize.set(p.shadowMapSize,p.shadowMapSize);if(this.keyLight.shadow.map){this.keyLight.shadow.map.dispose();this.keyLight.shadow.map=null;}}}
  this.publishGraphics();
 }
 refreshScale(){const q=normalizeQuality(this.quality);const w=this.host.clientWidth||1,h=this.host.clientHeight||1;const ratio=computePixelRatio(q,devicePixelRatio,w,h,this.adaptiveDpr);if(Math.abs(ratio-this.pixelRatio)>.005||this.renderer.getPixelRatio()!==ratio){this.pixelRatio=ratio;this.renderer.setPixelRatio(ratio);}this.renderer.setSize(w,h,false);this.publishGraphics();}
 publishGraphics(){const snap=this.host?.dataset?graphicsSnapshot(this.quality,this.pixelRatio):null;if(!snap)return;const d=this.host.dataset;d.graphics=snap.graphics;d.pixelRatio=snap.pixelRatio;d.shadows=snap.shadows;d.environment=snap.environment;d.exposure=snap.exposure;d.fx=snap.fx;}
 // v3.10: frame the whole engine from its real bounding box for the current aspect ratio.
 // Portrait phones no longer crop the top of the engine; short landscape views fill the width.
 resetCamera(){
  this.userAdjusted=false;
  if(!this.root){this.controls.target.set(0,1,0);return;}
  try{
   this.root.updateMatrixWorld(true);
   const box=new THREE.Box3(),tmp=new THREE.Box3();
   this.root.traverse(o=>{if(!o.isMesh||!o.geometry||!o.material||o.material.transparent===true)return;o.geometry.computeBoundingBox();if(!o.geometry.boundingBox)return;tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);box.union(tmp);});
   if(box.isEmpty())return;
   const center=box.getCenter(new THREE.Vector3());
   const dir=new THREE.Vector3(.62,.40,.88).normalize();
   const right=new THREE.Vector3().crossVectors(new THREE.Vector3(0,1,0),dir).normalize();
   const camUp=new THREE.Vector3().crossVectors(dir,right).normalize();
   const aspect=this.camera.aspect||1;
   const tanV=Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)),tanH=tanV*Math.min(aspect,1.6);
   let dH=0,dV=0;
   for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
    const p=new THREE.Vector3(x,y,z).sub(center);
    const f=p.dot(dir),r=Math.abs(p.dot(right)),u=Math.abs(p.dot(camUp));
    dH=Math.max(dH,f+r/tanH);dV=Math.max(dV,f+u/tanV);
   }
   // Portrait: fit whichever side is tighter (keeps the whole engine in frame). Landscape/desktop:
   // fill the height while horizontally clamping to a 1.6:1 cone so very wide engines never clip.
   const d=Math.max(this.controls.minDistance,Math.min(this.controls.maxDistance,(aspect>=1.05?Math.max(dV,dH):Math.max(dH,dV))*1.05));
   this.controls.target.copy(center);
   this.camera.position.copy(center).addScaledVector(dir,d);
   this.controls.update();
  }catch(e){
   const s=Math.max(this.engine?.radial?3.8:1,this.span||0);this.controls.target.set(this.engine?.hybrid?1.2:0,this.engine?.radial?0:.9,0);const d=(4.1+s*.62)*Math.max(1,.85/this.camera.aspect);this.camera.position.copy(this.controls.target).add(new THREE.Vector3(d*.62,d*.40,d*.88));this.controls.update();
  }
 }
 focusPiston(number=1){this.userAdjusted=true;const p=this.parts.find(part=>part.c.number===number);if(!p){if(this.rotary?.rotors?.[number-1]){const target=this.rotary.rotors[number-1].getWorldPosition(new THREE.Vector3());this.controls.target.copy(target);this.camera.position.copy(target).add(new THREE.Vector3(3.5,1.7,3.5));this.controls.update();}return;}const target=p.group.localToWorld(new THREE.Vector3(0,1.15,0));this.controls.target.copy(target);const d=this.camera.aspect<.85?5.9:4.25;this.camera.position.copy(target).add(new THREE.Vector3(d*.32,d*.19,d));this.controls.update();}
 update(settings){Object.assign(this.settings,settings);const q=normalizeQuality(this.settings.quality);if(this.appliedQuality!==q){this.appliedQuality=q;this.adaptiveDpr=1.25;this.applyQuality(q);}if(this.glass)this.glass.opacity=this.settings.opacity;this.controls.autoRotate=this.settings.autoRotate;this.controls.autoRotateSpeed=.7;}
 step(){this.settings.running=false;this.angle=mod(this.angle+Math.PI/12,CYCLE);this.onFrame(this.angle);}
 frame(now){if(document.hidden){this.last=now;return;}const dt=Math.min(.05,Math.max(0,(now-this.last)/1000));this.last=now;const s=this.settings;this.frameAvg=this.frameAvg*.96+dt*1000*.04;
  if(s.quality==='adaptive'&&now-this.lastQualityCheck>2000){this.lastQualityCheck=now;const next=nextAdaptiveRatio(this.adaptiveDpr,this.frameAvg);if(Math.abs(next-this.adaptiveDpr)>.01){this.adaptiveDpr=next;this.refreshScale();}}
  this.updateHeat(s);if(s.running)this.angle=mod(this.angle+s.rpm/60*TAU*dt*s.speed,CYCLE);
  if(this.root){const vibe=Math.max(0,Math.min(1,s.vibration||0))*.02;if(vibe>0)this.root.position.set(vibe*Math.sin(this.angle*37.1),vibe*.7*Math.sin(this.angle*53.3+1.2),0);else if(this.root.position.x||this.root.position.y)this.root.position.set(0,0,0);if(this.rotary)updateRotaryStage(this.rotary,this.angle,s);else if(this.fly)this.fly.rotation.x=this.angle;const enhanced=s.effects!=='basic',states=[];for(const p of this.parts){const st=cylinderState(this.angle,p.c,s.systemState?.tune?.valveTiming||0,camProfile(s.systemState?.tune?.camProfile));states.push(st);p.piston.position.y=st.y;p.crank.rotation.x=st.theta;const a=new THREE.Vector3(0,st.pinY,st.pinZ),b=new THREE.Vector3(0,st.y,0);positionBar(p.rod,a,b);positionBar(p.rodCore,a.clone().add(new THREE.Vector3(.085,0,0)),b.clone().add(new THREE.Vector3(.085,0,0)));p.smallEnd.position.y=st.y;p.housing.position.y=THREE.MathUtils.lerp(p.housing.position.y,s.exploded ? .73 : 0,.10);const top=2.28,bottom=st.y+.29;const height=Math.max(.025,top-bottom);p.chamber.position.y=bottom+height/2;p.chamber.scale.y=height;p.chamber.material.color.set(s.combustion?STROKES[st.stroke].color:0x8193a6);const burn=s.systemState?.spec?burnActivity(s.systemState.spec,st.phase,s.systemState?.bench?.cycle):st.flash;p.chamber.material.opacity=s.combustion ? (enhanced?.05+burn*.16:.12+burn*.53) : .045;p.spark.material.opacity=s.combustion?(enhanced?0:burn):0;p.spark.scale.setScalar(.45+burn*1.5);p.valves[0].position.y=2.32-st.intake*.12;p.valves[1].position.y=2.32-st.exhaust*.12;}
   const sys=s.systemState||{},vdt=s.running?dt*s.speed:dt;
   if(this.mechanics)updateMechanicalDetail(this.mechanics,{angle:this.angle,states,power:s.power,bench:sys.bench,throttle:s.throttle??0,tune:sys.tune||{},dt:vdt,time:now/1000});
   if(this.renderMechanics)updateRenderMechanics(this.renderMechanics,{angle:this.angle,bench:sys.bench,time:now/1000,heat:this.fx?.heat??0});
   if(this.fx){const sz=this._bufSize||(this._bufSize=new THREE.Vector2());this.renderer.getDrawingBufferSize(sz);const pointScale=sz.y/(2*Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)));updateCombustionFx(this.fx,{rawDt:dt,dt:dt*(s.running?s.speed:.35),time:now/1000,angle:this.angle,engine:this.engine,spec:sys.spec,power:s.power,turbo:s.turbo,bench:sys.bench,rates:s.rates,faults:s.faults,exhaust:s.exhaust,throttle:s.throttle??0,boostLimit:s.boostLimit??0,turboType:this.turboType||'none',states,effects:s.effects,quality:s.quality,uScale:pointScale});}
   if(this.systems)updateSystems(this.systems,s.systemState,this.angle,s.running?dt*s.speed:0);
   if(this.turbo)updateTurbo(this.turbo,s.turbo,s.running?dt*s.speed:0,this.fx?.turboHeat||0);
   if(this.hybrid)updateHybrid(this.hybrid,s.power,this.angle,s.running?dt*s.speed:0);
   if(this.ev)updateEv(this.ev,s.power,this.angle);
   if(now-this.lastUI>100){this.lastUI=now;this.onFrame(this.angle);}}
  if(now-this.lastRender<frameIntervalFor(s.quality))return;this.lastRender=now;this.controls.update();this.renderer.render(this.scene,this.camera);
 }
 dispose(){this.renderer.setAnimationLoop(null);this.resize.disconnect();this.controls.dispose();this.renderer.domElement.removeEventListener('webglcontextlost',this.lost);this.renderer.domElement.removeEventListener('webglcontextrestored',this.restored);this.renderer.domElement.removeEventListener('pointerdown',this.pointerDown);this.renderer.domElement.removeEventListener('pointerup',this.pointerUp);this.renderer.domElement.removeEventListener('pointercancel',this.pointerCancel);disposeTree(this.scene);this.envMap?.dispose?.();this.scene.environment=null;this.renderer.dispose();this.renderer.domElement.remove();}
}
