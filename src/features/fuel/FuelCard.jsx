// v4.1.0 FuelCard — drive-workspace fuel panel: tank level, live flow, cumulative fuel used,
// trip economy (km/L · L/100 km), estimated range and the refuel / reset control.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {hasLiquidFuel,fuelPercent,fuelStatus,fuelEconomy,instantEconomy,hoursToEmpty} from '../../core/sim/fuelSystem.js';
export function FuelCard({lab}){
 const {t}=useUi();
 const fuel=lab.fuel;
 if(!hasLiquidFuel(fuel))return null;
 const status=fuelStatus(fuel),pct=fuelPercent(fuel),flow=lab.paused?0:(lab.rates?.fuelLph||0);
 const eco=fuelEconomy(fuel),inst=lab.paused?null:instantEconomy(flow,lab.vehicle?.speed||0),hours=hoursToEmpty(fuel,flow);
 const fmtEco=(v,d=1)=>v==null?'—':v.toFixed(d);
 return <section className={'fuelCard '+status} data-testid="fuel-card" aria-label={t('fuel.section')}>
  <div className="panelTitle"><span>{t('fuel.section')}</span><span className="fuelCap">{t('fuel.capacity',{l:Math.round(fuel.capacityL)})}</span></div>
  <div className="fuelCardGauge"><b data-testid="fuel-card-pct">{Math.round(pct)}%</b><div className="fuelBar" aria-hidden="true"><i style={{width:pct+'%'}}/><em style={{left:'15%'}}/></div><span data-testid="fuel-card-litres">{fuel.levelL.toFixed(2)} L</span></div>
  {status==='empty'&&<p className="fuelWarn" data-testid="fuel-card-warning">{t('fuel.empty')} {t('fuel.emptyNote')}</p>}
  {status==='low'&&<p className="fuelWarn low" data-testid="fuel-card-warning">{t('fuel.low')}</p>}
  <div className="fuelGrid">
   <div><small>{t('fuel.flow')}</small><b>{flow.toFixed(2)} {t('fuel.lph')}</b><span>{hours!=null?t('fuel.timeLeft',{h:hours.toFixed(hours<1?1:0).replace(/\.0$/,'')}):t('fuel.idleFlow')}</span></div>
   <div><small>{t('fuel.used')}</small><b><span data-testid="fuel-card-used">{fuel.usedL<1?Math.round(fuel.usedL*1000)+' mL':fuel.usedL.toFixed(2)+' L'}</span></b><span>{((fuel.distanceM||0)/1000).toFixed(2)} km</span></div>
   <div><small>{t('fuel.economyAvg')}</small><b><span data-testid="fuel-card-economy">{fmtEco(eco.kmPerL,2)} km/L</span></b><span>{eco.lPer100km!=null?eco.lPer100km.toFixed(1)+' L/100km':t('fuel.movingNote')}</span></div>
   <div><small>{t('fuel.economyNow')}</small><b>{inst!=null?inst.toFixed(1)+' L/100km':'—'}</b><span>{eco.rangeKm!=null?t('fuel.range',{km:Math.round(eco.rangeKm)}):'—'}</span></div>
  </div>
  <div className="fuelActions"><button type="button" data-testid="fuel-card-refuel" onClick={lab.refuel}>{t('fuel.refuel')}</button></div>
  <p className="consoleNote">{t('fuel.note')}</p>
 </section>;
}
