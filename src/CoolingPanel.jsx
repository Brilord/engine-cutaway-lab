import React from 'react';
import {thermalDerate,initialCooling} from './cooling.js';
const num=(x,d=0)=>Number(x||0).toFixed(d);
const pct=x=>num(x*100)+'%';
function Stat({label,value,tone}){return <div><small>{label}</small><b className={tone||''}>{value}</b></div>;}
function TemperatureChart({history}){
 const lo=Math.min(0,...history.map(x=>x.coolant??25)),hi=Math.max(120,...history.map(x=>x.blockTemp??25),...history.map(x=>x.coolant??25));
 const coords=key=>history.map((x,i)=>`${(300*(60-history.length+i)/59).toFixed(1)},${(74-64*((x[key]??25)-lo)/(hi-lo)).toFixed(1)}`).join(' ');
 return <div className="thermalChart"><svg viewBox="0 0 300 86" role="img" aria-label="Engine block, coolant and radiator outlet temperature trends"><path d="M0 10H300 M0 42H300 M0 74H300" stroke="#35404a" strokeWidth=".8" fill="none"/>{[['blockTemp','#ff8a6c'],['coolant','#f3ba65'],['radiatorOutlet','#72cee8']].map(([k,c])=><polyline key={k} points={coords(k)} fill="none" stroke={c} strokeWidth="1.8" strokeLinejoin="round"/>)}<text x="2" y="8" fill="#96a5b2" fontSize="8">{Math.round(hi)}°C</text><text x="2" y="85" fill="#96a5b2" fontSize="8">{Math.round(lo)}°C</text><text x="298" y="85" textAnchor="end" fill="#96a5b2" fontSize="8">30 s</text></svg><div className="thermalLegend"><span>● Block</span><span>● Coolant</span><span>● Radiator out</span></div></div>;
}
export function CoolingPanel({bench,tune,setTune,history}){
 const t=bench.thermal||initialCooling(bench.coolant),derate=t.shutdown?0:thermalDerate(bench.coolant,t.blockTemp),patch=(key,value)=>setTune(v=>({...v,[key]:value}));
 const hot=derate<.999,warning=bench.coolant>=105||t.blockTemp>=135;
 const label=t.shutdown?'THERMAL SHUTDOWN':hot?'THERMAL DERATING':warning?'HIGH TEMPERATURE':bench.coolant<80?'WARMING UP':'NORMAL';
 return <section className="coolingPanel" aria-label="Cooling system">
 <div className="panelTitle"><span>COOLING CIRCUIT</span><span className={'thermalStatus '+(hot?'thermalDanger':warning?'thermalWarning':'')}>{label}</span></div>
 <div className="thermalCircuit"><div className="thermalNode hot"><small>ENGINE BLOCK</small><strong>{num(t.blockTemp)}°C</strong><span>+{num(t.heatKW,1)} kW heat</span></div><div className="thermalArrow">→<small>{pct(t.thermostat)} valve</small></div><div className="thermalNode"><small>RADIATOR IN</small><strong>{num(bench.coolant)}°C</strong><span>{num(t.radiatorLpm,1)} L/min</span></div><div className="thermalArrow">→<small>−{num(t.rejectedKW,1)} kW</small></div><div className="thermalNode cold"><small>RADIATOR OUT</small><strong>{num(t.radiatorOutlet)}°C</strong><span>{num(t.ambient)}°C ambient</span></div></div>
 <div className="thermalReturn"><span>↶ Return to block • pump {num(t.pumpLpm,1)} L/min</span><span>{t.afterRun?'AFTER-RUN':''}</span></div>
 <div className="benchStats"><Stat label="FAN SPEED" value={pct(t.fan)}/><Stat label="RADIATOR FLOW" value={num(t.radiatorLpm,1)+' L/min'}/><Stat label="POWER AVAILABLE" value={pct(derate)} tone={hot?'thermalDanger':''}/><Stat label="NET HEAT STORAGE" value={num(t.heatKW-t.rejectedKW-t.blockLossKW,1)+' kW'}/></div>
 <TemperatureChart history={history||[]}/>
 <div className="panelTitle"><span>COOLING CONTROLS</span></div>
 <label className="label">Fan control<select aria-label="Fan control" value={tune.fanMode||'auto'} onChange={e=>patch('fanMode',e.target.value)}><option value="auto">Automatic temperature control</option><option value="manual">Manual fan speed</option></select></label>
 <label className="benchRange">{tune.fanMode==='manual'?'Fan speed':'Fan speed limit'}<b>{pct(tune.cooling??1)}</b><input aria-label="Cooling fan setting" type="range" min="0" max="1" step=".05" value={tune.cooling??1} onChange={e=>patch('cooling',+e.target.value)}/></label>
 <label className="benchRange">Ambient temperature<b>{num(tune.ambientC??25)}°C</b><input aria-label="Ambient temperature" type="range" min="-15" max="45" step="1" value={tune.ambientC??25} onChange={e=>patch('ambientC',+e.target.value)}/></label>
 <label className="benchRange">Coolant pump efficiency<b>{pct(tune.pumpEfficiency??1)}</b><input aria-label="Coolant pump efficiency" type="range" min="0" max="1" step=".05" value={tune.pumpEfficiency??1} onChange={e=>patch('pumpEfficiency',+e.target.value)}/></label>
 <label className="label">Thermostat<select aria-label="Thermostat" value={tune.thermostatMode||'auto'} onChange={e=>patch('thermostatMode',e.target.value)}><option value="auto">Automatic</option><option value="closed">Stuck closed (fault)</option><option value="open">Stuck open (fault)</option></select></label>
 <p className="consoleNote">Estimated coupled block/coolant heat balance. Thermostat, fan and pump respond with inertia; road airflow helps the radiator. Faults may reduce power and trigger simulated shutdown; Repair / cool resets protection. Not an OEM cooling-system model.</p>
 </section>;
}
