// Module: features/stage/BatteryHud — v4.5.0 EV / hybrid battery & current-flow cutaway readout.
// Shown while the battery cutaway view is on: SOC, cell temperature with thermal level, heat vs
// cooling power, active-cooling state, current direction (cyan discharge / green charge-regen) and
// the DC fast-charge simulation toggle for pure EVs.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {batteryThermalView} from '../../core/drivetrain/batteryThermal.js';
export function BatteryHud({lab}){
  const {t}=useUi();
  if(!lab.batteryView)return null;
  const ev=!!lab.engine?.ev,hybrid=!!lab.engine?.hybrid;
  if(!ev&&!hybrid)return null;
  const view=batteryThermalView(lab.battery);
  const soc=Number(lab.power?.soc??0);
  const batKW=Number(lab.power?.batteryKW??0);
  const charging=view.charging||batKW<-.05;
  const discharging=!charging&&batKW>.05;
  const flow=charging?'charge':discharging?'discharge':'idle';
  const kw=Math.abs(batKW).toFixed(1);
  return <div className={'batteryHud level-'+view.level+(charging?' charging':discharging?' discharging':'')} data-testid="battery-hud" data-battery-soc={soc.toFixed(1)} data-battery-temp={view.tempC.toFixed(1)} data-battery-level={view.level} data-battery-flow={flow} data-battery-heat={view.heatKW.toFixed(2)} data-battery-cooling={view.activeCooling?'active':'passive'} role="status" aria-live="off"
    aria-label={t('battery.hud.aria',{soc:Math.round(soc),temp:Math.round(view.tempC),level:t(view.levelKey),flow:t('battery.hud.flow.'+flow)})}>
    <div className="bhTop"><b>{t('battery.hud.title')}</b><span className={'bhLevel level-'+view.level}>{t(view.levelKey)}</span></div>
    <div className="bhGrid">
      <div><small>{t('battery.hud.soc')}</small><b data-testid="battery-soc">{soc.toFixed(1)}%</b></div>
      <div><small>{t('battery.hud.cellTemp')}</small><b data-testid="battery-temp">{view.tempC.toFixed(1)} °C</b></div>
      <div><small>{t('battery.hud.heat')}</small><b data-testid="battery-heat">{view.heatKW.toFixed(2)} kW</b></div>
      <div><small>{t('battery.hud.cooling')}</small><b data-testid="battery-cooling">{view.coolingKW.toFixed(2)} kW{view.activeCooling?' · '+t('battery.activeCooling'):''}</b></div>
    </div>
    <div className="bhTempBar" aria-hidden="true"><i style={{width:(view.gauge*100).toFixed(0)+'%'}}/></div>
    <div className={'bhFlow flow-'+flow} data-testid="battery-flow">
      <span className="bhArrow">{charging?'◀':discharging?'▶':'•'}</span>
      <span>{charging?t('battery.hud.flow.charge'):discharging?t('battery.hud.flow.discharge'):t('battery.hud.flow.idle')}{flow==='idle'?'':' '+kw+' kW'}</span>
    </div>
    <div className="bhLegend"><span className="dis">{t('battery.legend.discharge')}</span><span className="chg">{t('battery.legend.charge')}</span></div>
    {ev&&<button type="button" className={'bhFast'+(lab.fastCharge?' selected':'')} aria-pressed={!!lab.fastCharge} data-testid="fast-charge-toggle" onClick={()=>lab.setFastCharge(!lab.fastCharge)}>{t('battery.fastCharge')} {lab.fastCharge?t('battery.fastChargeOn'):t('battery.fastChargeOff')}</button>}
    {ev&&lab.fastCharge&&<p className="bhNote">{view.activeCooling?t('battery.fastChargeCooling',{kw:view.chargeKW.toFixed(0)}):t('battery.fastChargeNote')}</p>}
  </div>;
}
export default BatteryHud;
