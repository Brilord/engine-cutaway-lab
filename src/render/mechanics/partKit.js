// Module: render/mechanics/partKit — shared mesh helpers for the concrete mechanical detail builders.
import * as THREE from 'three';
export const TAU=Math.PI*2;
export function mesh(parent,geo,mat,x=0,y=0,z=0){const o=new THREE.Mesh(geo,mat);o.position.set(x,y,z);parent.add(o);return o;}
export function axial(parent,geo,mat,x=0,y=0,z=0){const o=mesh(parent,geo,mat,x,y,z);o.rotation.z=-Math.PI/2;return o;}
