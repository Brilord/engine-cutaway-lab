// Module: features/drive/ErsHud — v4.2.0 compact always-on ERS/DRS HUD over the 3D stage for f1_v6t.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {ersViewModel} from '../../core/drivetrain/ers.js';
export function ErsHud({lab}){
 const {t}=useUi();
 if(!lab.spec?.hybridProfile?.parallel)return null;
 const m=ersViewModel({power:{...lab.power,throttle:lab.throttle,drs:!!lab.drs},spec:lab.spec,vehicle:lab.vehicle,mode:lab.mode});
 const flow=m.deployKW>.1?`+${m.deployKW.toFixed(0)} kW`:m.regenKW>.1?`↯ ${m.regenKW.toFixed(0)} kW`:'0 kW';
 return <div className={'ersHud'+(m.drsActive?' drs':'')+(m.low?' low':'')} data-testid="ers-hud" data-ers-soc={m.soc.toFixed(1)} data-drs-active={m.drsActive?'true':'false'} role="status" aria-live="off" aria-label={t('ers.hudAria',{soc:Math.round(m.soc),mode:t('ers.mode.'+m.mode),flow})}>
  <div className="ersHudTop"><b>ERS</b><span data-testid="ers-hud-soc">{Math.round(m.soc)}%</span></div>
  <div className="ersHudBar" aria-hidden="true"><i style={{width:m.soc+'%'}}/></div>
  <div className="ersHudRow"><span>{flow}</span><em className={m.drsActive?'on':''}>DRS</em></div>
 </div>;
}
