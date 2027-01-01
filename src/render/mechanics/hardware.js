// Module: render/mechanics/hardware — pistons pins, injectors/ignition, water jacket, flywheel ring gear,
// starter, main bearing caps, oil pan, intake plenum, timing/accessory drive.
import * as THREE from 'three';
import {RING_GEAR_TEETH} from '../model/mechanicalModel.js';
import {R} from '../../core/engine/engine.js';
import {journalPositions} from './model.js';
import {mesh,axial,TAU} from './partKit.js';

function makeBeltTexture(repeat){
 const c=document.createElement('canvas');c.width=32;c.height=8;const x=c.getContext('2d');
 x.fillStyle='#2b3038';x.fillRect(0,0,32,8);x.fillStyle='#8e9bab';for(let i=0;i<4;i++)x.fillRect(i*8,0,3,8);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,1);t.colorSpace=THREE.SRGBColorSpace;
 return t;
}

// Per-cylinder piston/crank hardware, injector or diesel ignition parts and the water jacket sleeve.
export function addCylinderHardware(part,g,mats,diesel,sys,extra){
 const g0=part.group;const {ceramic,jacketMat}=extra;
  // gudgeon pin (visible ends) and piston crown bowl
  axial(part.piston,g.pin,mats.steel,0,0,0);
  mesh(part.piston,g.bowl,mats.dark,0,.325,0);
  // connecting-rod big-end cap bolts
  mesh(part.crank,g.bolt,mats.bright,0,R,.135);mesh(part.crank,g.bolt,mats.bright,0,R,-.135);
  // fuel injector + ignition hardware
  if(diesel){
   mesh(g0,g.injBody,mats.dark,0,2.58,-.06);
   mesh(g0,g.injTip,mats.steel,0,2.46,-.06);
   mesh(g0,g.glow,mats.brass,0,2.53,-.15);
   mesh(g0,g.injTip,mats.steel,0,2.44,-.15).scale.set(.7,.7,.7);
  }else{
   const inj=mesh(g0,g.injBody,mats.brass,0,2.50,.34);inj.rotation.x=.35;
   const tip=mesh(g0,g.injTip,mats.steel,0,2.41,.30);tip.rotation.x=.35;
   mesh(g0,g.ceramic,ceramic,0,2.60,0);
   mesh(g0,g.hex,mats.steel,0,2.47,0);
  }
  if(sys.waterJacket)mesh(g0,g.jacket,jacketMat,0,1.55,0);
}

