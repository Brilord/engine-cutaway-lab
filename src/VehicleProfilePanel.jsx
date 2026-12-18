import React,{useState} from 'react';
import {VEHICLE_PROFILES,HP_KW} from './vehicleProfiles.js';
import {runVehicleBenchmark} from './vehicleBenchmark.js';
import {vehicleSpec} from './vehicle.js';
function Metric({label,value}){return <div><small>{label}</small><b>{value}</b></div>;}
const kg=n=>Math.round(n).toLocaleString('en-US')+' kg';
export function VehicleProfilePanel({lab}){
 const {selectedVehicle,selectVehicle,spec,engine,tune,setTune,vehicle}=lab,p=selectedVehicle;
 const [result,setResult]=useState(null);
 const payload=tune.payloadKg||0,v=vehicleSpec(spec,engine.hybrid,payload);
 const shown=result?.id===p?.id&&result?.payload===payload?result.data:null;
 return <section className="vehicleProfilePanel" aria-label="Real vehicle profiles">
 <label className="label">Vehicle configuration<select aria-label="Vehicle configuration" value={p?.id||''} onChange={e=>{setResult(null);selectVehicle(e.target.value);}}><option value="">Generic engine lab</option>{VEHICLE_PROFILES.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select></label>
 {p&&<><div className="panelTitle"><span>VEHICLE SPECIFICATION</span><span>STOCK MODEL</span></div>
 <div className="consoleMetrics"><Metric label="BASE MASS" value={kg(p.mass)}/><Metric label="TOTAL MASS" value={kg(v.mass)}/><Metric label="DRIVETRAIN" value={p.layout}/><Metric label="RATED ICE POWER" value={Math.round(p.peakKW/HP_KW)+' hp'}/><Metric label="RATED ICE TORQUE" value={Math.round(p.peakNm)+' Nm'}/><Metric label="WHEELBASE" value={p.wheelbase.toFixed(3)+' m'}/>{p.powerSplit&&<Metric label="COMBINED RATING" value={Math.round(p.powerSplit.systemKW/HP_KW)+' hp'}/>}<Metric label="CdA" value={p.cdA.toFixed(2)+' m²'}/>{p.topKmh&&<Metric label="PUBLISHED SPEED LIMIT" value={p.topKmh+" km/h"}/>}<Metric label="TIRE RADIUS*" value={(p.radius*100).toFixed(1)+' cm'}/></div>
 <p className="consoleNote">{p.massBasis}. Tire: {p.tire}. {p.cdALabel}. *Radius derived from nominal tire dimensions, not measured loaded radius.</p>
 <label className="benchRange">Driver / cargo mass <b>{kg(payload)}</b><input aria-label="Driver and cargo mass" type="range" min="0" max="500" step="5" disabled={vehicle.speed>.1} value={payload} onChange={e=>setTune(t=>({...t,payloadKg:+e.target.value}))}/></label>
 <div className="panelTitle"><span>ACCELERATION BENCHMARK</span><span>{p.benchmark.label}</span></div>
 <div className="consoleMetrics"><Metric label="REFERENCE" value={p.benchmark.seconds.toFixed(2)+' s'}/><Metric label="SIMULATED" value={shown?(shown.seconds==null?'Not reached':shown.seconds.toFixed(2)+' s'):'—'}/><Metric label="TIME ERROR" value={shown?.errorPercent!=null?(shown.errorPercent>=0?'+':'')+shown.errorPercent.toFixed(1)+'%':'—'}/></div>
 <button type="button" className="wide selected" onClick={()=>setResult({id:p.id,payload,data:runVehicleBenchmark(p,payload)})}>Run stock acceleration test</button>
 {shown&&<div className="cyclePlot"><svg viewBox="0 0 300 105" role="img" aria-label="Simulated launch speed over time"><path d="M28 8V85H290 M28 8H290 M28 46H290" stroke="#445362" fill="none"/><polyline fill="none" stroke="#ffad6c" strokeWidth="2" points={shown.points.map(x=>[28+262*x.time/Math.max(.1,shown.points.at(-1).time),85-77*x.speed/p.benchmark.speed].join(',')).join(' ')}/><text x="29" y="100" fill="#b8c4d1" fontSize="9">0 s</text><text x="290" y="100" textAnchor="end" fill="#b8c4d1" fontSize="9">{shown.points.at(-1).time.toFixed(2)} s</text><text x="0" y="12" fill="#b8c4d1" fontSize="8">{Math.round(p.benchmark.speed)}</text></svg></div>}
 <p className="consoleNote"><a href={p.benchmark.url} target="_blank" rel="noreferrer">Reference: {p.benchmark.basis}</a>. Stock benchmark uses dry level road, warm engine, full throttle, selected load and no rollout; real tests may use launch control, different tires, rollout or different mass. Error is a comparison, not a validated accuracy rating.</p>
 <details className="vehicleSources"><summary>Specifications & model assumptions</summary><ul>{p.sources.map(([label,url])=><li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}</ul><p className="consoleNote">{p.transmission.ratioBasis}. Torque curve between rated points, shift timing, redline assumptions, tire grip, CG height, efficiency and boost response are estimated. {p.note||''}</p></details></>}
 {!p&&<p className="consoleNote">Choose a vehicle to load its documented mass, stock engine and transmission. Generic engines remain available below.</p>}
 </section>;
}
