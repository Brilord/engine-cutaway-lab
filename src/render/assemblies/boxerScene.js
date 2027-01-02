// v4.2.0 dedicated horizontally-opposed Boxer Flat-6 3D cutaway stage.
// Three cylinder pairs sit on opposite sides of a flat crank: each pair is driven by a flat
// crank throw whose two pins are 180° apart, so the opposed pistons punch OUTWARD and INWARD
// together (mirror motion). Each cylinder has its own translucent sleeve, piston, connecting
// rod, combustion chamber glow and spark, plus exhaust headers, cutaway crankcase and flywheel.
import * as THREE from 'three';
import {mesh,positionBar,disposeTree} from '../mechanics/sceneKit.js';
import {cylinders,cylinderState,STROKES,R,L,TAU,CYCLE,mod} from '../../core/engine/engine.js';
export const BOXER_GEOM=Object.freeze({R,L,CY:1.06,spacing:1.30,sleeveStart:.56,sleeveLength:1.80,rodR:.072,pistonR:.35});
const G=BOXER_GEOM;
export function boxerPistonTravel(theta){
 // Distance of an opposed piston from the crank centre along its cylinder axis.
 const s=Math.sin(theta),c=Math.cos(theta);
 return Math.abs(G.R*c+Math.sqrt(Math.max(0,G.L*G.L-G.R*G.R*s*s)));
}
export function buildBoxerStage(root,engine){
 const group=new THREE.Group();group.name='boxerStage';root.add(group);
 const steel=new THREE.MeshStandardMaterial({color:0xb7c5d4,metalness:.55,roughness:.26});
 const dark=new THREE.MeshStandardMaterial({color:0x414c5c,metalness:.78,roughness:.34});
 const bright=new THREE.MeshStandardMaterial({color:0xe0e7ef,metalness:.42,roughness:.22});
 const brass=new THREE.MeshStandardMaterial({color:0xc9a35c,metalness:.7,roughness:.28});
 const copper=new THREE.MeshStandardMaterial({color:0xb97745,metalness:.65,roughness:.34,emissive:0x000000,emissiveIntensity:0});
 const glass=new THREE.MeshStandardMaterial({color:0x9fc7e0,metalness:.08,roughness:.24,transparent:true,opacity:.14,depthWrite:false,side:THREE.DoubleSide});
 const cs=cylinders(engine),count=Math.max(1,cs.length/2);
 const xs=Array.from({length:count},(_,k)=>(k-(count-1)/2)*G.spacing);
 const shaft=mesh(new THREE.CylinderGeometry(.085,.085,G.spacing*(count-1)+2.05,20),steel,group,0,G.CY,0);shaft.rotation.z=Math.PI/2;
 // cutaway crankcase shell + edge outline
 const caseGeo=new THREE.BoxGeometry(G.spacing*(count-1)+1.85,1.46,2.52);
 mesh(caseGeo,glass,group,0,G.CY,0);
 const edges=new THREE.LineSegments(new THREE.EdgesGeometry(caseGeo),new THREE.LineBasicMaterial({color:0x7fb4e8,transparent:true,opacity:.4}));edges.position.set(0,G.CY,0);group.add(edges);
 const throws=[],banks=[],pairs=[],pistons=[];
 for(let k=0;k<count;k++){
  const x=xs[k];
  // flat crank throw: one straight web with pins 180° apart at ±R
  const thr=new THREE.Group();thr.position.set(x,G.CY,0);group.add(thr);
  mesh(new THREE.BoxGeometry(.30,.17,2*G.R+.16),dark,thr,0,0,0);
  for(const z of [G.R,-G.R]){const pin=mesh(new THREE.CylinderGeometry(.115,.115,.32,18),bright,thr,0,0,z);pin.rotation.x=Math.PI/2;}
  mesh(new THREE.CylinderGeometry(.135,.135,.30,18),steel,thr,0,0,0).rotation.z=Math.PI/2;
  thr.userData.component={part:'crank'};
  throws.push(thr);
  const pair={k,x};
  for(const bank of [1,-1]){
   const num=2*k+(bank>0?1:2),cyl=cs.find(c=>c.number===num)||cs[num-1];
   const mid=G.sleeveStart+G.sleeveLength/2;
   const sleeve=mesh(new THREE.CylinderGeometry(G.pistonR+.06,G.pistonR+.06,G.sleeveLength,36,1,true),glass,group,x,G.CY,bank*mid);sleeve.rotation.x=Math.PI/2;sleeve.renderOrder=2;
   for(const dz of [G.sleeveStart,G.sleeveStart+G.sleeveLength])mesh(new THREE.TorusGeometry(G.pistonR+.07,.035,10,36),dark,group,x,G.CY,bank*dz);
   const piston=new THREE.Group();piston.position.set(x,G.CY,bank*(G.sleeveStart+.2));group.add(piston);
   const head=mesh(new THREE.CylinderGeometry(G.pistonR,G.pistonR,.32,36),bright,piston,0,0,0);head.rotation.x=Math.PI/2;
   for(const dz of [-.14,0,.14])mesh(new THREE.TorusGeometry(G.pistonR+.01,.022,8,32),dark,piston,0,0,dz);
   const wrist=mesh(new THREE.CylinderGeometry(.075,.075,.26,14),dark,piston,0,0,-bank*.05);wrist.rotation.z=Math.PI/2;
   piston.userData.component={part:'piston',cylinder:num};
   piston.traverse(o=>{if(o.isMesh)o.userData.component={part:'piston',cylinder:num};});
   const rod=mesh(new THREE.CylinderGeometry(G.rodR,G.rodR,1,14),steel,group,0,0,0);
   const chamberMat=new THREE.MeshBasicMaterial({color:0xff8b35,transparent:true,opacity:.05,depthWrite:false,side:THREE.DoubleSide});
   const chamber=mesh(new THREE.SphereGeometry(.30,18,12),chamberMat,group,x,G.CY,bank*(G.sleeveStart+G.sleeveLength-.22));chamber.scale.z=.55;
   const sparkMat=new THREE.MeshBasicMaterial({color:0xffd07a,transparent:true,opacity:0,depthWrite:false});
   const spark=mesh(new THREE.SphereGeometry(.085,14,10),sparkMat,group,x,G.CY,bank*(G.sleeveStart+G.sleeveLength+.02));
   const plug=mesh(new THREE.CylinderGeometry(.035,.055,.22,12),brass,group,x,G.CY,bank*(G.sleeveStart+G.sleeveLength+.14));plug.rotation.x=Math.PI/2;
   // exhaust header pipe from the outer head toward the collector
   const pts=[new THREE.Vector3(x,G.CY+bank*.22,bank*1.5),new THREE.Vector3(x+(k-(count-1)/2)*.28,G.CY+bank*.45,bank*1.62),new THREE.Vector3(xs[count-1]+.9,G.CY+bank*.55,bank*1.05)];
   mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),20,.048,8,false),copper,group);
   const bankRec={k,bank,num,cyl,piston,rod,chamber,chamberMat,spark,sparkMat};
   banks.push(bankRec);pistons[num-1]=piston;
   if(bank>0)pair.plus=bankRec;else pair.minus=bankRec;
  }
  pairs.push(pair);
 }
 // flywheel on the +X end of the crankshaft
 const fly=new THREE.Group();fly.position.set(xs[count-1]+1.02,G.CY,0);group.add(fly);
 mesh(new THREE.CylinderGeometry(.52,.52,.14,30),dark,fly).rotation.z=Math.PI/2;
 mesh(new THREE.CylinderGeometry(.44,.44,.16,30),steel,fly).rotation.z=Math.PI/2;
 mesh(new THREE.CylinderGeometry(.13,.13,.22,20),bright,fly).rotation.z=Math.PI/2;
 fly.userData.component={part:'flywheel'};
 return {group,count,xs,throws,pairs,banks,pistons,fly,copper};
}
export function updateBoxerStage(stage,angle,settings={}){
 if(!stage)return;
 const a=angle||0,combustion=!!settings.combustion;
 for(const p of stage.pairs){
  const phase=mod(a-p.plus.cyl.firing,CYCLE),theta=phase%TAU,s=Math.sin(theta),c=Math.cos(theta);
  const z=boxerPistonTravel(theta);
  stage.throws[p.k].rotation.x=-theta;
  // +Z bank and −Z bank are mirror images: both pistons punch outward together, then inward.
  p.plus.piston.position.set(p.x,G.CY,z);
  positionBar(p.plus.rod,new THREE.Vector3(p.x,G.CY+G.R*s,G.R*c),new THREE.Vector3(p.x,G.CY,z));
  p.minus.piston.position.set(p.x,G.CY,-z);
  positionBar(p.minus.rod,new THREE.Vector3(p.x,G.CY-G.R*s,-G.R*c),new THREE.Vector3(p.x,G.CY,-z));
  for(const b of [p.plus,p.minus]){
   const st=cylinderState(a,b.cyl,0,null);
   const burn=combustion?st.flash:0;
   b.chamberMat.color.set(combustion?STROKES[st.stroke].color:0x8193a6);
   b.chamberMat.opacity=combustion?.05+burn*.42:.035;
   b.sparkMat.opacity=combustion?burn:0;
   b.spark.scale.setScalar(.5+burn*1.6);
  }
 }
 if(stage.fly)stage.fly.rotation.x=a;
}
export function disposeBoxerStage(stage){if(!stage?.group)return;stage.group.parent?.remove(stage.group);disposeTree(stage.group);}
