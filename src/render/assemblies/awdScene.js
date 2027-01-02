// v4.3.0 4WD / AWD torque-vectoring cutaway stage for EngineScene.
// Centre transfer case + multi-plate coupling, front & rear prop shafts, front/rear differentials,
// half-shafts and four wheels. Every glow / brightness follows the pure awdViewModel(): front/rear
// split %, left/right torque vectoring under cornering and traction control on a slipping wheel.
import * as THREE from 'three';
import {mesh,disposeTree} from '../mechanics/sceneKit.js';
export const AWD_GEOM=Object.freeze({position:new THREE.Vector3(0,.15,2.05),axleZ:1.25,wheelX:.98,wheelR:.38});
const mat=(color,rough=.34)=>new THREE.MeshStandardMaterial({color,metalness:.82,roughness:rough,emissive:new THREE.Color(color),emissiveIntensity:0});
function wheel(group,x,z,m){
 const pivot=new THREE.Group();pivot.position.set(x,.38,z);group.add(pivot);
 const tyre=mesh(new THREE.CylinderGeometry(AWD_GEOM.wheelR,AWD_GEOM.wheelR,.22,26),m,pivot,0,0,0);tyre.rotation.z=Math.PI/2;
 const rim=mesh(new THREE.CylinderGeometry(.2,.2,.24,16),m,pivot,0,0,0);rim.rotation.z=Math.PI/2;
 const spoke=mesh(new THREE.BoxGeometry(.26,.05,.56),m,pivot,0,0,0);spoke.rotation.x=0;
 return {pivot,tyre,rim,spoke,mat:m};
}
export function buildAwdStage(parent){
 const group=new THREE.Group();group.name='awdStage';group.visible=false;group.position.copy(AWD_GEOM.position);parent.add(group);
 const steel=mat(0x8ea3b8,.32),dark=mat(0x4b5768,.4),copper=mat(0xc4713f,.36);
 const frontMat=mat(0x36c7ff,.28),rearMat=mat(0xffa733,.28);
 const leftMats=[mat(0xd9a441,.3),mat(0xd9a441,.3)],rightMats=[mat(0xd9a441,.3),mat(0xd9a441,.3)];
 // translucent casing shell
 const shellMat=new THREE.MeshStandardMaterial({color:0x9fc7ff,metalness:.1,roughness:.25,transparent:true,opacity:.05,depthWrite:false});
 mesh(new THREE.BoxGeometry(2.5,1.15,3.15),shellMat,group,0,.38,0);
 const edges=new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(2.5,1.15,3.15)),new THREE.LineBasicMaterial({color:0x7fb4e8,transparent:true,opacity:.38}));edges.position.set(0,.38,0);group.add(edges);
 // transfer case (centre) with multi-plate centre coupling
 const transfer=mesh(new THREE.CylinderGeometry(.36,.36,.62,24),dark,group,0,.42,0);transfer.rotation.z=Math.PI/2;
 const couplingMat=mat(0xff4f6d,.3);
 const coupling=mesh(new THREE.CylinderGeometry(.28,.28,.3,20),couplingMat,group,.48,.42,0);coupling.rotation.z=Math.PI/2;
 // front & rear prop shafts (along Z) — their material shows the live front/rear split
 const shaftF=mesh(new THREE.CylinderGeometry(.075,.075,AWD_GEOM.axleZ*2-1.0,16),frontMat,group,0,.42,AWD_GEOM.axleZ/2-.1);shaftF.rotation.x=Math.PI/2;
 const shaftR=mesh(new THREE.CylinderGeometry(.075,.075,AWD_GEOM.axleZ*2-1.0,16),rearMat,group,0,.42,-AWD_GEOM.axleZ/2+.1);shaftR.rotation.x=Math.PI/2;
 // differentials
 const diffF=new THREE.Group();diffF.position.set(0,.42,AWD_GEOM.axleZ);group.add(diffF);
 mesh(new THREE.SphereGeometry(.26,18,14),frontMat,diffF);
 const diffR=new THREE.Group();diffR.position.set(0,.42,-AWD_GEOM.axleZ);group.add(diffR);
 mesh(new THREE.SphereGeometry(.26,18,14),rearMat,diffR);
 // axles + wheels (front pair uses leftMats/rightMats 0, rear pair index 1)
 const axleF=mesh(new THREE.CylinderGeometry(.05,.05,AWD_GEOM.wheelX*2,14),steel,diffF,0,0,0);axleF.rotation.z=Math.PI/2;
 const axleR=mesh(new THREE.CylinderGeometry(.05,.05,AWD_GEOM.wheelX*2,14),steel,diffR,0,0,0);axleR.rotation.z=Math.PI/2;
 const wheels=[wheel(group,-AWD_GEOM.wheelX,AWD_GEOM.axleZ,leftMats[0]),wheel(group,AWD_GEOM.wheelX,AWD_GEOM.axleZ,rightMats[0]),wheel(group,-AWD_GEOM.wheelX,-AWD_GEOM.axleZ,leftMats[1]),wheel(group,AWD_GEOM.wheelX,-AWD_GEOM.axleZ,rightMats[1])];
 return {group,steel,dark,copper,frontMat,rearMat,couplingMat,coupling,shaftF,shaftR,diffF,diffR,axles:[axleF,axleR],wheels,leftMats,rightMats,spin:0};
}
export function updateAwdStage(stage,view,dt){
 if(!stage||!view)return;
 const h=Math.max(0,Math.min(.1,dt||0));
 const front=Math.max(0,Math.min(1,(view.frontPct||50)/100)),rear=1-front;
 const active=view.active?1:.18;
 // Split brightness: the axle taking more torque glows brighter.
 stage.frontMat.emissive.setHex(0x36c7ff);stage.frontMat.emissiveIntensity=(.12+front*1.25)*active;
 stage.rearMat.emissive.setHex(0xffa733);stage.rearMat.emissiveIntensity=(.12+rear*1.25)*active;
 // Centre coupling locks harder with slip / vectoring; red glow = torque transfer.
 stage.couplingMat.emissive.setHex(view.vectoring?0xff4f6d:0xffb347);
 stage.couplingMat.emissiveIntensity=(view.tcsIntervene?.35:.12)+(view.vectoring?.7:.15)*active;
 stage.shaftF.rotation.z+=front*h*8;stage.shaftR.rotation.z+=rear*h*8;
 // Wheel spin follows road speed; per-wheel glow shows left/right torque vectoring.
 const spin=h*(view.speedKmh||0)*.12;stage.spin+=spin;
 for(let i=0;i<stage.wheels.length;i++){
  const w=stage.wheels[i],left=i%2===0,frontWheel=i<2;
  const lm=left?stage.leftMats[frontWheel?0:1]:stage.rightMats[frontWheel?0:1];
  const share=(left?(view.leftPct||50):(view.rightPct||50))/100*(frontWheel?front:rear);
  lm.emissive.setHex(view.tcsIntervene&&(left?(view.latG||0)<0:(view.latG||0)>0)?0xff4f6d:frontWheel?0x36c7ff:0xffa733);
  lm.emissiveIntensity=(.08+share*1.45)*active;
  w.pivot.rotation.x+=spin*(frontWheel?front:rear)*2.4;
  w.mat.emissiveIntensity=lm.emissiveIntensity;
 }
}
export function disposeAwdStage(stage){if(!stage?.group)return;stage.group.parent?.remove(stage.group);disposeTree(stage.group);}
