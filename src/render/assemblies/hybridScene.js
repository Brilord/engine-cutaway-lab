import {hybridProfile} from '../../core/drivetrain/hybridPresets.js';
import * as THREE from 'three';
const Y=new THREE.Vector3(0,1,0),X=new THREE.Vector3(1,0,0),TAU=Math.PI*2;
const material=(color,metalness=.25,roughness=.4)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
function mesh(parent,g,m,x=0,y=0,z=0){const obj=new THREE.Mesh(g,m);obj.position.set(x,y,z);parent.add(obj);return obj;}
function axial(parent,r,len,mat,x=0){const m=mesh(parent,new THREE.CylinderGeometry(r,r,len,32),mat,x);m.quaternion.setFromUnitVectors(Y,X);return m;}
function machine(parent,x,y,z,steel,copper,blue,glass){
 const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);
 const rotor=new THREE.Group();g.add(rotor);
 axial(rotor,.23,.82,steel);axial(rotor,.1,1.16,steel);
 for(let i=0;i<8;i++){const a=i*TAU/8;const pole=mesh(rotor,new THREE.BoxGeometry(.68,.095,.12),i%2?blue:steel,0,.235*Math.cos(a),.235*Math.sin(a));pole.rotation.x=a;}
 for(let i=0;i<12;i++){const a=i*TAU/12;const coil=mesh(g,new THREE.BoxGeometry(.62,.16,.14),copper,0,.43*Math.cos(a),.43*Math.sin(a));coil.rotation.x=a;}
 const shell=mesh(g,new THREE.CylinderGeometry(.55,.55,.82,36,1,true),glass);shell.rotation.z=Math.PI/2;
 for(const a of [-.43,.43]){const ring=mesh(g,new THREE.TorusGeometry(.52,.044,8,36),steel,a);ring.rotation.y=Math.PI/2;}
 const lamp=mesh(g,new THREE.SphereGeometry(.06,10,8),new THREE.MeshBasicMaterial({color:0x415466}),0,.57,0);
 return {g,rotor,lamp};
}
function wire(parent,points,mat){const path=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));return mesh(parent,new THREE.TubeGeometry(path,24,.027,6,false),mat);}
export function buildHybrid(root,span,id){
 const profile=hybridProfile(id);
 const steel=material(0xaebdd0),copper=material(0xc77b3c,.55),blue=material(0x59bff0,.3),glass=new THREE.MeshStandardMaterial({color:0xa2d9ee,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide});
 const gx=span/2+1.65,mx=gx+1.4;
 const generator=machine(root,gx,0,0,steel,copper,blue,glass);
 axial(root,.10,.48,steel,gx-.64);
 const motor=machine(root,mx,0,0,steel,copper,blue,glass);
 // Separate motor and generator shafts: electrical link only, not a clutch.
 const battery=new THREE.Group();root.add(battery);battery.position.set(gx+.60,1.05,0);
 const pack=mesh(battery,new THREE.BoxGeometry(1.74,.48,.78),glass);
 const cells=[],count=profile.batteryKWh>=18?16:profile.batteryKWh>=3?12:8,cellPitch=1.6/count;for(let i=0;i<count;i++)cells.push(mesh(battery,new THREE.BoxGeometry(cellPitch*.8,.32,.56),new THREE.MeshStandardMaterial({color:0x5aa8a0,emissive:0x183c35,emissiveIntensity:.35}),-.8+cellPitch*(i+.5),0,0));
 const a=new THREE.MeshBasicMaterial({color:0x314d59}),b=new THREE.MeshBasicMaterial({color:0x314d59});
 wire(root,[[gx,0,.48],[gx,.55,.62],[gx+.15,.88,.47]],a);
 wire(root,[[mx,0,.48],[mx,.55,.62],[gx+1.06,.88,.47]],b);
 return {generator,motor,cells,a,b,motorAngle:0};
}
export function updateHybrid(h,p,crank,dt){
 if(!p)return;
 h.generator.rotor.rotation.x=crank;
 h.motorAngle=(h.motorAngle+p.motorRPM/60*TAU*dt)%TAU;h.motor.rotor.rotation.x=h.motorAngle;
 h.generator.lamp.material.color.set(p.starterKW>.01?0xf7bd60:p.generatorKW>.01?0x55e5b2:0x415466);
 h.motor.lamp.material.color.set(p.regenKW>.01?0x55e5b2:p.motorKW>.01?0x52d4ff:0x415466);
 h.a.color.set(p.starterKW>.01?0xf7bd60:p.generatorKW>.01?0x55e5b2:0x314d59);
 h.b.color.set(p.regenKW>.01?0x55e5b2:p.motorKW>.01?0x52d4ff:0x314d59);
 h.cells.forEach((cell,i)=>{const filled=p.soc/100*h.cells.length>i;cell.material.color.set(filled?0x6bd6b0:0x33444b);cell.material.emissiveIntensity=filled?.65:.08;});
}
// v3.18.0 pure EV stage: one spinning traction motor (rotor + stator coils), an inverter
// box and a battery pack with live SOC cells. No pistons, no combustion FX, no exhaust.
export function buildEv(root,profile){
 const steel=material(0xaebdd0),copper=material(0xc77b3c,.55),blue=material(0x59bff0,.3),glass=new THREE.MeshStandardMaterial({color:0xa2d9ee,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide});
 const motor=machine(root,-.25,0,0,steel,copper,blue,glass);
 axial(root,.085,1.5,steel,-.25,0,0);
 const pack=new THREE.Group();root.add(pack);pack.position.set(-.1,-.47,0);
 mesh(pack,new THREE.BoxGeometry(2.15,.42,.92),glass);
 const cells=[],count=(profile?.batteryKWh||75)>=90?16:12,pitch=1.95/count;
 for(let i=0;i<count;i++)cells.push(mesh(pack,new THREE.BoxGeometry(pitch*.8,.30,.64),new THREE.MeshStandardMaterial({color:0x5aa8a0,emissive:0x183c35,emissiveIntensity:.35}),-.975+pitch*(i+.5),0,0));
 const inverter=mesh(root,new THREE.BoxGeometry(.95,.3,.72),material(0x3b4856,.6,.3),.52,.66,0);
 const leadA=new THREE.MeshBasicMaterial({color:0x314d59}),leadB=new THREE.MeshBasicMaterial({color:0x314d59});
 wire(root,[[-.6,-.26,.3],[-.4,.1,.52],[.2,.5,.34]],leadA);
 wire(root,[[inverter.position.x,.6,.3],[.45,.15,.5],[.05,0,.56]],leadB);
 return {motor,cells,a:leadA,b:leadB};
}
export function updateEv(e,p,angle=0){
 if(!e||!p)return;
 e.motor.rotor.rotation.x=angle;
 e.motor.lamp.material.color.set(p.regenKW>.01?0x55e5b2:p.motorKW>.01?0x52d4ff:0x415466);
 e.a.color.set(p.regenKW>.01?0x55e5b2:p.motorKW>.01?0x52d4ff:0x314d59);
 e.b.color.set(p.regenKW>.01?0x55e5b2:p.motorKW>.01?0x52d4ff:0x314d59);
 e.cells.forEach((cell,i)=>{const filled=(p.soc||0)/100*e.cells.length>i;cell.material.color.set(filled?0x6bd6b0:0x33444b);cell.material.emissiveIntensity=filled?.65:.08;});
}
