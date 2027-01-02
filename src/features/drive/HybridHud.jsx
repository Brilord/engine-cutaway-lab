import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {hybridHudModel,hybridHudInput,hybridStateKey} from '../../core/drivetrain/hybrid.js';

// v3.10: compact always-on hybrid glance HUD over the 3D view. Shows the current
// operating state (EV · HYBRID · CHG · REGEN · READY · OFF), battery SOC with the
// auto-charge target and top-guard marks, and the charge/discharge power with arrow.
// Works for the series hybrid powertrains and the power-split stock vehicle (Prius).
export function HybridHud({lab}){
 const {t}=useUi();
 if(lab.spec?.hybridProfile?.parallel)return null; // parallel F1 uses ErsHud
 const input=hybridHudInput({engine:lab.engine,spec:lab.spec,power:lab.power,vehicle:lab.vehicle,ignition:lab.ignition});
 if(!input)return null;
 const m=hybridHudModel(input);
 const stateLabel=t(hybridStateKey(m.state));
 const isEv=!!(lab.engine?.ev||lab.spec?.evProfile);
 const kw=Math.abs(m.flowKW).toFixed(1);
 const flowLabel=m.charging?t('hybrid.hud.charging',{kw}):m.discharging?t('hybrid.hud.discharging',{kw}):t('hybrid.standby');
 return <div className={'hybridHud state-'+m.state+(m.low?' low':'')+(m.nearFull?' full':'')} data-testid="hybrid-hud" data-hybrid-state={m.state} data-hybrid-soc={m.soc.toFixed(2)} data-hybrid-flow={m.flowKW.toFixed(1)}
  role="status" aria-live="off" aria-label={t(isEv?'ev.hud.aria':'hybrid.hud.aria',{state:stateLabel,soc:Math.round(m.soc),flow:flowLabel})}>
  <div className="hudTop"><b className="hudState">{stateLabel}</b><span className="hudSoc" data-testid="hybrid-hud-soc">{Math.round(m.soc)}%</span></div>
  <div className="hudBar" aria-hidden="true"><i style={{width:m.soc+'%'}}/><em className="hudTarget" style={{left:m.target+'%'}}/><em className="hudCeil" style={{left:m.ceiling+'%'}}/></div>
  <div className="hudFlow" data-testid="hybrid-hud-flow"><span className="hudArrow">{m.charging?'▲':m.discharging?'▼':'•'}</span><span>{flowLabel}</span></div>
 </div>;
}
