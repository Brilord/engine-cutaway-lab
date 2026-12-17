import {mkdirSync,writeFileSync} from 'node:fs';
import {deflateSync} from 'node:zlib';
const table=Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function chunk(type,data){const t=Buffer.from(type),body=Buffer.concat([t,data]);let c=0xffffffff;for(const b of body)c=table[(c^b)&255]^(c>>>8);const out=Buffer.alloc(12+data.length);out.writeUInt32BE(data.length);body.copy(out,4);out.writeUInt32BE((c^0xffffffff)>>>0,8+data.length);return out;}
function icon(n){const raw=Buffer.alloc((n*3+1)*n);for(let y=0;y<n;y++)for(let x=0;x<n;x++){const u=x/n,v=y/n;let color=[12,17,24];const rect=(x1,y1,x2,y2)=>u>=x1&&u<=x2&&v>=y1&&v<=y2;
 if(rect(.24,.19,.76,.25)||rect(.24,.25,.29,.60)||rect(.71,.25,.76,.60))color=[73,94,114];
 if(rect(.32,.28,.68,.43))color=[220,230,238];
 if(rect(.32,.31,.68,.33)||rect(.32,.36,.68,.38))color=[80,94,109];
 if(rect(.46,.42,.54,.68))color=[217,226,235];
 const d=Math.hypot(u-.50,v-.71);if(d<.14)color=[255,145,72];if(d<.06)color=[43,55,68];if(rect(.27,.83,.73,.86))color=[73,94,114];
 const o=y*(n*3+1)+1+x*3;raw[o]=color[0];raw[o+1]=color[1];raw[o+2]=color[2];}
 const hdr=Buffer.alloc(13);hdr.writeUInt32BE(n,0);hdr.writeUInt32BE(n,4);hdr[8]=8;hdr[9]=2;return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',deflateSync(raw)),chunk('IEND',Buffer.alloc(0))]);}
mkdirSync('public/icons',{recursive:true});for(const n of [192,512])writeFileSync('public/icons/icon-'+n+'.png',icon(n));
