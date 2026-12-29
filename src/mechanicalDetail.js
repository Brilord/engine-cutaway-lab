// v3.9.0 — concrete engine mechanics: piston/crank hardware, DOHC valvetrain & timing drive,
// fuel injection / ignition hardware, water jacket, oil pan, intake plenum & throttle body.
// Pure visual detail built on the existing cutaway parts; timing math lives in mechanicalModel.js.
import * as THREE from 'three';
import {R} from './core/engine/engine.js';
import {RING_GEAR_TEETH,mechanicalSystems,camAngle,camLobePhaseOffset,valveSpringScale,butterflyAngle,beltOffset,jacketColor} from './mechanicalModel.js';
import {journalPositions} from './render/mechanics/model.js';

const TAU=Math.PI*2;
function mesh(parent,geo,mat,x=0,y=0,z=0){const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);parent.add(o);return o;}
function axial(parent,geo,mat,x=0,y=0,z=0){const o=mesh(parent,geo,mat,x,y,z);o.rotation.z=-Math.PI/2;return o;}

function makeSpringGeometry(){
 const pts=[],turns=4.4,N=64,rad=.062,h=.26;
 for(let i=0;i<=N;i++){const t=i/N,a=t*TAU*turns;pts.push(new THREE.Vector3(Math.cos(a)*rad,t*h,Math.sin(a)*rad));}
 return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),56,.013,6,false);
}
function makeBeltTexture(repeat){
 const c=document.createElement('canvas');c.width=32;c.height=8;const x=c.getContext('2d');
 x.fillStyle='#2b3038';x.fillRect(0,0,32,8);x.fillStyle='#8e9bab';for(let i=0;i<4;i++)x.fillRect(i*8,0,3,8);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,1);t.colorSpace=THREE.SRGBColorSpace;
 return t;
}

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
  const c=part.c,g0=part.group;
  const cd={index,c,cams:[],springs:[]};
  // gudgeon pin (visible ends) and piston crown bowl
  axial(part.piston,g.pin,mats.steel,0,0,0);
  mesh(part.piston,g.bowl,mats.dark,0,.325,0);
  // connecting-rod big-end cap bolts
  mesh(part.crank,g.bolt,mats.bright,0,R,.135);mesh(part.crank,g.bolt,mats.bright,0,R,-.135);
  if(sys.valvetrain){
   for(const side of [0,1]){
    const kind=side===0?'intake':'exhaust',z=side===0?.22:-.22,valve=part.valves[side];
    const spring=mesh(g0,g.spring,springMat,0,2.36,z);cd.springs.push({spring,kind});
    mesh(valve,g.retainer,mats.dark,0,.34,0);
    mesh(valve,g.lifter,mats.steel,0,.415,0);
    const cam=new THREE.Group();cam.position.set(0,2.86,z);g0.add(cam);
    axial(cam,g.camShaft,mats.steel,0,0,0);
    mesh(cam,g.camLobe,copper,0,.086,0);
    cd.cams.push({group:cam,kind});
   }
  }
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
  md.cyl.push(cd);
 });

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
