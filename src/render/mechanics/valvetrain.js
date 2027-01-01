// Module: render/mechanics/valvetrain — DOHC camshafts, springs, lifters and retainers (per cylinder).
import * as THREE from 'three';
import {mesh,axial,TAU} from './partKit.js';

export function makeSpringGeometry(){
 const pts=[],turns=4.4,N=64,rad=.062,h=.26;
 for(let i=0;i<=N;i++){const t=i/N,a=t*TAU*turns;pts.push(new THREE.Vector3(Math.cos(a)*rad,t*h,Math.sin(a)*rad));}
 return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),56,.013,6,false);
}

// Adds the intake/exhaust valve spring, retainer, lifter and cam lobe for one cylinder.
export function addValvetrain(cd,part,mats,g,springMat,copper){
 const g0=part.group;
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
