// v4.1.0 FuelHud — always-on fuel gauge over the 3D stage: tank %, litres left, live flow,
// cumulative fuel used and trip economy. Hidden for pure EVs (capacity 0 L, no liquid fuel).
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {hasLiquidFuel,fuelPercent,fuelStatus,fuelEconomy,instantEconomy} from '../../core/sim/fuelSystem.js';
export function FuelHud({lab}){
 const {t}=useUi();
 const fuel=lab.fuel;
 if(!hasLiquidFuel(fuel))return null;
 const status=fuelStatus(fuel),pct=fuelPercent(fuel),flow=lab.paused?0:(lab.rates?.fuelLph||0);
 const eco=fuelEconomy(fuel),inst=lab.paused?null:instantEconomy(flow,lab.vehicle?.speed||0);
 const cap=Math.round(fuel.capacityL);
 const econText=eco.kmPerL!=null?`${eco.kmPerL.toFixed(1)} km/L`:(inst!=null?`${inst.toFixed(1)} L/100km`:'—');
 return <div className={'fuelHud '+status} data-testid="fuel-hud" data-fuel-status={status} data-fuel-pct={pct.toFixed(1)} data-fuel-level={fuel.levelL.toFixed(3)} data-fuel-used={fuel.usedL.toFixed(4)}
  role="status" aria-live="off" aria-label={t('fuel.hudAria',{pct:Math.round(pct),l:fuel.levelL.toFixed(1),flow:flow.toFixed(1)})}>
  <div className="fuelTop"><b className="fuelLabel">{t('fuel.title')}</b><span className="fuelPct" data-testid="fuel-pct">{Math.round(pct)}%</span></div>
  <div className="fuelBar" aria-hidden="true"><i style={{width:pct+'%'}}/><em style={{left:'15%'}}/></div>
  <div className="fuelRow"><span data-testid="fuel-litres">{fuel.levelL.toFixed(1)} / {cap} L</span><span data-testid="fuel-flow">{flow.toFixed(1)} {t('fuel.lph')}</span></div>
  <div className="fuelRow fuelEco"><span data-testid="fuel-used">{t('fuel.used')} {fuel.usedL<1?Math.round(fuel.usedL*1000)+' mL':fuel.usedL.toFixed(2)+' L'}</span><span data-testid="fuel-economy">{econText}</span></div>
  {status==='empty'?<div className="fuelWarn" data-testid="fuel-warning">{t('fuel.empty')}</div>:status==='low'?<div className="fuelWarn low" data-testid="fuel-warning">{t('fuel.low')}</div>:null}
  <button type="button" className="fuelRefuel" data-testid="fuel-refuel" aria-label={t('fuel.refuelAria')} onClick={lab.refuel}>{t('fuel.refuel')}</button>
 </div>;
}
