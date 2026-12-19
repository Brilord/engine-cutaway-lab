import React,{useState} from 'react';
import {VEHICLE_PROFILES,HP_KW} from './vehicleProfiles.js';
import {ENGINES} from './engine.js';
import {getSpec,engineTitle} from './consumption.js';
import elantra from './assets/showroom/elantra-n.webp';
import bmw from './assets/showroom/m340i.webp';
import mustang from './assets/showroom/mustang-gt.webp';
import chiron from './assets/showroom/chiron.webp';
import prius from './assets/showroom/prius-le.webp';
import generic from './assets/showroom/engine.webp';
const PHOTOS={'elantra-n':elantra,'m340i':bmw,'mustang-gt':mustang,chiron,'prius-le':prius};
const labels={'elantra-n':'Hyundai Elantra N','m340i':'BMW M340i xDrive','mustang-gt':'Ford Mustang GT','chiron':'Bugatti Chiron','prius-le':'Toyota Prius LE'};
const names={'elantra-n':'2025 · 8-speed DCT','m340i':'2025 · 8-speed automatic','mustang-gt':'2024 · Convertible 10AT','chiron':'Standard · 7-speed DCT','prius-le':'2024 · FWD power split'};
export function Showroom({lab,dialog,onVehicle,onEngine}){
 const [query,setQuery]=useState('');
 const shown=ENGINES.filter(e=>(engineTitle(e)+' '+getSpec(e).fuel+' '+e.layout).toLowerCase().includes(query.trim().toLowerCase()));
 const cards=VEHICLE_PROFILES;
 return <dialog ref={dialog} className="workDialog showroomDialog" aria-label="Vehicle showroom"><div className="dialogHead"><div><h2>Garage</h2><p>Choose a stock vehicle or build your own powertrain.</p></div><button onClick={()=>dialog.current?.close()} aria-label="Close garage">×</button></div><div className="showroomGrid">
 {cards.map(p=>{const engine=ENGINES.find(e=>e.id===p.engineId),spec=getSpec({...engine,customSpec:p.dimensions,vehicleProfile:p}),selected=lab.selectedVehicle?.id===p.id;return <button key={p.id} className={'showroomCard '+(selected?'selected':'')} onClick={()=>onVehicle(p.id)} aria-pressed={selected} aria-label={'Select '+labels[p.id]}><img src={PHOTOS[p.id]} alt={'Illustrative studio rendering of '+labels[p.id]} draggable="false"/>{selected&&<span className="selectedVehicleTag">ACTIVE</span>}<div className="carDetails"><strong>{labels[p.id]}</strong><p>{names[p.id]} · {spec.liters.toFixed(1)} L</p><div className="carFacts"><span>Rated {p.powerSplit?'system':'ICE'}<b>{Math.round((p.powerSplit?.systemKW??p.peakKW)/HP_KW)} hp</b></span><span>Base mass<b>{Math.round(p.mass).toLocaleString()} kg</b></span><span>Drivetrain<b>{p.layout}</b></span><span>{p.topSpeedProxy?'Assumed limit':'Speed limit'}<b>{p.topKmh.toFixed(0)} km/h</b></span></div></div></button>})}
 <button className={'showroomCard '+(!lab.selectedVehicle?'selected':'')} aria-label="Browse generic engines" onClick={()=>{dialog.current?.querySelector('.genericSearch')?.scrollIntoView({block:'nearest',behavior:'instant'});dialog.current?.querySelector('.genericSearch')?.focus();}}><img src={generic} alt="Illustrative cutaway engine on a stand" draggable="false"/>{!lab.selectedVehicle&&<span className="selectedVehicleTag">ACTIVE</span>}<div className="carDetails"><strong>Engine lab</strong><p>{ENGINES.length} representative configurations</p><div className="carFacts"><span>Custom geometry<b>Build & tune</b></span><span>Test mode<b>Drive / shaft</b></span></div></div></button>
 </div><p className="garageCaption">AI-generated studio illustrations, not manufacturer photos. Ratings and mass come from profile data; some speed limits are related-trim assumptions.</p><section className="garageGeneric"><h3>Generic engines</h3><input className="genericSearch" aria-label="Search generic engines" value={query} placeholder="Search displacement, fuel or engine type" onChange={e=>setQuery(e.target.value)}/><div className="genericEngineGrid">{shown.map(e=><button key={e.id} className={!lab.selectedVehicle&&lab.id===e.id?'selected':''} onClick={()=>onEngine(e.id)} aria-label={'Select generic '+engineTitle(e)}><b>{engineTitle(e)}</b><small>{getSpec(e).fuel} · {e.hybrid?'Series hybrid':e.layout}</small></button>)}</div>{!shown.length&&<p className="description">No engines match your search.</p>}</section></dialog>;
}
