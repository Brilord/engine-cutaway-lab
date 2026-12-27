import * as THREE from 'three';
const TAU=Math.PI*2;
function mesh(parent,g,m,x=0,y=0,z=0){const obj=new THREE.Mesh(g,m);obj.position.set(x,y,z);parent.add(obj);return obj;}
function rotor(parent,x,mat){const r=new THREE.Group();parent.add(r);r.position.x=x;mesh(r,new THREE.CylinderGeometry(.12,.12,.20,24),mat).rotation.z=Math.PI/2;for(let i=0;i<9;i++){const a=i*TAU/9;const blade=mesh(r,new THREE.BoxGeometry(.12,.27,.065),mat,0,.19*Math.cos(a),.19*Math.sin(a));blade.rotation.x=a+.35;}return r;}
function tube(parent,points,r,mat){return mesh(parent,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),20,r,10,false),mat);}
export function buildTurbo(root,type,span){
 const group=new THREE.Group();root.add(group);const hot=new THREE.MeshStandardMaterial({color:0xb47950,metalness:.65,roughness:.37}),cold=new THREE.MeshStandardMaterial({color:0x79a7c0,metalness:.65,roughness:.30}),steel=new THREE.MeshStandardMaterial({color:0xc6d2de,metalness:.67,roughness:.28}),glass=new THREE.MeshStandardMaterial({color:0x9ac1d8,transparent:true,opacity:.19,depthWrite:false,side:THREE.DoubleSide});const rotors=[],lamps=[];let exit=null;
 for(let i=0;i<(type==='quad'?4:['twin','sequential','roots','screw'].includes(type)?2:1);i++){
 const unit=new THREE.Group();group.add(unit);unit.position.set(type==='quad'?(i-1.5)*.85:['twin','sequential','roots','screw'].includes(type)?(i===0?-.65:.65):0,.12,1.32);unit.scale.setScalar(type==='quad'?.62:type==='single'?1:.78);
 if(!exit)exit=new THREE.Vector3(unit.position.x+.58*unit.scale.x,.12+1.2*unit.scale.x,1.32-.90*unit.scale.x);
 for(const [x,mat] of [[-.28,hot],[.28,cold]]){const housing=mesh(unit,new THREE.TorusGeometry(.32,.095,12,36),mat,x);housing.rotation.y=Math.PI/2;const cover=mesh(unit,new THREE.CylinderGeometry(.36,.36,.23,32,1,true),glass,x);cover.rotation.z=Math.PI/2;}
 const shaft=mesh(unit,new THREE.CylinderGeometry(.065,.065,.95,16),steel);shaft.rotation.z=Math.PI/2;rotors.push(rotor(unit,-.28,hot),rotor(unit,.28,steel));
 tube(unit,[[-.28,.32,0],[-.28,.58,0],[-.55,.69,-.38],[-.55,.80,-.94]],.095,hot);
 tube(unit,[[.28,.32,0],[.28,.63,.05],[.58,.9,-.45],[.58,1.2,-.90]],.10,cold);
 lamps.push(mesh(unit,new THREE.SphereGeometry(.055,12,8),new THREE.MeshBasicMaterial({color:0x37505c}),.28,.43,.12));
 }
 // v3.9.0: charge pipe from the compressor outlet back to the intake plenum.
 if(exit){
  const s2=Math.max(0,Number(span)||0);
  const charge=new THREE.CatmullRomCurve3([exit.clone(),new THREE.Vector3(exit.x+.42,exit.y+.5,exit.z+.08),new THREE.Vector3(s2/2+.74,2.08,.32),new THREE.Vector3(s2/2+.34,2.58,.47),new THREE.Vector3(s2/2+.24,2.66,.52)]);
  tube(group,charge.getPoints(24).map(p=>[p.x,p.y,p.z]),.075,cold);
 }
 return {group,rotors,lamps,angle:0,hotMat:hot};
}
export function updateTurbo(t,state,dt,heat=0){if(!state)return; // Visual rotor rotation deliberately capped to avoid temporal aliasing.
 t.angle=(t.angle+Math.min(18,state.shaftRPM/9000)*TAU*dt)%TAU;t.rotors.forEach(r=>r.rotation.x=t.angle);t.lamps.forEach(l=>l.material.color.set(state.boost>.1?0x73dbff:0x37505c));
 // v3.9.0: turbine housing glows cherry red → orange with sustained exhaust heat.
 const h=Math.max(0,Math.min(1,Number(heat)||0));if(t.hotMat){t.hotMat.emissive.setRGB(h*h*.95,h*h*.28,h*h*.055);t.hotMat.emissiveIntensity=1.6*h;}
}
