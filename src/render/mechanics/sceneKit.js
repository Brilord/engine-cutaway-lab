// Module: render/mechanics/sceneKit — shared scene-graph helpers for EngineScene (mesh/axial/bar/disposeTree).
import * as THREE from 'three';
export const Y=new THREE.Vector3(0,1,0), X=new THREE.Vector3(1,0,0);
export function mesh(g,m,parent,x=0,y=0,z=0){const obj=new THREE.Mesh(g,m);obj.position.set(x,y,z);parent.add(obj);return obj;}
export function axial(parent,r,length,mat,x,y,z){const o=mesh(new THREE.CylinderGeometry(r,r,length,40),mat,parent,x,y,z);o.quaternion.setFromUnitVectors(Y,X);return o;}
export function bar(parent,a,b,r,mat){const o=mesh(new THREE.CylinderGeometry(r,r,1,16),mat,parent);positionBar(o,a,b);return o;}
export function positionBar(o,a,b){const d=new THREE.Vector3().subVectors(b,a);o.position.copy(a).add(b).multiplyScalar(.5);o.quaternion.setFromUnitVectors(Y,d.clone().normalize());o.scale.y=d.length();}
export function disposeTree(root){const geos=new Set(),mats=new Set(),tex=new Set();root.traverse(o=>{if(o.geometry)geos.add(o.geometry);if(o.material)(Array.isArray(o.material)?o.material:[o.material]).forEach(m=>{mats.add(m);for(const k of ['map','emissiveMap','alphaMap','normalMap','roughnessMap']){if(m&&m[k]&&m[k].isTexture)tex.add(m[k]);}});});geos.forEach(g=>g.dispose());tex.forEach(t=>t.dispose());mats.forEach(m=>m.dispose());}
