// Module: render/fx/manifold — exhaust header collector, tailpipe and runners with heat-glow materials.
import * as THREE from 'three';
import {clamp} from './textures.js';
import {cylWorld} from './particleSystem.js';

// ---------- exhaust header / tailpipe with heat glow ----------
// The header sits behind the block (exhaust valves face -Z) so the cutaway
// chamber, piston rings and valvetrain stay visible from the front.
export function buildExhaustManifold(group,engine,span,parts){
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
