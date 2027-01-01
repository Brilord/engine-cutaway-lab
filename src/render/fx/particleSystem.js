// Module: render/fx/particleSystem — additive / soft point-sprite buffers (position, size, rotation, alpha, colour).
import * as THREE from 'three';

// ---------- additive / soft point-sprite system ----------
const PT_VERT=`attribute float aSize;attribute float aRot;attribute float aAlpha;attribute vec3 aColor;uniform float uScale;varying float vRot;varying float vAlpha;varying vec3 vColor;void main(){vec4 mv=modelViewMatrix*vec4(position,1.0);gl_Position=projectionMatrix*mv;float d=max(0.25,-mv.z);gl_PointSize=clamp(aSize*uScale/d,0.0,900.0);vRot=aRot;vAlpha=aAlpha;vColor=aColor;if(aAlpha<=0.0||aSize<=0.0)gl_Position=vec4(2.0,2.0,2.0,1.0);}`;
const PT_FRAG=`uniform sampler2D uMap;varying float vRot;varying float vAlpha;varying vec3 vColor;void main(){vec2 p=gl_PointCoord-0.5;float c=cos(vRot),s=sin(vRot);vec2 uv=vec2(p.x*c-p.y*s,p.x*s+p.y*c)+0.5;if(uv.x<0.0||uv.x>1.0||uv.y<0.0||uv.y>1.0)discard;vec4 t=texture2D(uMap,uv);float a=t.a*vAlpha;if(a<0.004)discard;gl_FragColor=vec4(vColor*t.rgb,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
export function pointsSystem(count,texture,blending,renderOrder){
 const geo=new THREE.BufferGeometry();
 const position=new Float32Array(count*3),aSize=new Float32Array(count),aRot=new Float32Array(count),aAlpha=new Float32Array(count),aColor=new Float32Array(count*3);
 geo.setAttribute('position',new THREE.BufferAttribute(position,3).setUsage(THREE.DynamicDrawUsage));
 geo.setAttribute('aSize',new THREE.BufferAttribute(aSize,1).setUsage(THREE.DynamicDrawUsage));
 geo.setAttribute('aRot',new THREE.BufferAttribute(aRot,1).setUsage(THREE.DynamicDrawUsage));
 geo.setAttribute('aAlpha',new THREE.BufferAttribute(aAlpha,1).setUsage(THREE.DynamicDrawUsage));
 geo.setAttribute('aColor',new THREE.BufferAttribute(aColor,3).setUsage(THREE.DynamicDrawUsage));
 const material=new THREE.ShaderMaterial({uniforms:{uMap:{value:texture},uScale:{value:700}},vertexShader:PT_VERT,fragmentShader:PT_FRAG,transparent:true,depthWrite:false,depthTest:true,blending});
 const points=new THREE.Points(geo,material);points.frustumCulled=false;points.renderOrder=renderOrder;
 return {geo,position,aSize,aRot,aAlpha,aColor,material,points,count};
}
export function flush(sys){
 sys.geo.attributes.position.needsUpdate=true;sys.geo.attributes.aSize.needsUpdate=true;sys.geo.attributes.aRot.needsUpdate=true;sys.geo.attributes.aAlpha.needsUpdate=true;sys.geo.attributes.aColor.needsUpdate=true;
}
export function hideSlot(sys,i){
 sys.aSize[i]=0;sys.aAlpha[i]=0;
}
export function writeSlot(sys,i,x,y,z,size,rot,alpha,r,g,b){
 const p=i*3;
 sys.position[p]=x;sys.position[p+1]=y;sys.position[p+2]=z;
 sys.aSize[i]=size;sys.aRot[i]=rot;sys.aAlpha[i]=alpha;
 sys.aColor[p]=r;sys.aColor[p+1]=g;sys.aColor[p+2]=b;
}
// ---------- cylinder-local → engine-root coordinates ----------
export function cylWorld(c,y,z,out){
 const a=c.angle||0,ca=Math.cos(a),sa=Math.sin(a);
 out[0]=c.x;out[1]=y*ca-z*sa;out[2]=y*sa+z*ca;return out;
}
export function disposeSystem(sys){try{sys.geo?.dispose?.();sys.material?.dispose?.();}catch{}}
