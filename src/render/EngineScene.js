// v3.10+ EngineScene — Three.js cutaway scene: renderer, camera, quality presets, engine assembly, frame loop.
// v3.20.0 modular: scene graph helpers live in render/mechanics/sceneKit.js, cylinder geometry in sceneParts.js.
import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {GRAPHICS_PRESETS,normalizeQuality,qualityPreset,computePixelRatio,nextAdaptiveRatio,frameIntervalFor,graphicsSnapshot} from './model/quality.js';
import {normalizeGraphicsMode,initialAutoState,autoGraphicsStep,AUTO_GRAPHICS} from './model/autoGraphics.js';
import {cylinders,cylinderState,STROKES,R,L,TAU,CYCLE,mod} from '../core/engine/engine.js';
import {burnActivity} from '../core/engine/combustion.js';
import {getSpec} from '../core/sim/consumption.js';
import {camProfile} from '../core/engine/tuning.js';
import {buildCombustionFx,updateCombustionFx,disposeCombustionFx} from './fx/index.js';
import {buildMechanicalDetail,updateMechanicalDetail} from './mechanics/mechanicalDetail.js';
import {buildRenderMechanics,buildExhaustHardware,updateRenderMechanics} from './mechanics/index.js';
import {buildPistonAssembly} from './mechanics/sceneParts.js';
import {mesh,positionBar,disposeTree} from './mechanics/sceneKit.js';
import {buildHybrid,updateHybrid,buildEv,updateEv} from './assemblies/hybridScene.js';
import {buildTurbo,updateTurbo} from './assemblies/turboScene.js';
import {buildSystems,updateSystems} from './assemblies/systemsScene.js';
import {buildRotaryStage,updateRotaryStage} from './assemblies/rotaryScene.js';
import {buildTransmissionStage,updateTransmissionStage,disposeTransmissionStage} from './assemblies/transmissionScene.js';
import {buildThermalStage,updateThermalStage} from './assemblies/thermalScene.js';
import {buildBoxerStage,updateBoxerStage} from './assemblies/boxerScene.js';
import {buildAwdStage,updateAwdStage,disposeAwdStage} from './assemblies/awdScene.js';
import {isAwdLayout} from '../core/drivetrain/awdView.js';
import {thermalViewModel} from '../core/engine/thermalView.js';
import {gearCount} from '../core/drivetrain/transmission.js';
import {vehicleSpec} from '../core/drivetrain/vehicle.js';
const TRANS_HALF_W=.15; // half gear spacing (m): the gearbox is n × this wide
const HEAT_STOPS=[new THREE.Color(0x458bea),new THREE.Color(0x53d4ad),new THREE.Color(0xf3bc54),new THREE.Color(0xff584e)];
export class EngineScene {
 constructor(host,onFrame,onError,onInspect=()=>{}){
  this.host=host;this.onFrame=onFrame;this.onInspect=onInspect;this.ray=new THREE.Raycaster();this.pointer=new THREE.Vector2();this.down=null;this.scene=new THREE.Scene();this.scene.background=new THREE.Color('#101319');this.scene.fog=new THREE.FogExp2('#101319',.034);
  this.camera=new THREE.PerspectiveCamera(39,1,.1,100);this.renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance'});this.renderer.setClearColor('#101319');this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=GRAPHICS_PRESETS.high.exposure;this.renderer.shadowMap.enabled=true;this.renderer.shadowMap.type=THREE.PCFSoftShadowMap;this.quality=normalizeQuality(GRAPHICS_PRESETS.high.id);this.appliedQuality=null;this.adaptiveDpr=1.25;this.userAdjusted=false;this.pixelRatio=computePixelRatio(this.quality,devicePixelRatio,host.clientWidth||1,host.clientHeight||1,this.adaptiveDpr);this.renderer.setPixelRatio(this.pixelRatio);host.appendChild(this.renderer.domElement);this.renderer.domElement.setAttribute('aria-label','Interactive 3D engine cutaway');
  // v4.5.0 automatic 60 fps graphics controller state (mode Auto/High/Balanced/Battery Saver).
  this.graphicsMode='high';this.autoGraphics=false;this.autoState=initialAutoState();this.lastAutoCheck=0;this.autoStart=0;this.onGraphics=null;this.lastGraphicsPublish=0;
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
  this.settings={rpm:0,running:true,speed:1,opacity:.19,exploded:false,autoRotate:false,combustion:false,power:null,quality:normalizeQuality(GRAPHICS_PRESETS.high.id),heatMap:false,thermal:false,awd:false,awdView:null,ignition:false,effects:'enhanced',throttle:0,rates:null,faults:null,exhaust:null,boostLimit:0};this.lastRender=0;this.frameAvg=16.7;this.lastQualityCheck=0;this.lastHeat=-999;this.thermalTargets=[];this.angle=0;this.last=performance.now();this.lastUI=0;this.root=null;this.parts=[];
  this.resize=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;this.camera.aspect=w/h;this.camera.updateProjectionMatrix();this.refreshScale();if(!this.userAdjusted&&this.root)this.resetCamera();});this.resize.observe(host);this.renderer.setAnimationLoop(t=>this.frame(t));
  this.applyQuality(this.quality);
 }
 // v3.13.0: a GPU-process context restore can leave the custom point-sprite buffers empty; rebuild the FX layer.
 rebuildFx(){if(!this.root||!this.engine)return;if(this.fx){this.root.remove(this.fx.group);}this.fx=buildCombustionFx(this.root,this.engine,this.engine.rotary?2.5:this.fxSpan,this.engine.rotary?[]:this.parts);}
 buildEnvironment(){
  try{this.envMap?.dispose?.();const room=new RoomEnvironment();const pmrem=new THREE.PMREMGenerator(this.renderer);this.envMap=pmrem.fromScene(room,.04).texture;room.dispose?.();pmrem.dispose();this.scene.environment=this.envMap;this.scene.environmentIntensity=GRAPHICS_PRESETS.high.environmentIntensity;}catch(e){console.warn('Environment map unavailable',e);this.envMap=null;this.scene.environment=null;}
 }
 setEngine(engine){
  if(this.fx){disposeCombustionFx(this.fx);this.fx=null;}
  if(this.root){this.scene.remove(this.root);disposeTree(this.root);}this.root=new THREE.Group();this.scene.add(this.root);this.parts=[];this.angle=0;this.engine=engine;
  // v4.1.0 animated transmission cutaway (rebuilt for every powertrain, including EV single-speed reduction).
  if(this.transmission){disposeTransmissionStage(this.transmission);this.transmission=null;}
  if(this.awdStage){disposeAwdStage(this.awdStage);this.awdStage=null;}
  try{const vs=vehicleSpec(getSpec(engine),!!engine.hybrid),ev=!!engine.ev;this.transmission=buildTransmissionStage(this.scene,{n:ev?1:gearCount(vs),ev,hybrid:!!engine.hybrid,ratios:ev?[3.2]:Array.from(vs.gears)});if(!ev&&!engine.hybrid&&!vs.transmission.bench&&isAwdLayout(vs.layout))this.awdStage=buildAwdStage(this.scene);}catch(e){console.warn('Transmission stage unavailable',e);}this.floor.visible=!engine.radial;this.hybrid=null;this.ev=null;this.turbo=null;this.turboType='none';this.systems=null;this.rotary=null;this.boxer=null;this.thermalStage=null;this.thermalTargets=[];this.lastHeat=-999;this.lastHeatMap=null;this.fx=null;this.mechanics=null;this.renderMechanics=null;
  // v3.18.0 pure EV: motor + inverter + battery stage only — no cylinders, no combustion FX.
  if(engine.ev){this.fly=null;this.ev=buildEv(this.root,getSpec(engine).evProfile||engine.vehicleProfile?.evProfile);this.span=2.6;this.updateMeshShadows();this.resetCamera();return;}
  const cs=cylinders(engine), span=Math.max(...cs.map(c=>c.x))-Math.min(...cs.map(c=>c.x));this.span=span;this.fxSpan=span;
  // v3.19.0 rotary: dedicated Wankel stage (epitrochoid housings, Reuleaux rotors, 3 coloured chambers per rotor).
  if(engine.rotary){this.fly=null;this.rotary=buildRotaryStage(this.root,engine);this.rotary.rotors.forEach((r,i)=>{r.userData.component={part:'rotor',cylinder:i+1};r.traverse(o=>{if(o.isMesh)this.trackThermal(o.material,'block');});});this.rotary.chambers.forEach(c=>{c.mesh.userData.component={part:'chamber',cylinder:c.rotor+1};});this.rotary.lobes.forEach(l=>{if(l.material?.color)this.trackThermal(l.material,'oil');});this.systems=buildSystems(this.root,1.35,engine);this.systems.group.userData.component={part:'cooling'};this.thermalStage=buildThermalStage(this.root,engine,2.5);this.span=2.5;this.fx=buildCombustionFx(this.root,engine,2.5,[]);this.updateMeshShadows();this.resetCamera();return;}
  // v4.2.0 dedicated horizontally-opposed Boxer Flat-6 stage (opposing banks, flat crank throws, mirrored pistons).
  if(engine.boxer){this.fly=null;this.boxer=buildBoxerStage(this.root,engine);this.span=3.8;this.systems=buildSystems(this.root,3.2,engine);this.systems.group.userData.component={part:'cooling'};this.thermalStage=buildThermalStage(this.root,engine,3.2);this.updateMeshShadows();this.resetCamera();return;}
  const {steel,dark,bright,brass}=buildPistonAssembly(this,engine,cs,span,getSpec);
  this.systems=buildSystems(this.root,span,engine);this.systems.group.userData.component={part:'cooling'};this.thermalStage=buildThermalStage(this.root,engine,span);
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
  const stops=HEAT_STOPS;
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
 publishGraphics(){const snap=this.host?.dataset?graphicsSnapshot(this.quality,this.pixelRatio):null;if(!snap)return;const d=this.host.dataset;d.graphics=snap.graphics;d.pixelRatio=snap.pixelRatio;d.shadows=snap.shadows;d.environment=snap.environment;d.exposure=snap.exposure;d.fx=snap.fx;
  // v4.5.0 status badge data: chosen mode, whether auto scaling is active and the measured fps.
  d.gmode=this.graphicsMode;d.auto=String(!!this.autoGraphics);d.fps=String(Math.round(1000/Math.max(1,this.frameAvg||16.7)));}
 // v3.10: frame the whole engine from its real bounding box for the current aspect ratio.
 // Portrait phones no longer crop the top of the engine; short landscape views fill the width.
 resetCamera(){
  this.userAdjusted=false;if(this.host?.dataset)this.host.dataset.view='engine';if(this.root)this.root.visible=true;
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
 // v4.1.0: centre the camera on the animated transmission cutaway (fits width and height for portrait phones too).
 // v4.3.0: centre the camera on the 4WD/AWD torque-vectoring cutaway (hides the engine until resetCamera).
 focusAwd(){
  if(!this.awdStage)return;this.userAdjusted=true;if(this.root)this.root.visible=false;
  const c=this.awdStage.group.position.clone();c.y=.42;
  const tanV=Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)),tanH=tanV*(this.camera.aspect||1);
  const dist=Math.max(1.55/Math.max(.2,tanH),1.05/tanV)*1.24+.6;
  const dir=new THREE.Vector3(.62,.42,.88).normalize();
  this.controls.target.copy(c);this.camera.position.copy(c).addScaledVector(dir,dist);this.controls.update();
  if(this.host?.dataset)this.host.dataset.view='awd';
 }
 // v4.5.0: cutaway camera on the battery pack / inverter / motor assembly (EV and hybrid).
 focusBattery(){
  const group=this.ev?(this.ev.pack||this.ev.motor?.g):this.hybrid?this.hybrid.battery:null;if(!group)return;this.userAdjusted=true;if(this.root)this.root.visible=true;
  const box=new THREE.Box3().setFromObject(group);const c=box.getCenter(new THREE.Vector3());c.y+=.15;
  const size=box.getSize(new THREE.Vector3());const halfW=Math.max(1.15,size.x*.62),halfH=Math.max(.85,size.y*.62+1.0);
  const tanV=Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)),tanH=tanV*(this.camera.aspect||1);
  const dist=Math.max(halfW/Math.max(.2,tanH),halfH/tanV)*1.18+.35;const dir=new THREE.Vector3(.34,.36,.87).normalize();
  this.controls.target.copy(c);this.camera.position.copy(c).addScaledVector(dir,dist);this.controls.update();
  if(this.host?.dataset)this.host.dataset.view='battery';
 }
 focusTransmission(){
  if(!this.transmission)return;this.userAdjusted=true;if(this.root)this.root.visible=false; // isolate the gearbox cutaway (the engine returns with resetCamera)
  const g=this.transmission.group,c=g.position.clone();c.y+=.02;
  const halfW=this.transmission.n*TRANS_HALF_W+.78,halfH=.98,tanV=Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)),tanH=tanV*(this.camera.aspect||1);
  const dist=Math.max(halfW/Math.max(.2,tanH),halfH/tanV)*1.22+.6;
  const dir=new THREE.Vector3(.22,.32,-.93).normalize(); // view from behind the engine block so nothing blocks the gearbox
  this.controls.target.copy(c);this.camera.position.copy(c).addScaledVector(dir,dist);this.controls.update();
  if(this.host?.dataset)this.host.dataset.view='transmission';
 }
 focusPiston(number=1){this.userAdjusted=true;if(this.boxer?.pistons?.[number-1]){const target=this.boxer.pistons[number-1].getWorldPosition(new THREE.Vector3());this.controls.target.copy(target);this.camera.position.copy(target).add(new THREE.Vector3(3.6,1.5,4.0));this.controls.update();return;}const p=this.parts.find(part=>part.c.number===number);if(!p){if(this.rotary?.rotors?.[number-1]){const target=this.rotary.rotors[number-1].getWorldPosition(new THREE.Vector3());this.controls.target.copy(target);this.camera.position.copy(target).add(new THREE.Vector3(3.5,1.7,3.5));this.controls.update();}return;}const target=p.group.localToWorld(new THREE.Vector3(0,1.15,0));this.controls.target.copy(target);const d=this.camera.aspect<.85?5.9:4.25;this.camera.position.copy(target).add(new THREE.Vector3(d*.32,d*.19,d));this.controls.update();}
 update(settings){
  Object.assign(this.settings,settings);const q=normalizeQuality(this.settings.quality);if(this.appliedQuality!==q){this.appliedQuality=q;this.adaptiveDpr=1.25;this.applyQuality(q);}
  // v4.5.0 graphics mode: Auto rescales the quality tier from the measured frame time; the other
  // modes simply follow the quality preset the controller selected (high / adaptive / eco).
  const mode=this.settings.graphicsMode?normalizeGraphicsMode(this.settings.graphicsMode):'high';
  if(mode!==this.graphicsMode){this.graphicsMode=mode;this.autoGraphics=mode==='auto';
   if(this.autoGraphics){this.autoState=initialAutoState();this.lastAutoCheck=0;this.autoStart=typeof performance!=='undefined'?performance.now():0;this.appliedQuality='high';this.applyQuality('high');}}
  if(this.glass)this.glass.opacity=this.settings.opacity;this.controls.autoRotate=this.settings.autoRotate;this.controls.autoRotateSpeed=.7;}
 step(){this.settings.running=false;this.angle=mod(this.angle+Math.PI/12,CYCLE);this.onFrame(this.angle);}
 frame(now){if(document.hidden){this.last=now;return;}const dt=Math.min(.05,Math.max(0,(now-this.last)/1000));this.last=now;const s=this.settings;this.frameAvg=this.frameAvg*.96+dt*1000*.04;
  // v4.5.0: Auto mode watches the smoothed frame time every 1.5 s (after a 12 s warm-up grace) and
  // steps the quality tier down/up to hold 60 fps; the adaptive tier still micro-scales the DPR.
  const effQuality=this.autoGraphics?this.quality:s.quality;
  if(this.autoGraphics&&now-this.autoStart>AUTO_GRAPHICS.warmupMs&&now-this.lastAutoCheck>=AUTO_GRAPHICS.sampleMs){this.lastAutoCheck=now;const next=autoGraphicsStep(this.autoState,this.frameAvg);if(next.level!==this.autoState.level){this.autoState=next;this.adaptiveDpr=1.25;this.applyQuality(next.level);}else this.autoState=next;}
  if(effQuality==='adaptive'&&now-this.lastQualityCheck>2000){this.lastQualityCheck=now;const next=nextAdaptiveRatio(this.adaptiveDpr,this.frameAvg);if(Math.abs(next-this.adaptiveDpr)>.01){this.adaptiveDpr=next;this.refreshScale();}}
  if(now-this.lastGraphicsPublish>400&&this.onGraphics){this.lastGraphicsPublish=now;this.onGraphics({mode:this.graphicsMode,effective:this.quality,frameAvgMs:this.frameAvg,pixelRatio:this.pixelRatio,auto:this.autoGraphics});}
  this.updateHeat(s);if(s.running)this.angle=mod(this.angle+s.rpm/60*TAU*dt*s.speed,CYCLE);
  if(this.root){const vibe=Math.max(0,Math.min(1,s.vibration||0))*.02;if(vibe>0)this.root.position.set(vibe*Math.sin(this.angle*37.1),vibe*.7*Math.sin(this.angle*53.3+1.2),0);else if(this.root.position.x||this.root.position.y)this.root.position.set(0,0,0);if(this.rotary)updateRotaryStage(this.rotary,this.angle,s);else if(this.boxer)updateBoxerStage(this.boxer,this.angle,s);else if(this.fly)this.fly.rotation.x=this.angle;// v4.0.0 frame-loop allocation cleanup: reuse bar vectors, the states array, and per-frame cam profile (no per-cylinder Vector3 churn).
   // Hoisted from the old per-cylinder cylinderState(this.angle,p.c,s.systemState?.tune?.valveTiming||0,camProfile(s.systemState?.tune?.camProfile)) call.
   const enhanced=s.effects!=='basic',dieselTint=s.systemState?.spec?.fuel==='Diesel',states=this._states||(this._states=[]),cam=camProfile(s.systemState?.tune?.camProfile),vTiming=s.systemState?.tune?.valveTiming||0,a=this._barA||(this._barA=new THREE.Vector3()),b=this._barB||(this._barB=new THREE.Vector3()),a2=this._barA2||(this._barA2=new THREE.Vector3()),b2=this._barB2||(this._barB2=new THREE.Vector3());states.length=0;for(const p of this.parts){const st=cylinderState(this.angle,p.c,vTiming,cam);states.push(st);p.piston.position.y=st.y;p.crank.rotation.x=st.theta;a.set(0,st.pinY,st.pinZ);b.set(0,st.y,0);positionBar(p.rod,a,b);a2.set(.085,st.pinY,st.pinZ);b2.set(.085,st.y,0);positionBar(p.rodCore,a2,b2);p.smallEnd.position.y=st.y;p.housing.position.y=THREE.MathUtils.lerp(p.housing.position.y,s.exploded ? .73 : 0,.10);const top=2.28,bottom=st.y+.29;const height=Math.max(.025,top-bottom);p.chamber.position.y=bottom+height/2;p.chamber.scale.y=height;p.chamber.material.color.set(s.combustion?(dieselTint&&st.stroke===0?0xff9a4a:STROKES[st.stroke].color):0x8193a6);const burn=s.systemState?.spec?burnActivity(s.systemState.spec,st.phase,s.systemState?.bench?.cycle):st.flash;p.chamber.material.opacity=s.combustion ? (enhanced?.05+burn*.16:.12+burn*.53) : .045;p.spark.material.opacity=s.combustion?(enhanced?0:burn):0;p.spark.scale.setScalar(.45+burn*1.5);p.valves[0].position.y=2.32-st.intake*.12;p.valves[1].position.y=2.32-st.exhaust*.12;}
   const sys=s.systemState||{},vdt=s.running?dt*s.speed:dt;
   if(this.mechanics)updateMechanicalDetail(this.mechanics,{angle:this.angle,states,power:s.power,bench:sys.bench,throttle:s.throttle??0,tune:sys.tune||{},dt:vdt,time:now/1000});
   if(this.renderMechanics)updateRenderMechanics(this.renderMechanics,{angle:this.angle,bench:sys.bench,time:now/1000,heat:this.fx?.heat??0});
   if(this.fx){const sz=this._bufSize||(this._bufSize=new THREE.Vector2());this.renderer.getDrawingBufferSize(sz);const pointScale=sz.y/(2*Math.tan(THREE.MathUtils.degToRad(this.camera.fov/2)));updateCombustionFx(this.fx,{rawDt:dt,dt:dt*(s.running?s.speed:.35),time:now/1000,angle:this.angle,engine:this.engine,spec:sys.spec,power:s.power,turbo:s.turbo,bench:sys.bench,rates:s.rates,faults:s.faults,exhaust:s.exhaust,throttle:s.throttle??0,boostLimit:s.boostLimit??0,turboType:this.turboType||'none',states,effects:s.effects,quality:s.quality,uScale:pointScale});}
   if(this.systems)updateSystems(this.systems,s.systemState,this.angle,s.running?dt*s.speed:0);
   if(this.thermalStage){const show=!!s.thermal;this.thermalStage.group.visible=show;if(show&&s.systemState)updateThermalStage(this.thermalStage,thermalViewModel({bench:s.systemState.bench,spec:s.systemState.spec,power:s.power,ignition:s.ignition}),s.running?dt*s.speed:dt);}
   if(this.turbo)updateTurbo(this.turbo,s.turbo,s.running?dt*s.speed:0,this.fx?.turboHeat||0);
   if(this.hybrid)updateHybrid(this.hybrid,s.power,this.angle,s.running?dt*s.speed:0,s.battery||null);
   if(this.ev)updateEv(this.ev,s.power,this.angle,dt,s.battery||null);
   if(this.transmission&&s.transmission)updateTransmissionStage(this.transmission,s.transmission,vdt);
   if(this.awdStage){const show=!!s.awd&&!this.engine?.ev;this.awdStage.group.visible=show;if(show&&s.awdView)updateAwdStage(this.awdStage,s.awdView,vdt);}
   if(now-this.lastUI>100){this.lastUI=now;this.onFrame(this.angle);}}
  if(now-this.lastRender<frameIntervalFor(effQuality))return;this.lastRender=now;this.controls.update();this.renderer.render(this.scene,this.camera);
 }
 dispose(){if(this.fx){disposeCombustionFx(this.fx);this.fx=null;}if(this.transmission){disposeTransmissionStage(this.transmission);this.transmission=null;}if(this.awdStage){disposeAwdStage(this.awdStage);this.awdStage=null;}this.renderer.setAnimationLoop(null);this.resize.disconnect();this.controls.dispose();this.renderer.domElement.removeEventListener('webglcontextlost',this.lost);this.renderer.domElement.removeEventListener('webglcontextrestored',this.restored);this.renderer.domElement.removeEventListener('pointerdown',this.pointerDown);this.renderer.domElement.removeEventListener('pointerup',this.pointerUp);this.renderer.domElement.removeEventListener('pointercancel',this.pointerCancel);disposeTree(this.scene);this.envMap?.dispose?.();this.scene.environment=null;this.renderer.dispose();this.renderer.forceContextLoss?.();this.renderer.domElement.remove();this.root=null;this.parts=[];this._states=null;this._barA=this._barB=this._barA2=this._barB2=null;}
}

