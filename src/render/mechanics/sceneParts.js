// Module: render/mechanics/sceneParts — piston/crank/cylinder geometry assembly for the cutaway engine.
import * as THREE from 'three';
import {R,TAU} from '../../core/engine/engine.js';
import {mesh,axial,bar} from './sceneKit.js';

export function buildPistonAssembly(scene,engine,cs,span,getSpec){
  const steel=new THREE.MeshStandardMaterial({color:0xb7c5d4,metalness:.42,roughness:.24});const dark=new THREE.MeshStandardMaterial({color:0x414c5c,metalness:.78,roughness:.32});const bright=new THREE.MeshStandardMaterial({color:0xe0e7ef,metalness:.38,roughness:.22});const brass=new THREE.MeshStandardMaterial({color:0xcaa76b,metalness:.65,roughness:.3});
  scene.glass=new THREE.MeshStandardMaterial({color:0x9fc7e0,metalness:.08,roughness:.23,transparent:true,opacity:scene.settings.opacity,depthWrite:false,side:THREE.DoubleSide});
  scene.trackThermal(steel,'block');scene.trackThermal(dark,'oil');scene.trackThermal(bright,'block');scene.trackThermal(scene.glass,'block');
  const caseMesh=mesh(new THREE.BoxGeometry(span+1.10,1.22,1.26),scene.glass,scene.root,0,0,0);caseMesh.renderOrder=2;caseMesh.userData.component={part:'housing'};
  axial(scene.root,.115,span+1.8,dark,0,0,0);const fly=new THREE.Group();fly.position.x=span/2+.80;scene.root.add(fly);scene.fly=fly;fly.userData.component={part:'flywheel'};
  axial(fly,.65,.22,dark,0,0,0);axial(fly,.58,.25,steel,0,0,0);axial(fly,.39,.28,dark,0,0,0);axial(fly,.15,.4,bright,0,0,0);
  for(let j=0;j<8;j++){const a=j*TAU/8;axial(fly,.055,.28,brass,.015,.47*Math.cos(a),.47*Math.sin(a));}
  // v3.14.0 fix: recognise every diesel by its fuel (truck13, marine100 and hybrid_diesel were built with a petrol spark plug).
  const dieselFuel=getSpec(engine).fuel==='Diesel';
  for(const c of cs){
   const group=new THREE.Group();group.position.x=c.x;group.rotation.x=c.angle;scene.root.add(group);
   const housing=new THREE.Group();group.add(housing);const sleeve=mesh(new THREE.CylinderGeometry(.43,.43,1.64,48,1,true),scene.glass,housing,0,1.55,0);sleeve.renderOrder=3;
   mesh(new THREE.BoxGeometry(.89,.16,.93),scene.glass,housing,0,2.43,0).renderOrder=3;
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
   scene.parts.push({c,group,housing,piston,rod,rodCore,smallEnd,crank,chamber,spark,valves});
  }
 return {steel,dark,bright,brass};
}
