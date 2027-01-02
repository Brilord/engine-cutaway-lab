// v4.2.0 cooling / thermal overlay stage for EngineScene.
// Draws a cutaway coolant circuit (hot outlet hose → radiator core + fan → cold return hose),
// a water-jacket tint ring around every cylinder and glowing exhaust headers. Every colour,
// glow and flow speed is driven by the pure thermalViewModel() from the live cooling solver.
import * as THREE from 'three';
import {mesh,disposeTree} from '../mechanics/sceneKit.js';
import {cylinders} from '../../core/engine/engine.js';
const TAU=Math.PI*2;
const tube=(parent,points,r,mat)=>{const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));mesh(new THREE.TubeGeometry(curve,36,r,8,false),mat,parent);return curve;};
const basic=(color)=>new THREE.MeshStandardMaterial({color,metalness:.35,roughness:.35,emissive:new THREE.Color(color),emissiveIntensity:.2});
export function buildThermalStage(root,engine,span){
 const group=new THREE.Group();group.name='thermalStage';group.visible=false;root.add(group);
 const x=-Math.max(1.1,span/2+1.05),y=1.05;
 const radMat=basic(0x3b6f8f),hotMat=basic(0xff7a4f),coldMat=basic(0x43b7ff),jacketMat=basic(0xf2b24a),exhaustMat=basic(0xff8a4c);
 const steel=new THREE.MeshStandardMaterial({color:0x93a5b8,metalness:.7,roughness:.3});
 // radiator core + fins + shroud
 mesh(new THREE.BoxGeometry(.20,1.22,1.06),radMat,group,x,y,-.32);
 for(let i=0;i<11;i++)mesh(new THREE.BoxGeometry(.24,.022,1.04),steel,group,x,y-.52+i*.104,-.32);
 // fan behind the radiator (axis along X)
 const fan=new THREE.Group();fan.position.set(x-.24,y,-.32);group.add(fan);
 for(let i=0;i<5;i++){const a=i*TAU/5,blade=mesh(new THREE.BoxGeometry(.06,.44,.11),steel,fan,0,.21*Math.cos(a),.21*Math.sin(a));blade.rotation.x=a+.3;}
 // coolant circuit: hot outlet from the block to the radiator top, cold return to the block bottom
 const hotCurve=tube(group,[[x,y+.50,-.32],[x+.35,y+.95,-.55],[.55,1.85,-.62],[-.2,1.72,-.55]],.062,hotMat);
 const coldCurve=tube(group,[[x,y-.52,-.32],[x+.45,y-.86,-.60],[.4,.22,-.78],[-.2,.35,-.72]],.062,coldMat);
 // water jacket rings around every cylinder (horizontally-opposed banks get rings at ±Z)
 const jacketRings=[],cs=cylinders(engine);
 for(const c of cs){
  const ring=mesh(new THREE.TorusGeometry(.47,.055,10,36),jacketMat,group);
  if(engine.boxer)ring.position.set(c.x,y,c.bank>.5?.86:-.86);
  else{ring.position.set(c.x,1.12,0);ring.rotation.x=Math.PI/2;}
  jacketRings.push(ring);
 }
 // translucent water jacket sleeve around the block centre
 const jacketShell=mesh(new THREE.BoxGeometry(Math.max(1.4,span+.5),1.06,.92),new THREE.MeshBasicMaterial({color:0xffb347,transparent:true,opacity:.10,depthWrite:false}),group,0,1.1,0);
 // exhaust headers glow (two rails along the engine)
 const exhaustMats=[basic(0xff8a4c),basic(0xff8a4c)];
 tube(group,[[span/2*.7,1.65,-.45],[.3,1.45,-.62],[x*.45,1.35,-.7]],.052,exhaustMats[0]);
 tube(group,[[span/2*.7,1.62,.45],[.3,1.42,.62],[x*.45,1.32,.7]],.052,exhaustMats[1]);
 // moving flow particles along both hoses
 const dots=[];const hotDotMat=new THREE.MeshBasicMaterial({color:0xffb08a}),coldDotMat=new THREE.MeshBasicMaterial({color:0x8fe1ff});
 for(let i=0;i<7;i++)dots.push({curve:hotCurve,mesh:mesh(new THREE.SphereGeometry(.07,10,8),hotDotMat,group),offset:i/7,hot:true});
 for(let i=0;i<7;i++)dots.push({curve:coldCurve,mesh:mesh(new THREE.SphereGeometry(.07,10,8),coldDotMat,group),offset:i/7,hot:false});
 return {group,radMat,hotMat,coldMat,jacketMat,jacketShell,exhaustMats,dots,fan,fanAngle:0,phase:0,rings:jacketRings};
}
export function updateThermalStage(stage,view,dt){
 if(!stage||!view)return;
 const h=Math.max(0,Math.min(.1,dt||0));
 // Coolant circuit colours follow the live temperatures; emissive brightness follows heat rejection.
 stage.hotMat.color.set(view.coolantHex);stage.hotMat.emissive.set(view.coolantHex);stage.hotMat.emissiveIntensity=.35+view.coolantHeat*.9;
 stage.coldMat.color.set(view.radiatorOutletHex);stage.coldMat.emissive.set(view.radiatorOutletHex);stage.coldMat.emissiveIntensity=.25+view.coolantHeat*.5;
 stage.radMat.color.set(view.radiatorOutletHex);stage.radMat.emissive.set(view.radiatorOutletHex);
 const rejection=view.heatKW>0?Math.min(1,view.rejectedKW/Math.max(.5,view.heatKW)):0;
 stage.radMat.emissiveIntensity=.15+rejection*.75;
 stage.jacketMat.color.set(view.blockHex);stage.jacketMat.emissive.set(view.blockHex);stage.jacketMat.emissiveIntensity=.25+view.jacketHeat*1.25;
 stage.jacketShell.material.color.set(view.blockHex);stage.jacketShell.material.opacity=.07+view.jacketHeat*.2;
 for(const m of stage.exhaustMats){m.color.set(view.exhaustHex);m.emissive.set(view.exhaustHex);m.emissiveIntensity=.15+view.exhaustHeat*1.6;}
 stage.fanAngle+=h*view.fanSpeed*30;stage.fan.rotation.x=stage.fanAngle;
 stage.phase=(stage.phase+h*(.08+view.flowSpeed*.32))%1;
 for(const d of stage.dots){
  const p=d.curve.getPointAt((stage.phase+d.offset)%1);
  d.mesh.position.copy(p);d.mesh.visible=view.flow>.01||view.running;
 }
}
export function setThermalStageVisible(stage,visible){if(stage?.group)stage.group.visible=!!visible;}
export function disposeThermalStage(stage){if(!stage?.group)return;stage.group.parent?.remove(stage.group);disposeTree(stage.group);}
