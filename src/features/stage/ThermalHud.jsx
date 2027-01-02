// Module: features/stage/ThermalHud — v4.2.0 cooling / thermal overlay readout over the 3D stage.
// Shows live coolant, block, radiator outlet and exhaust temperatures, heat rejected, pump flow
// and an overheating cue while the thermal cutaway overlay is toggled on.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {thermalViewModel} from '../../core/engine/thermalView.js';
export function ThermalHud({lab}){
 const {t}=useUi();
 if(!lab.thermalView)return null;
 const tv=thermalViewModel({bench:lab.bench,spec:lab.spec,power:lab.power,ignition:lab.ignition});
 return <div className={'thermalHud '+tv.status} data-testid="thermal-hud" data-coolant={tv.coolant.toFixed(1)} data-block={tv.block.toFixed(1)} data-status={tv.status} role="status" aria-live="off" aria-label={t('thermal.hudAria',{coolant:Math.round(tv.coolant),status:t(tv.labelKey)})}>
  <div className="thermalTop"><b>{t('thermal.title')}</b><span className="thermalState">{t(tv.labelKey)}</span></div>
  <div className="thermalBar" aria-hidden="true"><i style={{width:Math.min(100,Math.max(0,tv.coolantHeat*100))+'%'}}/></div>
  <div className="thermalRows">
   <div><small>{t('thermal.coolant')}</small><b data-testid="thermal-coolant">{tv.coolant.toFixed(0)}°C</b></div>
   <div><small>{t('thermal.block')}</small><b>{tv.block.toFixed(0)}°C</b></div>
   <div><small>{t('thermal.radOut')}</small><b>{tv.radiatorOutlet.toFixed(0)}°C</b></div>
   <div><small>{t('thermal.exhaust')}</small><b>{tv.exhaust.toFixed(0)}°C</b></div>
   <div><small>{t('thermal.rejected')}</small><b>{tv.rejectedKW.toFixed(1)} kW</b></div>
   <div><small>{t('thermal.pump')}</small><b>{tv.pumpLpm.toFixed(0)} L/m</b></div>
  </div>
  <div className="thermalLegend"><span><i style={{background:tv.radiatorOutletHex}}/>{t('thermal.legend.cold')}</span><span><i style={{background:tv.coolantHex}}/>{t('thermal.legend.hot')}</span><span><i style={{background:tv.blockHex}}/>{t('thermal.legend.jacket')}</span><span><i style={{background:tv.exhaustHex}}/>{t('thermal.legend.exhaust')}</span></div>
  {tv.status==='overheat'&&<div className="thermalWarn" data-testid="thermal-warning">{t('thermal.overheat')}</div>}
 </div>;
}
