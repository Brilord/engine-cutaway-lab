// v3.13.0 — deep 3D mechanical detail builder (THREE). Pure layout data: model.js.
// Adds counterweights, clustered main-bearing caps, piston oil-ring packs / skirts /
// valve reliefs / oil jets, cam towers + collets, intake runners & fuel rail & COP
// coils, catalyst canister, block ribs, head gasket/bolts, water pump, oil filter/cooler.
import * as THREE from 'three';
import {R,TAU} from '../../core/engine/engine.js';
import {crankLayout,pistonDetailSpec,valvetrainDetailSpec,intakeDetailSpec,accessorySpec,COUNTERWEIGHT,DRIVE_RATIOS} from './model.js';

const D=THREE.MathUtils.degToRad;
function mesh(parent,geo,mat,x=0,y=0,z=0){const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);parent.add(o);return o;}
function axial(parent,geo,mat,x=0,y=0,z=0){const o=mesh(parent,geo,mat,x,y,z);o.rotation.z=-Math.PI/2;return o;}
function spin(parent,x,y,z){const g=new THREE.Group();g.position.set(x,y,z);parent.add(g);return g;}
function instanced(parent,geo,mat,list){const im=new THREE.InstancedMesh(geo,mat,list.length),m=new THREE.Matrix4(),q=new THREE.Quaternion(),e=new THREE.Euler(),p=new THREE.Vector3(),s=new THREE.Vector3(1,1,1);list.forEach((t,i)=>{p.set(t.x,t.y,t.z);e.set(t.rx||0,t.ry||0,t.rz||0);q.setFromEuler(e);s.setScalar(t.s||1);m.compose(p,q,s);im.setMatrixAt(i,m);});im.instanceMatrix.needsUpdate=true;parent.add(im);return im;}
function tube(parent,pts,r,mat,closed=false,seg=20){const c=new THREE.CatmullRomCurve3(pts.map(v=>v.isVector3?v:new THREE.Vector3(...v)));const o=mesh(parent,new THREE.TubeGeometry(c,seg,r,8,closed),mat);return o;}

function counterweightGeometry(){
 const s=new THREE.Shape(),a0=D(270-COUNTERWEIGHT.halfAngleDeg),a1=D(270+COUNTERWEIGHT.halfAngleDeg);
 s.moveTo(0,0);s.absarc(0,0,COUNTERWEIGHT.radius,a0,a1,false);s.lineTo(0,0);
 const g=new THREE.ExtrudeGeometry(s,{depth:COUNTERWEIGHT.thickness,bevelEnabled:true,bevelSize:.012,bevelThickness:.01,bevelSegments:1});
 g.translate(0,0,-COUNTERWEIGHT.thickness/2);g.rotateY(Math.PI/2);
 return g;
}
function beltTexture(repeat){
 const c=document.createElement('canvas');c.width=32;c.height=8;const x=c.getContext('2d');
 x.fillStyle='#23272e';x.fillRect(0,0,32,8);x.fillStyle='#79869a';for(let i=0;i<4;i++)x.fillRect(i*8,0,3,8);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,1);t.colorSpace=THREE.SRGBColorSpace;return t;
}

