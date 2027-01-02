// Module: features/drive/ManualHShifter — v4.2.0 H-pattern gate panel for manual cars:
// gate shifter, clutch state (engaged / bite / open / grinding / stalled) and the auto-clutch assist toggle.
import React from 'react';
import {useUi} from '../../ui/UiContext.jsx';
import {HShifter} from './HShifter.jsx';
import {manualGearCount} from '../../core/drivetrain/manualMode.js';
import {clutchEngagement,CLUTCH} from '../../core/drivetrain/clutch.js';
export function ManualHShifter({lab}){
 const {t}=useUi();
 const {engine,spec,vehicle,selector,clutch=0,clutchAssist,setClutchAssist}=lab;
 const n=manualGearCount(engine,spec);
 const current=selector==='R'?-1:selector==='N'?0:selector==='M'?(vehicle?.gear||1):0;
 const grinding=(vehicle?.grindTimer||0)>0,stalled=lab.power?.phase==='stalled';
 const biting=clutch>CLUTCH.biteStart&&clutch<CLUTCH.biteEnd;
 const stateKey=stalled?'manual.stalled':grinding?'manual.grinding':clutch>=CLUTCH.biteEnd?'manual.clutchOpen':biting?'manual.clutchBite':'manual.clutchEngaged';
 return <div className="manualHShifter" data-testid="manual-h-pattern">
  <div className="manualHead"><b>{t('manual.hTitle')}</b><span className={'clutchState '+(stalled||grinding?'warn':biting?'bite':'')} data-testid="clutch-state" data-clutch-engagement={clutchEngagement(clutch).toFixed(3)}>{t(stateKey)}</span></div>
  <HShifter gears={n} current={current} onSelect={lab.selectGate} disabled={lab.paused} grind={grinding}/>
  <div className="manualFoot">
   <label className="clutchAssistToggle"><input type="checkbox" checked={!!clutchAssist} onChange={e=>setClutchAssist(e.target.checked)} data-testid="clutch-assist"/><span>{t('manual.autoClutch')}</span></label>
   <span className="manualGearNow">{t('manual.gearNow',{g:current===-1?'R':current===0?'N':current})}</span>
  </div>
  <p className="consoleNote">{t('manual.note')}</p>
 </div>;
}
