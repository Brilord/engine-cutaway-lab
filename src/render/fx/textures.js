// Module: render/fx/textures — procedural canvas textures (glow, flame, smoke, spark), generated once and cached.
import * as THREE from 'three';
const TAU=Math.PI*2;
export const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
export const lerp=(a,b,t)=>a+(b-a)*t;
// ---------- procedural textures (generated once, cached) ----------
function hash2(x,y){const s=Math.sin(x*127.1+y*311.7)*43758.5453;return s-Math.floor(s);}
function vnoise(x,y){
 const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
 const a=hash2(xi,yi),b=hash2(xi+1,yi),c=hash2(xi,yi+1),d=hash2(xi+1,yi+1);
 return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
function fbm(x,y,oct=3){let s=0,a=.5,f=1,n=0;for(let i=0;i<oct;i++){s+=a*vnoise(x*f,y*f);n+=a;f*=2.08;a*=.5;}return s/n;}
function pixelTexture(size,fn){
 const c=document.createElement('canvas');c.width=c.height=size;
 const ctx=c.getContext('2d');const img=ctx.createImageData(size,size);const d=img.data;
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size*2-1,v=(y+.5)/size*2-1,[r,g,b,a]=fn(u,v);
  const i=(y*size+x)*4;
  d[i]=Math.round(clamp(r,0,1)*255);d[i+1]=Math.round(clamp(g,0,1)*255);d[i+2]=Math.round(clamp(b,0,1)*255);d[i+3]=Math.round(clamp(a,0,1)*255);
 }
 ctx.putImageData(img,0,0);
 const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.NoColorSpace;t.minFilter=THREE.LinearFilter;t.magFilter=THREE.LinearFilter;t.generateMipmaps=false;
 return t;
}
let TEX=null;
export function getTextures(){
 if(TEX)return TEX;
 const glow=pixelTexture(128,(u,v)=>{const r=Math.hypot(u,v);return [1,1,1,Math.pow(clamp(1-r,0,1),2.4)];});
 const flame=pixelTexture(128,(u,v)=>{const r=Math.hypot(u,v),n=fbm(u*2.3+3.1,v*2.3+7.7,3);const core=clamp(1-r*1.02,0,1);return [1,1,1,clamp(Math.pow(core,1.25)*(.6+.65*n),0,1)];});
 const smoke=pixelTexture(256,(u,v)=>{
  const r=Math.hypot(u,v),n=fbm(u*2.1+11.3,v*2.1+4.6,4),edge=clamp((1-r)*2.3,0,1);
  const a=clamp(edge*edge*(.45+.7*n),0,1);
  const lum=clamp(.6+.55*(n-.5)+.18*(1-v)*.5,.35,1);
  return [lum,lum,lum,a];
 });
 const spark=pixelTexture(64,(u,v)=>{
  const r=Math.hypot(u,v);const dot=Math.pow(clamp(1-r,0,1),4);
  const streak=.95*Math.exp(-Math.abs(u)*30)*Math.pow(clamp(1-Math.abs(v),0,1),2)+.95*Math.exp(-Math.abs(v)*30)*Math.pow(clamp(1-Math.abs(u),0,1),2);
  return [1,1,1,clamp(dot+streak,0,1)];
 });
 TEX={glow,flame,smoke,spark};
 return TEX;
}
// v3.20.0: release the cached GPU textures on full scene dispose so a reload does not leak them.
export function disposeTextures(){if(!TEX)return;for(const t of Object.values(TEX))try{t.dispose();}catch{}TEX=null;}
export function linear(fx,hex){
 let c=fx.colorCache[hex];
 if(!c){const col=new THREE.Color(hex);c=[col.r,col.g,col.b];fx.colorCache[hex]=c;}
 return c;
}