export function buildRenderMechanics(root,{parts=[],engine={},span=1,fly=null,mats={},fuel=''}){
 const md={group:new THREE.Group(),cyl:[],pulleys:[],belts:[],camBolts:null,exhaust:null,sprayMat:null};
 md.group.name='renderMechanics';root.add(md.group);
 const diesel=String(fuel||'').toLowerCase()==='diesel';
 const M={
  cast:new THREE.MeshStandardMaterial({color:0x8a97a6,metalness:.8,roughness:.46}),
  forged:new THREE.MeshStandardMaterial({color:0x465466,metalness:.9,roughness:.3}),
  brushed:new THREE.MeshStandardMaterial({color:0xaebccb,metalness:.8,roughness:.32}),
  rubber:new THREE.MeshStandardMaterial({color:0x2b3038,metalness:.08,roughness:.9}),
  coil:new THREE.MeshStandardMaterial({color:0x1f232a,metalness:.25,roughness:.5}),
  skirt:new THREE.MeshStandardMaterial({color:0x2a3038,metalness:.55,roughness:.42}),
  copper:new THREE.MeshStandardMaterial({color:0xb07d48,metalness:.7,roughness:.3}),
  gasket:new THREE.MeshStandardMaterial({color:0x5e4234,metalness:.45,roughness:.6}),
  exhaust:new THREE.MeshStandardMaterial({color:0x8a939d,metalness:.86,roughness:.3}),
  spray:new THREE.MeshBasicMaterial({color:0xffc45a,transparent:true,opacity:0,depthWrite:false,side:THREE.DoubleSide}),
 };
 md.mats=M;md.sprayMat=M.spray;
 const ps=pistonDetailSpec(engine),vt=valvetrainDetailSpec(engine),is=intakeDetailSpec(engine),acc=accessorySpec(engine,parts.map(p=>p.c.x));
 const layout=crankLayout(engine);
 const weightGeo=counterweightGeometry();

 // ---------- per-cylinder: piston rings, skirt, reliefs, head gasket, injector boss, COP coil, collets ----------
 const oilRailGeo=new THREE.CylinderGeometry(.392,.392,.014,36),oilExpGeo=new THREE.CylinderGeometry(.386,.386,.028,36);
 const reliefGeo=new THREE.CylinderGeometry(.062,.062,.018,16),skirtGeo=new THREE.CylinderGeometry(.372,.366,.11,36);
 const colletGeo=new THREE.CylinderGeometry(.046,.062,.032,12),bossGeo=new THREE.BoxGeometry(.10,.09,.10);
 const coilGeo=new THREE.BoxGeometry(.11,.15,.13),coilTopGeo=new THREE.BoxGeometry(.055,.035,.06);
 const gasketGeoZ=new THREE.BoxGeometry(.90,.018,.07),gasketGeoX=new THREE.BoxGeometry(.07,.018,.82);
 parts.forEach((part,index)=>{
  const g0=part.group,cd={};
  if(ps.oilRingRails){cd.rails=[.105,.088].map(y=>mesh(part.piston,oilRailGeo,M.forged,0,y,0));cd.rails.push(mesh(part.piston,oilExpGeo,M.dark||M.skirt,0,.062,0));}
  if(ps.skirt)mesh(part.piston,skirtGeo,M.skirt,0,-.005,0);
  if(ps.reliefs){mesh(part.piston,reliefGeo,M.dark||M.skirt,0,.286,.22);mesh(part.piston,reliefGeo,M.dark||M.skirt,0,.286,-.22);}
  if(layout.counterweightScale>0){
   const s=layout.counterweightScale;
   for(const x of [-.20,.20]){const w=mesh(part.crank,weightGeo,M.forged,x,COUNTERWEIGHT.yOffset,0);w.scale.set(1,s,s);}
  }
  if(vt.collets)for(const valve of part.valves)mesh(valve,colletGeo,mats.brass||M.copper,0,.365,0);
  if(ps.skirt&&!engine.radial&&!engine.rotary){for(const z of [.435,-.435])mesh(g0,gasketGeoZ,M.gasket,0,2.352,z);for(const x of [-.415,.415])mesh(g0,gasketGeoX,M.gasket,x,2.352,0);}
  if(is.injectorBoss)mesh(g0,bossGeo,M.coil,0,2.41,.37);
  if(is.coilPerCyl&&!diesel){mesh(g0,coilGeo,M.coil,0,2.70,0);mesh(g0,coilTopGeo,mats.brass||M.copper,0,2.79,.02);}
  if(acc&&layout.mainCount){/* keep per-cylinder slot for future animations */}
  md.cyl.push(cd);
 });

 // ---------- crankshaft: main-bearing arches + bolts + oil jet nozzles ----------
 const journals=layout.journals;
 if(journals.length&&!engine.rotary&&!engine.radial){
  const archGeo=new THREE.TorusGeometry(.155,.045,8,18,Math.PI);archGeo.rotateZ(Math.PI);archGeo.rotateY(Math.PI/2);
  instanced(md.group,archGeo,M.forged,journals.map(x=>({x,y:-.02,z:0})));
  const boltGeo=new THREE.CylinderGeometry(.028,.028,.07,8);
  instanced(md.group,boltGeo,mats.steel||M.brushed,journals.flatMap(x=>[{x,y:-.175,z:.185},{x,y:-.175,z:-.185}]));
 }
 if(ps.oilJet&&parts.length){
  const jetGeo=new THREE.CylinderGeometry(.016,.022,.11,8),tipGeo=new THREE.SphereGeometry(.024,8,6);
  const jetList=parts.map(p=>({x:p.c.x,y:.30,z:.26,rx:.55}));
  instanced(md.group,jetGeo,M.copper,jetList);instanced(md.group,tipGeo,mats.steel||M.brushed,jetList.map(t=>({...t,y:.352,z:.302})));
  const sprayGeo=new THREE.ConeGeometry(.055,.17,10,1,true);sprayGeo.rotateX(Math.PI);
  instanced(md.group,sprayGeo,M.spray,parts.map(p=>({x:p.c.x,y:.445,z:.275})));
 }

 // ---------- block ribs, head bolts, cam towers, valve-cover rails, throttle flange ----------
 if(acc){
  if(acc.ribs.length&&!engine.radial&&!engine.rotary){
   const ribGeo=new THREE.BoxGeometry(.05,.56,.038);
   instanced(md.group,ribGeo,M.cast,acc.ribs.flatMap(x=>[{x,y:-.02,z:.575},{x,y:-.02,z:-.575}]));
  }
  if(vt.dohc&&parts.length){
   const hbGeo=new THREE.CylinderGeometry(.026,.026,.05,8);
   const hb=[];for(const p of parts){const a=p.c.angle||0,ca=Math.cos(a),sa=Math.sin(a);for(const [dx,dz] of [[-.33,.33],[.33,.33],[-.33,-.33],[.33,-.33]])hb.push({x:p.c.x+dx,y:2.492*ca-dz*sa,z:2.492*sa+dz*ca,rx:a});}
   instanced(md.group,hbGeo,M.forged,hb);
  }
  if(vt.camTowers.length&&!engine.bankAngle){
   const towerGeo=new THREE.BoxGeometry(.09,.28,.10);
   instanced(md.group,towerGeo,M.cast,acc.camTowers.flatMap(x=>[{x,y:2.65,z:.22},{x,y:2.65,z:-.22}]));
   const railGeo=new THREE.BoxGeometry(Math.max(.6,span+.72),.045,.09);
   for(const z of [.40,-.40])mesh(md.group,railGeo,M.forged,0,3.075,z);
  }
  if(vt.waterPump&&acc.waterPump){
   const wp=acc.waterPump,wx=wp.x-.12;
   mesh(md.group,new THREE.BoxGeometry(.16,.24,.18),M.cast,wx,.16,-.50);
   axial(md.group,new THREE.CylinderGeometry(.10,.10,.12,16),M.cast,wx,wp.y,-.47);
   const g=spin(md.group,wx,wp.y,wp.z);axial(g,new THREE.CylinderGeometry(wp.r,wp.r,.05,18),M.brushed,0,0,0);mesh(g,new THREE.BoxGeometry(.11,.03,.03),M.forged,0,.03,0);
   md.pulleys.push({g,ratio:DRIVE_RATIOS.waterPump});
   const tex=beltTexture(wp.repeats);
   const beltMat=new THREE.MeshStandardMaterial({color:0x2b3038,metalness:.08,roughness:.9,map:tex});
   tube(md.group,[[wx,.125,0],[wx,.118,.06],[wx,.09,.11],[wx,0,.125],[wx,-.09,.11],[wx,-.118,.06],[wx,-.125,0],[wx,-.11,-.15],[wx,-.06,-.40],[wx,.02,-.46],[wx,.10,-.40],[wx,.11,-.15]],.026,beltMat,true,40);
   md.belts.push({tex,radius:.125,repeats:wp.repeats,length:wp.beltLength});
  }
  // oil filter canister + oil cooler fin pack
  const of=acc.oilFilter;
  mesh(md.group,new THREE.BoxGeometry(.16,.10,.10),M.cast,of.x,of.y+.12,of.z-.10);
  mesh(md.group,new THREE.CylinderGeometry(of.r,of.r,of.length,18),M.brushed,of.x,of.y,of.z);
  mesh(md.group,new THREE.CylinderGeometry(of.r*.82,of.r*.82,.035,18),M.copper,of.x,of.y+of.length/2+.02,of.z);
  const oc=acc.oilCooler;mesh(md.group,new THREE.BoxGeometry(oc.width,oc.height,oc.depth),M.cast,oc.x,oc.y,oc.z);
  const finGeo=new THREE.BoxGeometry(oc.width*.92,.018,oc.depth*.92);instanced(md.group,finGeo,M.brushed,[0,1,2,3].map(i=>({x:oc.x,y:oc.y+oc.height/2+.03+i*.026,z:oc.z})));
 }

 // ---------- intake: plenum runners, fuel rail, throttle flange ----------
 const xs=parts.map(p=>p.c.x),minX=xs.length?Math.min(...xs):-span/2,maxX=xs.length?Math.max(...xs):span/2;
 if(is.runners&&parts.length){
  for(const p of parts){const x=p.c.x;tube(md.group,[[x,2.66,.52],[x,2.60,.62],[x,2.48,.58],[x,2.40,.46],[x,2.36,.40]],.050,M.brushed,false,14);}
  axial(md.group,new THREE.CylinderGeometry(.028,.028,Math.max(.4,maxX-minX+.10),12),M.copper,(minX+maxX)/2,2.49,.455);
  tube(md.group,[[maxX+.02,2.49,.455],[maxX+.14,2.52,.46],[maxX+.20,2.60,.50]],.02,M.copper,false,8);
 }
 if(is.throttleFlange){
  const tx=maxX+.22;
  axial(md.group,new THREE.CylinderGeometry(.152,.152,.04,20),M.forged,tx-.10,2.66,.52);
  const bGeo=new THREE.CylinderGeometry(.02,.02,.05,6);
  instanced(md.group,bGeo,M.brushed,[0,1,2,3].map(i=>{const a=i*TAU/4+Math.PI/4;return {x:tx-.10,y:2.66+Math.cos(a)*.128,z:.52+Math.sin(a)*.128,rx:Math.PI/2};}));
 }
 // cam sprocket centre bolts (rotate with the camshafts at half crank speed)
 if(vt.timingDrive&&parts.length){
  const tx=minX-.48,bg=new THREE.CylinderGeometry(.035,.035,.05,10),cb=spin(md.group,tx,2.80,.22),cb2=spin(md.group,tx,2.80,-.22);
  for(const g of [cb,cb2]){axial(g,bg,M.forged,0,0,0);mesh(g,new THREE.BoxGeometry(.07,.02,.02),M.brushed,0,.04,0);}
  md.camBolts=[cb,cb2];
  for(const [z,ratio] of [[.515,DRIVE_RATIOS.idler],[-.515,DRIVE_RATIOS.tensioner]]){
   const g=spin(md.group,tx,1.45,z);axial(g,new THREE.CylinderGeometry(.085,.085,.06,14),M.brushed,0,0,0);mesh(g,new THREE.BoxGeometry(.10,.025,.025),M.forged,0,.04,0);
   md.pulleys.push({g,ratio});
   mesh(md.group,new THREE.BoxGeometry(.30,.05,.04),M.forged,tx+(z>0?.22:.18),1.52,z+(z>0?.10:.16));
  }
 }
 return md;
}

// Exhaust hardware is built after the combustion FX manifold exists (uses its tailpipe anchors).
export function buildExhaustHardware(md,fx,engine){
 if(!md||!fx?.manifold)return;
 const ok=!engine.rotary&&!engine.radial;if(!ok)return;
 const dir=fx.manifold.tipDir.clone(),tip=fx.manifold.tipPos.clone(),M=md.mats;
 const at=(d)=>tip.clone().addScaledVector(dir,-d);
 const q=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
 const put=(geo,mat,d)=>{const o=new THREE.Mesh(geo,mat);o.position.copy(at(d));o.quaternion.copy(q);md.group.add(o);return o;};
 const body=put(new THREE.CylinderGeometry(.098,.098,.34,20),M.exhaust,.31);
 put(new THREE.CylinderGeometry(.122,.122,.028,20),M.forged,.135);put(new THREE.CylinderGeometry(.118,.118,.028,20),M.forged,.485);
 const bung=put(new THREE.CylinderGeometry(.024,.024,.10,8),M.copper,.31);
 const side=new THREE.Vector3(0,.6,.8).normalize();bung.position.addScaledVector(side,.10);bung.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),side);
 md.exhaust={mat:M.exhaust,body,heat:-1};
}
