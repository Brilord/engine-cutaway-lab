// v3.18.0 hybrid / pure-EV electric stage. v4.5.0: animated bidirectional current flow between the
// battery pack, inverter and motor/generator (cyan = discharge, green = regen/charge), SOC cell fill,
// cell-temperature colouring from the battery thermal model, an active coolant plate and a cutaway
// camera focus for the battery/motor assembly.
import {hybridProfile} from '../../core/drivetrain/hybridPresets.js';
import * as THREE from 'three';
const Y=new THREE.Vector3(0,1,0),TAU=Math.PI*2;
const DISCHARGE=0x52d4ff,CHARGE=0x55e5b2,STARTER=0xf7bd60,IDLE=0x314d59;
const COOL=new THREE.Color(0x3fd0b6),WARM=new THREE.Color(0xf3bc54),HOT=new THREE.Color(0xff5648),TMP=new THREE.Color();
const material=(color,metalness=.25,roughness=.4)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
function mesh(parent,g,m,x=0,y=0,z=0){const obj=new THREE.Mesh(g,m);obj.position.set(x,y,z);parent.add(obj);return obj;}
function axial(parent,r,len,mat,x=0){const m=mesh(parent,new THREE.CylinderGeometry(r,r,len,32),mat,x);m.quaternion.setFromUnitVectors(Y,new THREE.Vector3(1,0,0));return m;}
function machine(parent,x,y,z,steel,copper,blue,glass){
 const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);
 const rotor=new THREE.Group();g.add(rotor);
 axial(rotor,.23,.82,steel);axial(rotor,.1,1.16,steel);
 for(let i=0;i<8;i++){const a=i*TAU/8;const pole=mesh(rotor,new THREE.BoxGeometry(.68,.095,.12),i%2?blue:steel,0,.235*Math.cos(a),.235*Math.sin(a));pole.rotation.x=a;}
 for(let i=0;i<12;i++){const a=i*TAU/12;const coil=mesh(g,new THREE.BoxGeometry(.62,.16,.14),copper,0,.43*Math.cos(a),.43*Math.sin(a));coil.rotation.x=a;}
 const shell=mesh(g,new THREE.CylinderGeometry(.55,.55,.82,36,1,true),glass);shell.rotation.z=Math.PI/2;
 for(const a of [-.43,.43]){const ring=mesh(g,new THREE.TorusGeometry(.52,.044,8,36),steel,a);ring.rotation.y=Math.PI/2;}
 const lamp=mesh(g,new THREE.SphereGeometry(.06,10,8),new THREE.MeshBasicMaterial({color:IDLE}),0,.57,0);
 return {g,rotor,lamp};
}
// Current-carrying wire: tube mesh + travelling charge particles along the same curve.
function wire(parent,points,mat,dots=4){
 const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
 const tube=mesh(parent,new THREE.TubeGeometry(curve,24,.027,6,false),mat);
 const flow=[];for(let i=0;i<dots;i++){const dot=mesh(parent,new THREE.SphereGeometry(.05,8,6),new THREE.MeshBasicMaterial({color:DISCHARGE}),0,0,0);dot.visible=false;flow.push({dot,u:i/dots});}
 return {curve,tube,flow,mat};
}
// direction: +1 forward along the curve, -1 reverse, 0 idle. Colour is a hex constant.
function stepFlow(w,active,forward,dt,color,rate=1){
 for(const p of w.flow){p.dot.visible=active;if(!active)continue;p.u=(p.u+(forward?1:-1)*dt*rate+3)%1;w.curve.getPointAt(p.u,p.dot.position);p.dot.material.color.setHex(color);}
 w.mat.color.setHex(active?color:IDLE);
}
function thermalTint(tempC){
 const t=Math.max(0,Math.min(1,((Number.isFinite(+tempC)?+tempC:25)-30)/45));
 return t<.5?TMP.copy(COOL).lerp(WARM,t*2):TMP.copy(WARM).lerp(HOT,(t-.5)*2);
}
function updateCells(cells,soc,tempC){
 const fill=Math.max(0,Math.min(1,(Number(soc)||0)/100));
 const tint=thermalTint(tempC==null?25:tempC);
 cells.forEach((cell,i)=>{
  const filled=fill*cells.length>i;
  cell.material.color.copy(filled?tint:COOL).multiplyScalar(filled?1:.22);
  if(!filled)cell.material.color.setHex(0x33444b);
  cell.material.emissive.copy(filled?tint:COOL);cell.material.emissiveIntensity=filled?.55+.45*fill:.06;
 });
}
function coolant(plate,battery){
 if(!plate||!battery)return;
 const active=!!battery.activeCooling;
 plate.material.color.setHex(active?0x2f8fe0:0x26323d);plate.material.emissive.setHex(active?0x1a5ea8:0x000000);plate.material.emissiveIntensity=active?.9:0;
}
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
 const cells=[],count=profile.batteryKWh>=18?16:profile.batteryKWh>=3?12:8,cellPitch=1.6/count;
 for(let i=0;i<count;i++)cells.push(mesh(battery,new THREE.BoxGeometry(cellPitch*.8,.32,.56),new THREE.MeshStandardMaterial({color:0x5aa8a0,emissive:0x183c35,emissiveIntensity:.35}),-.8+cellPitch*(i+.5),0,0));
 const plate=mesh(battery,new THREE.BoxGeometry(1.8,.07,.84),new THREE.MeshStandardMaterial({color:0x26323d,emissive:0x000000,emissiveIntensity:0,metalness:.5,roughness:.35}),0,-.29,0);
 const lamp=mesh(battery,new THREE.SphereGeometry(.07,10,8),new THREE.MeshBasicMaterial({color:IDLE}),.74,.28,.2);
 const inverter=mesh(root,new THREE.BoxGeometry(.5,.28,.5),material(0x3b4856,.6,.3),gx+.72,.62,0);
 // generator → inverter → battery (charge path) and inverter → motor (traction path).
 const a=wire(root,[[gx,0,.48],[gx,.55,.62],[gx+.15,.88,.47]],new THREE.MeshBasicMaterial({color:IDLE}),4);
 const b=wire(root,[[mx,0,.48],[mx,.55,.62],[gx+1.06,.88,.47]],new THREE.MeshBasicMaterial({color:IDLE}),4);
 return {generator,motor,battery,pack,cells,plate,lamp,inverter,a,b,motorAngle:0};
}
export function updateHybrid(h,p,crank,dt=0,battery=null){
 if(!p)return;
 h.generator.rotor.rotation.x=crank;
 h.motorAngle=(h.motorAngle+p.motorRPM/60*TAU*dt)%TAU;h.motor.rotor.rotation.x=h.motorAngle;
 const genOn=p.generatorKW>.05,motOn=p.motorKW>.05,regOn=p.regenKW>.05,startOn=p.starterKW>.05;
 h.generator.lamp.material.color.setHex(startOn?STARTER:genOn?CHARGE:IDLE);
 h.motor.lamp.material.color.setHex(regOn?CHARGE:motOn?DISCHARGE:IDLE);
 // generator/battery wire: forward = generator charging the pack, reverse = starter cranking from the pack.
 stepFlow(h.a,genOn||startOn,genOn,dt,genOn?CHARGE:STARTER,.55+.35*Math.min(1,Math.abs(p.generatorKW||p.starterKW||0)/40));
 // motor/battery wire: stored motor → battery, so discharge runs it in reverse and regen runs it forward.
 stepFlow(h.b,motOn||regOn,regOn,dt,regOn?CHARGE:DISCHARGE,.5+.55*Math.min(1,Math.max(p.motorKW||0,p.regenKW||0)/120));
 h.lamp.material.color.setHex((p.batteryKW||0)>.05?DISCHARGE:(p.batteryKW||0)<-.05?CHARGE:IDLE);
 updateCells(h.cells,p.soc,battery?.tempC);
 coolant(h.plate,battery);
}
// v3.18.0 pure EV stage: one spinning traction motor (rotor + stator coils), an inverter box and a
// battery pack with live SOC cells. v4.5.0 adds animated pack → inverter → motor current particles,
// cell-temperature colouring and an active coolant plate.
export function buildEv(root,profile){
 const steel=material(0xaebdd0),copper=material(0xc77b3c,.55),blue=material(0x59bff0,.3),glass=new THREE.MeshStandardMaterial({color:0xa2d9ee,transparent:true,opacity:.18,depthWrite:false,side:THREE.DoubleSide});
 const motor=machine(root,-.25,0,0,steel,copper,blue,glass);
 axial(root,.085,1.5,steel,-.25,0,0);
 const pack=new THREE.Group();root.add(pack);pack.position.set(-.1,-.47,0);
 mesh(pack,new THREE.BoxGeometry(2.15,.42,.92),glass);
 const cells=[],count=(profile?.batteryKWh||75)>=90?16:12,pitch=1.95/count;
 for(let i=0;i<count;i++)cells.push(mesh(pack,new THREE.BoxGeometry(pitch*.8,.30,.64),new THREE.MeshStandardMaterial({color:0x5aa8a0,emissive:0x183c35,emissiveIntensity:.35}),-.975+pitch*(i+.5),0,0));
 const plate=mesh(pack,new THREE.BoxGeometry(2.2,.07,.98),new THREE.MeshStandardMaterial({color:0x26323d,emissive:0x000000,emissiveIntensity:0,metalness:.5,roughness:.35}),0,-.26,0);
 const lamp=mesh(pack,new THREE.SphereGeometry(.07,10,8),new THREE.MeshBasicMaterial({color:IDLE}),.98,.26,.24);
 const inverter=mesh(root,new THREE.BoxGeometry(.95,.3,.72),material(0x3b4856,.6,.3),.52,.66,0);
 const a=wire(root,[[-.6,-.26,.3],[-.4,.1,.52],[.2,.5,.34]],new THREE.MeshBasicMaterial({color:IDLE}),5);
 const b=wire(root,[[inverter.position.x,.6,.3],[.45,.15,.5],[.05,0,.56]],new THREE.MeshBasicMaterial({color:IDLE}),4);
 return {motor,pack,cells,plate,lamp,inverter,a,b};
}
export function updateEv(e,p,angle=0,dt=0,battery=null){
 if(!e||!p)return;
 e.motor.rotor.rotation.x=angle;
 const motOn=(p.motorKW||0)>.05,regOn=(p.regenKW||0)>.05,chgOn=!!p.charging||(p.fastChargeKW||0)>.05;
 // pack → inverter → motor on traction (forward); motor/inverter → pack on regen or fast charge (reverse).
 const discharge=motOn&&!chgOn,charging=(regOn||chgOn)&&!discharge;
 const rate=.5+.6*Math.min(1,Math.max(p.motorKW||0,p.regenKW||0,(p.fastChargeKW||0)*.6)/150);
 stepFlow(e.a,discharge||charging,discharge,dt,discharge?DISCHARGE:CHARGE,rate);
 stepFlow(e.b,discharge||regOn,discharge,dt,regOn?CHARGE:DISCHARGE,rate);
 e.motor.lamp.material.color.setHex(regOn?CHARGE:motOn?DISCHARGE:IDLE);
 e.lamp.material.color.setHex(discharge?DISCHARGE:charging?CHARGE:IDLE);
 updateCells(e.cells,p.soc,battery?.tempC);
 coolant(e.plate,battery);
}
