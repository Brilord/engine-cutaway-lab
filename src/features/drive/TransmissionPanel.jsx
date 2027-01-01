import React from 'react';
import {gearCount,gearRatio,speedAtRPM,shiftThresholds} from '../../core/drivetrain/transmission.js';
import {useUi} from '../../ui/UiContext.jsx';
// v3.18.0: every road powertrain (combustion, stepped hybrid, Prius 6-speed, pure EV 1-speed)
// renders through the same ratio table — the old e-CVT / single-speed special case is gone.
export function TransmissionPanel({vehicle,v,spec,selector,throttle,targetRPM}){
 const {t}=useUi();
 const count=gearCount(v),cap=Math.min(spec.maxRPM,targetRPM??spec.maxRPM),rpmLimit=v.hybrid?v.motorMaxRPM:cap,tx=v.transmission;
 const thresholds=shiftThresholds(v,{...spec,maxRPM:cap},throttle);
 return <section className="transmissionPanel" aria-label="Transmission ratios">
  <div className="panelTitle"><span>{t('trans.title')}</span><span>{tx.label}</span></div>
  <div className="transmissionSummary">
   <div><small>{t('trans.gears')}</small><b data-testid="gear-count">{count}</b></div>
   <div><small>{tx.overallOnly?'RATIO BASIS':tx.finalDrives?'FINAL DRIVE':v.hybrid?'REDUCTION':'FINAL DRIVE'}</small><b>{tx.overallOnly?'Overall':tx.finalDrives?(tx.finalDrives[vehicle.gear-1]??v.finalDrive).toFixed(3)+':1':v.finalDrive.toFixed(2)+':1'}</b></div>
   <div><small>{v.hybrid?'MOTOR LIMIT':count===1?'SHAFT LIMIT':'UPSHIFT TARGET'}</small><b>{Math.round(v.hybrid?rpmLimit:count===1?cap:thresholds.up)} RPM</b></div>
  </div>
  <div className="gearTable" role="table" aria-label="Gear ratios and RPM-limited speeds">
   <div className="gearRow gearHead" role="row"><span role="columnheader">{t('trans.gear')}</span><span role="columnheader">{tx.overallOnly?'INTERNAL':t('trans.ratio')}</span><span role="columnheader">{t('trans.total')}</span><span role="columnheader">km/h*</span></div>
   {v.gears.map((ratio,i)=><div key={i} className={'gearRow '+((selector==='D'||selector==='M'||selector==='R')&&vehicle.gear===i+1?'active':'')} role="row"><span role="cell">{i+1}</span><span role="cell">{tx.overallOnly?'—':ratio.toFixed(3)}</span><span role="cell">{gearRatio(i+1,v).toFixed(3)}</span><span role="cell">{speedAtRPM(rpmLimit,i+1,v).toFixed(1)}</span></div>)}
  </div>
  <p className="consoleNote">{tx.bench?'Fixed shaft reduction. Speed is a virtual wheel-equivalent, not a vessel or aircraft speed.':'*Theoretical speed at the current RPM limit, not actual achievable top speed.'} {tx.ratioBasis||'Ratios are representative, not OEM specifications.'}</p>
 </section>;
}
