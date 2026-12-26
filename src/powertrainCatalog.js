import {ENGINES} from './engine.js';
import {VEHICLE_PROFILES} from './vehicleProfiles.js';
import {engineTitle,getSpec} from './consumption.js';

const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
export function engineFamily(e){
 if(e.hybrid)return 'Hybrid';
 if(e.rotary)return 'Rotary';
 if(e.radial)return 'Radial';
 if(e.twoStroke)return 'Two-stroke';
 if(e.id==='truck13'||e.id==='marine100')return 'Heavy duty';
 if(e.layout.startsWith('Opposed'))return 'Boxer';
 if(e.w||e.bankAngle)return 'V / W';
 return 'Inline / single';
}
const normalize=s=>String(s).toLowerCase().replace(/[^a-z0-9.]+/g,' ').trim();
const compact=s=>normalize(s).replace(/\s+/g,'');
const engineSearch=e=>{
 const s=getSpec(e),n=e.order.length,f=engineFamily(e),inline=!e.bankAngle&&!e.rotary&&!e.radial;
 return [engineTitle(e),e.id,e.name,e.layout,s.fuel,f,s.liters.toFixed(1)+' l',Math.round(s.cc)+' cc',
  engineTitle(e).split(' · ')[0].replace(/\s+/g,''),n+' cylinder',words[n]+' cylinder',
  inline?'inline '+n+' i'+n+' '+words[n]+' cylinder':'',
  e.w?'w'+n:e.bankAngle&&f!=='Boxer'?'v'+n:'',
  f==='Boxer'?'flat '+n+' boxer '+n+' flat'+n:'',
  e.rotary?'wankel rotary '+n+' rotor':'',e.hybrid?'hybrid electric series':'' ].join(' ');
};
const VEHICLE_LABELS={'elantra-n':'Hyundai Elantra N','m340i':'BMW M340i xDrive','mustang-gt':'Ford Mustang GT',chiron:'Bugatti Chiron','prius-le':'Toyota Prius LE','gt3-992':'Porsche 911 GT3','g70-33t':'Genesis G70 3.3T'};
export const CATALOG=[
 ...ENGINES.map(e=>({key:'engine:'+e.id,id:e.id,kind:'engines',name:engineTitle(e),shortName:e.name,engine:e,family:engineFamily(e),spec:getSpec(e),search:engineSearch(e)})),
 ...VEHICLE_PROFILES.map(p=>{const e=ENGINES.find(x=>x.id===p.engineId),spec=getSpec({...e,customSpec:p.dimensions,vehicleProfile:p});return {key:'vehicle:'+p.id,id:p.id,kind:'vehicles',name:VEHICLE_LABELS[p.id]||p.name,shortName:VEHICLE_LABELS[p.id]||p.name,vehicle:p,spec,search:[p.name,VEHICLE_LABELS[p.id],p.id,p.layout,spec.fuel,engineSearch(e),spec.liters.toFixed(1)+' L'].join(' ')};})
];
export const CATALOG_BY_KEY=new Map(CATALOG.map(item=>[item.key,item]));
export function searchCatalog(query='',kind='all',family='All'){
 const q=normalize(query),tokens=q.split(' ').filter(Boolean);
 return CATALOG.filter(item=>{
  if(kind!=='all'&&item.kind!==kind)return false;
  if(family!=='All'&&item.kind==='engines'&&item.family!==family)return false;
  if(!tokens.length)return true;
  const hay=normalize(item.search),joined=compact(item.search);
  return tokens.every(token=>hay.includes(token))||joined.includes(compact(q));
 });
}
export function recentPowertrainKeys(raw){
 return Array.isArray(raw)?[...new Set(raw.filter(k=>CATALOG_BY_KEY.has(k)))].slice(0,4):[];
}
