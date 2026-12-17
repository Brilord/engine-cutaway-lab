import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {CAR,ROADS,engagement} from './drivetrain.js';
const Y=new THREE.Vector3(0,1,0),X=new THREE.Vector3(1,0,0);
function material(color,metalness=0,roughness=.65){return new THREE.MeshStandardMaterial({color,metalness,roughness});}
function mesh(parent,geometry,mat,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,mat);m.position.set(x,y,z);parent.add(m);return m;}
function axial(parent,r,length,mat,x){const m=mesh(parent,new THREE.CylinderGeometry(r,r,length,48),mat,x);m.quaternion.setFromUnitVectors(Y,X);return m;}
function box(parent,mat,x,y,z,w,h,d){return mesh(parent,new THREE.BoxGeometry(w,h,d),mat,x,y,z);}
function light(scene){scene.add(new THREE.HemisphereLight(0xe8f2ff,0x414247,2.5));const sun=new THREE.DirectionalLight(0xffe9ce,2.6);sun.position.set(4,8,4);scene.add(sun);}
export class DriveVisual{
 constructor(host){
  this.host=host;this.renderer=new THREE.WebGLRenderer({antialias:!matchMedia('(pointer:coarse)').matches,powerPreference:'high-performance'});this.renderer.setPixelRatio(Math.min(devicePixelRatio,matchMedia('(pointer:coarse)').matches?1.25:1.7));this.renderer.toneMapping=THREE.ACESFilmicToneMapping;this.renderer.toneMappingExposure=1.25;host.appendChild(this.renderer.domElement);this.renderer.domElement.style.touchAction='none';
  this.road=new THREE.Scene();this.road.background=new THREE.Color(0x819db6);this.road.fog=new THREE.Fog(0x819db6,45,180);light(this.road);
  this.roadCam=new THREE.PerspectiveCamera(62,1,.1,230);this.roadCam.position.set(1.7,1.72,3);
  this.roadWorld=new THREE.Group();this.road.add(this.roadWorld);
  const asphalt=material(0x333b42),grass=material(0x47644c),white=material(0xe7ebea),yellow=material(0xffc65a);
  box(this.roadWorld,grass,0,-.18,-65,240,.25,290);
  this.asphalt=asphalt;box(this.roadWorld,asphalt,0,-.06,-65,8.5,.12,290);
  for(const x of [-4,4])box(this.roadWorld,white,x,.015,-65,.12,.025,290);
  this.markers=[];const markerGeo=new THREE.BoxGeometry(.13,.025,4);const line=new THREE.InstancedMesh(markerGeo,yellow,24);this.roadWorld.add(line);this.line=line;
  const postGeo=new THREE.BoxGeometry(.14,.9,.14);this.posts=new THREE.InstancedMesh(postGeo,white,48);this.roadWorld.add(this.posts);this.dummy=new THREE.Object3D();
  const treeGeo=new THREE.ConeGeometry(1.5,4,6),treeMat=material(0x2e553e);this.trees=new THREE.InstancedMesh(treeGeo,treeMat,48);this.roadWorld.add(this.trees);
  this.clutch=new THREE.Scene();this.clutch.background=new THREE.Color(0x111821);light(this.clutch);
  this.clutchCam=new THREE.PerspectiveCamera(40,1,.1,100);this.clutchCam.position.set(5.8,3.2,6.5);this.orbit=new OrbitControls(this.clutchCam,this.renderer.domElement);this.orbit.target.set(.2,.15,0);this.orbit.enableDamping=true;this.orbit.minDistance=3;this.orbit.maxDistance=13;this.orbit.update();
  const steel=material(0xb3becd,.45,.28),dark=material(0x424b58,.5,.3),gold=material(0xe8b56a,.35,.38),friction=material(0x8e5c39,.05,.85),blue=material(0x55bbeb,.2,.4);
  this.fly=new THREE.Group();this.clutch.add(this.fly);axial(this.fly,.92,.25,dark,-1.0);axial(this.fly,.85,.08,steel,-.835);axial(this.fly,.17,1.1,steel,-1.6);
  for(let i=0;i<12;i++){const a=i*Math.PI/6;box(this.fly,steel,-1,.91*Math.cos(a),.91*Math.sin(a),.26,.12,.12).rotation.x=a;}
  this.disc=new THREE.Group();this.clutch.add(this.disc);axial(this.disc,.77,.10,friction,-.69);axial(this.disc,.48,.15,steel,-.69);axial(this.disc,.15,2.2,blue,.42);
  for(let i=0;i<6;i++){const a=i*Math.PI/3;const spring=mesh(this.disc,new THREE.CylinderGeometry(.065,.065,.23,10),gold,-.59,.36*Math.cos(a),.36*Math.sin(a));spring.rotation.x=a+Math.PI/2;}
  this.pressure=new THREE.Group();this.clutch.add(this.pressure);axial(this.pressure,.84,.17,steel,-.49);const ring=mesh(this.pressure,new THREE.TorusGeometry(.72,.06,8,40),dark,-.35);ring.rotation.y=Math.PI/2;
  for(let i=0;i<12;i++){const a=i*Math.PI/6;const arm=box(this.pressure,gold,-.27,.43*Math.cos(a),.43*Math.sin(a),.075,.55,.085);arm.rotation.x=a;}
  this.bearing=axial(this.clutch,.24,.17,blue,.06);
  const cover=new THREE.MeshStandardMaterial({color:0x91b7d8,transparent:true,opacity:.10,depthWrite:false,side:THREE.DoubleSide});
  const shell=mesh(this.clutch,new THREE.CylinderGeometry(1.04,1.04,1.15,40,1,true),cover,-.45);shell.rotation.z=Math.PI/2;
  this.clutch.add(new THREE.GridHelper(20,20,0x3b4654,0x29323e)).children.at(-1).position.y=-1.2;
  this.last=0;this.a=0;this.b=0;this.mode='road';this.orbit.enabled=false;
  this.resize=new ResizeObserver(()=>{const w=host.clientWidth,h=host.clientHeight;if(!w||!h)return;this.renderer.setSize(w,h,false);for(const c of [this.roadCam,this.clutchCam]){c.aspect=w/h;c.updateProjectionMatrix();}});this.resize.observe(host);
 }
 draw(t,mode,s,control,quality){
  const dt=Math.min(.05,Math.max(0,(t-this.last)/1000));this.last=t;
  if(this.mode!==mode){this.mode=mode;this.orbit.enabled=mode==='clutch';}
  if(this.quality!==quality){this.quality=quality;this.renderer.setPixelRatio(Math.min(devicePixelRatio,quality==='eco'?1:1.6));this.renderer.setSize(this.host.clientWidth,this.host.clientHeight,false);}
  this.a=(this.a+s.w*dt*.12)%(Math.PI*2);this.b=(this.b+s.inputRPM*Math.PI/30*dt*.12)%(Math.PI*2);
  if(mode==='clutch'){
   this.fly.rotation.x=this.a;this.disc.rotation.x=this.b;this.pressure.rotation.x=this.a;this.pressure.position.x=(1-engagement(control.clutch))*.34;this.bearing.position.x=.06-control.clutch*.22;
   this.orbit.update();this.renderer.render(this.clutch,this.clutchCam);return;
  }
  const grade=(ROADS[control.road]||ROADS.flat).grade,wet=control.road==='wet';
  this.roadWorld.rotation.x=Math.atan(grade);this.roadCam.lookAt(1.7,1.7+grade*25,-25);this.asphalt.color.set(wet?0x232f39:0x333b42);this.asphalt.roughness=wet?.30:.85;
  const wrap=(x,m)=>((x%m)+m)%m,span=192,offset=wrap(s.distance,span);
  for(let i=0;i<24;i++){const z=-wrap(i*8-offset,span)+5;this.dummy.position.set(0,.027,z);this.dummy.updateMatrix();this.line.setMatrixAt(i,this.dummy.matrix);for(let j=0;j<2;j++){const k=i*2+j,sign=j?1:-1;this.dummy.position.set(sign*5,.45,z);this.dummy.updateMatrix();this.posts.setMatrixAt(k,this.dummy.matrix);this.dummy.position.set(sign*(10+(i%4)*2),2,z-2);this.dummy.updateMatrix();this.trees.setMatrixAt(k,this.dummy.matrix);}}
  for(const inst of [this.line,this.posts,this.trees]){inst.instanceMatrix.needsUpdate=true;inst.frustumCulled=false;}
  this.renderer.render(this.road,this.roadCam);
 }
 dispose(){this.resize.disconnect();this.orbit.dispose();for(const scene of [this.road,this.clutch]){const gs=new Set(),ms=new Set();scene.traverse(o=>{if(o.geometry)gs.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>ms.add(m));if(o.isInstancedMesh)o.dispose();});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());}this.renderer.dispose();this.renderer.domElement.remove();}
}
