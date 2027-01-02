// Module: features/drive/ErsPanel — v4.2.0 F1 parallel hybrid ERS + DRS telemetry & controls.
// Shown only for parallel MGU-K powertrains (f1_v6t): battery SoC, deployment mode buttons
// (Recharge / Balanced / Overtake), live deploy & harvest power and the DRS toggle.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {ersViewModel} from '../../core/drivetrain/ers.js';
export function ErsPanel({lab}){
 const {t}=useUi();
 if(!lab.spec?.hybridProfile?.parallel)return null;
 const m=ersViewModel({power:{...lab.power,throttle:lab.throttle,drs:!!lab.drs},spec:lab.spec,vehicle:lab.vehicle,mode:lab.mode});
 const modes=[['recharge','ers.mode.recharge'],['balanced','ers.mode.balanced'],['overtake','ers.mode.overtake']];
 const flowLabel=m.drsActive?t('ers.drsOpen'):m.charging?t('ers.harvesting'):m.deployKW>.1?t('ers.deploying'):t('ers.standby');
 return <section className="ersPanel" data-testid="ers-panel" data-ers-soc={m.soc.toFixed(1)} data-ers-mode={m.mode} data-drs-active={m.drsActive?'true':'false'} data-ers-deploy={m.deployKW.toFixed(1)}>
  <div className="ersHead"><b>{t('ers.title')}</b><span className={'ersState'+(m.drsActive?' drs':'')+(m.charging?' charge':'')}>{flowLabel}</span></div>
  <div className="ersBattery" aria-hidden="true"><i style={{width:m.soc+'%'}}/><em style={{left:'95%'}}/></div>
  <div className="ersRow"><span>{t('ers.soc')} <b data-testid="ers-soc">{m.soc.toFixed(0)}%</b></span><span>{t('ers.deploy')} <b data-testid="ers-deploy">{m.deployKW.toFixed(0)}/{m.mgukKW} kW</b></span><span>{t('ers.regen')} <b data-testid="ers-regen">{m.regenKW.toFixed(0)} kW</b></span></div>
  <div className="ersModes" role="group" aria-label={t('ers.modeAria')}>
   {modes.map(([id,k])=><button key={id} type="button" className={m.mode===id?'selected':''} aria-pressed={m.mode===id} data-testid={'ers-mode-'+id} onClick={()=>lab.setMode(id)}>{t(k)}</button>)}
  </div>
  <button type="button" className={'drsButton'+(lab.drs?' armed':'')+(m.drsActive?' active':'')} aria-pressed={!!lab.drs} data-testid="drs-toggle" onClick={()=>lab.setDrs(!lab.drs)}>
   <b>DRS</b><span>{m.drsActive?t('ers.drsActive'):lab.drs?t('ers.drsArmed'):t('ers.drsClosed')}</span>
  </button>
  <div className="ersRow ersTotals"><span>{t('ers.deployedWh')} <b>{m.deployedWh.toFixed(1)} Wh</b></span><span>{t('ers.harvestedWh')} <b>{m.harvestedWh.toFixed(1)} Wh</b></span><span>{t('ers.drag')} <b>{m.drsActive?t('ers.dragOpen'):t('ers.dragClosed')}</b></span></div>
  <p className="consoleNote">{t('ers.note')}</p>
 </section>;
}
