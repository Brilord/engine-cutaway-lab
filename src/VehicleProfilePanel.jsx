import React,{useState} from 'react';
import {VEHICLE_PROFILES,HP_KW} from './vehicleProfiles.js';
import {runVehicleSuite} from './vehicleBenchmark.js';
import {vehicleSpec} from './vehicle.js';
function Metric({label,value}){return <div><small>{label}</small><b>{value}</b></div>;}
const kg=n=>Math.round(n).toLocaleString('en-US')+' kg';
const seconds=n=>n==null?'Not reached':n.toFixed(2)+' s';
const percent=n=>n==null?'—':(n>=0?'+':'')+n.toFixed(1)+'%';
const Source=({href,children})=><a href={href} target="_blank" rel="noreferrer">{children}</a>;
function SuiteResults({p,result}){
 const c=p.calibration,b=result.braking,f=result.cruise,d=result.dyno;
 return <>
 {result.checkpoints.length>0&&<><div className="panelTitle"><span>EXTRA ACCELERATION CHECKS</span><span>FIT / COMPARISON</span></div><div className="vehicleCompare">{result.checkpoints.map(x=><div key={x.label}><b>{x.label}{x.fit?" · fit":""}</b><span>{seconds(x.seconds)} ref.</span><span>{seconds(x.simulated)} sim.</span><span>{x.simulated==null?'—':percent(100*(x.simulated/x.seconds-1))}</span></div>)}</div></>}
 <div className="panelTitle"><span>TOP SPEED · 120 S TEST</span><span>{result.topSpeed.stable?'STABLE':'NOT SETTLED'}</span></div>
 <div className="consoleMetrics"><Metric label="MODELED LIMIT" value={result.topSpeed.target?.toFixed(1)+' km/h'}/><Metric label="SUSTAINED SPEED" value={result.topSpeed.finalSpeed.toFixed(1)+' km/h'}/><Metric label="HIGHEST GEAR" value={result.topSpeed.gearMax}/><Metric label="PEAK COOLANT" value={result.topSpeed.peakCoolant.toFixed(1)+' °C'}/><Metric label="CONDITION" value={result.topSpeed.health.toFixed(1)+'%'}/><Metric label="SPEED ERROR" value={percent(result.topSpeed.errorPercent)}/></div>
 <p className="consoleNote"><Source href={p.topSpeedUrl}>{p.aeroModes?"Bugatti technical sheet · "+p.aeroModes[result.topSpeed.aeroMode]?.label:p.topSpeedBasis}</Source>. Simulated full-pedal run; governed speed may be lower due to road load, gearing or cooling. {p.topSpeedProxy?'Limit is a related-trim assumption, not an exact measured figure.':''}</p>
 <div className="cyclePlot"><svg viewBox="0 0 300 105" role="img" aria-label="Simulated top speed endurance run"><path d="M28 8V85H290 M28 8H290 M28 46H290" stroke="#445362" fill="none"/><polyline fill="none" stroke="#7cd3ef" strokeWidth="2" points={result.topSpeed.points.map(x=>[28+262*x.time/result.topSpeed.duration,85-77*x.speed/Math.max(result.topSpeed.maximum,result.topSpeed.target)].join(',')).join(' ')}/><text x="29" y="100" fill="#b8c4d1" fontSize="9">0 s</text><text x="290" y="100" textAnchor="end" fill="#b8c4d1" fontSize="9">120 s</text><text x="0" y="12" fill="#b8c4d1" fontSize="8">{Math.round(result.topSpeed.target)}</text></svg></div>
 <div className="panelTitle"><span>BRAKING DISTANCE</span><span>{c.brake.proxy?'RELATED TRIM':'FIT TARGET'}</span></div>
 <div className="consoleMetrics"><Metric label="START SPEED" value={c.brake.speed.toFixed(1)+' km/h'}/><Metric label="REFERENCE" value={c.brake.meters.toFixed(1)+' m'}/><Metric label="SIMULATED" value={b.distance==null?'Not stopped':b.distance.toFixed(1)+' m'}/><Metric label="DISTANCE ERROR" value={percent(b.errorPercent)}/><Metric label="STOP TIME" value={seconds(b.seconds)}/>{p.powerSplit&&<Metric label="RECOVERED ENERGY" value={b.regenWh.toFixed(1)+' Wh'}/>}</div>
 <p className="consoleNote"><Source href={c.brake.url}>{c.brake.basis}</Source>. Full brake on dry, level road; excludes driver reaction distance. {c.brake.proxy?'Different tires/trim: approximate braking target only.':'Effective braking grip fitted to this test.'}</p>
 {result.brakeChecks.length>0&&<><div className="panelTitle"><span>HIGH-SPEED BRAKING</span><span>COMPARISON</span></div><div className="vehicleCompare">{result.brakeChecks.map(b=><div key={b.speed}><b>{b.speed}–0 km/h</b><span>{b.meters} m ref.</span><span>{b.distance?.toFixed(1)} m sim.</span><span className={Math.abs(b.errorPercent)>10?'testFail':''}>{percent(b.errorPercent)}</span></div>)}</div></>}
 <div className="panelTitle"><span>STEADY HIGHWAY ESTIMATE</span><span>75 MPH</span></div>
 <div className="consoleMetrics"><Metric label="FUEL CONSUMPTION" value={f.litersPer100.toFixed(2)+' L/100 km'}/><Metric label="US MPG" value={f.mpg.toFixed(1)}/><Metric label="ROAD LOAD" value={f.wheelKW.toFixed(1)+' kW'}/><Metric label="EST. ENGINE RPM" value={Math.round(f.rpm)}/>{c.cruise&&<Metric label="RELATED TEST MPG" value={c.cruise.mpg}/>}</div>
 <p className="consoleNote">Warm, flat, steady cruise; same estimated fuel map as driving, no battery depletion. {c.cruise&&<> <Source href={c.cruise.url}>{c.cruise.basis}: {c.cruise.mpg} mpg at 75 mph</Source>. Comparison only, not fitted.</>} <Source href={c.economy.url}>{c.economy.label}: {c.economy.value}</Source> is a published drive-cycle rating, not directly comparable to constant speed.</p>
 <div className="panelTitle"><span>ENGINE OUTPUT CHECK</span><span>RATED ANCHORS</span></div>
 <div className="consoleMetrics"><Metric label="RATED ICE POWER" value={Math.round(p.peakKW)+' kW'}/><Metric label="SIMULATED PEAK" value={d.peakKW.toFixed(1)+' kW'}/><Metric label="RATED TORQUE" value={Math.round(p.peakNm)+' Nm'}/><Metric label="SIMULATED PEAK" value={d.peakNm.toFixed(1)+' Nm'}/></div>
 <p className="consoleNote">Rated crank power and torque constrain the modeled dyno curve. Not an independent measured chassis dyno.</p>
 </>;
}
export function VehicleProfilePanel({lab}){
 const {selectedVehicle,selectVehicle,spec,engine,tune,setTune,vehicle}=lab,p=selectedVehicle;
 const [result,setResult]=useState(null);
 const payload=tune.payloadKg||0,aeroMode=tune.aeroMode||"top",v=vehicleSpec(spec,engine.hybrid,payload,aeroMode);
 const shown=result?.id===p?.id&&result?.payload===payload&&result?.aeroMode===aeroMode?result.data:null;
 return <section className="vehicleProfilePanel" aria-label="Real vehicle profiles">
 <label className="label">Vehicle configuration<select aria-label="Vehicle configuration" value={p?.id||''} onChange={e=>{setResult(null);selectVehicle(e.target.value);}}><option value="">Generic engine lab</option>{VEHICLE_PROFILES.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select></label>
 {p&&<><div className="panelTitle"><span>VEHICLE SPECIFICATION</span><span>CALIBRATED MODEL</span></div>
 <div className="consoleMetrics"><Metric label="BASE MASS" value={kg(p.mass)}/><Metric label="TOTAL MASS" value={kg(v.mass)}/><Metric label="DRIVETRAIN" value={p.layout}/><Metric label="RATED ICE POWER" value={Math.round(p.peakKW/HP_KW)+' hp'}/><Metric label="RATED ICE TORQUE" value={Math.round(p.peakNm)+' Nm'}/><Metric label="WHEELBASE" value={p.wheelbase.toFixed(3)+' m'}/>{p.powerSplit&&<Metric label="COMBINED RATING" value={Math.round(p.powerSplit.systemKW/HP_KW)+' hp'}/>}<Metric label="CdA" value={v.cdA.toFixed(2)+' m²'}/>{p.topKmh&&<Metric label={p.topSpeedProxy?"ASSUMED SPEED LIMIT":"MODE SPEED LIMIT"} value={v.topKmh.toFixed(0)+" km/h"}/>}<Metric label="TIRE RADIUS*" value={(p.radius*100).toFixed(1)+' cm'}/></div>
 <p className="consoleNote">{p.massBasis}. Tire: {p.tire}. {p.cdALabel}. *Radius derived from nominal tire dimensions, not measured loaded radius.</p>
 {p.aeroModes&&<label className="label">Aero / speed mode<select aria-label="Aero and speed mode" value={aeroMode} disabled={vehicle.speed>.1} onChange={e=>{setResult(null);setTune(t=>({...t,aeroMode:e.target.value}));}}>{Object.entries(p.aeroModes).map(([id,mode])=><option key={id} value={id}>{mode.label}</option>)}</select></label>}
 <label className="benchRange">Driver / cargo mass <b>{kg(payload)}</b><input aria-label="Driver and cargo mass" type="range" min="0" max="500" step="5" disabled={vehicle.speed>.1} value={payload} onChange={e=>setTune(t=>({...t,payloadKg:+e.target.value}))}/></label>
 <div className="panelTitle"><span>ACCELERATION · FIT TARGET</span><span>{p.benchmark.label}</span></div>
 <div className="consoleMetrics"><Metric label="REFERENCE" value={p.benchmark.seconds.toFixed(2)+' s'}/><Metric label="SIMULATED" value={shown?seconds(shown.seconds):'—'}/><Metric label="TIME ERROR" value={percent(shown?.errorPercent)}/></div>
 <button type="button" className="wide selected" onClick={()=>setResult({id:p.id,payload,aeroMode,data:runVehicleSuite(p,payload,aeroMode)})}>Run performance tests</button>
 {shown&&<div className="cyclePlot"><svg viewBox="0 0 300 105" role="img" aria-label="Simulated launch speed over time"><path d="M28 8V85H290 M28 8H290 M28 46H290" stroke="#445362" fill="none"/><polyline fill="none" stroke="#ffad6c" strokeWidth="2" points={shown.points.map(x=>[28+262*x.time/Math.max(.1,shown.points.at(-1).time),85-77*x.speed/p.benchmark.speed].join(',')).join(' ')}/><text x="29" y="100" fill="#b8c4d1" fontSize="9">0 s</text><text x="290" y="100" textAnchor="end" fill="#b8c4d1" fontSize="9">{shown.points.at(-1).time.toFixed(2)} s</text><text x="0" y="12" fill="#b8c4d1" fontSize="8">{Math.round(p.benchmark.speed)}</text></svg></div>}
 {shown&&<div className="consoleMetrics"><Metric label="FROM STANDSTILL" value={seconds(shown.standingSeconds)}/><Metric label="ROLLOUT EXCLUDED" value={seconds(shown.rolloutSeconds)}/></div>}
 <p className="consoleNote"><Source href={p.benchmark.url}>{p.benchmark.basis}</Source>. {p.calibration.accelerationBasis} {p.calibration.methodUrl&&<Source href={p.calibration.methodUrl}>Timing method.</Source>} Dry, level road and selected payload; plotted time starts at standstill. These are fitted targets, not independent validation.</p>
 {shown&&<SuiteResults p={p} result={shown}/>}
 <details className="vehicleSources"><summary>Specifications & model assumptions</summary><ul>{p.sources.map(([label,url])=><li key={url}><a href={url} target="_blank" rel="noreferrer">{label}</a></li>)}</ul><p className="consoleNote">{p.transmission.ratioBasis}. Torque curve between rated points, shift timing, redline assumptions, tire grip, CG height, efficiency, launch setup, braking grip, fuel map, cooling and boost response are estimated. {p.note||''}</p></details></>}
 {!p&&<p className="consoleNote">Choose a vehicle to load its documented mass, stock engine and transmission. Generic engines remain available below. Open Lab → Tests to run system checks across every engine.</p>}
 </section>;
}
