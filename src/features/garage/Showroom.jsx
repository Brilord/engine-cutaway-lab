import {getStorage,readJSON,writeJSON} from '../../platform/storage.js';
import React,{useEffect,useRef,useState} from 'react';
import {HP_KW} from '../../core/data/vehicleProfiles.js';
import {engineTitle} from '../../core/sim/consumption.js';
import {CATALOG,CATALOG_BY_KEY,searchCatalog,recentPowertrainKeys} from '../../core/data/powertrainCatalog.js';
import {Icon} from '../engine/EngineControls.jsx';
import {useUi} from '../../ui/UiContext.jsx';
import {closeOnBackdropClick} from '../../ui/dialogUtils.js';
import elantra from '../../assets/showroom/elantra-n.webp';
import bmw from '../../assets/showroom/m340i.webp';
import mustang from '../../assets/showroom/mustang-gt.webp';
import chiron from '../../assets/showroom/chiron.webp';
import prius from '../../assets/showroom/prius-le.webp';
const PHOTOS={'elantra-n':elantra,'m340i':bmw,'mustang-gt':mustang,chiron,'prius-le':prius};
const vehicleDetails={'elantra-n':'2025 · 8-speed DCT','m340i':'2025 · 8-speed automatic','mustang-gt':'2024 · Convertible 10AT','chiron':'Standard · 7-speed DCT','prius-le':'2024 · 6-speed hybrid automatic','gt3-992':'2022 · 7-speed PDK','g70-33t':'2022 · 8-speed automatic','tesla-m3p':'2024 · Dual motor · 1-speed EV','tesla-ms-plaid':'2023 · Tri motor · 1-speed EV','rx7-fd':'2002 · 5-speed manual · 13B twin-turbo','ferrari-812':'2018 · 7-speed F1 DCT · 6.5 V12'};
const families=['All','Inline / single','V / W','Boxer','Hybrid','Rotary','Two-stroke','Heavy duty','Radial'];
const readRecent=()=>{try{return recentPowertrainKeys(readJSON(getStorage(),'engine-lab-recent-powertrains',[]));}catch{return [];}};
const totalEngines=CATALOG.filter(x=>x.kind==='engines').length,totalVehicles=CATALOG.length-totalEngines;
function EngineCard({item,active,onChoose}){
 const {engine,spec}=item;const {t}=useUi();
 const nk='engine.name.'+engine.id,localized=t(nk);
 return <button className={'enginePickerCard '+(active?'selected':'')} onClick={()=>onChoose(item)} aria-pressed={active} aria-label={t('picker.selectEngine',{name:item.name})}>
  <span className="pickerEngineIcon"><Icon name={engine.hybrid?'power':'engine'}/></span><span className="enginePickerText"><b>{localized===nk?item.shortName:localized}</b><small>{spec.liters.toFixed(spec.liters<1?2:1)} L · {spec.fuel} · {spec.cylinders} {engine.rotary?'rotors':'cyl'}</small></span>
  <span className="pickerCardEnd">{active?'✓':'›'}</span>
 </button>;
}
function VehicleCard({item,active,onChoose}){
 const p=item.vehicle;const {t}=useUi();
 return <button className={'showroomCard '+(active?'selected':'')} onClick={()=>onChoose(item)} aria-pressed={active} aria-label={t('picker.selectVehicle',{name:item.name})}>
  {PHOTOS[p.id]?<img src={PHOTOS[p.id]} alt={'Illustrative studio rendering of '+item.name} draggable="false"/>:<span className="showroomPlaceholder"><Icon name="car"/></span>}{active&&<span className="selectedVehicleTag">{t('picker.active')}</span>}
  <div className="carDetails"><strong>{item.name}</strong><p>{vehicleDetails[p.id]} · {p.ev?`${p.evProfile.batteryKWh} kWh`:`${item.spec.liters.toFixed(1)} L`}</p><div className="carFacts"><span>Rated {p.ev?'motor':p.powerSplit?'system':'ICE'}<b>{Math.round((p.powerSplit?.systemKW??p.peakKW)/HP_KW)} hp</b></span><span>Base mass<b>{Math.round(p.mass).toLocaleString()} kg</b></span><span>Drivetrain<b>{p.layout}</b></span><span>{p.topSpeedProxy?'Assumed limit':'Speed limit'}<b>{p.topKmh.toFixed(0)} km/h</b></span></div></div>
 </button>;
}
export function Showroom({lab,dialog,session,onVehicle,onEngine}){
 const {t}=useUi();
 const [query,setQuery]=useState(''),[category,setCategory]=useState('engines'),[family,setFamily]=useState('All'),[recent,setRecent]=useState(readRecent);
 const results=useRef(null),search=useRef(null);
 const activeKey=lab.selectedVehicle?'vehicle:'+lab.selectedVehicle.id:'engine:'+lab.id;
 const currentName=lab.selectedVehicle?CATALOG_BY_KEY.get(activeKey)?.name:engineTitle(lab.engine);
 useEffect(()=>{setQuery('');setFamily('All');setCategory('vehicles');if(results.current)results.current.scrollTop=0;},[session]);
 const shown=searchCatalog(query,category,family);
 const engines=shown.filter(x=>x.kind==='engines'),vehicles=shown.filter(x=>x.kind==='vehicles');
 const choose=item=>{
  const keys=recentPowertrainKeys([item.key,activeKey,...recent]);setRecent(keys);
  writeJSON(getStorage(),'engine-lab-recent-powertrains',keys);
  if(item.kind==='vehicles')onVehicle(item.id);else onEngine(item.id);
 };
 const filter=kind=>{setCategory(kind);setFamily('All');if(results.current)results.current.scrollTop=0;};
 const changeQuery=value=>{setQuery(value);setCategory(value.trim()?'all':'vehicles');setFamily('All');if(results.current)results.current.scrollTop=0;};
 const recentItems=recent.filter(k=>k!==activeKey).map(k=>CATALOG_BY_KEY.get(k)).filter(Boolean);
 const quickRecent=!query.trim()&&family==='All'&&recentItems.length>0;
 return <dialog ref={dialog} className="workDialog showroomDialog powertrainPicker" aria-label={t('picker.title')} onClick={closeOnBackdropClick}>
  <div className="pickerTop">
   <div className="dialogHead"><div><h2>{t('picker.title')}</h2><p>{t('picker.current',{name:''})}<b>{currentName}</b></p></div><button onClick={()=>dialog.current?.close()} aria-label={t('picker.close')}>×</button></div>
   <div className="pickerSearch"><Icon name="search"/><input ref={search} type="search" aria-label={t('picker.search')} placeholder={t('picker.placeholder')} value={query} onChange={e=>changeQuery(e.target.value)}/>{query&&<button aria-label={t('picker.clear')} onClick={()=>{changeQuery('');search.current?.focus();}}>×</button>}</div>
   <div className="pickerTabs" role="group" aria-label="Powertrain category">{[['vehicles','picker.vehicles',totalVehicles],['engines','picker.engines',totalEngines],['all','picker.all',CATALOG.length]].map(([key,labelKey,count])=><button key={key} aria-pressed={category===key} onClick={()=>filter(key)}><Icon name={key==='vehicles'?'car':key==='engines'?'engine':'layers'}/><span>{t(labelKey)}</span><small>{count}</small></button>)}</div>
   {category==='engines'&&!query.trim()&&<div className="pickerFamilies" role="group" aria-label={t('picker.families')}>{families.map(f=><button key={f} aria-pressed={family===f} onClick={()=>{setFamily(f);if(results.current)results.current.scrollTop=0;}}>{t('picker.family.'+f)}</button>)}</div>}
   {lab.ignition&&<p className="pickerResetNote">{t('picker.resetNote')}</p>}
  </div>
  <div className="pickerResults" ref={results}>
   {quickRecent&&<section className="pickerRecent" aria-label={t('picker.recent')}><h3>{t('picker.recent')}</h3><div>{recentItems.map(item=><button onClick={()=>choose(item)} key={item.key} aria-label={t('picker.switchBack',{name:item.name})}><Icon name={item.kind==='vehicles'?'car':'engine'}/><span>{item.shortName}</span><span>›</span></button>)}</div></section>}
   <div className="pickerResultCount" role="status">{shown.length===1?t('picker.match'):t('picker.matches',{n:shown.length})}</div>
   {engines.length>0&&<section aria-label={t('picker.engineConfigs')}><h3>{t('picker.engineConfigs')}</h3><div className="enginePickerGrid">{engines.map(item=><EngineCard key={item.key} item={item} active={activeKey===item.key} onChoose={choose}/>)}</div></section>}
   {vehicles.length>0&&<section aria-label={t('picker.stockVehicles')}><h3>{t('picker.stockVehicles')}</h3><div className="showroomGrid">{vehicles.map(item=><VehicleCard key={item.key} item={item} active={activeKey===item.key} onChoose={choose}/>)}</div><p className="garageCaption">{t('picker.caption')}</p></section>}
   {shown.length===0&&<div className="pickerEmpty"><Icon name="search"/><b>{t('picker.empty')}</b><p>{t('picker.emptyHint')}</p><button onClick={()=>{setQuery('');filter('all');}}>{t('picker.showAll',{n:CATALOG.length})}</button></div>}
  </div>
 </dialog>;
}
