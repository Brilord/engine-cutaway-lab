import {ENGINES} from '../engine/engine.js';
import {VEHICLE_PROFILES,EV_VEHICLE_PROFILES,vehicleEngine} from './vehicleProfiles.js';
import {engineTitle,getSpec} from '../sim/consumption.js';

const words=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve'];
export function engineFamily(e){
 if(e.ev)return 'Electric';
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
  e.rotary?'wankel rotary '+n+' rotor':'',e.hybrid?'hybrid electric series':'',e.ev?'electric ev battery pure electric '+(s.evProfile?.batteryKWh||0)+' kwh single speed direct drive':'',
  e.searchWords||'',
  /^f1_/.test(e.id)?'formula 1 f1 grand prix race motorsport':'' ,e.boxer?'boxer flat 6 flat-6 horizontal opposed porsche subaru burble':'' ,/^bike_/.test(e.id)?'motorcycle motorbike bike two-wheeler':'' ].join(' ');
};
const VEHICLE_LABELS={'elantra-n':'Hyundai Elantra N','m340i':'BMW M340i xDrive','mustang-gt':'Ford Mustang GT',chiron:'Bugatti Chiron','prius-le':'Toyota Prius LE','gt3-992':'Porsche 911 GT3','g70-33t':'Genesis G70 3.3T','tesla-m3p':'Tesla Model 3 Performance','tesla-ms-plaid':'Tesla Model S Plaid',
 'rx7-fd':'Mazda RX-7 Spirit R','ferrari-812':'Ferrari 812 Superfast'};
const vehicleCatalogItem=p=>{const engine=vehicleEngine(p),spec=getSpec(engine);return {key:'vehicle:'+p.id,id:p.id,kind:'vehicles',name:VEHICLE_LABELS[p.id]||p.name,shortName:VEHICLE_LABELS[p.id]||p.name,vehicle:p,engine,spec,search:[p.name,VEHICLE_LABELS[p.id],p.id,p.layout,spec.fuel,engineSearch(engine),p.ev?spec.evProfile?.batteryKWh+' kwh electric ev tesla':spec.liters.toFixed(1)+' L'].join(' ')};};
export const CATALOG=[
 ...ENGINES.map(e=>({key:'engine:'+e.id,id:e.id,kind:'engines',name:engineTitle(e),shortName:e.name,engine:e,family:engineFamily(e),spec:getSpec(e),search:engineSearch(e)})),
 ...[...VEHICLE_PROFILES,...EV_VEHICLE_PROFILES].map(vehicleCatalogItem)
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
// v3.7.0 one-tap quick switch: cycle the seven stock vehicles in catalog order.
export const STOCK_VEHICLE_IDS=[...VEHICLE_PROFILES,...EV_VEHICLE_PROFILES].map(p=>p.id);
export function nextStockVehicleId(currentId=null){
 const ids=STOCK_VEHICLE_IDS;
 const i=ids.indexOf(currentId);
 return i<0?ids[0]:ids[(i+1)%ids.length];
}
// Short label for the bottom engine chip ("Porsche 911 GT3" -> "911 GT3").
export function compactPowertrainName(name=''){
 return String(name||'').replace(/^(?:\d{4}\s+)?(?:Hyundai|BMW|Ford|Bugatti|Toyota|Porsche|Genesis|Tesla|Mazda|Ferrari)\s+/,'');
}
export function vehicleChipName(idOrProfile){
 const id=typeof idOrProfile==='string'?idOrProfile:idOrProfile?.id;
 const item=CATALOG_BY_KEY.get('vehicle:'+id);
 return compactPowertrainName(item?.name||idOrProfile?.name||'');
}
// Short label for the bottom engine chip on generic engines.
const ENGINE_CHIP_NAMES={single:'Single cyl',i2:'Inline twin',i3:'Inline 3',i4:'Inline 4',i5:'Inline 5',i6:'Inline 6',v6:'V6',v8c:'V8',v8f:'V8 flat',diesel4:'I4 diesel',diesel6:'I6 diesel',ethanol4:'I4 E100',lpg4:'I4 LPG',boxer4:'Boxer 4',boxer6:'Boxer 6',v10:'V10',v12:'V12',w16:'W16',rotary:'Rotary',two250:'2-stroke',truck13:'Truck I6',marine100:'Marine I6',radial9:'Radial 9',hydrogen4:'H2 I4',f1_v10:'F1 V10',f1_v6t:'F1 V6T hybrid',bike_i4:'Superbike I4',bike_vtwin:'Sport V-twin',bike_i3:'CP3 triple',flat6:'Flat-6',diesel_i6_30:'3.0 I6 diesel',v12_tt:'Twin-turbo V12',v8_sc:'Supercharged V8',i5_turbo:'I5 turbo',vr6_32:'VR6 3.2'};
export function engineChipName(engine){return ENGINE_CHIP_NAMES[engine?.id]||engine?.name||'';}
