// v4.1.0 animated transmission (gearbox) cutaway stage for EngineScene.
// Parts: cutaway casing, clutch, input shaft, layshaft/countershaft, one gear pair per gear,
// synchro sleeves, output shaft, final-drive pinion + ring gear and differential with axles.
// Everything is driven by the pure transmissionViewModel(): input/output shaft speeds follow
// the real gear ratios, the synchro sleeve slides to the engaged gear pair, the clutch opens
// during a shift and the active power path glows with the torque flow.
import * as THREE from 'three';
import {mesh,disposeTree} from '../mechanics/sceneKit.js';
const TAU=Math.PI*2;
export const TRANS_GEOM=Object.freeze({shaftD:.60,inputY:.36,layshaftY:-.24,gearSpacing:.30,gearWidth:.11,position:new THREE.Vector3(0,.34,-3.05)});
const D=TRANS_GEOM.shaftD,IN_Y=TRANS_GEOM.inputY,OUT_Y=TRANS_GEOM.layshaftY;
const metal=(color,rough=.34)=>new THREE.MeshStandardMaterial({color,metalness:.86,roughness:rough,emissive:0x000000,emissiveIntensity:0});
const GEAR_COLORS=[0x55657a,0x5f7084,0x4d5c70,0x687a8f];
function gearWheel(parent,radius,mat,width=TRANS_GEOM.gearWidth){
 const g=new THREE.Group();parent.add(g);
 const body=mesh(new THREE.CylinderGeometry(radius,radius,width,28),mat,g);body.rotation.z=Math.PI/2;
 const teeth=mesh(new THREE.CylinderGeometry(radius+.032,radius+.032,width*.45,20),mat,g);teeth.rotation.z=Math.PI/2;
 const hub=mesh(new THREE.CylinderGeometry(Math.min(.11,radius*.6),Math.min(.11,radius*.6),width*1.25,16),mat,g);hub.rotation.z=Math.PI/2;
 return g;
}
export function buildTransmissionStage(parent,model){
 const n=Math.max(1,model?.n||6),ev=!!model?.ev,hybrid=!!model?.hybrid;
 const group=new THREE.Group();group.name='transmissionStage';group.position.copy(TRANS_GEOM.position);parent.add(group);
 const steel=metal(0x7d8ea3,.36),dark=metal(0x3d4856,.42),brass=metal(0xb9975c,.32),copper=metal(0xc4713f,.36);
 const shaftMat=metal(0x93a9c2,.3),axleMat=metal(0x7d8fa4,.4);
 const x0=-(n-1)*TRANS_GEOM.gearSpacing/2,x1=-x0,half=x1+TRANS_GEOM.gearSpacing*.5;
 const inputShaft=mesh(new THREE.CylinderGeometry(.062,.062,half*2+.9,20),shaftMat,group,0,IN_Y,0);inputShaft.rotation.z=Math.PI/2;
 const layShaft=mesh(new THREE.CylinderGeometry(.07,.07,half*2+.75,20),shaftMat,group,0,OUT_Y,0);layShaft.rotation.z=Math.PI/2;
 // cutaway casing: translucent shell + edge lines so every internals stay visible
 const shell=new THREE.MeshStandardMaterial({color:0x9fc7ff,metalness:.1,roughness:.25,transparent:true,opacity:.045,depthWrite:false});
 const caseBox=new THREE.BoxGeometry(half*2+1.25,1.62,1.05);
 mesh(caseBox,shell,group,0,.05,0);
 const edges=new THREE.LineSegments(new THREE.EdgesGeometry(caseBox),new THREE.LineBasicMaterial({color:0x7fb4e8,transparent:true,opacity:.42}));
 group.add(edges);
 const pairs=[];const ratios=model?.ratios||[];
 for(let i=0;i<n;i++){
  const r=Math.max(1,Number(ratios[i])||1),x=x0+i*TRANS_GEOM.gearSpacing;
  const rIn=ev?Math.min(.2,.09*(i+1)):Math.max(.085,D/(1+r)),rOut=ev?.42:Math.max(.12,D-rIn);
  const mat=metal(GEAR_COLORS[i%GEAR_COLORS.length],.3);
  const inGear=gearWheel(group,rIn,mat,TRANS_GEOM.gearWidth),outGear=gearWheel(group,rOut,mat,TRANS_GEOM.gearWidth);
  inGear.position.set(x,IN_Y,0);outGear.position.set(x,OUT_Y,0);
  pairs.push({x,inGear,outGear,mat,rIn,rOut,ratio:r});
 }
 // synchro sleeves on the layshaft: one between each gear pair (1-2, 3-4, ...), slides onto the engaged gear
 const sleeves=[];
 for(let p=0;p<Math.ceil(n/2);p++){
  const a=p*2,b=Math.min(n-1,p*2+1),mid=(x0+a*TRANS_GEOM.gearSpacing+x0+b*TRANS_GEOM.gearSpacing)/2;
  const mat=metal(0xd9a441,.3);mat.emissive=new THREE.Color(0xffb347);mat.emissiveIntensity=0;
  const s=mesh(new THREE.CylinderGeometry(.135,.135,.13,20),mat,group,mid,OUT_Y,0);s.rotation.z=Math.PI/2;
  const collar=mesh(new THREE.CylinderGeometry(.16,.16,.04,20),dark,group,mid,OUT_Y,0);collar.rotation.z=Math.PI/2;
  sleeves.push({mesh:s,mat,mid,x:mid,target:mid,index:p});
 }
 // clutch (combustion/hybrid) or electric motor housing (EV) at the left end of the input shaft
 let clutch=null,motor=null;
 if(ev||hybrid){
  const mat=metal(hybrid?0x3fb6a8:0x3a8fd1,.38);mat.emissive=new THREE.Color(hybrid?0x35e0c8:0x4aa8ff);mat.emissiveIntensity=0;
  const housing=mesh(new THREE.CylinderGeometry(.36,.36,.46,26),mat,group,-half-.28,IN_Y,0);housing.rotation.z=Math.PI/2;
  const core=mesh(new THREE.CylinderGeometry(.2,.2,.52,20),copper,group,-half-.28,IN_Y,0);core.rotation.z=Math.PI/2;
  motor={housing,mat,core};
 }
 if(!ev){
  const fly=new THREE.Group();fly.position.set(-half-.72,IN_Y,0);group.add(fly);
  const flyMat=metal(0x8c99a8,.34),discMat=metal(0xb9713f,.4);discMat.emissive=new THREE.Color(0xff8a3d);discMat.emissiveIntensity=0;
  const fw=mesh(new THREE.CylinderGeometry(.33,.33,.05,28),flyMat,fly,0,0,0);fw.rotation.z=Math.PI/2;
  const plate=new THREE.Group();plate.position.set(.16,0,0);fly.add(plate);
  const disk=mesh(new THREE.CylinderGeometry(.3,.3,.035,26),discMat,plate,0,0,0);disk.rotation.z=Math.PI/2;
  for(const y of [-.2,.2]){const finger=mesh(new THREE.BoxGeometry(.05,.05,.28),flyMat,plate,0,y,0);finger.rotation.x=0;}
  clutch={fly,plate,discMat,baseX:.16,open:.12};
 }
 // final drive: pinion on the layshaft right end, ring gear + differential + axles
 const pinMat=metal(0xb9975c,.32),ringMat=metal(0x5f7084,.3);pinMat.emissive=new THREE.Color(0xffb347);ringMat.emissive=new THREE.Color(0xffb347);shaftMat.emissive=new THREE.Color(0x36c7ff);
 const pinion=gearWheel(group,.155,pinMat,.13);pinion.position.set(half+.26,OUT_Y,0);
 const diffX=half+.5;
 const ring=gearWheel(group,ev?.5:.44,ringMat,.12);ring.position.set(diffX,OUT_Y,0);ring.rotation.z=0;ring.rotation.y=Math.PI/2;
 // ring gear spins around the axle (Z axis): wrap it in a pivot that rotates about z
 const ringPivot=new THREE.Group();ringPivot.position.set(diffX,OUT_Y,0);group.add(ringPivot);ringPivot.add(ring);ring.position.set(0,0,0);
 const diff=mesh(new THREE.CylinderGeometry(.26,.26,.22,22),dark,ringPivot,0,0,0);diff.rotation.x=Math.PI/2;
 const axle=mesh(new THREE.CylinderGeometry(.055,.055,1.35,14),axleMat,ringPivot,0,0,0);axle.rotation.x=Math.PI/2;
 const stage={group,n,ev,hybrid,pairs,sleeves,clutch,motor,pinion,ringPivot,ringMat,pinMat,shaftMat,axleMat,inputShaft,layShaft,
  inAngle:0,outAngle:0,diffAngle:0,baseZ:TRANS_GEOM.position.z};
 return stage;
}
// One animation step driven by the pure transmissionViewModel() (view.inputRPM / outputRPM / clutch / sleeve / torqueFlow).
export function updateTransmissionStage(stage,view,dt){
 if(!stage||!view)return;
 const h=Math.max(0,Math.min(.05,dt||0));
 // Shaft angles: input at engine/motor speed, output/layshaft at road (wheel ÷ final drive) speed.
 stage.inAngle=(stage.inAngle+(view.inputRPM||0)/60*TAU*h)%(TAU*1e4);
 stage.outAngle=(stage.outAngle+(view.outputRPM||0)/60*TAU*h)%(TAU*1e4);
 const active=Math.max(1,Math.min(stage.n,Math.round(view.gear)||1))-1,flow=Math.max(0,Math.min(1,view.torqueFlow||0));
 for(let i=0;i<stage.pairs.length;i++){
  const p=stage.pairs[i],on=i===active;
  p.inGear.rotation.x=stage.inAngle; // every input-shaft gear turns with the input shaft
  p.outGear.rotation.x=on?stage.outAngle:-(stage.inAngle/Math.max(.3,p.ratio)); // engaged gear locks to the layshaft; free gears coast
  p.mat.emissive.setHex(on?(view.ev?0x4aa8ff:0xffa733):0x000000);
  p.mat.emissiveIntensity=on?(.35+flow*1.35):0;
  p.mat.color.setHex(GEAR_COLORS[i%GEAR_COLORS.length]);
 }
 // Synchro sleeve: slides along the layshaft to the engaged gear side; glows while torque flows through it.
 for(const s of stage.sleeves){
  const on=s.index===view.sleeve?.pair;
  s.target=on?s.mid+(view.sleeve.side||0)*(view.engage??1)*TRANS_GEOM.gearSpacing*.24:s.mid;
  s.x+=(s.target-s.x)*Math.min(1,h*14);s.mesh.position.x=s.x;
  s.mat.emissiveIntensity=on?(.1+flow*1.1):0;
 }
 if(stage.clutch){
  const c=stage.clutch,cl=Math.max(0,Math.min(1,view.clutch??1));
  c.plate.position.x=c.baseX+(1-cl)*c.open;
  c.fly.rotation.x=stage.inAngle;
  c.discMat.emissiveIntensity=cl<.999&&view.ignition?(.25+.5*(1-cl)):0;
 }
 if(stage.motor){stage.motor.mat.emissiveIntensity=flow*(view.ev?.9:.6);stage.motor.core.rotation.x=stage.inAngle;}
 // final drive + differential: the pinion turns with the layshaft, the ring gear and axles at wheel speed.
 stage.pinion.rotation.x=stage.outAngle;
 stage.diffAngle=(stage.diffAngle+(view.wheelRPM||0)/60*TAU*h)%(TAU*1e4);
 stage.ringPivot.rotation.z=stage.diffAngle;
 stage.ringMat.emissive.setHex(view.ev?0x4aa8ff:0xffb347);stage.ringMat.emissiveIntensity=.12+flow*.8;
 stage.pinMat.emissiveIntensity=.08+flow*.6;
 stage.shaftMat.emissiveIntensity=flow*.3;
}
export function disposeTransmissionStage(stage){
 if(!stage?.group)return;
 stage.group.parent?.remove(stage.group);
 disposeTree(stage.group);
}
