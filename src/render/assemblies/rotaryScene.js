// v3.19.0 dedicated rotary (Wankel) 3D stage.
// Epitrochoid housings (2-lobe peritrochoid, R/e = 7 like the 13B: 105 mm / 15 mm)
// with Reuleaux-triangle rotors that orbit the eccentric shaft at eccentricity e and
// spin at a third of shaft speed. Each rotor shows its three working chambers as live
// coloured gas volumes (intake · compression · power · exhaust) computed every frame
// from the epitrochoid arc and the rotor flank, plus a spark at the top pinch.
import * as THREE from 'three';
const TAU=Math.PI*2;
export const ROTARY_GEOM=Object.freeze({R:.95,e:.95/7,centreY:1.30,spacing:1.46,rotorWidth:.46,plateDepth:.15});
const R=ROTARY_GEOM.R,E=ROTARY_GEOM.e,CY=ROTARY_GEOM.centreY,SPACING=ROTARY_GEOM.spacing,RW=ROTARY_GEOM.rotorWidth;
const CHORD=Math.sqrt(3)*R; // Reuleaux triangle width = apex-to-apex chord
const NH=16,NF=9,NV=NH+NF;   // housing-arc + rotor-flank samples per chamber polygon
// Chamber colours follow engine.js STROKES: intake, compression, power, exhaust.
export const CHAMBER_COLORS=Object.freeze({intake:0x1f9dff,compression:0xf2b322,power:0xff5a12,exhaust:0x7d63e6});
const HOT=new THREE.Color(0xffe9b0);
// Epitrochoid housing: H(θ) = e·(cos 3θ, sin 3θ) + R·(cos θ, sin θ). An apex at
// shaft angle a sits at θ = a/3 + 2πk/3, so the three apexes always lie on the housing.
export const epitrochoid=(t)=>[E*Math.cos(3*t)+R*Math.cos(t),E*Math.sin(3*t)+R*Math.sin(t)];
// Chamber phase 0..1 for the chamber centred at housing angle tc: one full 4-stroke
// cycle takes three eccentric-shaft revolutions; p = 0 intake start at the bottom pinch,
// p = .25 max volume (right), p = .5 top pinch (spark / power), p = .75 max volume (left).
export const chamberPhase=tc=>{let p=((tc+Math.PI/2)/TAU)%1;return p<0?p+1:p;};
export function chamberStroke(p){return p<.25?0:p<.5?1:p<.75?2:3;} // 0 intake 1 compression 2 power 3 exhaust
const mat=(color,metalness=.65,roughness=.32)=>new THREE.MeshStandardMaterial({color,metalness,roughness});
function plateGeometry(grow){ // metal side plate with an epitrochoid window
 const shape=new THREE.Shape();shape.absarc(0,0,R+.34,0,TAU,false);
 const hole=new THREE.Path();const rr=1+grow/R;
 for(let i=0;i<=120;i++){const t=i/120*TAU,[u,v]=epitrochoid(t);i===0?hole.moveTo(u*rr,v*rr):hole.lineTo(u*rr,v*rr);}
 shape.holes.push(hole);
 return new THREE.ExtrudeGeometry(shape,{depth:ROTARY_GEOM.plateDepth,bevelEnabled:false,curveSegments:48});
}
function reuleauxShape(){ // three arcs of radius CHORD centred on the opposite apex
 const sh=new THREE.Shape(),N=10;
 for(let k=0;k<3;k++){
  const a0=k*TAU/3,cx=R*Math.cos(a0+4*Math.PI/3),cy=R*Math.sin(a0+4*Math.PI/3);
  for(let j=0;j<=N;j++){const phi=a0+Math.PI/6+j/N*(Math.PI/3),x=cx+CHORD*Math.cos(phi),y=cy+CHORD*Math.sin(phi),idx=k*(N+1)+j;idx===0?sh.moveTo(x,y):sh.lineTo(x,y);}
 }
 sh.closePath();return sh;
}
function addMesh(parent,geo,material,p){const m=new THREE.Mesh(geo,material);if(p)m.position.set(p[0],p[1],p[2]);parent.add(m);return m;}
export function buildRotaryStage(root,engine){
 const count=Math.max(1,engine?.order?.length||2),group=new THREE.Group();group.name='rotaryStage';root.add(group);
 const steel=mat(0x6b7887,.55,.46),dark=mat(0x37414d,.8,.36),plate=mat(0x3d4753,.72,.42),brass=mat(0xcaa76b,.7,.3),ceramic=mat(0xe7dcc8,.15,.5);
 const backGeo=plateGeometry(.035),rotorGeo=new THREE.ExtrudeGeometry(reuleauxShape(),{depth:RW,bevelEnabled:true,bevelSize:.028,bevelThickness:.02,bevelSegments:2});
 const rim=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({length:96},(_,i)=>{const [u,v]=epitrochoid(i/96*TAU);return new THREE.Vector3(0,CY+v,-u);}),true),120,.032,8,true); // housing sealing edge following the epitrochoid
 addMesh(group,new THREE.CylinderGeometry(.065,.065,SPACING*(count-1)+1.5,24),steel,[0,CY,0]).rotation.z=Math.PI/2;
 const rotors=[],lobes=[],sparks=[],chambers=[];
 for(let i=0;i<count;i++){
  const x=(i-(count-1)/2)*SPACING;
  addMesh(group,backGeo,plate,[x-(RW/2+.12),CY,0]).rotation.y=Math.PI/2; // back side plate with epitrochoid window
  addMesh(group,rim,dark,[x+RW/2+.03,0,0]);                            // front housing sealing edge (cutaway, open face)
  const lobe=addMesh(group,new THREE.CylinderGeometry(.16,.16,.30,24),dark,[0,CY,0]);lobe.rotation.z=Math.PI/2;lobe.userData.component={part:'crank'};lobes.push(lobe);
  const rotor=new THREE.Group();rotor.position.set(x,CY,0);rotor.userData.x=x;group.add(rotor);rotors.push(rotor);
  const body=addMesh(rotor,rotorGeo,steel,[-RW/2,0,0]);body.rotation.y=Math.PI/2;
  for(let k=0;k<3;k++){const a=k*TAU/3;addMesh(rotor,new THREE.CylinderGeometry(.032,.032,RW+.06,10),dark,[0,R*Math.sin(a),-R*Math.cos(a)]).rotation.z=Math.PI/2;}
  addMesh(group,new THREE.CylinderGeometry(.048,.048,.17,14),brass,[x,CY+(R-E)+.075,0]); // spark plug
  addMesh(group,new THREE.CylinderGeometry(.03,.036,.11,12),ceramic,[x,CY+(R-E)+.19,0]);
  const glow=addMesh(group,new THREE.SphereGeometry(.075,14,10),new THREE.MeshBasicMaterial({color:0xffd27a,transparent:true,opacity:0,depthWrite:false}),[x,CY+(R-E)-.02,0]);sparks.push(glow);
  for(let k=0;k<3;k++){
   const geo=new THREE.BufferGeometry(),pos=new Float32Array(NV*3),idx=[];
   for(let j=1;j<NV-1;j++)idx.push(0,j,j+1);
   geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setIndex(idx);
   const material=new THREE.MeshBasicMaterial({color:CHAMBER_COLORS.intake,transparent:true,opacity:.12,depthWrite:false,side:THREE.DoubleSide});
   geo.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,CY,0),2.6);const mesh=new THREE.Mesh(geo,material);mesh.frustumCulled=false;mesh.position.set(x,0,0);mesh.renderOrder=2;group.add(mesh);
   chambers.push({geo,pos,material,mesh,rotor:i,k,phase:0});
  }
 }
 return {group,rotors,lobes,sparks,chambers,count,span:SPACING*(count-1)+1.2};
}
// One animation step. `angle` is the scene cycle (0..4π); the Wankel chamber cycle is
// three shaft revolutions, so shaft angle a = 1.5 × angle maps the full cycle exactly.
export function updateRotaryStage(stage,angle,settings={}){
 if(!stage)return;
 const a=angle*1.5,spin=a/3,live=settings.combustion!==false,spark=stage.sparks;
 for(const s of spark)s.material.opacity=0;
 for(let i=0;i<stage.count;i++){
  // Twin-rotor Wankels phase the rotors 180° apart on the eccentric shaft (one firing per rev).
  const ph=i*Math.PI,sa=a+ph,cs=Math.cos(sa),sn=Math.sin(sa),sp=spin+ph,sc=Math.cos(sp),ss=Math.sin(sp);
  const r=stage.rotors[i],x=r.userData.x;
  r.position.set(x,CY+E*sn,-E*cs);r.rotation.x=sp;
  stage.lobes[i].position.set(x,CY+E*sn,-E*cs);
  for(let k=0;k<3;k++){
   const ch=stage.chambers[i*3+k],tk=sp+k*TAU/3,o=ch.pos;
   // v4.0.0: inlined epitrochoid avoids 2 temporary arrays per sample (96/frame on a twin rotor).
   for(let j=0;j<NH;j++){const th=tk+j/(NH-1)*(TAU/3),u=E*Math.cos(3*th)+R*Math.cos(th),v=E*Math.sin(3*th)+R*Math.sin(th);o[j*3]=0;o[j*3+1]=CY+v;o[j*3+2]=-u;}
   const a0=k*TAU/3,cx=R*Math.cos(a0+4*Math.PI/3),cy=R*Math.sin(a0+4*Math.PI/3);
   for(let j=0;j<NF;j++){
    const phi=a0+Math.PI/2-j/(NF-1)*(Math.PI/3),lu=cx+CHORD*Math.cos(phi),lv=cy+CHORD*Math.sin(phi);
    const u=E*cs+lu*sc-lv*ss,v=E*sn+lu*ss+lv*sc,q=(NH+j)*3;o[q]=0;o[q+1]=CY+v;o[q+2]=-u;
   }
   ch.geo.attributes.position.needsUpdate=true;
   const p=chamberPhase(tk+Math.PI/3),stroke=chamberStroke(p);ch.phase=p;
   let op;
   if(stroke===0){ch.material.color.setHex(CHAMBER_COLORS.intake);op=.34+.16*(p/.25);}
   else if(stroke===1){ch.material.color.setHex(CHAMBER_COLORS.compression);op=.38+.22*((p-.25)/.25);}
   else if(stroke===2){const q=(p-.5)/.25,kick=Math.exp(-q*6);ch.material.color.setHex(CHAMBER_COLORS.power).lerp(HOT,kick*.5);op=.52+.40*kick;}
   else{ch.material.color.setHex(CHAMBER_COLORS.exhaust);op=.50-.28*((p-.75)/.25);}
   ch.material.opacity=live?op:Math.min(op,.10);
   if(p>=.5&&p<.58){const f=1-(p-.5)/.08;spark[i].material.opacity=Math.max(spark[i].material.opacity,.95*f);spark[i].scale.setScalar(.6+1.1*f);}
  }
 }
}
