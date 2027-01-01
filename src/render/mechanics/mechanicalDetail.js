// v3.9.0 — concrete engine mechanics: piston/crank hardware, DOHC valvetrain & timing drive,
// fuel injection / ignition hardware, water jacket, oil pan, intake plenum & throttle body.
// v3.20.0 modular: valvetrain.js (cams/springs), hardware.js (injectors, ring gear, pan, plenum, timing).
// Pure visual detail built on the existing cutaway parts; timing math lives in render/model/mechanicalModel.js.
import * as THREE from 'three';
import {mechanicalSystems,camAngle,camLobePhaseOffset,valveSpringScale,butterflyAngle,beltOffset,jacketColor} from '../model/mechanicalModel.js';
import {makeSpringGeometry,addValvetrain} from './valvetrain.js';
import {addCylinderHardware,buildFlywheelAndTiming} from './hardware.js';

export function buildMechanicalDetail(root,parts,engine,span,fly,mats,fuel){
 const sys=mechanicalSystems(engine);
 const md={group:new THREE.Group(),cyl:[],sys,twoStroke:!!engine.twoStroke,rotary:!!engine.rotary};
 md.group.name='mechanicalDetail';root.add(md.group);
 const diesel=String(fuel||'').toLowerCase()==='diesel';
 const ceramic=new THREE.MeshStandardMaterial({color:0xf1efe6,metalness:.05,roughness:.5});
 const springMat=new THREE.MeshStandardMaterial({color:0x9db0c4,metalness:.74,roughness:.3});
 const copper=new THREE.MeshStandardMaterial({color:0xbe8a52,metalness:.7,roughness:.3});
 const jacketMat=new THREE.MeshStandardMaterial({color:0x2f78c8,metalness:.15,roughness:.25,transparent:true,opacity:.1,depthWrite:false,side:THREE.DoubleSide});
 const oilMat=new THREE.MeshStandardMaterial({color:0x8a6a22,metalness:.25,roughness:.22,transparent:true,opacity:.6,emissive:0x2a1c04,emissiveIntensity:.4});
 const panMat=new THREE.MeshStandardMaterial({color:0x2c343f,metalness:.7,roughness:.42});
 const plenumMat=new THREE.MeshStandardMaterial({color:0x7f96aa,metalness:.62,roughness:.34});
 const gearMat=new THREE.MeshStandardMaterial({color:0x9aabbb,metalness:.7,roughness:.3});
 md.jacketMat=jacketMat;md.oilMat=oilMat;

 const g={
  pin:new THREE.CylinderGeometry(.055,.055,.82,16),bowl:new THREE.CylinderGeometry(.15,.19,.05,20),
  bolt:new THREE.CylinderGeometry(.028,.028,.30,8),capBolt:new THREE.CylinderGeometry(.032,.032,.16,8),
  spring:makeSpringGeometry(),lifter:new THREE.CylinderGeometry(.075,.07,.09,16),retainer:new THREE.CylinderGeometry(.09,.09,.03,16),
  camShaft:new THREE.CylinderGeometry(.068,.068,.96,14),camLobe:new THREE.CylinderGeometry(.058,.05,.17,12),
  injBody:new THREE.CylinderGeometry(.038,.034,.17,12),injTip:new THREE.CylinderGeometry(.02,.014,.07,10),
  ceramic:new THREE.CylinderGeometry(.05,.055,.2,14),hex:new THREE.CylinderGeometry(.068,.068,.07,6),
  glow:new THREE.CylinderGeometry(.03,.03,.14,10),jacket:new THREE.CylinderGeometry(.478,.478,1.5,28,1,true),
  cap:new THREE.BoxGeometry(.24,.15,.52),capBox:new THREE.BoxGeometry(.06,.05,.05),
 };

 // ---------- per-cylinder hardware ----------
 parts.forEach((part,index)=>{
  const c=part.c;
  const cd={index,c,cams:[],springs:[]};
  addCylinderHardware(part,g,mats,diesel,sys,{ceramic,jacketMat});
  if(sys.valvetrain)addValvetrain(cd,part,mats,g,springMat,copper);
  md.cyl.push(cd);
 });

 buildFlywheelAndTiming(md,parts,engine,span,fly,mats,sys,g,{panMat,oilMat,plenumMat,gearMat});
 return md;
}

export function updateMechanicalDetail(md,ctx){
 if(!md)return;
 const {angle=0,states=[],power={},bench={},throttle=0,tune={},dt=0,time=0}=ctx;
 const twoStroke=md.twoStroke,camBase=camAngle(angle,twoStroke);
 for(const cd of md.cyl){
  const st=states[cd.index];
  for(const sp of cd.springs){const lift=st?(sp.kind==='intake'?st.intake:st.exhaust):0;sp.spring.scale.y=valveSpringScale(lift);}
  for(const cm of cd.cams)cm.group.rotation.x=camBase+camLobePhaseOffset(cm.kind,tune.valveTiming||0,twoStroke,cd.c.firing||0);
 }
 if(md.crankGear)md.crankGear.rotation.x=angle;
 if(md.camGears)md.camGears.forEach((grp,i)=>{grp.rotation.x=camBase+(i?.7:0);});
 if(md.altPulley)md.altPulley.rotation.x=angle*2.6;
 if(md.beltTex)md.beltTex.offset.x=beltOffset(angle)%1;
 if(md.accTex)md.accTex.offset.x=beltOffset(angle,2.6,2.4,22)%1;
 if(md.butterfly)md.butterfly.rotation.y=butterflyAngle(throttle);
 if(md.starterPinion&&power?.phase==='cranking')md.starterPinion.rotation.x+=dt*24;
 const coolant=Number.isFinite(bench?.coolant)?bench.coolant:25;
 if(md.jacketMat){md.jacketMat.color.setHex(jacketColor(coolant));md.jacketMat.opacity=.09+.05*Math.max(0,Math.min(1,(coolant-80)/45));}
 if(md.oilMat){const op=Number.isFinite(bench?.oilPressure)?bench.oilPressure:0;md.oilMat.emissiveIntensity=.3+.5*Math.min(1,op/5);md.oilMat.opacity=.52+.1*Math.sin(time*2.4);}
}
