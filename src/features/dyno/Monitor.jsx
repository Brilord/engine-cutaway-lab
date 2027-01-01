import React from 'react';
import {plotPoints} from '../../core/sim/monitor.js';
import {useUi,Term} from '../../ui/UiContext.jsx';
function Sparkline({samples,field,max,label,color}){
 return <svg className="monitorChart" viewBox="0 0 300 42" preserveAspectRatio="none" role="img" aria-label={label+' trend, last 30 seconds'}><path d="M0 1H300 M0 21H300 M0 41H300" stroke="#304051" strokeWidth=".6" fill="none"/><polyline points={plotPoints(samples,field,max)} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/></svg>;
}
export function Monitor({power,rates,meter,throttle,history=[],bench={},output,turbo,turboType,spec,hybrid,paused,onReset,compact=false}){
 const {t}=useUi();
 const r=rates,m=meter,fmt=(v,d=1)=>Number.isFinite(v)?v.toFixed(d):'—',rpm=Math.round(power.rpm);
 const hpMax=Math.max(1,...history.map(s=>s.hp||0));const fuelMax=Math.max(1,...history.map(s=>s.fuel)),oxygenMax=Math.max(1,...history.map(s=>s.oxygen));
 return <div className={'monitorPanel '+(compact?'monitorCompact':'')}>
 <div className="monitorTop"><span className={paused?'monitorPaused':'monitorLive'}><i/>{paused?'PAUSED':power.fuelCut?'LIVE · FUEL CUT':power.combustion?'LIVE · COMBUSTION':power.phase==='off'?'LIVE · OFF':'LIVE · '+power.phase.toUpperCase()}</span><span>{Math.floor(m.seconds)} s</span><button onClick={onReset}>{t('mon.reset')}</button></div>
 <div className="monitorPerformance"><div><small>{t('mon.horsepower')}</small><b>{fmt(output.hp)} <em>hp</em></b><span>{fmt(output.kw)} kW</span></div><div><small>{t('mon.torque')}</small><b>{fmt(output.torque)} <em>Nm</em></b><span>{t('mon.crankshaft')}</span></div><div><small><Term k="boost">{t('stage.meter.boost')}</Term></small><b>{fmt(turbo.boost,2)} <em>bar</em></b><span>{turboType==='none'?'NA':Math.round(turbo.shaftRPM/1000)+'k rpm turbo'}</span></div></div><div className="monitorGrid">
 <div><small>{t('mon.rpm')}</small><b>{rpm.toLocaleString('en-US')}</b><span>Limit {spec.maxRPM.toLocaleString('en-US')}</span></div>
 <div><small>{t('mon.throttle')}</small><b>{Math.round(throttle*100)}%</b><span>{t('mon.accelerator')}</span></div>
 <div><small>{t('mon.fuel')}</small><b>{fmt(spec.fuel==='Hydrogen'?r.fuelKgph:r.fuelLph,2)} <em>{spec.fuel==='Hydrogen'?'kg/h':'L/h'}</em></b><span>{spec.fuel==='Hydrogen'?fmt(m.fuelKg*1000)+' g':fmt(m.fuelL*1000)+' mL'} total</span></div>
 <div><small>{t('mon.oxygen')}</small><b>{fmt(r.oxygenKgph,2)} <em>kg/h</em></b><span>{fmt(m.oxygenKg*1000)} g total</span></div>
 <div><small>{t('mon.intakeAir')}</small><b>{fmt(r.airKgph,2)} <em>kg/h</em></b><span>{fmt(m.airKg*1000)} g total</span></div>
 <div><small>{t('mon.oilLoss')}</small><b>{fmt(r.oilMlph,2)} <em>mL/h</em></b><span>{fmt(m.oilMl,3)} mL total</span></div>
 </div>
 <div className="monitorDiagnostics"><span><Term k="afr">AFR</Term> {fmt(r.afr)}</span><span>{spec.coolingType==="air"?"Metal":"Coolant"} {fmt(spec.coolingType==="air"?bench?.thermal?.blockTemp:bench?.coolant,0)}°C</span><span>Oil {fmt(bench?.oilPressure,1)} bar</span><span className={bench?.health<95?'damageAlert':''}>{bench?.health<95?'WEAR ':''}{fmt(bench?.health,0)}%</span></div><div className="monitorTrends"><div><small>HP · {fmt(hpMax)} SCALE</small><Sparkline samples={history} field="hp" max={hpMax} label="Horsepower" color="#ff9a5a"/></div><div><small>FUEL · {fmt(fuelMax)} L/h SCALE</small><Sparkline samples={history} field="fuel" max={fuelMax} label="Fuel" color="#66d8b3"/></div><div><small>O₂ · {fmt(oxygenMax)} kg/h SCALE</small><Sparkline samples={history} field="oxygen" max={oxygenMax} label="Oxygen" color="#6dbdf7"/></div></div>
 {hybrid&&<div className="monitorHybrid"><span>BATTERY {fmt(power.soc)}% · {(spec.hybridProfile||spec.evProfile)?.batteryKWh||1.5} kWh</span><span>MOTOR {fmt(power.motorKW)}/{(spec.hybridProfile||spec.evProfile)?.motorKW||48} kW</span><span>GEN {fmt(power.generatorKW)}/{spec.hybridProfile?.generatorKW||42} kW</span></div>}
 {!compact&&<p className="description">Live 30-second trends, sampled twice per second. Horsepower and torque are estimated brake output, not measured dyno results. Fuel and oxygen are calculated estimates; oil loss assumes 0.1% of fuel volume (2% for two-stroke demo). Trends freeze while paused.</p>}
 </div>;
}
