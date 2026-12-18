import React from 'react';
import {roadConditions} from './traction.js';
function Metric({label,value}){return <div><small>{label}</small><b>{value}</b></div>;}
export function RealismDrivePanel({lab,v}){
 const {vehicle:s,tune,setTune,engine}=lab,road=roadConditions(v,tune),patch=(k,value)=>setTune(t=>({...t,[k]:value}));
 const coupling=v.transmission.kind==='converter'?'CONVERTER LOCK':'CLUTCH LOCK';
 return <section className="realismDrive" aria-label="Road and traction simulation">
 <div className="panelTitle"><span>ROAD & TRACTION</span><span className={s.tractionLimited?'orange':''}>{s.tractionLimited?'GRIP LIMITED':'NORMAL'}</span></div>
 <div className="consoleMetrics"><Metric label="TRACTION CAP" value={Math.round(s.gripForce)+' N'}/><Metric label="SLIP INDEX" value={(s.slip*100).toFixed(0)+'%'}/><Metric label="0–100 km/h" value={s.zeroTo100==null?'—':s.zeroTo100.toFixed(2)+' s'}/>
 {engine.hybrid?<><Metric label="REGEN POWER" value={s.regenKW.toFixed(1)+' kW'}/><Metric label="RECOVERED" value={(s.regenEnergy*1000).toFixed(1)+' Wh'}/></>:<><Metric label={coupling} value={(s.converterLock*100).toFixed(0)+'%'}/><Metric label="GEARBOX TEMP" value={s.transmissionTemp.toFixed(0)+' °C'}/></>}
 <Metric label="GRADE FORCE" value={s.gradeForce.toFixed(0)+' N'}/></div>
 {!v.transmission.bench&&<><div className="consoleGrid realismSettings"><label>Road surface<select aria-label="Road surface" value={tune.roadSurface} onChange={e=>patch('roadSurface',e.target.value)}><option value="dry">Dry asphalt</option><option value="wet">Wet asphalt</option><option value="gravel">Gravel</option><option value="ice">Ice</option></select></label>
 <label>Driven axle<select aria-label="Driven axle" value={tune.driveLayout} onChange={e=>patch('driveLayout',e.target.value)}><option value="auto">Preset ({v.layout})</option><option value="FWD">FWD</option><option value="RWD">RWD</option><option value="AWD">AWD</option></select></label></div>
 <label className="benchRange">Road grade <b>{(road.grade*100).toFixed(0)}%</b><input aria-label="Road grade" type="range" min="-15" max="15" step="1" value={tune.roadGrade} onChange={e=>patch('roadGrade',+e.target.value)}/></label></>}
 <div className="consoleButtons"><button aria-pressed={tune.tractionControl!==false} className={tune.tractionControl!==false?'selected':''} onClick={()=>patch('tractionControl',tune.tractionControl===false)}>Traction control {tune.tractionControl!==false?'on':'off'}</button>{engine.hybrid&&<button aria-pressed={tune.regen!==false} className={tune.regen!==false?'selected':''} onClick={()=>patch('regen',tune.regen===false)}>Regen {tune.regen!==false?'on':'off'}</button>}</div>
 <p className="consoleNote">{v.transmission.bench?'Virtual shaft bench; road settings not applicable.':'Axle load transfer, grip limits, road slope and thermal brake fade affect motion. Slip is a traction-demand index, not a full wheel-speed solver.'}</p></section>;
}