// Flywheel ring gear, starter, main bearing caps, oil pan, intake plenum and timing/accessory drive.
export function buildFlywheelAndTiming(md,parts,engine,span,fly,mats,sys,g,extra){
 const {panMat,oilMat,plenumMat,gearMat}=extra;
 // ---------- flywheel ring gear + starter motor ----------
 if(sys.flywheelRing&&fly){
  const gear=new THREE.InstancedMesh(new THREE.BoxGeometry(.15,.075,.075),mats.dark,RING_GEAR_TEETH);
  const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),p=new THREE.Vector3(),s=new THREE.Vector3(1,1,1);
  for(let i=0;i<RING_GEAR_TEETH;i++){const a=i/RING_GEAR_TEETH*TAU;e.set(a,0,0);q.setFromEuler(e);p.set(0,Math.cos(a)*.672,Math.sin(a)*.672);m4.compose(p,q,s);gear.setMatrixAt(i,m4);}
  gear.instanceMatrix.needsUpdate=true;fly.add(gear);
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.64,.03,10,48),mats.dark);ring.rotation.y=Math.PI/2;fly.add(ring);
 }
 if(sys.starter&&fly){
  const fx=fly.position.x;
  axial(md.group,new THREE.CylinderGeometry(.092,.092,.36,16),mats.dark,fx-.34,-.60,.47);
  const pin=new THREE.Group();pin.position.set(fx+.02,-.63,.44);md.group.add(pin);
  axial(pin,new THREE.CylinderGeometry(.062,.062,.14,10),mats.steel,0,0,0);
  mesh(pin,g.capBox,mats.dark,0,.05,0);
  md.starterPinion=pin;
 }

 // ---------- main bearing caps, oil pan, oil pickup ----------
 if(!engine.rotary&&!engine.radial){
  for(const x of journalPositions(parts.map(p=>p.c.x))){
   mesh(md.group,g.cap,mats.dark,x,-.215,0);
   mesh(md.group,g.capBolt,mats.steel,x,-.30,.19);mesh(md.group,g.capBolt,mats.steel,x,-.30,-.19);
  }
 }
 if(sys.oilPan){
  const w=span+.95,d=1.02;
  mesh(md.group,new THREE.BoxGeometry(w,.03,d),panMat,0,-.795,0);
  mesh(md.group,new THREE.BoxGeometry(w,.20,.04),panMat,0,-.70,d/2);
  mesh(md.group,new THREE.BoxGeometry(w,.20,.04),panMat,0,-.70,-d/2);
  mesh(md.group,new THREE.BoxGeometry(.04,.20,d),panMat,-w/2,-.70,0);
  mesh(md.group,new THREE.BoxGeometry(.04,.20,d),panMat,w/2,-.70,0);
  mesh(md.group,new THREE.BoxGeometry(w-.1,.025,d-.08),oilMat,0,-.755,0);
  const px=Math.min(0,-span*.3);
  const curve=new THREE.CatmullRomCurve3([
   new THREE.Vector3(px,-.745,.1),new THREE.Vector3(-span/2-.30,-.60,.18),new THREE.Vector3(-span/2-.52,-.20,.2),new THREE.Vector3(-span/2-.55,.02,.18),
  ]);
  mesh(md.group,new THREE.TubeGeometry(curve,24,.032,8,false),mats.steel);
 }

 // ---------- intake plenum & throttle body ----------
 if(sys.intakePlenum){
  const xs=parts.map(p=>p.c.x),minX=xs.length?Math.min(...xs):-span/2,maxX=xs.length?Math.max(...xs):span/2;
  const p0=minX-.22,p1=maxX+.22;
  axial(md.group,new THREE.CylinderGeometry(.115,.115,Math.max(.5,p1-p0),20),plenumMat,(p0+p1)/2,2.66,.52);
  const tx=p1+.16;
  axial(md.group,new THREE.CylinderGeometry(.135,.135,.24,20),mats.dark,tx,2.66,.52);
  mesh(md.group,new THREE.CylinderGeometry(.022,.022,.27,10),mats.steel,tx,2.66,.52);
  const bf=new THREE.Group();bf.position.set(tx,2.66,.52);md.group.add(bf);
  const disc=new THREE.Mesh(new THREE.CircleGeometry(.10,20),new THREE.MeshStandardMaterial({color:0xcfd8e2,metalness:.7,roughness:.3,side:THREE.DoubleSide}));
  bf.add(disc);md.butterfly=bf;
 }

 // ---------- timing belt / chain drive + accessory pulley ----------
 if(sys.timingDrive){
  const xs=parts.map(p=>p.c.x),minX=xs.length?Math.min(...xs):-span/2;
  const tx=minX-.48,camY=2.80;
  const crankGear=new THREE.Group();crankGear.position.set(tx,0,0);md.group.add(crankGear);
  axial(crankGear,new THREE.CylinderGeometry(.115,.115,.08,14),gearMat,0,0,0);
  mesh(crankGear,g.capBox,mats.dark,0,.085,0);
  md.crankGear=crankGear;
  md.camGears=[-.22,.22].map(z=>{
   const grp=new THREE.Group();grp.position.set(tx,camY,z);md.group.add(grp);
   axial(grp,new THREE.CylinderGeometry(.20,.20,.07,16),gearMat,0,0,0);
   axial(grp,new THREE.CylinderGeometry(.05,.05,.10,10),mats.brass,0,0,0);
   mesh(grp,g.capBox,mats.dark,0,.13,0);
   return grp;
  });
  const loop=[[-.12,0],[-.07,-.10],[1.45,-.40],[2.80,-.425],[2.955,-.32],[3.005,-.22],[2.86,0],[3.005,.22],[2.955,.32],[2.80,.425],[1.45,.40],[-.07,.10]].map(([y,z])=>new THREE.Vector3(tx,y,z));
  md.beltTex=makeBeltTexture(46);
  const beltMat=new THREE.MeshStandardMaterial({color:0x39414c,metalness:.15,roughness:.75,map:md.beltTex});
  mesh(md.group,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(loop,true),90,.034,6,true),beltMat);
  // accessory pulley + alternator
  const alt=new THREE.Group();alt.position.set(tx,.58,.30);md.group.add(alt);
  axial(alt,new THREE.CylinderGeometry(.085,.085,.07,12),gearMat,0,0,0);
  mesh(alt,g.capBox,mats.dark,0,.06,0);md.altPulley=alt;
  axial(md.group,new THREE.CylinderGeometry(.10,.10,.28,16),mats.dark,tx-.14,.58,.30);
  md.accTex=makeBeltTexture(22);
  const accMat=new THREE.MeshStandardMaterial({color:0x39414c,metalness:.15,roughness:.75,map:md.accTex});
  const accPts=[[-.057,.111],[.241,.245],[.539,.380],[.660,.341],[.621,.220],[.339,.166],[.057,-.111],[-.125,0]].map(([y,z])=>new THREE.Vector3(tx,y,z));
  mesh(md.group,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(accPts,true),48,.02,6,true),accMat);
 }
}
